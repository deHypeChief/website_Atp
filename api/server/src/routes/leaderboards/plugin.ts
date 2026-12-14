import Elysia from "elysia";
import rankings from "./components/rankings";

/**
 * Player rankings, worked out from recorded match results (/leader/rankings).
 * The old hand-made podium records (getLeaders/createLeaders) were retired: the website
 * no longer shows them, and tournament winners are recorded as Champions when a draw closes.
 * The Leader model stays so deleting a user still clears any old records.
 */
const leader = new Elysia({ prefix: "/leader" }).use(rankings);

export default leader;
