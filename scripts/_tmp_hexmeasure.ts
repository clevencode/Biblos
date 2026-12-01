import { hsvToHex, resolveVerseMarkColor } from "C:/Users/Clevy/Projects/BiblosApp/src/verseColors";
const R = 98, C = 110, SQ = Math.sqrt(3);
function hex2lab(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const r = lin(n >> 16), g = lin((n >> 8) & 255), b = lin(n & 255);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const de = (a: string, b: string) => { const [p, q] = [hex2lab(a), hex2lab(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const col = (x: number, y: number, theme: "light" | "dark") => {
  const dx = x - C, dy = y - C; const h = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360; const s = Math.min(1, Math.hypot(dx, dy) / R);
  return resolveVerseMarkColor(hsvToHex(h, s, 1), theme);
};
for (const theme of ["light", "dark"] as const) for (const div of [96, 48, 24, 16]) {
  const size = R / div; const ds: number[] = []; let same = 0;
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * (R - 3 * size);
    const x = C + Math.cos(a) * rr, y = C + Math.sin(a) * rr;
    const c1 = col(x, y, theme), c2 = col(x + SQ * size, y, theme);
    const d = de(c1, c2); ds.push(d); if (c1 === c2) same++;
  }
  ds.sort((a, b) => a - b);
  console.log(theme, `R/${div}`, "ΔE mediana", ds[200].toFixed(2), "p10", ds[40].toFixed(2), "hex iguais", same + "/400", "diâmetro a 1× (css, disco 280px):", (2 * size * 280 / 220).toFixed(1));
}
