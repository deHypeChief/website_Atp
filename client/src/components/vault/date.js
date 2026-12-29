/** "2026-08-30" → "30 August 2026" for album headings and cards. */
export const albumDate = date => date ? new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
