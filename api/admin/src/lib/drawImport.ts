// Reads the organisers' draw PDF and turns it into draw lines.
// The PDF is only read here in the browser: it isn't uploaded or shown to players. Players see the
// site's own draw page, built from the lines this fills in (which the admin checks, then saves).
//
// Draws usually show short names ("Kingsley", "Dami", "Mike G.", "Rilwan I."), so a name matches a
// paid player on a first name, surname, short form or nickname, and an initial has to agree. When a
// name could be more than one player it's left for the admin to pick, never guessed.

export type TextItem = { str: string, x: number, y: number, w: number, h: number, page: number, pageWidth: number }
export type Entrant = { _id: string, name: string, username?: string }
type Segment = { text: string, x: number, y: number, page: number, pageWidth: number }
type Part = { text: string, words: string[], initials: string[], labelled: boolean, x: number, y: number, page: number, pageWidth: number, seq: number }
type Hit = { kind: "player" | "bye" | "unknown" | "ambiguous", id?: string, text: string, options?: string[], x: number, y: number, page: number, pageWidth: number, seq: number }

export type DrawImport = {
  size: number
  lines: Array<string | null>
  /** Lines the PDF names someone who hasn't paid for this tournament */
  unregistered: Array<{ line: number, text: string }>
  /** Lines whose name could be more than one paid player: the admin picks */
  ambiguous: Array<{ line: number, text: string, options: string[] }>
  /** How each PDF name was matched, where it isn't written exactly like the account name */
  matchedAs: Array<{ line: number, text: string, name: string }>
  byes: number[]
  missing: Entrant[]        // paid players the PDF doesn't mention
  tooMany: boolean          // more than 32 lines found
  twoSided: boolean         // read as two halves facing each other
}

// Words that appear on draws but are never part of a player's name.
const NOT_NAMES = new Set(["round", "match", "matches", "final", "finals", "semi", "semifinal", "semifinals", "quarter", "quarterfinal", "quarterfinals", "draw", "draws", "tournament", "court", "courts", "time", "date", "vs", "v", "versus", "bye", "winner", "winners", "atp", "international", "of", "the", "and", "seed", "seeds", "seeded", "group", "pool", "venue", "level", "category", "men", "women", "mens", "womens", "singles", "doubles", "junior", "juniors", "adult", "adults", "open", "cup", "championship", "player", "players", "score", "result", "results", "day", "am", "pm", "line", "no", "tbd", "qualifier", "lucky", "loser", "page", "tennis", "amateur", "pro", "official", "champion", "edition", "club", "december", "january"])

// Nicknames that aren't simply the start or end of the full name.
const NICKNAMES: Record<string, string[]> = {
  mike: ["michael"], mikey: ["michael"], joe: ["joseph"], joey: ["joseph"], jide: ["olajide", "babajide"], steve: ["stephen", "steven"], tony: ["anthony"], bob: ["robert"], rob: ["robert"], bobby: ["robert"],
  bill: ["william"], will: ["william"], billy: ["william"], jim: ["james"], jimmy: ["james"], rick: ["richard"], dick: ["richard"], chuck: ["charles"], charlie: ["charles"],
  kate: ["katherine", "catherine"], liz: ["elizabeth"], beth: ["elizabeth"], betty: ["elizabeth"], peggy: ["margaret"], maggie: ["margaret"], jp: ["johnpaul"], ted: ["edward"], ned: ["edward"],
  hank: ["henry"], harry: ["henry", "harold"], jack: ["john"], johnny: ["john"], larry: ["lawrence"], sandy: ["alexander", "sandra"], tom: ["thomas"], tommy: ["thomas"], greg: ["gregory"], fred: ["frederick"],
}

export const tokens = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")      // "(Advanced)", "[1]"
    .replace(/[^a-z\s'-]/g, " ").replace(/['-]/g, "")
    .split(/\s+/).filter(Boolean)

const squash = (s: string) => s.replace(/q/g, "k").replace(/ph/g, "f").replace(/(.)\1+/g, "$1")
function oneEdit(a: string, b: string) {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0, j = 0, edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++edits > 1) return false
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++ }
  }
  return edits + (a.length - i) + (b.length - j) <= 1
}
const subsequence = (short: string, long: string) => { let k = 0; for (const c of long) if (c === short[k]) k++; return k === short.length }

/** How well a word on the draw stands for one part of a player's name: 0..1. */
export function wordScore(w: string, t: string) {
  if (w === t) return 1
  if (w.length >= 4 && t.length >= 4 && oneEdit(w, t)) return 0.9                    // Olawale / Olawalle
  if (NICKNAMES[w]?.includes(t) || NICKNAMES[t]?.includes(w)) return 0.85            // Mike → Michael
  const sw = squash(w), st = squash(t)
  if (sw === st) return 0.85                                                          // Abdulmaliq / Abdulmalik
  if (w.length >= 3 && t.startsWith(w)) return 0.8                                    // Dami → Damilare, Ash → Ashimedualim
  if (w.length >= 4 && t.endsWith(w)) return 0.8                                      // Tunde → Babatunde
  if (t.length >= 4 && w.endsWith(t)) return 0.8                                      // Chukwudera → Dera
  if (t.length >= 3 && w.startsWith(t)) return 0.75                                   // Damilare → Dami
  const [a, b] = sw.length <= st.length ? [sw, st] : [st, sw]
  if (a.length >= 5 && b.length - a.length <= 3 && a[0] === b[0] && a.at(-1) === b.at(-1) && subsequence(a, b)) return 0.7   // Abdmalik → Abdulmalik
  return 0
}

/**
 * How well a name on the draw ("Mike G.", "Rilwan I.", "JohnPaul") fits a player. primary is how well
 * the written words match; score also rewards covering more of the player's name. null = not them.
 */
export function nameMatch(words: string[], initials: string[], entrant: Entrant): { primary: number, score: number } | null {
  if (!words.length) return null
  let best: { primary: number, score: number } | null = null
  for (const alias of [entrant.name, entrant.username || ""]) {
    const toks = tokens(alias).filter(t => t.length > 1)
    if (!toks.length) continue
    const used = new Set<number>()
    let sum = 0, matched = 0
    for (const w of words) {
      let bestW = 0, bestCells: number[] = []
      toks.forEach((t, i) => {
        if (used.has(i)) return
        const s = wordScore(w, t)
        if (s > bestW) { bestW = s; bestCells = [i] }
        // "JohnPaul" written as one word
        if (i + 1 < toks.length && !used.has(i + 1) && w === t + toks[i + 1] && 1 >= bestW) { bestW = 1; bestCells = [i, i + 1] }
      })
      if (bestW > 0) { sum += bestW; matched++; bestCells.forEach(c => used.add(c)) }
    }
    if (matched < Math.ceil(words.length * 2 / 3)) continue
    // An initial must fit another part of the name: "Rilwan I." is never Rilwan Busari.
    let initialsOk = true
    for (const ini of initials) {
      const k = toks.findIndex((t, i) => !used.has(i) && t[0] === ini)
      if (k < 0) { initialsOk = false; break }
      used.add(k)
    }
    if (!initialsOk) continue
    const primary = sum / words.length
    const score = Math.min(1, primary * 0.75 + (used.size / toks.length) * 0.25 + (initials.length ? 0.05 : 0))
    if (!best || score > best.score) best = { primary, score }
  }
  return best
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

// A name nobody matched only counts if it reads like a name alone: no draw words ("Venue", "Round") and no digits around it.
const looksLikeName = (part: Part) => !part.labelled && part.words.length >= 1 && part.words.length <= 3 && part.words.some(w => w.length > 2)

/** Splits runs of text into the names they hold: "A. Bello vs T. Okafor", "Seeds: Bello, Okafor". */
function partsOf(segs: Segment[]): Part[] {
  const out: Part[] = []
  segs.forEach((s, si) => {
    s.text.split(/\s+(?:vs\.?|v\.?|versus)\s+|[,;&/|]/i).forEach((raw, pi) => {
      const all = tokens(raw)
      const words = all.filter(w => w.length > 1 && !NOT_NAMES.has(w))
      const initials = all.filter(w => w.length === 1)
      const isBye = all.length === 1 && all[0] === "bye"
      const labelled = all.some(w => w.length > 1 && NOT_NAMES.has(w)) || /\d/.test(raw.replace(/^\s*\d+\s*[.)]?\s*/, "").replace(/\(.*?\)|\[.*?\]/g, "")) || /:/.test(raw)
      if (!words.length && !isBye) return
      out.push({ text: isBye ? "BYE" : raw.replace(/^\s*\d+\s*[.)]?\s*/, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/\s+/g, " ").trim(), words: isBye ? ["bye"] : words, initials, labelled, x: s.x, y: s.y, page: s.page, pageWidth: s.pageWidth, seq: si * 10 + pi })
    })
  })
  return out
}

/**
 * Finds every player (and BYE) on the draw, in the order of the draw's lines.
 * twoSided: the draw is printed as two halves facing each other (left half's lines first, then the right half's).
 * Left out, it's worked out from the page.
 */
export function importDraw(items: TextItem[], entrants: Entrant[], opts: { twoSided?: boolean } = {}): DrawImport {
  const segs = segments(items)
  const parts = partsOf(segs)
  const edge = (p: Part) => Math.min(p.x, p.pageWidth - p.x)   // first-round names sit nearest the page's edge

  // Every plausible (name on the draw, paid player) pair.
  type Cand = { p: number, e: string, primary: number, score: number }
  const cands: Cand[] = []
  parts.forEach((part, p) => {
    if (part.text === "BYE") return
    for (const e of entrants) { const m = nameMatch(part.words, part.initials, e); if (m) cands.push({ p, e: e._id, ...m }) }
  })
  cands.sort((a, b) => b.score - a.score || edge(parts[a.p]) - edge(parts[b.p]) || parts[a.p].page - parts[b.p].page || parts[b.p].y - parts[a.p].y)

  // Pair them best first. A name that could equally be two free players waits: another name may
  // settle it ("Rilwan B." takes Rilwan Busari, so "Rilwan" is the other one). Otherwise the admin picks.
  const partTo = new Map<number, string>(), taken = new Set<string>()
  for (let progress = true; progress;) {
    progress = false
    for (const c of cands) {
      if (partTo.has(c.p) || taken.has(c.e)) continue
      const rival = cands.some(o => o.p === c.p && o.e !== c.e && !taken.has(o.e) && o.primary >= c.primary - 0.01)
      if (rival) continue
      partTo.set(c.p, c.e); taken.add(c.e); progress = true
      break
    }
  }

  const byId = new Map(entrants.map(e => [e._id, e]))
  const hits: Hit[] = []
  parts.forEach((part, p) => {
    const at = { x: part.x, y: part.y, page: part.page, pageWidth: part.pageWidth, seq: part.seq }
    if (part.text === "BYE") { hits.push({ kind: "bye", text: "BYE", ...at }); return }
    const id = partTo.get(p)
    if (id) { hits.push({ kind: "player", id, text: part.text, ...at }); return }
    const mine = cands.filter(c => c.p === p)
    const free = mine.filter(c => !taken.has(c.e))
    if (free.length) { hits.push({ kind: "ambiguous", text: part.text, options: free.map(c => byId.get(c.e)!.name), ...at }); return }
    if (mine.some(c => c.primary >= 0.9)) return                 // the same player again (a later round, a list of seeds)
    if (looksLikeName(part)) hits.push({ kind: "unknown", text: part.text, ...at })
  })

  // Names that didn't match only count where they sit in the same column as matched players,
  // so the title, venue and notes on the page are left out.
  const cols = hits.filter(h => h.kind === "player" || h.kind === "bye").map(h => h.x)
  const kept = hits.filter(h => h.kind === "player" || h.kind === "bye" || cols.some(x => Math.abs(x - h.x) < 24))

  // Two halves facing each other: names hug both edges of the page, with nothing like "vs" joining them.
  const hasVs = segs.some(s => /\b(vs|v|versus)\b/i.test(s.text))
  const left = kept.filter(h => h.x < h.pageWidth * 0.35), right = kept.filter(h => h.x > h.pageWidth * 0.6)
  const twoSided = opts.twoSided ?? (!hasVs && left.length >= 2 && right.length >= 2 && left.length + right.length === kept.length)
  const half = (h: Hit) => (twoSided && h.x > h.pageWidth / 2 ? 1 : 0)
  kept.sort((a, b) => a.page - b.page || half(a) - half(b) || (Math.abs(a.y - b.y) > 2 ? b.y - a.y : 0) || a.x - b.x || a.seq - b.seq)

  const size = kept.length <= 8 ? 8 : kept.length <= 16 ? 16 : 32
  const lines: Array<string | null> = Array(size).fill(null)
  const out: Pick<DrawImport, "unregistered" | "ambiguous" | "matchedAs" | "byes"> = { unregistered: [], ambiguous: [], matchedAs: [], byes: [] }
  const same = (a: string, b: string) => tokens(a).join(" ") === tokens(b).join(" ")
  kept.slice(0, size).forEach((h, i) => {
    const line = i + 1
    if (h.kind === "player") {
      lines[i] = h.id!
      const name = byId.get(h.id!)!.name
      if (!same(h.text, name)) out.matchedAs.push({ line, text: h.text, name })
    }
    else if (h.kind === "bye") out.byes.push(line)
    else if (h.kind === "ambiguous") out.ambiguous.push({ line, text: h.text, options: h.options! })
    else out.unregistered.push({ line, text: h.text })
  })
  const placed = new Set(lines.filter(Boolean))
  return { size, lines, ...out, missing: entrants.filter(e => !placed.has(e._id)), tooMany: kept.length > 32, twoSided }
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
