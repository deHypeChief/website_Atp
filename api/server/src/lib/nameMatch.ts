// Matching a name as people write it ("Mike G.", "Dami", "Chukwudera") to a player's account name.
// Same rules as the admin's draw PDF import (api/admin/src/lib/drawImport.ts); keep the two in step.

export type Named = { _id: string, name: string, username?: string }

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
export function nameMatch(words: string[], initials: string[], entrant: Named): { primary: number, score: number } | null {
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

