"""
Turns a phone photo of an item into a clean product cut-out, like a studio shot.

1. Two models look at the photo. IS-Net draws sharp edges but sometimes misses parts of an
   item (stripes, prints, white panels). U2-Net is softer at the edges but sees the whole
   item. The cut-out takes U2-Net's shape as the item's extent and IS-Net's edges, so no
   part of the item is thrown away.
2. Holes inside the item are filled, specks are dropped, and the edge is refined against
   the photo so it follows the real outline.
3. A photo taken at an angle is straightened.
4. Background colour is cleaned out of the edges, and the item is centred on a transparent
   4:5 canvas at high resolution.
"""
import io
import os
import threading

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageFilter, ImageOps
from rembg import new_session, remove

DETAIL_MODEL = os.environ.get("CUTOUT_MODEL", "isnet-general-use")
SHAPE_MODEL = os.environ.get("CUTOUT_SHAPE_MODEL", "u2net")
CANVAS = (1600, 2000)          # width, height: the shop's 4:5 product frame
FILL = 0.84                    # the item fills at most this share of the frame
MAX_INPUT = 2048               # longest side sent to the models
MAX_TILT = 35                  # straighten photos tilted by up to this many degrees
MIN_TILT = 1.5                 # smaller tilts are left alone

_sessions: dict[str, object] = {}
_lock = threading.Lock()


class CutoutError(Exception):
    """The photo couldn't be turned into a cut-out (no clear item found)."""


def _model(name: str):
    if name not in _sessions:
        # Without the memory arena, memory is handed back after each photo instead of
        # being held at its peak: both models together stay well under 2 GB.
        options = ort.SessionOptions()
        options.enable_cpu_mem_arena = False
        options.enable_mem_pattern = False
        options.intra_op_num_threads = int(os.environ.get("CUTOUT_THREADS", "2"))
        options.inter_op_num_threads = 1
        _sessions[name] = new_session(name, sess_opts=options)
    return _sessions[name]


def _load(data: bytes) -> Image.Image:
    try:
        image = Image.open(io.BytesIO(data))
        image = ImageOps.exif_transpose(image)       # phones store rotation separately
    except Exception as error:
        raise CutoutError("That file isn't an image we can read") from error
    image = image.convert("RGB")
    if max(image.size) > MAX_INPUT:
        image.thumbnail((MAX_INPUT, MAX_INPUT), Image.LANCZOS)
    return image


def _mask(image: Image.Image, model: str) -> np.ndarray:
    return np.array(remove(image, session=_model(model), only_mask=True).convert("L"))


def _main_parts(solid: np.ndarray) -> np.ndarray:
    """The largest part and anything big next to it (straps, laces, a second shoe)."""
    count, labels, stats, _ = cv2.connectedComponentsWithStats(solid.astype(np.uint8), connectivity=8)
    if count <= 1:
        raise CutoutError("We couldn't find the item in this photo")
    areas = stats[1:, cv2.CC_STAT_AREA]
    keep = np.zeros(count, dtype=bool)
    keep[1:] = areas >= max(areas.max() * 0.04, 400)
    return keep[labels]


def _fill_holes(solid: np.ndarray) -> np.ndarray:
    """Fill gaps fully enclosed by the item, small enough not to be a real opening (like a bag handle)."""
    inverse = (~solid).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(inverse, connectivity=4)
    h, w = solid.shape
    x, y, bw, bh, area = (stats[:, i] for i in range(5))
    inside = (x > 0) & (y > 0) & (x + bw < w) & (y + bh < h) & (area < solid.sum() * 0.06)
    inside[0] = False                                  # label 0 is the item itself
    return solid | inside[labels]


def _guided(guide: np.ndarray, src: np.ndarray, radius: int, eps: float) -> np.ndarray:
    """Edge-aware smoothing: the alpha follows the photo's real edges (He et al., guided filter)."""
    k = (2 * radius + 1, 2 * radius + 1)
    mean = lambda x: cv2.boxFilter(x, cv2.CV_32F, k)
    mi, mp = mean(guide), mean(src)
    cov = mean(guide * src) - mi * mp
    var = mean(guide * guide) - mi * mi
    a = cov / (var + eps)
    b = mp - a * mi
    return mean(a) * guide + mean(b)


def _alpha(image: Image.Image) -> np.ndarray:
    """The item's transparency mask, 0 to 255."""
    detail = _mask(image, DETAIL_MODEL).astype(np.float32) / 255
    shape = _mask(image, SHAPE_MODEL).astype(np.float32) / 255

    h, w = detail.shape
    unit = max(3, round(min(h, w) * 0.012))
    # Where the item is: the shape model's region, limited to parts the detail model also found
    # (so a second object the shape model picked up isn't added).
    detail_parts = _main_parts(detail > 0.5)
    shape_solid = shape > 0.5
    count, labels = cv2.connectedComponents(shape_solid.astype(np.uint8), connectivity=8)
    overlap = np.unique(labels[detail_parts & shape_solid])
    shape_solid = np.isin(labels, overlap[overlap > 0])
    # Inside the shape (away from its soft edge) everything is item; at the edge, trust the detail model.
    core = cv2.erode(shape_solid.astype(np.uint8), np.ones((unit, unit), np.uint8)).astype(bool)
    alpha = np.maximum(detail, core.astype(np.float32))
    alpha[~cv2.dilate(shape_solid.astype(np.uint8), np.ones((unit * 2, unit * 2), np.uint8)).astype(bool) & ~detail_parts] = 0

    solid = _fill_holes(_main_parts(alpha > 0.5))
    alpha = np.where(solid, np.maximum(alpha, 0.0), 0)
    alpha[solid & (alpha < 0.5)] = 1.0

    # Refine the edge band against the photo so it follows the real outline.
    gray = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    refined = np.clip(_guided(gray, alpha.astype(np.float32), max(2, unit // 2), 1e-3), 0, 1)
    band = cv2.dilate(solid.astype(np.uint8), np.ones((unit, unit), np.uint8)).astype(bool) & \
        ~cv2.erode(solid.astype(np.uint8), np.ones((unit, unit), np.uint8)).astype(bool)
    # Firm up the edge: a short ramp reads as a crisp studio edge, a long one as a blur or a halo.
    alpha = np.where(band, np.clip((refined - 0.3) / 0.4, 0, 1), alpha)
    return (alpha * 255).astype(np.uint8)


def _tilt(alpha: np.ndarray) -> float:
    """How far the item leans, in degrees (positive = turn it anticlockwise to straighten).

    Clothing, bags and most kit are mirror-symmetric when upright, so the item is turned to
    the angle where its left and right halves match best. Items that aren't symmetric at any
    angle (a car, a single shoe from the side, food) are left as photographed, because
    there's no reliable "upright" to turn them to.
    """
    solid = (alpha > 127).astype(np.uint8)
    upright = _symmetry(solid, 0.0)
    best, best_score = 0.0, upright
    for angle in np.arange(-MAX_TILT, MAX_TILT + 0.1, 1.5):
        score = _symmetry(solid, float(angle))
        if score > best_score:
            best, best_score = float(angle), score
    for angle in np.arange(best - 1.0, best + 1.01, 0.5):          # finer step around the best
        score = _symmetry(solid, float(angle))
        if score > best_score:
            best, best_score = float(angle), score
    clearly_symmetric = best_score >= 0.92 and best_score - upright >= 0.08
    return best if clearly_symmetric and abs(best) >= MIN_TILT else 0.0


def _symmetry(solid: np.ndarray, angle: float) -> float:
    small = cv2.resize(solid, (solid.shape[1] // 4 or 1, solid.shape[0] // 4 or 1), interpolation=cv2.INTER_NEAREST)
    h, w = small.shape
    turned = cv2.warpAffine(small, cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1), (w, h), flags=cv2.INTER_NEAREST)
    ys, xs = np.where(turned > 0)
    if xs.size < 50:
        return 0.0
    cx = int(round(xs.mean()))
    half = min(cx, w - cx)
    if half < 5:
        return 0.0
    left = turned[:, cx - half:cx]
    right = turned[:, cx:cx + half][:, ::-1]
    union = np.logical_or(left, right).sum()
    return float(np.logical_and(left, right).sum() / union) if union else 0.0


def _rotate(rgba: np.ndarray, angle: float) -> np.ndarray:
    h, w = rgba.shape[:2]
    matrix = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1)
    cos, sin = abs(matrix[0, 0]), abs(matrix[0, 1])
    nw, nh = int(h * sin + w * cos), int(h * cos + w * sin)
    matrix[0, 2] += nw / 2 - w / 2
    matrix[1, 2] += nh / 2 - h / 2
    return cv2.warpAffine(rgba, matrix, (nw, nh), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))


def _decontaminate(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Replace the colour of soft edge pixels with the item's own colour, so no background halo shows."""
    edge = ((alpha > 0) & (alpha < 235)).astype(np.uint8)
    if not edge.any():
        return rgb
    known = (alpha >= 235).astype(np.uint8)
    filled = cv2.inpaint(rgb, (1 - known).astype(np.uint8) * 255, 3, cv2.INPAINT_TELEA)
    out = rgb.copy()
    out[edge.astype(bool)] = filled[edge.astype(bool)]
    return out


def cut_out(data: bytes) -> tuple[bytes, dict]:
    """Returns (WebP bytes with transparency, facts about the result)."""
    image = _load(data)
    with _lock:                                   # one photo at a time keeps memory steady
        alpha = _alpha(image)
    coverage = float((alpha > 127).mean())
    if coverage < 0.03:
        raise CutoutError("The item is too small in this photo. Take it closer, filling most of the frame")
    if coverage > 0.97:
        raise CutoutError("We couldn't separate the item from the background. Photograph it on a plain surface")

    rgb = _decontaminate(np.ascontiguousarray(np.array(image)), alpha)
    rgba = np.dstack([rgb, alpha])
    tilt = _tilt(alpha)
    if tilt:
        rgba = _rotate(rgba, tilt)
    ys, xs = np.where(rgba[:, :, 3] > 20)
    item = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    piece = Image.fromarray(np.ascontiguousarray(item), "RGBA")

    # Fit the item into the frame at full resolution, enlarging small photos smoothly.
    box_w, box_h = CANVAS[0] * FILL, CANVAS[1] * FILL
    scale = min(box_w / piece.width, box_h / piece.height)
    size = (max(1, round(piece.width * scale)), max(1, round(piece.height * scale)))
    piece = piece.resize(size, Image.LANCZOS)
    r, g, b, a = piece.split()
    sharp = Image.merge("RGB", (r, g, b)).filter(ImageFilter.UnsharpMask(radius=1.6, percent=60, threshold=2))
    piece = Image.merge("RGBA", (*sharp.split(), a))

    canvas = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    canvas.alpha_composite(piece, ((CANVAS[0] - size[0]) // 2, (CANVAS[1] - size[1]) // 2))
    out = io.BytesIO()
    canvas.save(out, "WEBP", quality=90, method=5)
    return out.getvalue(), {"coverage": round(coverage, 3), "source": f"{image.width}x{image.height}",
                            "enlarged": scale > 1, "straightened": round(tilt, 1)}
