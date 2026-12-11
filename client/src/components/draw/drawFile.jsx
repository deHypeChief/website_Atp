/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { drawFileUrl } from "../../libs/api/api.endpoints";

// Shows the organisers' uploaded draw. A PDF is drawn page by page as images (pdf.js, loaded only
// here), because many phones won't display a PDF inside a web page.
export default function DrawFile({ tournamentId, file }) {
  const url = drawFileUrl(tournamentId);
  const holder = useRef(null);
  const [state, setState] = useState(file.type === "application/pdf" ? "loading" : "ready");

  useEffect(() => {
    if (file.type !== "application/pdf") return;
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.min.mjs");
        const worker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const doc = await pdfjs.getDocument({ url }).promise;
        const box = holder.current;
        if (!box || cancelled) return;
        box.innerHTML = "";
        const width = box.clientWidth || 800;
        for (let n = 1; n <= doc.numPages && !cancelled; n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const ratio = Math.min(3, window.devicePixelRatio || 1);
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width; canvas.height = viewport.height;
          canvas.setAttribute("aria-label", `Draw, page ${n} of ${doc.numPages}`);
          box.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
        }
        if (!cancelled) setState("ready");
      } catch (err) {
        console.error("Couldn't show the draw PDF", err);
        if (!cancelled) setState("error");
      }
    })();
    return () => { cancelled = true; };
  }, [file.type, url]);

  return (
    <section className="drawFile">
      {file.type === "application/pdf" ? <div ref={holder} className="drawFilePages" /> : <img src={url} alt="The tournament draw" />}
      {state === "loading" && <p className="drawFileNote"><i className="revealSpinner" />Loading the draw…</p>}
      {state === "error" && <p className="drawFileNote">The draw couldn&apos;t be shown here. Use the button below to open it.</p>}
      <a className="drawFileOpen" href={url} target="_blank" rel="noopener noreferrer"><Icon icon="solar:file-download-linear" />Open {file.type === "application/pdf" ? "PDF" : "image"}</a>
    </section>
  );
}
