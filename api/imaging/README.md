# ATP image service

Turns a vendor's phone photo of an item into a clean product cut-out: the background removed,
specks dropped, edge colour cleaned, and the item centred on a transparent 4:5 canvas
(1600 × 2000) as WebP. The model is ISNet (`isnet-general-use`, via rembg, MIT licence).

## Deploy (Coolify)

1. New resource → this repository → build pack **Dockerfile**, base directory `api/imaging`.
2. Port **3000** (Coolify's default). It needs no public domain: the API reaches it over Coolify's internal network.
3. Environment: `IMAGING_TOKEN` = a long random value.
4. On the **API** service, add:
   - `IMAGING_URL` = the image service's internal address, e.g. `http://<internal hostname>:3000`
   - `IMAGING_TOKEN` = the same value as above

Memory: about 1.5 GB while a photo is processed. Each photo takes 3–6 seconds on a normal CPU.

Without `IMAGING_URL`, vendor uploads still work: the photo is kept as sent and ATP tidies it.

## Run locally

    pip install -r requirements.txt
    uvicorn app:app --port 8000
    curl -F image=@photo.jpg localhost:8000/cutout -o cutout.webp
