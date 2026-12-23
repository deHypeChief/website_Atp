# ATP image service

Turns a vendor's phone photo of an item into a clean product cut-out: the background removed,
specks dropped, edge colour cleaned, a photo taken at an angle straightened, and the item centred
on a transparent 4:5 canvas (1600 × 2000) as WebP.

Two models look at each photo, both run through rembg:

- **U2-Net** (`u2net`, Apache 2.0) finds the whole item, including stripes, prints and pale panels.
- **IS-Net** (`isnet-general-use`, MIT) draws the sharp edge.

Then a colour pass (OpenCV GrabCut, on a brightened copy of the photo) decides the parts the models
were unsure of: what they are sure of teaches it the item's colours, the floor around it teaches it the
background's. This is what keeps the sleeves of a dark jersey photographed on a dark floor in dim light,
which both models alone cut off. It may only add areas the models at least faintly saw, so the floor,
shadows and things lying next to the item stay out. Using IS-Net alone dropped whole parts of items.

Finishing:

- **Edge**: small gaps inside the item are filled, thin slivers dropped, and the outline smoothed into
  a clean anti-aliased edge (without rounding real corners). The outer pixels are recoloured from the
  item itself, so no floor-coloured rim shows.
- **Light and colour**, kept mild so the item stays exactly as it is: a lamp's colour cast is removed
  (using the item's own white or grey parts, when it has enough), exposure is set from the item's
  brightest parts (so a black item stays black), hazy blacks are deepened, and a little local contrast
  and colour are added. Plain light items get almost no local contrast, so soft folds don't turn blotchy.

Straightening: clothing, bags and most kit are mirror-symmetric when upright, so the item is turned
(up to 35°) to the angle where its two halves match. Items with no clear upright (a single shoe
from the side, a car, food) are left as photographed rather than turned wrongly.

## Deploy (Coolify)

1. New resource → this repository → build pack **Dockerfile**, base directory `api/imaging`.
2. Port **3000** (Coolify's default). It needs no public domain: the API reaches it over Coolify's internal network.
3. Environment: `IMAGING_TOKEN` = a long random value.
4. On the **API** service, add:
   - `IMAGING_URL` = the image service's internal address, e.g. `http://<internal hostname>:3000`
   - `IMAGING_TOKEN` = the same value as above

Memory: about 1.4 GB while a photo is processed (both models loaded). Each photo takes 4–8 seconds on two CPU cores.
Set `CUTOUT_THREADS` to the number of cores the service may use (default 2).

Without `IMAGING_URL`, vendor uploads still work: the photo is kept as sent and ATP tidies it.

## Run locally

    pip install -r requirements.txt
    uvicorn app:app --port 8000
    curl -F image=@photo.jpg localhost:8000/cutout -o cutout.webp
