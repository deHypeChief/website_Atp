// Tournament matches stay off public strips until the tournament day (Lagos time), so the draw
// isn't given away before players reveal it.
const LAGOS_OFFSET_MS = 60 * 60 * 1000; // Africa/Lagos is UTC+1 all year

/** Midnight at the start of tomorrow in Lagos, as a UTC instant. */
export function startOfTomorrowLagos(now = new Date()) {
    const lagos = new Date(now.getTime() + LAGOS_OFFSET_MS);
    return new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate() + 1) - LAGOS_OFFSET_MS);
}

/** True once it's the tournament's day (or later) in Lagos. */
export const tournamentDayReached = (date: Date | string | null | undefined, now = new Date()) =>
    !date || new Date(date).getTime() < startOfTomorrowLagos(now).getTime();
