"""ATP image service: POST a photo to /cutout and get back a transparent product cut-out (WebP)."""
import asyncio
import hmac
import os
import sys

from fastapi import FastAPI, File, Header, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool

from cutout import DETAIL_MODEL, SHAPE_MODEL, CutoutError, _model, cut_out

TOKEN = os.environ.get("IMAGING_TOKEN", "")
MAX_BYTES = 12 * 1024 * 1024

# Without a token anyone who finds the service could use it, so it refuses to start.
if len(TOKEN) < 24 and os.environ.get("IMAGING_ALLOW_NO_TOKEN") != "1":
    sys.exit("IMAGING_TOKEN must be set to a random value of at least 24 characters.")

# One photo at a time: each needs about 1.4 GB of memory. Others wait their turn.
_one_at_a_time = asyncio.Semaphore(1)

app = FastAPI(title="ATP image service", docs_url=None, redoc_url=None)


@app.on_event("startup")
def warm_up():
    _model(DETAIL_MODEL)  # load both models once, so the first vendor upload isn't slow
    _model(SHAPE_MODEL)


@app.get("/health")
def health():
    return {"ok": True, "models": [DETAIL_MODEL, SHAPE_MODEL]}


@app.post("/cutout")
async def cutout(image: UploadFile = File(...), authorization: str = Header(default="")):
    if not hmac.compare_digest(authorization.encode(), f"Bearer {TOKEN}".encode()):
        raise HTTPException(status_code=401, detail="Not allowed")
    data = await image.read()
    if not data:
        raise HTTPException(status_code=400, detail="Choose a photo")
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Photos must be 12 MB or smaller")
    try:
        # Runs in a worker thread so the health check and the queue keep answering meanwhile.
        async with _one_at_a_time:
            webp, facts = await run_in_threadpool(cut_out, data)
    except CutoutError as error:
        raise HTTPException(status_code=422, detail=str(error))
    return Response(content=webp, media_type="image/webp", headers={"X-Cutout-Coverage": str(facts["coverage"]), "X-Cutout-Enlarged": str(facts["enlarged"]).lower(), "X-Cutout-Straightened": str(facts["straightened"])})
