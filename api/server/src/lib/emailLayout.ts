/**
 * The two looks every ATP email uses.
 *
 * - "atp": the main ATP look for accounts, coaching, tournaments, payments and the team.
 *   Clean and standard: white card, the ATP logo, navy type, one lime accent.
 * - "shop": ATP ROYALE, for shop orders and vendors. Black, white and gold, like the shop,
 *   centred, with the order in a framed panel.
 *
 * Every background is set twice, as a bgcolor attribute and as an inline style: Outlook and
 * some phone mail apps ignore one or the other, and the email would turn white.
 *
 * Built with tables and inline styles, because that's what Gmail, Outlook, Apple Mail and
 * phone mail apps all render the same way. The body each email passes in is ordinary HTML
 * (<p>, <a>, <strong>, lists); it is styled here, so callers never write styles themselves:
 * - a paragraph that is only a link becomes a button;
 * - a short code in a heading (a sign-in or ticket code) becomes a code box.
 */
import { esc } from "./escape";
import { shopOriginSetting } from "./env";

export type Theme = "atp" | "shop";

const siteOrigin = () => (process.env.ACTIVE_ORIGIN || "https://atpinternational.org").replace(/\/$/, "");
const shopOrigin = () => shopOriginSetting();

const FONT = "Montserrat, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const SHOP_FONT = "'DM Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "'SFMono-Regular', Menlo, Consolas, 'Courier New', monospace";

const LOOK = {
  atp: {
    page: "#eef1f4", card: "#ffffff", border: "#e1e6eb", title: "#113858", text: "#33475b", muted: "#6b7785",
    strong: "#113858", link: "#113858", accent: "#92CD0C", rule: "#e8ecf0", panel: "#f6f8fa",
    buttonBg: "#113858", buttonText: "#ffffff", buttonRadius: "8px",
    codeBg: "#f3f8e8", codeBorder: "#d6eaa6", codeText: "#113858", font: FONT,
  },
  shop: {
    page: "#050505", card: "#111111", border: "#262626", title: "#ffffff", text: "#c9c9c9", muted: "#8a8a8a",
    strong: "#ffffff", link: "#c9a253", accent: "#c9a253", rule: "#262626", panel: "#0a0a0a",
    buttonBg: "#ffffff", buttonText: "#0a0a0a", buttonRadius: "999px",
    codeBg: "#0a0a0a", codeBorder: "#c9a253", codeText: "#f1d991", font: SHOP_FONT,
  },
} as const;

/**
 * A button that works in every mail app, including Outlook. Centred in shop emails. "outline"
 * is the quieter second action (gold outline), so the main one stays the obvious one.
 */
export function emailButton(label: string, href: string, theme: Theme = "atp", variant: "solid" | "outline" = "solid") {
  const l = LOOK[theme];
  const shop = theme === "shop";
  const outline = variant === "outline";
  const bg = outline ? l.card : l.buttonBg;
  const color = outline ? l.accent : l.buttonText;
  const border = outline ? `border:1px solid ${l.accent};` : "";
  const type = shop ? "text-transform:uppercase;letter-spacing:0.12em;font-size:13px;" : "font-size:15px;";
  return `<table role="presentation" ${shop ? 'align="center" ' : ""}cellpadding="0" cellspacing="0" border="0" style="margin:${shop ? "30px auto" : "28px 0 24px"}"><tr>`
    + `<td align="center" bgcolor="${bg}" style="border-radius:${l.buttonRadius};background-color:${bg};${border}">`
    + `<a target="_blank" href="${esc(href)}" style="display:inline-block;padding:${shop ? "17px 44px" : "14px 28px"};font-family:${l.font};${type}font-weight:700;line-height:1;color:${color};text-decoration:none;border-radius:${l.buttonRadius}">${label}</a>`
    + `</td></tr></table>`;
}

/** A framed box inside the email, for something that stands apart (an account offer). */
export function emailPanel(html: string, theme: Theme = "atp") {
  const l = LOOK[theme];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${l.panel}" style="margin:8px 0 24px;background-color:${l.panel};border:1px solid ${l.rule};border-top:2px solid ${l.accent};border-radius:12px">`
    + `<tr><td align="${theme === "shop" ? "center" : "left"}" style="padding:26px 24px 6px">${html}</td></tr></table>`;
}

/** A code the reader types somewhere: a sign-up or reset code, a tournament code. */
export function emailCode(code: string, theme: Theme = "atp") {
  const l = LOOK[theme];
  return `<table role="presentation" ${theme === "shop" ? 'align="center" ' : ""}cellpadding="0" cellspacing="0" border="0" style="margin:${theme === "shop" ? "24px auto" : "24px 0"}"><tr>`
    // Long codes (a tournament code) get tighter spacing so they stay on one line on a phone.
    + `<td bgcolor="${l.codeBg}" style="background-color:${l.codeBg};border:1px solid ${l.codeBorder};border-radius:12px;padding:16px ${code.length > 7 ? 20 : 26}px;font-family:${MONO};font-size:${code.length > 7 ? 24 : 30}px;font-weight:700;letter-spacing:${code.length > 7 ? 3 : 8}px;white-space:nowrap;color:${l.codeText}">${esc(code)}</td>`
    + `</tr></table>`;
}

/** A small, quieter line under the main message. */
export const emailNote = (text: string, theme: Theme = "atp") =>
  `<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:${LOOK[theme].muted}${theme === "shop" ? ";text-align:center" : ""}">${text}</p>`;

/** Styles the plain HTML an email passes in, for the chosen look. */
export function styleBody(html: string, theme: Theme) {
  const l = LOOK[theme];
  return html
    // Leftover spacing from older templates.
    .replace(/(<br\s*\/?>\s*){1,}(?=\s*<h[12])/gi, "")
    .replace(/(<\/h[12]>)\s*(<br\s*\/?>\s*)+/gi, "$1")
    // A short code in a heading becomes a code box.
    .replace(/<h[12][^>]*>\s*([A-Za-z0-9-]{4,14})\s*<\/h[12]>/g, (_m, code) => emailCode(code, theme))
    // A paragraph that is only a link becomes a button.
    .replace(/<p>\s*<a href="([^"]+)"[^>]*>([^<]{2,60})<\/a>\.?\s*<\/p>/g, (_m, href, label) => emailButton(label, href.replace(/&amp;/g, "&"), theme))
    .replace(/<p>/g, `<p style="margin:0 0 16px;font-family:${l.font};font-size:16px;line-height:1.65;color:${l.text}">`)
    .replace(/<a href=/g, `<a style="color:${l.link};text-decoration:underline;font-weight:600" href=`)
    .replace(/<(strong|b)>/g, `<$1 style="color:${l.strong};font-weight:700">`)
    .replace(/<(ul|ol)>/g, `<$1 style="margin:0 0 16px;padding-left:22px;font-family:${l.font};font-size:16px;line-height:1.65;color:${l.text};text-align:left">`)
    .replace(/<li>/g, `<li style="margin:0 0 6px">`)
    .replace(/<h([23])>/g, (_m, n) => `<h${n} style="margin:24px 0 10px;font-family:${l.font};font-size:${n === "2" ? 19 : 16}px;line-height:1.3;color:${l.title}">`);
}

type Layout = { title: string, content: string, preheader?: string };

/** The whole email around a body. */
export function renderEmail(theme: Theme, { title, content, preheader }: Layout) {
  const l = LOOK[theme];
  const year = new Date().getFullYear();
  const hidden = esc(preheader || title);
  const shop = theme === "shop";
  const home = shop ? shopOrigin() : siteOrigin();

  const header = shop
    ? `<tr><td align="center" style="padding:36px 32px 8px">
         <a href="${home}" target="_blank" style="text-decoration:none"><img src="${home}/email/royale-crest.png" width="48" height="60" alt="ATP ROYALE" style="display:block;border:0;outline:none;width:48px;height:60px"></a>
         <div style="margin-top:14px;font-family:${l.font};font-size:12px;font-weight:700;letter-spacing:0.32em;color:${l.accent}">ATP ROYALE</div>
       </td></tr>
       <tr><td align="center" style="padding:20px 32px 0">
         <h1 style="margin:0;font-family:${l.font};font-size:26px;line-height:1.15;font-weight:900;font-style:italic;text-transform:uppercase;letter-spacing:-0.01em;color:${l.title}">${esc(title)}</h1>
         <div style="width:40px;height:1px;background-color:${l.accent};margin:20px auto 0;line-height:1px;font-size:1px">&nbsp;</div>
       </td></tr>`
    : `<tr><td bgcolor="${l.accent}" style="height:4px;background-color:${l.accent};line-height:4px;font-size:4px;border-radius:12px 12px 0 0">&nbsp;</td></tr>
       <tr><td class="pad" style="padding:32px 40px 0">
         <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
           <td valign="middle"><a href="${home}" target="_blank"><img src="${home}/email/atp-logo.png" width="50" height="44" alt="ATP" style="display:block;border:0;outline:none;width:50px;height:44px"></a></td>
           <td valign="middle" style="padding-left:12px;font-family:${l.font};font-size:13px;font-weight:700;line-height:1.3;color:${l.title}">Amateur Tennis Pro</td>
         </tr></table>
       </td></tr>
       <tr><td class="pad" style="padding:28px 40px 0">
         <h1 style="margin:0;font-family:${l.font};font-size:24px;line-height:1.3;font-weight:700;color:${l.title}">${esc(title)}</h1>
       </td></tr>`;

  const footerLinks = shop
    ? [["Shop", home], ["Your orders", `${home}/orders`], ["Help", `${home}/help`]]
    : [["Website", home], ["Your account", `${home}/u`], ["Privacy", `${home}/privacy`]];
  const links = footerLinks.map(([label, href]) => `<a href="${href}" target="_blank" style="color:${l.muted};text-decoration:underline">${label}</a>`).join(`&nbsp;&nbsp;|&nbsp;&nbsp;`);
  const who = shop ? "ATP ROYALE is the club shop of Amateur Tennis Pro, Abuja, Nigeria." : "Amateur Tennis Pro, Abuja, Nigeria.";

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="${shop ? "dark" : "light"}">
<meta name="supported-color-schemes" content="${shop ? "dark" : "light"}">
<title>${esc(title)}</title>
<!--[if !mso]><!--><link href="https://fonts.googleapis.com/css2?family=${shop ? "DM+Sans:ital,wght@0,400;0,700;1,900" : "Montserrat:wght@400;600;700"}&display=swap" rel="stylesheet"><!--<![endif]-->
<style>
  body { margin:0; padding:0; width:100% !important; background-color:${l.page}; }
  a { color:${l.link}; }
  @media (max-width: 620px) {
    .card { border-radius:0 !important; }
    .pad { padding-left:24px !important; padding-right:24px !important; }
  }
</style>
</head>
<body bgcolor="${l.page}" style="margin:0;padding:0;background-color:${l.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${hidden}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${l.page}" style="background-color:${l.page}">
  <tr><td align="center" bgcolor="${l.page}" style="padding:32px 12px;background-color:${l.page}">
    <table role="presentation" class="card" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="${l.card}" style="width:100%;max-width:600px;background-color:${l.card};border:1px solid ${l.border};border-radius:${shop ? 14 : 12}px">
      ${header}
      <tr><td class="pad" ${shop ? 'align="center" ' : ""}bgcolor="${l.card}" style="padding:${shop ? "28px 44px 40px" : "20px 40px 40px"};background-color:${l.card};border-radius:0 0 ${shop ? 14 : 12}px ${shop ? 14 : 12}px;font-family:${l.font};font-size:16px;line-height:1.65;color:${l.text}${shop ? ";text-align:center" : ""}">
        ${styleBody(content, theme)}
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
      <tr><td class="pad" align="${shop ? "center" : "left"}" style="padding:24px 40px 8px;font-family:${l.font};font-size:12px;line-height:1.7;color:${l.muted}">
        <p style="margin:0 0 8px">${links}</p>
        <p style="margin:0 0 8px">Questions? Reply to this email and the ATP team will get back to you.</p>
        <p style="margin:0">${who} &copy; ${year}</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

export const atpLayout = (o: Layout) => renderEmail("atp", o);
export const shopLayout = (o: Layout) => renderEmail("shop", o);

const naira = (n: number) => `₦${Math.round(Number(n) || 0).toLocaleString("en-NG")}`;

/** The items and totals of a shop order, in a framed panel, for order emails. */
export function orderSummary(order: any) {
  const l = LOOK.shop;
  const items: any[] = Array.isArray(order?.items) ? order.items : [];
  if (!items.length) return "";
  const font = `font-family:${l.font}`;
  const cell = `${font};font-size:15px;line-height:1.45;padding:14px 0;border-bottom:1px solid ${l.rule}`;
  const rows = items.map(it => {
    const qty = Number(it.quantity) || 1;
    const options = [it.size, it.color].filter(Boolean).map(String).join(" · ");
    return `<tr>
      <td align="left" style="${cell};color:${l.strong};text-align:left">${esc(it.name || "Item")}<br><span style="color:${l.muted};font-size:13px">${options ? `${esc(options)} · ` : ""}Qty ${qty}</span></td>
      <td align="right" valign="top" style="${cell};color:${l.strong};white-space:nowrap;text-align:right">${naira((Number(it.price) || 0) * qty)}</td>
    </tr>`;
  }).join("");
  const line = (label: string, value: string, bold = false) =>
    `<tr><td align="left" style="${font};font-size:${bold ? 15 : 14}px;padding:${bold ? "14px 0 0" : "8px 0 0"};text-align:left;color:${bold ? l.strong : l.muted}${bold ? ";font-weight:700;letter-spacing:0.12em;text-transform:uppercase" : ""}">${label}</td>`
    + `<td align="right" style="${font};font-size:${bold ? 20 : 14}px;padding:${bold ? "14px 0 0" : "8px 0 0"};white-space:nowrap;text-align:right;color:${bold ? l.accent : l.text}${bold ? ";font-weight:700" : ""}">${value}</td></tr>`;
  const discount = Number(order.memberDiscount) > 0 ? Math.round((Number(order.subtotal) || 0) * Number(order.memberDiscount) / 100) : 0;
  const delivery = order.deliveryMethod === "collection" ? "Collect from ATP" : naira(order.deliveryFee || 0);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${l.panel}" style="margin:16px 0 4px;background-color:${l.panel};border:1px solid ${l.rule};border-radius:12px">
    <tr><td style="padding:22px 24px 20px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td align="left" style="${font};font-size:11px;font-weight:700;letter-spacing:0.24em;text-transform:uppercase;color:${l.accent};padding-bottom:6px;text-align:left">Your order</td>
          <td align="right" style="${font};font-size:13px;font-weight:700;color:${l.strong};padding-bottom:6px;text-align:right;white-space:nowrap">${esc(order.orderNumber || "")}</td></tr>
        ${rows}
        ${line("Items", naira(order.subtotal))}
        ${discount ? line(`Member discount (${Number(order.memberDiscount)}%)`, `−${naira(discount)}`) : ""}
        ${line("Delivery", delivery)}
        <tr><td colspan="2" style="padding-top:14px;border-bottom:1px solid ${l.rule};line-height:1px;font-size:1px">&nbsp;</td></tr>
        ${line("Total", naira(order.total), true)}
      </table>
    </td></tr>
  </table>`;
}
