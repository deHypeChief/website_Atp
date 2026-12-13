// Tournament results pasted the way they're posted in the WhatsApp group:
//
//   [12:35, 12/12/2026] Iyke Upgrade: Round of 16 Scores
//   Rilwan Idris   6    4     7
//   Joseph         3    6     5
//
// A walkover is written the way the group posts it: W/O beside the player who didn't turn up,
// the other player's name on its own line (or left out). Here Michael goes through:
//
//   Michael
//   Saddam (W/O)
//
// The admin can swap it in the preview if someone wrote it the other way round.
//
// Each pair of lines is one match. Names are matched to the draw the way people write them
// ("Joseph", "Ash", "Chukwudera"), and the draw itself settles the rest: once one player of a
// pair is known, the other has to be their opponent in that round. The admin previews it all,
// then saves every result in one go.
import Elysia, { t } from "elysia";
import mongoose from "mongoose";
import { isAdmin_Authenticated } from "../../middleware/isAdminAuth";
import TournamentDraw from "./model";
import Tournament from "../tournament/model";
import User from "../user/model";
import { CustomMatch } from "../customMatch/model";
import { notifyParticipants } from "../customMatch/controllers/adminMatchCreate";
import { nameMatch, tokens } from "../../lib/nameMatch";

const BYE = "BYE";
const name = (u: any) => (u?.fullName || "").trim() || u?.username || "ATP player";

/** The rounds of a draw, in order; the first matches the name the draw's first-round matches are filed under. */
export function roundsFor(size: number) {
    if (size === 8) return ["Quarter-final", "Semi-final", "Final"];
    if (size === 32) return ["Round 1", "Round of 16", "Quarter-final", "Semi-final", "Final"];
    return ["Round of 16", "Quarter-final", "Semi-final", "Final"];
}

type Played = { _id: any, status: string, round: string, walkover?: boolean, participants: Array<{ userId: string, winner?: boolean, score?: number, sets?: number[] }> };

/** Who meets whom in each round, from the draw lines and the results recorded so far. */
function bracket(size: number, slots: Array<string | null>, played: Played[]) {
    const find = (a: string, b: string) => played.find(m => m.participants.length === 2 && m.participants.some(p => p.userId === a) && m.participants.some(p => p.userId === b));
    const rounds: Array<{ name: string, games: Array<{ no: number, a: string | null, b: string | null, record: Played | null }> }> = [];
    let current: Array<string | null> = slots.map(s => s || BYE);
    for (const roundName of roundsFor(size)) {
        const games = [], next: Array<string | null> = [];
        for (let i = 0; i < current.length; i += 2) {
            const a = current[i], b = current[i + 1];
            let winner: string | null = null, record: Played | null = null;
            if (a && b && a !== BYE && b !== BYE) {
                record = find(a, b) || null;
                if (record?.status === "completed") winner = record.participants.find(p => p.winner)?.userId || null;
            } else if (a && a !== BYE && b === BYE) winner = a;
            else if (b && b !== BYE && a === BYE) winner = b;
            else if (a === BYE && b === BYE) winner = BYE;
            games.push({ no: i / 2 + 1, a: a === BYE ? null : a, b: b === BYE ? null : b, record });
            next.push(winner);
        }
        rounds.push({ name: roundName, games });
        current = next;
    }
    return rounds;
}

type Line = { written: string, sets: number[], wo?: boolean };

// "W/O", "(W/O)", "W.O", "WO", "walkover", "walk-over"
const WO = /\(?\b(?:w\s*[\/.]\s*o\.?|wo|walk\s*-?\s*over)(?=$|[\s)])\)?/i;
const NAME_ONLY = /^[\p{L}][\p{L}.'’\-]*(?:\s+[\p{L}][\p{L}.'’\-]*){0,3}$/u;

/** Reads the pasted text: player lines ("Name 6 4 7"), walkovers ("Saddam (W/O)"), an optional round heading, and WhatsApp's "[time] sender:" prefixes. */
export function parseResults(text: string) {
    type Entry = Line & { kind: "score" | "wo" | "name" };
    const entries: Entry[] = [];
    let roundHint = "";
    for (let raw of text.split(/\r?\n/)) {
        raw = raw
            .replace(/^\s*\[[^\]]{4,40}\]\s*[^:\n]{1,60}:\s*/, "")                                   // [12:35, 12/12/2026] Iyke Upgrade:
            .replace(/^\s*\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?:\s?[ap]m)?\s+-\s+[^:\n]{1,60}:\s*/i, "")   // 12/12/2026, 12:35 - Iyke Upgrade:
            .trim();
        if (!raw) continue;
        const words = raw.split(/\s+/);
        const k = words.findIndex(w => /^\d{1,2}(\(\d{1,2}\))?[,;]?$/.test(w));
        // "Round of 16 Scores" is a heading, not a player who scored 16.
        const heading = /\b(round|scores?|results?|quarter|semi|final|finals|draw)\b/i.test(k > 0 ? words.slice(0, k).join(" ") : raw);
        if (k > 0 && !heading) {
            const sets: number[] = [];
            for (let j = k; j < words.length && /^\d{1,2}(\(\d{1,2}\))?[,;]?$/.test(words[j]); j++) sets.push(parseInt(words[j], 10));
            entries.push({ kind: "score", written: words.slice(0, k).join(" ").replace(/[:\-–]+$/, "").trim(), sets });
            continue;
        }
        if (!heading && WO.test(raw)) {
            const written = raw.replace(WO, " ").replace(/[:\-–()]+/g, " ").replace(/\s+/g, " ").trim();
            if (written) { entries.push({ kind: "wo", written, sets: [], wo: true }); continue; }
        }
        // A name on its own line only counts when it's the other half of a walkover (checked below).
        if (!heading && k < 0 && NAME_ONLY.test(raw)) { entries.push({ kind: "name", written: raw.replace(/[:\-–]+$/, "").trim(), sets: [] }); continue; }
        const h = raw.toLowerCase();
        if (/round of 32|round 1\b/.test(h)) roundHint = "Round 1";
        else if (/round of 16|last 16/.test(h)) roundHint = "Round of 16";
        else if (/quarter/.test(h)) roundHint = "Quarter-final";
        else if (/semi/.test(h)) roundHint = "Semi-final";
        else if (/\bfinal\b/.test(h)) roundHint = "Final";
    }
    // Pair the lines. A walkover pairs with the lone name just before or after it; without one, the
    // draw supplies the opponent. Any other lone name (chat, a caption) is ignored.
    const players: Line[] = [];
    const line = (e: Entry): Line => (e.wo ? { written: e.written, sets: [], wo: true } : { written: e.written, sets: e.sets });
    for (let i = 0; i < entries.length; i++) {
        const e = entries[i], next = entries[i + 1], even = players.length % 2 === 0;
        if (e.kind === "score") players.push(line(e));
        else if (e.kind === "name") {
            if (even && next?.kind === "wo") { players.push(line(e), line(next)); i++; }
        } else if (even && next?.kind === "name") { players.push(line(e), line(next)); i++; }
        else if (even) players.push(line(e), { written: "", sets: [] });
        else players.push(line(e));
    }
    const pairs: Array<[Line, Line]> = [];
    for (let i = 0; i + 1 < players.length; i += 2) pairs.push([players[i], players[i + 1]]);
    return { pairs, leftover: players.length % 2 ? players[players.length - 1] : null, roundHint };
}

/** Sets won by each side, or why the result can't stand. */
export function winnerOf(a: number[], b: number[]): { won: [number, number], first: boolean } | { error: string } {
    if (!a.length || a.length !== b.length) return { error: "The two players have a different number of set scores" };
    let wa = 0, wb = 0;
    for (let i = 0; i < a.length; i++) {
        if (a[i] === b[i]) return { error: `Set ${i + 1} is level (${a[i]}-${b[i]})` };
        if (a[i] > b[i]) wa++; else wb++;
    }
    if (wa === wb) return { error: "Each player won the same number of sets" };
    return { won: [wa, wb], first: wa > wb };
}

const matchScore = (words: string[], person: { _id: string, name: string, username?: string }) => {
    const w = tokens(words.join(" "));
    const m = nameMatch(w.filter(x => x.length > 1), w.filter(x => x.length === 1), person);
    return m ? m.score : 0;
};

async function loadDraw(tournamentId: string) {
    if (!mongoose.isValidObjectId(tournamentId)) return { error: "Invalid tournament" };
    const draw: any = await TournamentDraw.findOne({ tournament: tournamentId }).lean();
    if (!draw) return { error: "This tournament has no draw yet. Set up the draw first." };
    const tour: any = await Tournament.findById(tournamentId).select("name").lean();
    const slots = (draw.slots || []).map((s: any) => (s ? String(s) : null));
    const played = await CustomMatch.find({ tournament: tournamentId }).select("status round walkover participants").lean() as unknown as Played[];
    const rounds = bracket(draw.size, slots, played.map(m => ({ ...m, participants: m.participants.map(p => ({ ...p, userId: String(p.userId) })) })));
    const ids = [...new Set(rounds.flatMap(r => r.games.flatMap(g => [g.a, g.b])).filter(Boolean) as string[])];
    const users = await User.find({ _id: { $in: ids } }).select("fullName username").lean();
    const people = new Map(users.map((u: any) => [String(u._id), { _id: String(u._id), name: name(u), username: u.username || "" }]));
    return { draw, tour, rounds, people };
}

const setsText = (p?: { sets?: number[], score?: number, winner?: boolean }, walkover?: boolean) => walkover ? (p?.winner ? "W/O" : "–") : (p?.sets?.length ? p.sets.join(" ") : p?.score !== undefined && p?.score !== null ? String(p.score) : "");

const drawResults = new Elysia({ prefix: "/draws/admin" })
    .use(isAdmin_Authenticated)
    // Reads pasted results and shows how they'll be saved. Nothing is saved here.
    .post("/:tournamentId/results/preview", async ({ params, body, set }) => {
        const loaded = await loadDraw(params.tournamentId);
        if ("error" in loaded) { set.status = 400; return { message: loaded.error }; }
        const { rounds, people } = loaded;
        const { pairs, leftover, roundHint } = parseResults(body.text);
        if (!pairs.length) { set.status = 400; return { message: "No scores found. Paste lines like “Rilwan Idris 6 4 7” with the opponent's line under it." }; }

        // The round: chosen by the admin, else the heading in the paste, else the first round still being played.
        const names = rounds.map(r => r.name);
        const firstOpen = rounds.find(r => r.games.some(g => g.a && g.b && g.record?.status !== "completed"))?.name || names[0];
        const round = body.round && names.includes(body.round) ? body.round : names.includes(roundHint) ? roundHint : firstOpen;
        const games = rounds.find(r => r.name === round)!.games.filter(g => g.a && g.b);

        const taken = new Set<number>();
        const items = pairs.map(([x, y]) => {
            const written = [x.written, y.written];
            // Score every match of the round for this pair, in both orders.
            const options = games.filter(g => !taken.has(g.no)).map(g => {
                const A = people.get(g.a!)!, B = people.get(g.b!)!;
                const straight = [matchScore(x.written.split(" "), A), matchScore(y.written.split(" "), B)];
                const swapped = [matchScore(x.written.split(" "), B), matchScore(y.written.split(" "), A)];
                const s1 = straight[0] + straight[1], s2 = swapped[0] + swapped[1];
                return s1 >= s2 ? { g, order: [g.a!, g.b!], hits: straight, total: s1 } : { g, order: [g.b!, g.a!], hits: swapped, total: s2 };
            }).filter(o => o.total > 0).sort((p, q) => q.total - p.total);
            const best = options[0];
            const base = { written, sets: [x.sets, y.sets] };
            if (!best) return { ...base, error: `Neither “${x.written}” nor “${y.written}” matches a player in the ${round} draw.` };
            if (options[1] && options[1].total >= best.total - 0.01) return { ...base, error: `“${x.written}” v “${y.written}” could be more than one ${round} match. Check the names.` };
            taken.add(best.g.no);
            const wo = x.wo && y.wo ? "both" : x.wo ? 0 : y.wo ? 1 : null;
            const result = wo === "both" ? { error: "Both lines say W/O. Put W/O only beside the player who didn't turn up" } : wo !== null ? { won: [0, 0] as [number, number], first: wo === 1 } : winnerOf(x.sets, y.sets);
            const players = best.order.map((id, i) => ({
                id, name: people.get(id)!.name,
                // "name": recognised from what was written; "opponent": taken from the draw, as the other player's opponent.
                how: best.hits[i] > 0 ? "name" : "opponent",
            }));
            const rec = best.g.record;
            return {
                ...base, match: best.g.no, players,
                winner: "error" in result ? null : best.order[result.first ? 0 : 1],
                walkover: wo !== null && wo !== "both",
                already: rec?.status === "completed" ? best.order.map(id => setsText(rec.participants.find(p => p.userId === id), rec.walkover)).join(" / ") : null,
                error: "error" in result ? result.error : null,
            };
        });
        return {
            round, rounds: names,
            items,
            leftover: leftover ? `“${leftover.written} ${leftover.sets.join(" ")}” has no opponent line under it.` : null,
        };
    }, { body: t.Object({ text: t.String({ maxLength: 20000 }), round: t.Optional(t.String()) }) })

    // Saves the results the admin checked in the preview: one completed match per pair, with every set.
    .post("/:tournamentId/results", async ({ params, body, set }) => {
        const loaded = await loadDraw(params.tournamentId);
        if ("error" in loaded) { set.status = 400; return { message: loaded.error }; }
        const { rounds, tour } = loaded;
        const round = rounds.find(r => r.name === body.round);
        if (!round) { set.status = 400; return { message: "Choose the round these results belong to." }; }

        // Check everything first, so a bad line saves nothing.
        const plan = [];
        for (const [i, r] of body.results.entries()) {
            const [a, b] = r.players;
            const game = round.games.find(g => g.a && g.b && ((g.a === a && g.b === b) || (g.a === b && g.b === a)));
            if (!game) { set.status = 400; return { message: `Result ${i + 1} isn't a ${round.name} match in the draw. Preview again.` }; }
            if (r.walkover !== undefined && r.walkover !== a && r.walkover !== b) { set.status = 400; return { message: `Result ${i + 1}: the walkover winner isn't in that match.` }; }
            const result = r.walkover !== undefined ? { won: [0, 0] as [number, number], first: r.walkover === a } : winnerOf(r.sets[0], r.sets[1]);
            if ("error" in result) { set.status = 400; return { message: `Result ${i + 1}: ${result.error}` }; }
            plan.push({ game, a, b, sets: r.sets, result, walkover: r.walkover !== undefined });
        }

        let created = 0, updated = 0;
        for (const { game, a, b, sets, result, walkover } of plan) {
            // A walkover has no score at all: just who went through.
            const participants = walkover
                ? [{ userId: a, winner: result.first }, { userId: b, winner: !result.first }]
                : [
                    { userId: a, sets: sets[0], score: result.won[0], winner: result.first },
                    { userId: b, sets: sets[1], score: result.won[1], winner: !result.first },
                ];
            const existing = game.record ? await CustomMatch.findById(game.record._id) : null;
            const wasDone = existing?.status === "completed";
            if (existing) { existing.set({ status: "completed", participants, walkover: walkover || undefined, round: existing.round || round.name }); await existing.save(); updated++; }
            else { await CustomMatch.create({ status: "completed", matchType: "1v1", participants, walkover: walkover || undefined, tournament: params.tournamentId, round: round.name }); created++; }
            if (!wasDone) {
                await notifyParticipants([a, b], {
                    title: "Your tournament match result is in",
                    message: opponents => walkover
                        ? `Your ${round.name} match at ${tour?.name || "the tournament"} was recorded as a walkover.${opponents}`
                        : `Your ${round.name} match at ${tour?.name || "the tournament"} has been scored.${opponents}`,
                });
            }
        }
        const n = plan.length;
        return { message: `${n} ${round.name} result${n === 1 ? "" : "s"} saved. The draw and the leaderboard are updated.`, created, updated };
    }, {
        body: t.Object({
            round: t.String(),
            results: t.Array(t.Object({
                players: t.Tuple([t.String(), t.String()]),
                sets: t.Tuple([t.Array(t.Number({ minimum: 0, maximum: 99 }), { maxItems: 5 }), t.Array(t.Number({ minimum: 0, maximum: 99 }), { maxItems: 5 })]),
                // The id of the player who goes through on a walkover; the sets are ignored then.
                walkover: t.Optional(t.String()),
            }), { minItems: 1, maxItems: 64 }),
        }),
    });

export default drawResults;

/** The final's result, once it's recorded: champion and finalist. null until then. */
export async function finalOf(tournamentId: string) {
    const loaded = await loadDraw(tournamentId);
    if ("error" in loaded) return null;
    const final = loaded.rounds[loaded.rounds.length - 1]?.games[0];
    if (!final?.record || final.record.status !== "completed") return null;
    const won = final.record.participants.find(p => p.winner)?.userId;
    const lost = [final.a, final.b].find(id => id && id !== won);
    if (!won || !lost) return null;
    const person = (id: string) => ({ id, name: loaded.people.get(id)?.name || "ATP player" });
    return { champion: person(won), finalist: person(lost) };
}
