#!/usr/bin/env python3
"""
Builds src/libs/styles/portal-theme.css: the player dashboard and coach portal in the club's
dark navy, without touching their own stylesheets.

It reads each stylesheet the portals load, finds every colour the light design set by hand
(white cards, mist panels, navy text, light borders) and writes the same rule again under
`html.portal` with the club's colour for that job instead. Run it again after changing a
portal stylesheet:

    python3 client/scripts/portal-theme.py

Layout and the hand-tuned pieces live in portal.css, which loads after this file.
"""
import colorsys
import re
from pathlib import Path

import tinycss2

SRC = Path(__file__).resolve().parent.parent / "src"
SHEETS = [
    "libs/styles/dashboard-v2.css", "libs/styles/dashboard-hero-image.css", "libs/styles/notifications.css",
    "libs/styles/coach-portal.css", "libs/styles/friendly-matches.css", "libs/styles/tournament-live-draw.css",
    "libs/styles/checkout-v5.css", "libs/styles/billing-options-v4.css", "libs/styles/training-flow-v5.css",
    "libs/styles/membership.css", "libs/styles/pages-v3.css", "libs/styles/live-score-ticker.css", "libs/styles/draw.css",
    "components/perks/perks.css", "components/progress/progress.css", "components/store-promo/style.css",
    "components/community/clubhouse.css", "components/leaderboard/leaderboard.css",
]
OUT = SRC / "libs/styles/portal-theme.css"
PREFIX = "html.portal"

NAMED = {"white": "#ffffff", "#fff": "#ffffff", "black": "#000000"}
TOKENS = {
    "--atp-navy": "#06182e", "--atp-blue": "#0a4e78", "--atp-lime": "#9be229", "--atp-chalk": "#f7f8f4",
    "--atp-mist": "#e8f0f3", "--atp-line": "#bfd0d8", "--atp-muted": "#587080", "--color-blue": "#113858",
    "--color-main": "#92cd0c",
}
COLOR_RE = re.compile(r"#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|var\(--(?:atp-[a-z]+|color-[a-z]+)\)|\bwhite\b")


def parse(c):
    """A colour as (r, g, b, a) in 0..1, or None."""
    c = c.strip()
    if c.startswith("var("):
        c = TOKENS.get(c[4:-1])
        if not c:
            return None
    c = NAMED.get(c.lower(), c)
    if c.startswith("#"):
        h = c[1:]
        if len(h) in (3, 4):
            h = "".join(ch * 2 for ch in h)
        r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1
        return r, g, b, a
    m = re.match(r"rgba?\(([^)]*)\)", c)
    if m:
        parts = [p.strip() for p in re.split(r"[,\s/]+", m.group(1)) if p.strip()]
        r, g, b = (float(p) / 255 for p in parts[:3])
        a = float(parts[3]) if len(parts) > 3 else 1
        return r, g, b, a
    return None


def lum(r, g, b):
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def is_lime(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    return 0.18 < h < 0.30 and s > 0.5 and v > 0.6


def mapped(token, role):
    """The club colour for a light-design colour in a given job."""
    raw = token
    c = parse(token)
    if c is None:
        return raw
    r, g, b, a = c
    L = lum(r, g, b)
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    if is_lime(r, g, b) and a > .5:
        return raw  # the club green reads on navy as it is
    if a < .5:
        # Tints and washes. Navy washes become dark washes; white washes stay.
        if L < .3:
            return f"rgba(0, 0, 0, {min(.6, a * 3):.2f})" if role == "shadow" else f"rgba(255, 255, 255, {min(.12, a + .02):.2f})"
        return raw
    if role == "text":
        if L > .85:
            return raw
        if 0.5 < h < 0.7 and s > .4 and L > .2:
            return "var(--sky)"
        if L < .3:
            return "var(--text)"
        if s > .45 and (h < .08 or h > .9):
            return "var(--warn)"
        if 0.15 < h < 0.4 and s > .4:
            return "var(--acc)"
        return "var(--muted)"
    if role == "bg":
        if L > .9:
            if s > .08 and (h < .1 or h > .9):
                return "rgba(255, 138, 117, .12)"
            if s > .08 and 0.15 < h < 0.4:
                return "rgba(155, 226, 41, .12)"
            return "var(--surface)"
        if L > .7:
            if 0.15 < h < 0.4 and s > .1:
                return "rgba(155, 226, 41, .14)"
            return "var(--surface-2)"
        if L < .12:
            return "var(--raise)"
        return raw
    if role == "line":
        if L > .55:
            return "var(--line-2)"
        if L < .25:
            return "rgba(255, 255, 255, .35)"
        return raw
    if role == "shadow":
        if L < .3:
            return f"rgba(0, 0, 0, {min(.6, a * 3):.2f})"
        return raw
    return raw


def role_for(prop):
    if prop in ("color", "fill", "stroke", "caret-color", "-webkit-text-fill-color", "text-decoration-color", "accent-color"):
        return "text"
    if prop.startswith("background"):
        return "bg"
    if prop.startswith("border") or prop.startswith("outline") or prop == "column-rule":
        return "line"
    if prop in ("box-shadow", "text-shadow", "filter"):
        return "shadow"
    if prop.startswith("--"):
        if any(k in prop for k in ("border", "line", "rule")):
            return "line"
        if any(k in prop for k in ("text", "ink", "muted", "fg")):
            return "text"
        return "bg"
    return None


def rewrite(prop, value):
    role = role_for(prop)
    if role is None:
        return None
    out = COLOR_RE.sub(lambda m: mapped(m.group(0), role), value)
    return out if out != value else None


def prefixed(selectors):
    parts = []
    for sel in selectors.split(","):
        sel = sel.strip()
        if not sel or sel.startswith(":root") or sel.startswith("@"):
            continue
        if sel.startswith("html") or sel.startswith("body"):
            continue
        parts.append(f"{PREFIX} {sel}")
    return ", ".join(parts)


def rules(nodes, depth=0):
    out = []
    for node in nodes:
        if node.type == "qualified-rule":
            sel = tinycss2.serialize(node.prelude).strip()
            decls = tinycss2.parse_declaration_list(node.content, skip_whitespace=True, skip_comments=True)
            changed = []
            for d in decls:
                if d.type != "declaration":
                    continue
                value = tinycss2.serialize(d.value).strip()
                new = rewrite(d.lower_name, value)
                if new is not None:
                    changed.append(f"{d.name}: {new}{' !important' if d.important else ''};")
            target = prefixed(sel)
            if changed and target:
                out.append(f"{target} {{ {' '.join(changed)} }}")
        elif node.type == "at-rule" and node.lower_at_keyword in ("media", "supports", "container") and node.content:
            inner = rules(tinycss2.parse_rule_list(node.content, skip_whitespace=True, skip_comments=True), depth + 1)
            if inner:
                out.append(f"@{node.at_keyword} {tinycss2.serialize(node.prelude).strip()} {{\n" + "\n".join("  " + r for r in inner) + "\n}")
    return out


def main():
    body = ["/* Generated by client/scripts/portal-theme.py. Do not edit by hand: change the script or",
            "   the source stylesheet and run it again. Hand-tuned portal styles are in portal.css. */"]
    for sheet in SHEETS:
        text = (SRC / sheet).read_text()
        out = rules(tinycss2.parse_stylesheet(text, skip_whitespace=True, skip_comments=True))
        if out:
            body.append(f"\n/* {sheet} */")
            body.extend(out)
    OUT.write_text("\n".join(body) + "\n")
    print(f"wrote {OUT.relative_to(SRC.parent)} ({sum(1 for line in body if line.startswith(PREFIX))} rules)")


if __name__ == "__main__":
    main()
