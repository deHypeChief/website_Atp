/** "2026-08-30" → "30 August 2026" for album headings and cards. */
export const albumDate = date => date ? new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";

/** 312 → "5:12" for video lengths. */
export const mmss = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.round((s || 0) % 60)).padStart(2, "0")}`;
