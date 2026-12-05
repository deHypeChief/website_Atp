import { isSignedIn } from "./membership-plans";

const DAY = 86400000;

/** Tournaments are saved with `date`; older code read `startDate`, so accept either. */
export const tourDate = (item) => {
  const d = new Date(item?.date || item?.startDate || "");
  return Number.isNaN(d.getTime()) ? null : d;
};

export const tourName = (item) => (item?.name || item?.tournamentName || "ATP tournament").trim();

export const tourCategory = (item) => item?.category || item?.tournamentType || "ATP tournament";

/** "40000", "40,000" or "₦40000" → "₦40,000"; anything else is shown as typed. */
export const tourFee = (price) => {
  const n = Number(String(price ?? "").replace(/[^0-9.]/g, ""));
  return n > 0 ? `₦${n.toLocaleString()}` : String(price || "").trim();
};

/** Registration opens this tournament's payment directly; visitors sign in first and come back to it. */
export const tournamentRegisterPath = (item) => {
  const target = `/u/tournaments?pay=${item._id}`;
  return isSignedIn() ? target : `/login?redirect=${encodeURIComponent(target)}`;
};

/** Upcoming tournaments, soonest first. A tournament stays listed through its own day. */
export const upcomingTournaments = (list = []) => {
  const cutoff = Date.now() - DAY;
  return list
    .filter((item) => {
      const d = tourDate(item);
      return !d || d.getTime() >= cutoff;
    })
    .sort((a, b) => (tourDate(a)?.getTime() ?? Infinity) - (tourDate(b)?.getTime() ?? Infinity));
};
