"""
Turns a phone photo of an item into a clean product cut-out, like a studio shot:
the background is removed, stray specks are dropped, background colour is cleaned
out of the edges, and the item is centred on a transparent 4:5 canvas at high resolution.
"""
import io
import os
import threading

import cv2
import numpy as np
from PIL import Image, ImageFilter, ImageOps
from rembg import new_session, remove

MODEL = os.environ.get("CUTOUT_MODEL", "isnet-general-use")
CANVAS = (1600, 2000)          # width, height: the shop's 4:5 product frame
FILL = 0.84                    # the item fills at most this share of the frame
MAX_INPUT = 2048               # longest side sent to the model

_session = None
_lock = threading.Lock()


class CutoutError(Exception):
    """The photo couldn't be turned into a cut-out (no clear item found)."""


def _model():
    global _session
    if _session is None:
        _session = new_session(MODEL)
    return _session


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


def _clean_alpha(alpha: np.ndarray) -> np.ndarray:
    """Keep the item and anything big attached to it; drop specks and faint haze."""
    alpha = np.where(alpha < 10, 0, alpha).astype(np.uint8)
    solid = (alpha > 127).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(solid, connectivity=8)
    if count <= 1:
        raise CutoutError("We couldn't find the item in this photo")
    areas = stats[1:, cv2.CC_STAT_AREA]
    biggest = areas.max()
    keep = np.zeros(count, dtype=bool)
    keep[1:] = areas >= max(biggest * 0.04, 400)      # keep straps, laces, second shoe
    region = keep[labels].astype(np.uint8)
    # Allow the soft edge around kept parts, nothing else.
    region = cv2.dilate(region, np.ones((9, 9), np.uint8))
    return (alpha * region).astype(np.uint8)


def _decontaminate(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Replace the colour of soft edge pixels with the item's own colour, so no background halo shows."""
    edge = ((alpha > 0) & (alpha < 235)).astype(np.uint8)
    if not edge.any():
        return rgb
    known = (alpha >= 235).astype(np.uint8)
    # Inpaint everything that isn't solid item, then use that colour only on the edge.
    filled = cv2.inpaint(rgb, (1 - known).astype(np.uint8) * 255, 3, cv2.INPAINT_TELEA)
    out = rgb.copy()
    out[edge.astype(bool)] = filled[edge.astype(bool)]
    return out


def cut_out(data: bytes) -> tuple[bytes, dict]:
    """Returns (WebP bytes with transparency, facts about the result)."""
    image = _load(data)
    with _lock:                                   # one photo at a time keeps memory steady
        cut = remove(image, session=_model(), post_process_mask=True)
    rgba = np.array(cut.convert("RGBA"))
    alpha = _clean_alpha(rgba[:, :, 3])
    coverage = float((alpha > 127).mean())
    if coverage < 0.03:
        raise CutoutError("The item is too small in this photo. Take it closer, filling most of the frame")
    if coverage > 0.97:
        raise CutoutError("We couldn't separate the item from the background. Photograph it on a plain surface")

    ys, xs = np.where(alpha > 20)
    top, bottom, left, right = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    rgb = _decontaminate(np.ascontiguousarray(rgba[:, :, :3]), alpha)
    item = np.dstack([rgb, alpha])[top:bottom, left:right]
    piece = Image.fromarray(item, "RGBA")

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
    return out.getvalue(), {"coverage": round(coverage, 3), "source": f"{image.width}x{image.height}", "enlarged": scale > 1}
