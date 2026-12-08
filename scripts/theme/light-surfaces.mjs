// Finds every rule in the stylesheet that paints a LIGHT background.
//
// The app is dark: --ink (the text colour) is light on the page. Anything
// with a light background of its own (a white card, a gold button, a cream
// tile) needs dark text inside it, so those rules are listed in one block at
// the end of the stylesheet that sets --ink back to dark for them.
//
//   node scripts/theme/light-surfaces.mjs            prints what it found
//   node scripts/theme/light-surfaces.mjs --write    rewrites that block in src/app/globals.css
//
// Run it with --write after adding a new light panel.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(path.resolve(process.cwd(), "package.json"));
const postcss = require("postcss");

const FILE = process.env.CSS_FILE ?? path.resolve(process.cwd(), "src/app/globals.css");
const START = "/* ---------- Light surfaces (generated: node scripts/theme/light-surfaces.mjs --write) ---------- */";
const END = "/* ---------- end of light surfaces ---------- */";
const PAGE = [19, 5, 48]; // the night page behind a see-through surface

let css = fs.readFileSync(FILE, "utf8");
const a = css.indexOf(START), b = css.indexOf(END);
const source = a >= 0 && b > a ? css.slice(0, a) + css.slice(b + END.length) : css;
const root = postcss.parse(source);

// ---- colours -------------------------------------------------------------
const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1], transparent: [0, 0, 0, 0], gold: [255, 215, 0, 1], pink: [255, 192, 203, 1] };
const tokens = {};
root.walkRules(":root", (r) => r.walkDecls(/^--/, (d) => { if (!(d.prop in tokens)) tokens[d.prop] = d.value.trim(); }));
// The surfaces were designed around the old (dark) ink; it is not a surface colour here.
const hex = (h) => { h = h.slice(1); if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join(""); const n = parseInt(h.slice(0, 6), 16); return [n >> 16, (n >> 8) & 255, n & 255, h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1]; };
function colours(value, depth = 0) {
  const out = [];
  let v = value.replace(/var\((--[\w-]+)(?:,[^)]*)?\)/g, (m, name) => (depth < 4 && tokens[name] ? tokens[name] : "currentColor"));
  v = v.replace(/url\([^)]*\)/g, " ");
  // color-mix(in srgb, A p%, B): take the mix
  v = v.replace(/color-mix\(in srgb,\s*([^,]+?)\s+([\d.]+)%\s*,\s*([^)]+?)\)/g, (m, c1, p, c2) => {
    const x = colours(c1, depth + 1)[0], y = colours(c2, depth + 1)[0]; if (!x || !y) return " "; const t = +p / 100;
    return `rgba(${Math.round(x[0] * t + y[0] * (1 - t))},${Math.round(x[1] * t + y[1] * (1 - t))},${Math.round(x[2] * t + y[2] * (1 - t))},${(x[3] * t + y[3] * (1 - t)).toFixed(3)})`;
  });
  for (const m of v.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(([^)]+)\)|\b(white|black|transparent)\b/g)) {
    if (m[0][0] === "#") out.push(hex(m[0]));
    else if (m[1]) { const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); if (p.length >= 3 && p.every((n) => Number.isFinite(n))) out.push([p[0], p[1], p[2], p[3] ?? 1]); }
    else out.push(NAMED[m[2]]);
  }
  return out;
}
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
/** How light a background value is, 0..1, or null if it paints nothing solid. */
function lightness(value) {
  // Only the bottom layer(s) of a layered background decide it; glints on top do not.
  const solid = colours(value).filter((c) => c[3] >= 0.55);
  if (!solid.length) return null;
  const over = solid.map((c) => lum([0, 1, 2].map((i) => c[i] * c[3] + PAGE[i] * (1 - c[3]))));
  return over.reduce((s, x) => s + x, 0) / over.length;
}

// ---- walk ----------------------------------------------------------------
const found = new Map(); // selector -> lightness
root.walkRules((rule) => {
  // Not keyframes, and not what only applies on paper.
  for (let up = rule.parent; up; up = up.parent) {
    if (up.type === "atrule" && (/keyframes/.test(up.name) || (up.name === "media" && /print/.test(up.params)))) return;
  }
  let value = null;
  let whole = false; // set by "background" or "background-color", which replace what was there
  let paintsText = false; // a gradient used to fill the letters is not a surface
  rule.each((d) => {
    if (d.type !== "decl") return;
    if (/^background(-color|-image)?$/.test(d.prop)) { value = d.value; if (d.prop !== "background-image") whole = true; }
    if (/background-clip$/.test(d.prop) && d.value.trim() === "text") paintsText = true;
  });
  if (paintsText) return;
  if (!value || /^(inherit|unset|initial)$/.test(value.trim())) return;
  const l = lightness(value);
  for (const sel of rule.selectors) {
    const s = sel.trim();
    if (/::|:before|:after/.test(s) || /^(html|body|:root)(?![\w-])/.test(s)) continue; // pseudo-elements cannot go in :where(); the page itself is handled by hand
    // The last rule for a selector decides: a later section may have restyled a
    // panel that an earlier one made light.
    if (l !== null && l >= 0.5) found.set(s, l);
    else if (l !== null || whole) found.delete(s); // now dark, or see-through over the night page
  }
});

const list = [...found.keys()].sort();
if (!process.argv.includes("--write")) {
  console.log(list.length, "light surfaces");
  for (const s of list) console.log("  " + found.get(s).toFixed(2) + "  " + s);
} else {
  const lines = [];
  for (let i = 0; i < list.length; i += 4) lines.push("  " + list.slice(i, i + 4).join(", "));
  const block = `${START}
/* Every rule above that paints a light background, listed here so that text
   inside it is dark again (the page's own text colour, --ink, is light).
   :where() keeps this at zero weight: a rule that sets its own colour wins. */
:where(
${lines.join(",\n")}
) {
  --ink: var(--ink-dark); --ink-soft: var(--ink-dark-soft);
  --text-title: var(--purple-deep); --text-accent: var(--purple); --text-accent-2: var(--magenta);
  --headline-fill: linear-gradient(135deg, var(--purple-deep), var(--magenta));
  color: var(--ink-dark);
}
${END}`;
  fs.writeFileSync(FILE, source.replace(/\s+$/, "") + "\n\n" + block + "\n");
  console.log("wrote", list.length, "light surfaces to", FILE);
}
