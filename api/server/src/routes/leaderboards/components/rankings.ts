import Elysia from "elysia";
import Match from "../../match/model";
import { CustomMatch } from "../../customMatch/model";
import User from "../../user/model";
import { premiumIds } from "../../../lib/memberPerks";

/**
 * Player standings: points for how far players go.
 *
 *   - Each tournament match won earns points for its round (ROUND_WIN_POINTS). Winning the
 *     final adds the champion bonus. Losing earns nothing, so a player's tournament points are
 *     the rounds they won their way through.
 *   - Each friendly won earns FRIENDLY_WIN_POINTS.
 *   - Every completed match is a game played, and a win or a loss.
 *   - Ties: most wins, then the best game difference (games won minus games lost, across every
 *     set), then most games won, then fewest losses.
 *
 * Tournaments run before matches were recorded one by one only have medals. For those, a medal
 * is worth what its run would have earned (LEGACY_MEDAL_POINTS) and each entry counts as one game.
 * Medals awarded for a tournament whose matches are recorded add no points: the matches already
 * carry them. They still show in the medal count.
 */
export const ROUND_WIN_POINTS: Record<string, number> = { "Round 1": 5, "Round of 16": 10, "Quarter-final": 20, "Semi-final": 35, "Final": 50 };
export const OTHER_ROUND_WIN_POINTS = 10;    // a tournament match filed without a round
export const CHAMPION_BONUS = 25;
export const FRIENDLY_WIN_POINTS = 5;
const LEGACY_MEDAL_POINTS: Record<string, number> = { gold: 140, silver: 65, bronze: 30 };

type Row = {
  userId: string;
  points: number;
  tournamentPoints: number;
  friendlyPoints: number;
  wins: number;
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  medals: { gold: number; silver: number; bronze: number };
  /** When the player arrived at their current total — the final tie-breaker. */
  reachedAt: Date | null;
};

const blankRow = (userId: string): Row => ({
  userId,
  points: 0,
  tournamentPoints: 0,
  friendlyPoints: 0,
  wins: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  gamesLost: 0,
  medals: { gold: 0, silver: 0, bronze: 0 },
  reachedAt: null,
});

// Only events that actually added points move this marker: a player who scores nothing in a
// later match still "reached" their total at the earlier one.
const recordScoringEvent = (row: Row, at: Date | null | undefined) => {
  if (!at) return;
  if (!row.reachedAt || at > row.reachedAt) row.reachedAt = at;
};

const rankings = new Elysia()
  .get("/rankings", async ({ set }) => {
    try {
      const rows = new Map<string, Row>();
      const rowFor = (userId: string) => {
        const existing = rows.get(userId);
        if (existing) return existing;
        const created = blankRow(userId);
        rows.set(userId, created);
        return created;
      };

      // Recorded matches: friendlies and tournament matches alike. Only finished ones count.
      const played = await CustomMatch.find({ status: "completed" }).select("participants tournament round walkover updatedAt createdAt").lean();
      const toursWithMatches = new Set(played.filter(match => match.tournament).map(match => String(match.tournament)));
      for (const match of played) {
        const at = (match.updatedAt || match.createdAt) as Date | undefined;
        const isTournament = Boolean(match.tournament);
        const winPoints = isTournament
          ? (ROUND_WIN_POINTS[match.round || ""] ?? OTHER_ROUND_WIN_POINTS) + (match.round === "Final" ? CHAMPION_BONUS : 0)
          : FRIENDLY_WIN_POINTS;
        for (const participant of match.participants || []) {
          if (!participant.userId) continue;
          const row = rowFor(String(participant.userId));
          // A walkover: the player who goes through still earns the round's points, but no match
          // was played, so it isn't a win, a loss or any games for either of them.
          if (match.walkover) {
            if (!participant.winner) continue;
            row.points += winPoints;
            if (isTournament) row.tournamentPoints += winPoints;
            else row.friendlyPoints += winPoints;
            recordScoringEvent(row, at);
            continue;
          }
          row.gamesPlayed += 1;
          const games = (sets?: number[]) => (sets || []).reduce((sum: number, g: number) => sum + (Number(g) || 0), 0);
          const opponent = (match.participants || []).find(other => other.userId && String(other.userId) !== String(participant.userId) && Boolean(other.winner) !== Boolean(participant.winner));
          row.gamesWon += games(participant.sets);
          row.gamesLost += games(opponent?.sets);
          if (!participant.winner) continue;
          row.wins += 1;
          row.points += winPoints;
          if (isTournament) row.tournamentPoints += winPoints;
          else row.friendlyPoints += winPoints;
          recordScoringEvent(row, at);
        }
      }

      // Tournament entries. Registering alone counts for nothing: an entry only matters once
      // the tournament's medals have been awarded. Medals add their points on top of the
      // matches above. For a tournament with no recorded matches, the entry itself is the
      // one game (a medal is the win), as it was before matches were recorded one by one.
      const tournamentEntries = await Match.find().select("user medal won tournament _id").lean();
      const decided = new Set(
        tournamentEntries
          .filter(entry => entry.won || LEGACY_MEDAL_POINTS[entry.medal as string])
          .map(entry => String(entry.tournament)),
      );
      for (const entry of tournamentEntries) {
        if (!entry.user || !decided.has(String(entry.tournament))) continue;
        const row = rowFor(entry.user.toString());
        const legacy = !toursWithMatches.has(String(entry.tournament));
        const medal = entry.medal as "gold" | "silver" | "bronze" | undefined;
        if (legacy) row.gamesPlayed += 1;
        if (!medal || !LEGACY_MEDAL_POINTS[medal]) continue;
        row.medals[medal] += 1;
        if (!legacy) continue;            // recorded matches already earned this run's points
        row.wins += 1;
        row.points += LEGACY_MEDAL_POINTS[medal];
        row.tournamentPoints += LEGACY_MEDAL_POINTS[medal];
        // Match has no timestamps, but the ObjectId carries the moment it was created.
        recordScoringEvent(row, entry._id.getTimestamp());
      }

      const players = await User.find({ _id: { $in: [...rows.keys()] } })
        .select("fullName username picture level")
        .lean();
      // Premium badge on the board.
      const premium = await premiumIds(players.map(player => player._id));
      const playerById = new Map(players.map(player => [player._id.toString(), { ...player, isPremium: premium.has(player._id.toString()) }]));

      const standings = [...rows.values()]
        // A row can outlive its user (deleted account); those are dropped rather than shown blank.
        // Nobody is ranked before they have actually played.
        .filter(row => playerById.has(row.userId) && (row.gamesPlayed > 0 || row.points > 0))
        .map(row => {
          const losses = Math.max(0, row.gamesPlayed - row.wins);
          return {
            ...row,
            losses,
            gameDifference: row.gamesWon - row.gamesLost,
            // Rounded to one decimal so the column stays readable; ordering uses this value.
            averagePoints: row.gamesPlayed ? Math.round((row.points / row.gamesPlayed) * 10) / 10 : 0,
            player: playerById.get(row.userId),
          };
        })
        // Points first, then the columns shown on the board, then whoever got there first.
        .sort((a, b) =>
          b.points - a.points ||
          b.wins - a.wins ||
          b.gameDifference - a.gameDifference ||
          b.gamesWon - a.gamesWon ||
          a.losses - b.losses ||
          b.gamesPlayed - a.gamesPlayed ||
          (a.reachedAt?.getTime() ?? Infinity) - (b.reachedAt?.getTime() ?? Infinity) ||
          String(a.player?.fullName || a.player?.username || "").localeCompare(String(b.player?.fullName || b.player?.username || "")),
        )
        .map((row, index) => ({
          ...row,
          rank: index + 1,
          // Only a player who has actually scored can stand on the podium.
          medal: row.points > 0 && index < 3 ? (["gold", "silver", "bronze"][index] as string) : null,
        }));

      return { message: "Rankings found", rankings: standings, pointsFor: { roundWins: ROUND_WIN_POINTS, championBonus: CHAMPION_BONUS, friendlyWin: FRIENDLY_WIN_POINTS } };
    } catch (err) {
      console.error("Error building rankings", err);
      set.status = 500;
      return { message: "Error while building the leaderboard" };
    }
  });

export default rankings;
