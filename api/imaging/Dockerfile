# ATP image service: removes backgrounds from vendors' item photos.
# Deploy in Coolify as its own service from this folder (api/imaging), port 3000 (Coolify's default).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 U2NET_HOME=/models CUTOUT_MODEL=isnet-general-use CUTOUT_SHAPE_MODEL=u2net
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Download both models while building, so the service starts ready.
RUN python -c "from rembg import new_session; new_session('isnet-general-use'); new_session('u2net')"

COPY cutout.py app.py ./

# Run as an ordinary user, not root.
RUN useradd --create-home --uid 10001 imaging && chown -R imaging /models /app
USER imaging

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:3000/health')"
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "3000", "--workers", "1"]
