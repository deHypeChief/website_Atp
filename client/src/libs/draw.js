// Builds the bracket from the draw lines and the results recorded in Draw & Results.
// Line 1 plays line 2, 3 plays 4 ...; a winner moves on to face the winner of the next pair.
// An empty line is a bye: the other player goes through without playing.

export const BYE = "BYE";

export function roundNames(size) {
  if (size === 8) return ["Quarter-finals", "Semi-finals", "Final"];
  if (size === 32) return ["Round 1", "Round of 16", "Quarter-finals", "Semi-finals", "Final"];
  return ["Round of 16", "Quarter-finals", "Semi-finals", "Final"];
}

export function buildBracket({ size, slots, matches = [] }) {
  const byId = new Map(slots.filter(Boolean).map((p) => [p.id, p]));
  const find = (a, b) => matches.find((m) => {
    const ids = m.players.map((p) => p.id);
    return ids.length === 2 && ids.includes(a) && ids.includes(b);
  });
  const rounds = [];
  // entrants of the current round: a player id, BYE, or null (not decided yet)
  let current = slots.map((p) => (p ? p.id : BYE));
  roundNames(size).forEach((name) => {
    const games = [];
    const next = [];
    for (let i = 0; i < current.length; i += 2) {
      const a = current[i];
      const b = current[i + 1];
      const side = (id) => (id === BYE ? { bye: true } : id ? { ...byId.get(id), id } : { tbd: true });
      const game = { a: side(a), b: side(b), status: "upcoming", winner: null };
      if (a && b && a !== BYE && b !== BYE) {
        const rec = find(a, b);
        if (rec) {
          game.status = rec.status === "completed" ? "completed" : "scheduled";
          game.walkover = Boolean(rec.walkover);   // a no-show: no score, the winner goes through
          game.scheduledAt = rec.scheduledAt;
          game.venue = rec.venue;
          const pa = rec.players.find((p) => p.id === a);
          const pb = rec.players.find((p) => p.id === b);
          game.a.score = pa?.score;
          game.b.score = pb?.score;
          game.a.sets = pa?.sets || null;   // games per set, e.g. [6, 4, 7]
          game.b.sets = pb?.sets || null;
          if (game.status === "completed") game.winner = pa?.winner ? a : pb?.winner ? b : null;
        }
      } else if (a && a !== BYE && b === BYE) game.winner = a;
      else if (b && b !== BYE && a === BYE) game.winner = b;
      else if (a === BYE && b === BYE) game.winner = BYE;
      games.push(game);
      next.push(game.winner);
    }
    rounds.push({ name, games });
    current = next;
  });
  const final = rounds[rounds.length - 1]?.games[0];
  const champion = final?.winner && final.winner !== BYE ? { ...byId.get(final.winner), id: final.winner } : null;
  let finalResult = null;
  if (champion && final.status === "completed") {
    const [won, lost] = final.a.id === champion.id ? [final.a, final.b] : [final.b, final.a];
    finalResult = {
      runnerUp: lost?.name ? { id: lost.id, name: lost.name } : null,
      walkover: Boolean(final.walkover),
      // "6-3 6-4", from the champion's side
      score: !final.walkover && won.sets?.length ? won.sets.map((g, i) => `${g}-${lost.sets?.[i] ?? 0}`).join(" ") : "",
    };
  }
  return { rounds, champion, finalResult };
}

// Share a link: the phone's share sheet when there is one (WhatsApp, Instagram, ...), otherwise WhatsApp.
export async function shareLink({ title, url }) {
  if (navigator.share) {
    try { await navigator.share({ title, url }); return "shared"; } catch { return "cancelled"; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(url)}`, "_blank", "noopener");
  return "whatsapp";
}

export const drawUrl = (tournamentId) => `${window.location.origin}/draw/${tournamentId}`;
