/**
 * Texto em estatuto: estilo e layout puros (sem canvas).
 * Usage: npm run test:share-status
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  contrastRatio,
  DEFAULT_STATUS_STYLE,
  layoutStatusText,
  nextOf,
  parseStatusStyle,
  STATUS_ALIGNS,
  STATUS_ANCHORS,
  STATUS_CARD_PAD,
  STATUS_CARD_RADIUS_MAX,
  STATUS_CARD_SIZE_MAX,
  STATUS_CARD_SIZE_MIN,
  STATUS_CATEGORY_MAX,
  STATUS_DEFAULT_BG,
  STATUS_FIT_MIN,
  STATUS_FONTS,
  STATUS_H,
  STATUS_INNER_W,
  STATUS_MARKERS,
  STATUS_MAX_TEXT_H,
  STATUS_PAD_X_MAX,
  STATUS_PAD_X_MIN,
  STATUS_SIZE_MAX,
  STATUS_SIZE_MIN,
  STATUS_W,
  statusCard,
  statusMarks,
  statusTextColor,
  type StatusMarker,
  statusTextFromVerses,
  wrapStatusText,
} from "../src/shareStatusLayout.ts";

/** Medidor falso: cada carácter = 0,5 × px. */
const measure = (text: string, px: number) => Array.from(text).length * px * 0.5;

const type = { measure, lineHeight: 1.3, measureTitle: measure, titleLineHeight: 1.15 };
const plain = (text: string, marker: StatusMarker = "none", title = "") => ({ anchor: "none" as const, category: "", title, text, marker });

const st = (size: number, card = {}) => ({ ...DEFAULT_STATUS_STYLE, size, ...card });

// Quebra: respeita mudanças de linha e linhas vazias; nunca passa da largura.
{
  const lines = wrapStatusText("a b\n\nc", measure, 100, STATUS_INNER_W);
  assert.deepEqual(lines, ["a b", "", "c"]);
  const long = "mot ".repeat(60).trim();
  const wrapped = wrapStatusText(long, measure, 80, STATUS_INNER_W);
  assert.ok(wrapped.length > 1);
  for (const l of wrapped) assert.ok(measure(l, 80) <= STATUS_INNER_W, `linha larga: ${l}`);
  assert.equal(wrapped.join(" "), long, "nenhuma palavra perdida");
  // Palavra maior que a caixa parte-se por letras.
  const huge = "x".repeat(80);
  const parts = wrapStatusText(huge, measure, 80, STATUS_INNER_W);
  assert.equal(parts.join(""), huge);
  for (const l of parts) assert.ok(measure(l, 80) <= STATUS_INNER_W);
}

// Ajuste: texto curto fica no tamanho escolhido; longo encolhe até caber.
{
  const short = layoutStatusText(plain("Dieu est amour."), type, st(90));
  assert.equal(short.px, 90);
  assert.ok(short.fits);
  const text = "Car Dieu a tant aimé le monde qu’il a donné son Fils unique. ".repeat(6);
  const fit = layoutStatusText(plain(text), type, st(120));
  assert.ok(fit.px < 120, "encolheu");
  assert.ok(fit.fits);
  assert.ok(fit.height <= STATUS_MAX_TEXT_H);
  const tooLong = layoutStatusText(plain("palavra ".repeat(800)), type, st(80));
  assert.equal(tooLong.px, STATUS_FIT_MIN);
  assert.equal(tooLong.fits, false);
}

// Título: maior que o texto, conta na altura; sem título nada muda.
{
  const bare = layoutStatusText(plain("Dieu est amour."), type, st(80));
  assert.deepEqual([bare.titleLines, bare.gap, bare.gutter], [[], 0, 0]);
  const both = layoutStatusText(plain("Dieu est amour.", "none", " La grâce "), type, st(80));
  assert.deepEqual(both.titleLines, ["La grâce"]);
  assert.ok(both.titlePx > both.px);
  assert.ok(Math.abs(both.height - (bare.height + both.titlePx * 1.15 + both.gap)) < 0.01);
  const only = layoutStatusText(plain("", "bullet", "La grâce"), type, st(80));
  assert.equal(only.gap, 0);
  assert.ok(Math.abs(only.height - only.titlePx * 1.15) < 0.01, "só título: centrado sozinho");
  const full = layoutStatusText(plain("mot ".repeat(170), "check", "Titre ".repeat(12)), type, st(120));
  assert.ok(full.fits && full.height <= STATUS_MAX_TEXT_H, "título e marcadores contam no ajuste");
}

// Âncora no topo: conta na altura e cabe na caixa; selo vazio não se desenha.
{
  const bare = layoutStatusText(plain("Dieu est amour."), type, st(80));
  assert.equal(bare.anchor, null);
  for (const anchor of STATUS_ANCHORS.filter((a) => a !== "none")) {
    const l = layoutStatusText({ ...plain("Dieu est amour."), anchor, category: "M".repeat(STATUS_CATEGORY_MAX) }, type, st(80));
    assert.ok(l.anchor && l.anchor.width <= l.innerW, `${anchor}: largo demais`);
    assert.ok(Math.abs(l.height - bare.height - l.anchor!.height - l.anchorGap) < 0.01, anchor);
    const full = layoutStatusText({ ...plain("mot ".repeat(170), "bullet", "Titre"), anchor, category: "Foi" }, type, st(120));
    assert.ok(full.fits && full.height <= STATUS_MAX_TEXT_H, `${anchor}: conta no ajuste`);
  }
  assert.deepEqual(layoutStatusText({ ...plain("Dieu est amour."), anchor: "badge", category: "  " }, type, st(80)), bare);
}

// Marcadores: um por parágrafo com texto, antes da 1.ª linha, dentro da caixa.
{
  const text = "Un\n\n" + "mot ".repeat(30).trim() + "\nTrois";
  for (const marker of STATUS_MARKERS)
    for (const align of STATUS_ALIGNS) {
      const l = layoutStatusText(plain(text, marker), type, st(80));
      const marks = statusMarks(l, marker, align, type);
      assert.equal(marks.length, marker === "none" ? 0 : marker === "quote" ? 1 : 3, `${marker} ${align}`);
      for (const line of l.lines) assert.ok(measure(line.text, l.px) <= l.innerW - l.gutter + 0.01);
      for (const m of marks) {
        const xs = m.kind === "stroke" ? m.points.map((p) => p[0]) : [m.x];
        assert.ok(xs.every((x) => x >= 0 && x <= l.innerW), `${marker} ${align}: fora da caixa`);
      }
    }
  const numbers = statusMarks(layoutStatusText(plain(text, "number"), type, st(80)), "number", "left", type);
  assert.deepEqual(numbers.map((m) => (m.kind === "number" ? m.text : "")), ["1.", "2.", "3."]);
  assert.deepEqual(statusMarks(layoutStatusText(plain("  \n", "quote"), type, st(80)), "quote", "left", type), []);
}

// Margens: largas com pouco texto, estreitam à medida que cresce (nunca o
// contrário), a letra só encolhe na margem mínima e palavras não se partem.
{
  const at = (n: number, size = 76) => layoutStatusText(plain("mot ".repeat(n).trim()), type, st(size));
  assert.equal(at(3).padX, STATUS_PAD_X_MAX);
  let last = Infinity;
  const seen = new Set<number>();
  for (let n = 1; n <= 170; n++) {
    const l = at(n);
    assert.ok(l.padX <= last && l.padX >= STATUS_PAD_X_MIN, `${n} palavras: margem voltou a alargar`);
    assert.ok(l.px === 76 || l.padX === STATUS_PAD_X_MIN, `${n} palavras: encolheu cedo demais`);
    last = l.padX;
    seen.add(l.padX);
  }
  assert.ok(seen.size > 3, "adapta-se por passos");
  const word = "x".repeat(14); // 14 × 60 = 840: não cabe em 760, cabe em 920
  const l = layoutStatusText(plain(word), type, st(120));
  assert.ok(l.padX < STATUS_PAD_X_MAX && l.lines.length === 1, "palavra comprida inteira");
}

// Cartão: dentro da imagem, com o texto sempre dentro dele; aumenta com o
// controlo; cantos nunca passam de metade do lado.
assert.equal(statusCard(st(76), 300), null);
for (const text of ["Dieu", "mot ".repeat(40), "mot ".repeat(170), "miséricordieux"])
  for (const marker of STATUS_MARKERS) {
    let area = 0;
    for (let cardSize = STATUS_CARD_SIZE_MIN; cardSize <= STATUS_CARD_SIZE_MAX; cardSize++) {
      const style = st(110, { card: true, cardSize, cardRadius: STATUS_CARD_RADIUS_MAX });
      const l = layoutStatusText(
        { ...plain(text, marker, "Titre"), anchor: "badge", category: "M".repeat(STATUS_CATEGORY_MAX) },
        type,
        style,
      );
      const c = statusCard(style, l.height)!;
      assert.ok(c.x > 0 && c.y > 0 && c.x + c.width < STATUS_W && c.y + c.height < STATUS_H, `${cardSize}: fora da imagem`);
      assert.ok(l.fits && c.height >= l.height + STATUS_CARD_PAD * 2 - 0.01, `${cardSize}: texto fora do cartão`);
      assert.ok(l.padX >= c.x + STATUS_CARD_PAD - 0.01 && l.anchor!.width <= l.innerW + 0.01);
      assert.ok(c.radius <= Math.min(c.width, c.height) / 2);
      if (text === "Dieu") {
        assert.ok(c.width * c.height > area, `${cardSize}: não aumentou`);
        area = c.width * c.height;
      }
      if (text === "miséricordieux") assert.equal(l.lines.length, 1, "palavra inteira no cartão");
    }
  }

// Cor do texto: branco ou tinta, o de maior contraste, para qualquer fundo da
// roda (matiz × saturação × claridade). O pior caso possível (fundo de
// claridade média) é ≈ 4,3:1 — acima do 3:1 do WCAG para texto grande, que é
// sempre o caso aqui (≥ 28 px a 1080).
const hsvHex = (h: number, s: number, v: number) => {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return `#${[f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
};
for (let h = 0; h < 360; h += 15)
  for (const sat of [0, 0.3, 0.65, 1])
    for (const v of [0.2, 0.5, 0.72, 0.9, 1]) {
      const bg = hsvHex(h, sat, v);
      const fg = statusTextColor(bg);
      const other = fg === "#FFFFFF" ? "#141413" : "#FFFFFF";
      assert.ok(contrastRatio(bg, fg) >= contrastRatio(bg, other), `${bg}: escolheu o pior`);
      assert.ok(contrastRatio(bg, fg) >= 4.2, `${bg}: contraste ${contrastRatio(bg, fg).toFixed(2)}`);
    }
assert.equal(statusTextColor("#F8F5EE"), "#141413");
assert.equal(statusTextColor("#141413"), "#FFFFFF");

// Estilo guardado: válido passa, estranho volta ao padrão, tamanho limitado.
assert.deepEqual(parseStatusStyle(null), DEFAULT_STATUS_STYLE);
assert.deepEqual(parseStatusStyle({ color: "nope", font: "comic", align: "justify", size: "x" }), DEFAULT_STATUS_STYLE);
// Cores antigas por nome (1.ª versão, paleta fixa) → fundo por omissão.
assert.equal(parseStatusStyle({ color: "wine" }).color, STATUS_DEFAULT_BG);
assert.deepEqual(parseStatusStyle({ color: "#a1b2c3", font: "oswald", align: "left", size: 999 }), {
  color: "#A1B2C3",
  font: "oswald",
  align: "left",
  size: STATUS_SIZE_MAX,
  card: false,
  cardRadius: DEFAULT_STATUS_STYLE.cardRadius,
  cardSize: DEFAULT_STATUS_STYLE.cardSize,
});
assert.deepEqual(
  (({ card, cardRadius, cardSize }) => [card, cardRadius, cardSize])(parseStatusStyle({ card: true, cardRadius: 9999, cardSize: 1 })),
  [true, STATUS_CARD_RADIUS_MAX, STATUS_CARD_SIZE_MIN],
);
assert.equal(parseStatusStyle({ size: 1 }).size, STATUS_SIZE_MIN);

// Toque cíclico (alinhamento); lista de fontes sem repetidas.
assert.equal(nextOf(STATUS_ALIGNS, "center"), "left");
assert.equal(nextOf(STATUS_ALIGNS, "right"), "center");
assert.equal(new Set(STATUS_FONTS.map((f) => f.id)).size, STATUS_FONTS.length);

// Fontes: retirada (guardada no aparelho) → Fraunces; cada uma tem a sua face
// e o ficheiro existe; a Fraunces não usa o eixo óptico (pernas finas).
for (const old of ["literata", "playfair", "azurio", "sans", "display"])
  assert.equal(parseStatusStyle({ font: old }).font, "fraunces");
{
  const css = readFileSync(new URL("../src/typography/statusFonts.css", import.meta.url), "utf8");
  for (const f of STATUS_FONTS) {
    const face = css.split("@font-face").find((b) => b.includes(`font-family: ${f.family.split(",")[0]};`));
    assert.ok(face, `${f.id}: sem @font-face`);
    const file = /url\("([^"]+)"\)/.exec(face)![1]!;
    assert.ok(existsSync(new URL(`../node_modules/${file}`, import.meta.url)), file);
    const range = /font-weight: (\d+)(?: (\d+))?;/.exec(face)!;
    for (const w of [f.weight, f.titleWeight])
      assert.ok(w >= Number(range[1]) && w <= Number(range[2] ?? range[1]), `${f.id}: peso ${w} inventado`);
    if (f.id === "fraunces") assert.ok(!file.includes("opsz") && !file.includes("full"));
  }
}

// Texto inicial: versículos corridos + referência; vazio sem versículos.
assert.equal(
  statusTextFromVerses([{ text: " Car Dieu  a tant aimé\n le monde " }, { text: "afin que" }], "Jean 3.16-17"),
  "Car Dieu a tant aimé le monde afin que\n\nJean 3.16-17",
);
assert.equal(statusTextFromVerses([], ""), "");

console.log("TODOS OK");
