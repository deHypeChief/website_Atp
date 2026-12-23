"""
Turns a phone photo of an item into a clean product cut-out, like a studio shot.

1. Two models look at the photo. U2-Net sees the whole item; IS-Net is sharper but sometimes
   misses parts (stripes, prints, pale or dark panels).
2. A colour pass (GrabCut, on a brightened copy) decides the parts the models were unsure of,
   such as the sleeves of a dark jersey on a dark floor. It may only add what the models at
   least faintly saw, so floor, shadows and nearby things stay out.
3. Holes inside the item are filled, specks and thin slivers dropped, and the outline smoothed
   into a clean, anti-aliased product edge.
4. A photo taken at an angle is straightened (mirror-symmetric items such as clothing).
5. Background colour is cleaned out of the edges; light and colour are corrected mildly (cast
   removed, exposure, blacks, a little local contrast) so it looks like a studio shot while
   staying true to the item.
6. The item is centred on a transparent 4:5 canvas at high resolution.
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
WORK = 640                     # longest side for the colour pass (GrabCut)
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


def _brighten(rgb: np.ndarray) -> np.ndarray:
    """Lift shadows and local contrast, so dark fabric on a dark floor separates by colour."""
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)
    lab[..., 0] = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8)).apply(lab[..., 0])
    out = cv2.cvtColor(lab, cv2.COLOR_LAB2RGB)
    return cv2.LUT(out, (255 * (np.arange(256) / 255) ** 0.7).astype(np.uint8))


def _extent(rgb: np.ndarray, detail: np.ndarray, shape: np.ndarray) -> np.ndarray:
    """
    Where the item is, found by colour (GrabCut) and seeded by the models.

    On dim photos of dark items the models only half-see parts such as sleeves. What they are
    sure of teaches GrabCut the item's colours, what lies well outside teaches it the floor's,
    and GrabCut then decides the faint parts in between. Runs at about 640px, so it is quick.
    """
    h, w = shape.shape
    scale = WORK / max(h, w)
    size = (max(1, round(w * scale)), max(1, round(h * scale)))
    small = _brighten(cv2.resize(rgb, size, interpolation=cv2.INTER_AREA))
    d = cv2.resize(detail, size, interpolation=cv2.INTER_AREA)
    u = cv2.resize(shape, size, interpolation=cv2.INTER_AREA)

    seen = _main_parts((d > 0.08) | (u > 0.3)).astype(np.uint8)
    hull = np.zeros_like(seen)
    cv2.fillConvexPoly(hull, cv2.convexHull(cv2.findNonZero(seen)), 1)
    reach = max(3, round(WORK * 0.06))
    zone = cv2.dilate(hull, np.ones((reach, reach), np.uint8))
    sure = cv2.erode((((u > 0.9) & (d > 0.3)) | (u > 0.97)).astype(np.uint8), np.ones((9, 9), np.uint8))

    labels = np.full(seen.shape, cv2.GC_BGD, np.uint8)
    labels[zone > 0] = cv2.GC_PR_BGD
    labels[seen > 0] = cv2.GC_PR_FGD
    labels[sure > 0] = cv2.GC_FGD
    if not (labels == cv2.GC_FGD).any() or (labels == cv2.GC_BGD).sum() < 500:
        return cv2.resize(seen, (w, h), interpolation=cv2.INTER_NEAREST).astype(bool)
    try:
        cv2.grabCut(small, labels, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    except cv2.error:
        return cv2.resize(seen, (w, h), interpolation=cv2.INTER_NEAREST).astype(bool)
    found = ((labels == cv2.GC_FGD) | (labels == cv2.GC_PR_FGD)).astype(np.uint8)
    found = cv2.morphologyEx(found, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    found = _main_parts(found > 0).astype(np.float32)
    return cv2.resize(cv2.GaussianBlur(found, (5, 5), 0), (w, h), interpolation=cv2.INTER_LINEAR) > 0.5


def _smooth_outline(solid: np.ndarray, unit: int) -> np.ndarray:
    """
    Even out a wobbly outline (where fabric meets a floor shadow) without rounding real corners
    much: shave off thin slivers, then blur the shape slightly and cut it at the halfway line.
    """
    small = max(3, unit // 3) | 1
    shape = cv2.morphologyEx(solid.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (small, small)))
    soft = cv2.GaussianBlur(shape.astype(np.float32), (0, 0), sigmaX=unit * 0.35)
    smooth = soft > 0.5
    return _main_parts(smooth) if smooth.any() else solid


def _alpha(image: Image.Image) -> np.ndarray:
    """The item's transparency mask, 0 to 255."""
    rgb = np.array(image)
    detail = _mask(image, DETAIL_MODEL).astype(np.float32) / 255
    shape = _mask(image, SHAPE_MODEL).astype(np.float32) / 255

    h, w = detail.shape
    unit = max(3, round(min(h, w) * 0.012))
    # GrabCut may only add what the models at least faintly saw; that keeps the floor, shadows
    # and things lying next to the item out, while recovering the parts they were unsure of.
    hint = cv2.dilate((np.maximum(detail, shape) > 0.02).astype(np.uint8), np.ones((unit, unit), np.uint8)).astype(bool)
    solid = _fill_holes(_main_parts((_extent(rgb, detail, shape) & hint) | (shape > 0.5) | (detail > 0.5)))
    solid = _smooth_outline(solid, unit)
    # A clean product edge: the smoothed outline, anti-aliased over about two pixels. Following the
    # photo's own edges instead would trace the floor's texture and bring the wobble back.
    alpha = cv2.GaussianBlur(solid.astype(np.float32), (0, 0), sigmaX=max(0.8, min(h, w) / 1000))
    alpha = np.clip((alpha - 0.1) / 0.8, 0, 1)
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


def _tone(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """
    Studio-style light and colour, kept mild so the item still looks exactly as it is:
    a lamp's colour cast is taken out, a dim photo is brought up to proper exposure (keyed to the
    item's own brightest parts, so a black item stays black), hazy blacks are deepened, and local
    contrast is lifted a little. Only the item's pixels decide the settings.
    """
    item = alpha > 200
    if item.sum() < 2000:
        return rgb
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    L, a, b = lab[..., 0], lab[..., 1] - 128, lab[..., 2] - 128

    # 1. Colour cast: the item's bright, nearly colourless parts (white stripes, labels, a white
    #    item) should come out neutral. Only when there are enough of them, and by a small step.
    neutral = item & (L > 140) & (np.hypot(a, b) < 16)
    if neutral.sum() > item.sum() * 0.01:
        a -= np.clip(np.median(a[neutral]), -7, 7)
        b -= np.clip(np.median(b[neutral]), -7, 7)

    # 2. Exposure, keyed to the highlights: the brightest 0.5% of the item goes to near white.
    lo, hi = np.percentile(L[item], [0.5, 99.5])
    gain = float(np.clip(242 / max(hi, 1), 1.0, 1.35))
    # 3. Black point: a hazy, washed-out photo gets proper blacks back (never darker than 12).
    black = float(np.clip(lo * gain - 12, 0, 30))
    L = np.clip(L * gain - black * (1 - L * gain / 255), 0, 255)

    # 4. A little local contrast, so print and stitching read clearly. Kept low, and lower still
    #    on plain light items, where it would turn soft folds into blotches.
    plain_light = np.median(L[item]) > 170 and np.std(L[item]) < 25
    share = 0.08 if plain_light else 0.22
    clahe = cv2.createCLAHE(clipLimit=1.4, tileGridSize=(8, 8)).apply(L.astype(np.uint8)).astype(np.float32)
    L = L * (1 - share) + clahe * share

    # 5. Colour a touch richer, as a studio light would show it.
    a *= 1.06
    b *= 1.06
    out = np.dstack([L, a + 128, b + 128]).clip(0, 255).astype(np.uint8)
    return cv2.cvtColor(out, cv2.COLOR_LAB2RGB)


def _decontaminate(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Replace the colour of soft edge pixels with the item's own colour, so no background halo shows."""
    # The outermost few pixels of the solid part still carry some floor colour too, so they are
    # recoloured from further inside as well.
    ring = max(2, round(min(alpha.shape) / 500)) * 2 + 1
    known = cv2.erode((alpha >= 235).astype(np.uint8), np.ones((ring, ring), np.uint8))
    edge = ((alpha > 0) & (known == 0)).astype(np.uint8)
    if not edge.any() or not known.any():
        return rgb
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

    rgb = _tone(_decontaminate(np.ascontiguousarray(np.array(image)), alpha), alpha)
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
