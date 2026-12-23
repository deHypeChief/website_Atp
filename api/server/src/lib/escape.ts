/** Escapes text for HTML. Every value a person typed (a name, a message) goes through this before it goes into an email. */
export const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
