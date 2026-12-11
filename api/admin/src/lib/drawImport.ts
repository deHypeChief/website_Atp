// Reads the organisers' draw PDF and turns it into draw lines.
// The PDF is only read here in the browser: it isn't uploaded or shown to players. Players see the
// site's own draw page, built from the lines this fills in (which the admin checks, then saves).

export type TextItem = { str: string, x: number, y: number, w: number, h: number, page: number, pageWidth: number }
export type Entrant = { _id: string, name: string }
type Segment = { text: string, x: number, y: number, page: number, pageWidth: number }
type Hit = { kind: "player" | "bye" | "unknown", id?: string, text: string, x: number, y: number, page: number, pageWidth: number, order: number }

export type DrawImport = {
  size: number
  lines: Array<string | null>
  /** Line number (1-based) → what the PDF says there, for lines that couldn't be filled with a registered player */
  unregistered: Array<{ line: number, text: string }>
  byes: number[]
  missing: Entrant[]        // registered players the PDF doesn't mention
  tooMany: boolean          // more than 32 lines found
  twoSided: boolean         // read as two halves facing each other
}

// Words that appear on draws but are never part of a player's name.
const NOT_NAMES = new Set(["round", "match", "matches", "final", "finals", "semi", "semifinal", "semifinals", "quarter", "quarterfinal", "quarterfinals", "draw", "draws", "tournament", "court", "courts", "time", "date", "vs", "v", "versus", "bye", "winner", "winners", "atp", "international", "of", "the", "and", "seed", "seeds", "group", "pool", "venue", "level", "category", "men", "women", "mens", "womens", "singles", "doubles", "junior", "juniors", "adult", "adults", "open", "cup", "championship", "player", "players", "score", "result", "results", "day", "am", "pm", "line", "no", "tbd", "qualifier", "lucky", "loser", "page"])

export const tokens = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")      // "(Advanced)", "[1]"
    .replace(/[^a-z\s'-]/g, " ").replace(/['-]/g, "")
    .split(/\s+/).filter(Boolean)

function close(a: string, b: string) {
  if (a === b) return true
  if (a.length < 4 || b.length < 4) return false
  if (Math.abs(a.length - b.length) > 1) return false
  // one typo allowed in longer names (Olawale / Olawalle)
  let i = 0, j = 0, edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++edits > 1) return false
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++ }
  }
  return edits + (a.length - i) + (b.length - j) <= 1
}

/** How well a run of words names this player: 0..1, and where the name starts in the run. */
export function nameScore(entrant: string, words: string[]) {
  const want = tokens(entrant).filter(t => t.length > 1)
  if (!want.length) return { score: 0, at: -1 }
  let got = 0, full = 0, at = -1
  if (want.length === 1 && words.length > 2) return { score: 0, at: -1 }
  for (const t of want) {
    const k = words.findIndex(w => close(w, t))
    if (k >= 0) { got += 1; full++; at = at < 0 ? k : Math.min(at, k); continue }
    const ini = words.findIndex(w => w.length === 1 && w === t[0])  // "J. Doe"
    if (ini >= 0) { got += 0.5; at = at < 0 ? ini : Math.min(at, ini) }
  }
  // First name and surname have to agree ("J. Doe" is allowed). One name is enough only for a
  // one-word username. "Rilwan Busari" never matches "Rilwan Idris".
  const ok = full >= 1 && got >= Math.min(2, want.length) - 0.5 && (want.length > 1 || full === 1)
  return { score: ok ? Math.max(0.6, got / want.length) : 0, at }
}

/** Joins the PDF's text pieces into runs of words that sit together on one line of the page. */
export function segments(items: TextItem[]): Segment[] {
  const out: Segment[] = []
  const byPage = new Map<number, TextItem[]>()
  for (const it of items) if (it.str.trim()) (byPage.get(it.page) || byPage.set(it.page, []).get(it.page)!).push(it)
  for (const [, list] of [...byPage].sort((a, b) => a[0] - b[0])) {
    const rows: TextItem[][] = []
    for (const it of [...list].sort((a, b) => b.y - a.y)) {
      const row = rows.find(r => Math.abs(r[0].y - it.y) <= Math.max(2, Math.min(r[0].h, it.h) * 0.5))
      if (row) row.push(it); else rows.push([it])
    }
    for (const row of rows) {
      row.sort((a, b) => a.x - b.x)
      let cur: Segment | null = null, end = 0
      for (const it of row) {
        const gap = it.x - end
        if (cur && gap < Math.max(it.h, 6) * 1.6) { cur.text += (gap > it.h * 0.15 ? " " : "") + it.str; end = it.x + it.w; continue }
        if (cur) out.push(cur)
        cur = { text: it.str, x: it.x, y: it.y, page: it.page, pageWidth: it.pageWidth }; end = it.x + it.w
      }
      if (cur) out.push(cur)
    }
  }
  return out
}

const looksLikeName = (words: string[]) =>
  words.length >= 2 && words.length <= 4 && words.every(w => w.length > 1 && !NOT_NAMES.has(w))

/**
 * Finds every player (and BYE) on the draw, in the order of the draw's lines.
 * twoSided: the draw is printed as two halves facing each other (left half's lines first, then the right half's).
 * Left out, it's worked out from the page.
 */
export function importDraw(items: TextItem[], entrants: Entrant[], opts: { twoSided?: boolean } = {}): DrawImport {
  const segs = segments(items)
  const hits: Hit[] = []
  const seen = new Set<string>()
  segs.forEach((s, si) => {
    const words = tokens(s.text)
    if (!words.length) return
    // Several names can share a run ("A. Bello vs T. Okafor"): split on "vs" first.
    const parts: string[][] = []
    let cur: string[] = []
    for (const w of words) { if (w === "vs" || w === "v" || w === "versus") { if (cur.length) parts.push(cur); cur = [] } else cur.push(w) }
    if (cur.length) parts.push(cur)
    parts.forEach((part, pi) => {
      const base = si * 100 + pi * 10
      const found: Array<{ e: Entrant, score: number, at: number }> = []
      for (const e of entrants) { const m = nameScore(e.name, part); if (m.score >= 0.6) found.push({ e, ...m }) }
      // The best match for each spot in the run; a run can hold two names when there's no "vs".
      found.sort((a, b) => b.score - a.score || a.at - b.at)
      const used = new Set<number>(); const picked: typeof found = []
      for (const f of found) {
        const span = tokens(f.e.name).length
        const cells = Array.from({ length: span }, (_, k) => f.at + k)
        if (cells.some(c => used.has(c))) continue
        cells.forEach(c => used.add(c)); picked.push(f)
      }
      picked.sort((a, b) => a.at - b.at)
      for (const f of picked) {
        if (seen.has(f.e._id)) continue      // a later round, or a list of names elsewhere on the page
        seen.add(f.e._id)
        hits.push({ kind: "player", id: f.e._id, text: f.e.name, x: s.x, y: s.y, page: s.page, pageWidth: s.pageWidth, order: base + f.at })
      }
      if (!picked.length) {
        if (part.length === 1 && part[0] === "bye") hits.push({ kind: "bye", text: "BYE", x: s.x, y: s.y, page: s.page, pageWidth: s.pageWidth, order: base })
        else if (looksLikeName(part)) {
          const key = part.join(" ")
          if (!seen.has(key)) { seen.add(key); hits.push({ kind: "unknown", text: s.text.replace(/^\s*\d+\s*[.)]?\s*/, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/\s+/g, " ").trim(), x: s.x, y: s.y, page: s.page, pageWidth: s.pageWidth, order: base }) }
        }
      }
    })
  })

  // Names that aren't registered only count where they sit in the same column as registered players,
  // so headings, venues and notes on the page are left out.
  const cols = hits.filter(h => h.kind !== "unknown").map(h => h.x)
  const inColumn = (h: Hit) => h.kind !== "unknown" || cols.some(x => Math.abs(x - h.x) < 24)
  const kept = hits.filter(inColumn)

  // Two halves facing each other: names hug both edges of the page, with nothing like "vs" joining them.
  const hasVs = segs.some(s => /\b(vs|v|versus)\b/i.test(s.text))
  const left = kept.filter(h => h.x < h.pageWidth * 0.35), right = kept.filter(h => h.x > h.pageWidth * 0.6)
  const twoSided = opts.twoSided ?? (!hasVs && left.length >= 2 && right.length >= 2 && left.length + right.length === kept.length)
  const half = (h: Hit) => (twoSided && h.x > h.pageWidth / 2 ? 1 : 0)
  kept.sort((a, b) => a.page - b.page || half(a) - half(b) || (Math.abs(a.y - b.y) > 2 ? b.y - a.y : 0) || a.x - b.x || a.order - b.order)

  const size = kept.length <= 8 ? 8 : kept.length <= 16 ? 16 : 32
  const lines: Array<string | null> = Array(size).fill(null)
  const unregistered: DrawImport["unregistered"] = []
  const byes: number[] = []
  kept.slice(0, size).forEach((h, i) => {
    if (h.kind === "player") lines[i] = h.id!
    else if (h.kind === "bye") byes.push(i + 1)
    else unregistered.push({ line: i + 1, text: h.text })
  })
  const placed = new Set(lines.filter(Boolean))
  return { size, lines, unregistered, byes, missing: entrants.filter(e => !placed.has(e._id)), tooMany: kept.length > 32, twoSided }
}

/** Pulls the text and its position off every page of the PDF. */
export async function readPdf(file: File): Promise<TextItem[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.min.mjs")
  const worker = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const items: TextItem[] = []
  for (let p = 1; p <= Math.min(doc.numPages, 10); p++) {
    const page = await doc.getPage(p)
    const view = page.getViewport({ scale: 1 })
    const content = await page.getTextContent()
    for (const it of content.items as Array<{ str?: string, transform: number[], width: number, height: number }>) {
      if (!it.str) continue
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || Math.abs(it.transform[3]) || 10, page: p, pageWidth: view.width })
    }
  }
  return items
}
