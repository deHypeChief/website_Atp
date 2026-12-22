"""ATP image service: POST a photo to /cutout and get back a transparent product cut-out (WebP)."""
import os

from fastapi import FastAPI, File, Header, HTTPException, Response, UploadFile

from cutout import MODEL, CutoutError, _model, cut_out

TOKEN = os.environ.get("IMAGING_TOKEN", "")
MAX_BYTES = 12 * 1024 * 1024

app = FastAPI(title="ATP image service", docs_url=None, redoc_url=None)


@app.on_event("startup")
def warm_up():
    _model()  # load the model once, so the first vendor upload isn't slow


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL}


@app.post("/cutout")
async def cutout(image: UploadFile = File(...), authorization: str = Header(default="")):
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(status_code=401, detail="Not allowed")
    data = await image.read()
    if not data:
        raise HTTPException(status_code=400, detail="Choose a photo")
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Photos must be 12 MB or smaller")
    try:
        webp, facts = cut_out(data)
    except CutoutError as error:
        raise HTTPException(status_code=422, detail=str(error))
    return Response(content=webp, media_type="image/webp", headers={"X-Cutout-Coverage": str(facts["coverage"]), "X-Cutout-Enlarged": str(facts["enlarged"]).lower()})
