/**
 * Texto em estatuto: estilo e layout puros (sem canvas).
 * Usage: npm run test:share-status
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { contrastRatio, hexToHsv, VERSE_COLORS, verseMarkTone } from "../src/verseColors";
import {
  DEFAULT_FRAME,
  flipFrame,
  framedCrop,
  isFramed,
  panFrame,
  zoomFrame,
  type PhotoFrame,
} from "../src/photoFrame";
import {
  addScreen,
  createDeck,
  currentScreen,
  isScreenEmpty,
  patchScreen,
  removeScreen,
  restoreScreen,
  STATUS_SCREENS_MAX,
} from "../src/shareStatusScreens";
import {
  DEFAULT_STATUS_STYLE,
  layoutStatusText,
  nextOf,
  parseStatusStyle,
  STATUS_ALIGNS,
  STATUS_DEFAULT_BG,
  STATUS_FIT_MIN,
  STATUS_FONTS,
  STATUS_H,
  STATUS_INNER_W,
  STATUS_MAX_TEXT_H,
  STATUS_PAD_X_MAX,
  STATUS_PAD_X_MIN,
  STATUS_PHOTO_H,
  STATUS_W,
  statusTextArea,
  statusTextColor,
  statusTextFromVerses,
  wrapStatusText,
} from "../src/shareStatusLayout.ts";

/** Medidor falso: cada carácter = 0,5 × px. */
const measure = (text: string, px: number) => Array.from(text).length * px * 0.5;

const type = { measure, lineHeight: 1.3, measureTitle: measure, titleLineHeight: 1.15 };
const plain = (text: string, title = "") => ({ title, text });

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
  const short = layoutStatusText(plain("Dieu est amour."), type, 90);
  assert.equal(short.px, 90);
  assert.ok(short.fits);
  const text = "Car Dieu a tant aimé le monde qu’il a donné son Fils unique. ".repeat(6);
  const fit = layoutStatusText(plain(text), type, 120);
  assert.ok(fit.px < 120, "encolheu");
  assert.ok(fit.fits);
  assert.ok(fit.height <= STATUS_MAX_TEXT_H);
  const tooLong = layoutStatusText(plain("palavra ".repeat(800)), type, 80);
  assert.equal(tooLong.px, STATUS_FIT_MIN);
  assert.equal(tooLong.fits, false);
}

// Título: maior que o texto, conta na altura; sem título nada muda.
{
  const bare = layoutStatusText(plain("Dieu est amour."), type, 80);
  assert.deepEqual([bare.titleLines, bare.gap], [[], 0]);
  const both = layoutStatusText(plain("Dieu est amour.", " La grâce "), type, 80);
  assert.deepEqual(both.titleLines, ["La grâce"]);
  assert.ok(both.titlePx > both.px);
  assert.ok(Math.abs(both.height - (bare.height + both.titlePx * 1.15 + both.gap)) < 0.01);
  const only = layoutStatusText(plain("", "La grâce"), type, 80);
  assert.equal(only.gap, 0);
  assert.ok(Math.abs(only.height - only.titlePx * 1.15) < 0.01, "só título: centrado sozinho");
  const full = layoutStatusText(plain("mot ".repeat(170), "Titre ".repeat(12)), type, 120);
  assert.ok(full.fits && full.height <= STATUS_MAX_TEXT_H, "título conta no ajuste");
}

// Margens: largas com pouco texto, estreitam à medida que cresce (nunca o
// contrário), a letra só encolhe na margem mínima e palavras não se partem.
{
  const at = (n: number, size = 76) => layoutStatusText(plain("mot ".repeat(n).trim()), type, size);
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
  const l = layoutStatusText(plain(word), type, 120);
  assert.ok(l.padX < STATUS_PAD_X_MAX && l.lines.length === 1, "palavra comprida inteira");
}

// Foto (metade de cima): o texto fica todo abaixo dela e ajusta-se à metade.
{
  const area = statusTextArea(true);
  assert.ok(area.top > STATUS_PHOTO_H && area.top + area.height < STATUS_H);
  const short = layoutStatusText(plain("Dieu est amour."), type, 76, area.height);
  assert.ok(short.px === 76 && short.fits);
  const long = layoutStatusText(plain("mot ".repeat(170), "Titre"), type, 76, area.height);
  assert.ok(long.fits && long.height <= area.height && long.px < 76, "encolhe para a metade");
}
// Enquadramento: proporções da caixa e sempre dentro da foto, com qualquer zoom.
{
  const box = { width: STATUS_W, height: STATUS_PHOTO_H };
  for (const [width, height] of [[4000, 3000], [3000, 4000], [1080, 1920], [500, 5000]] as const) {
    const photo = { width, height };
    for (const zoom of [0.2, 1, 2.5, 99])
      for (const at of [0, 0.5, 1]) {
        const c = framedCrop(photo, box, { ...DEFAULT_FRAME, zoom, x: at, y: at });
        assert.ok(Math.abs(c.width / c.height - box.width / box.height) < 1e-9, "deformada");
        assert.ok(c.x >= -1e-6 && c.y >= -1e-6 && c.x + c.width <= width + 1e-6 && c.y + c.height <= height + 1e-6, "fora da foto");
      }

    // Zoom preso ao ponto tocado; a foto segue o dedo e pára na borda.
    for (const flip of [false, true]) {
      const from = { ...DEFAULT_FRAME, zoom: 2, flip };
      const at = (f: PhotoFrame, ax: number) => {
        const c = framedCrop(photo, box, f);
        return c.x + c.width * (flip ? 1 - ax : ax);
      };
      const near = zoomFrame(from, 3, photo, box, 0.3, 0.6);
      assert.ok(near.flip === flip && Math.abs(at(near, 0.3) - at(from, 0.3)) < 1e-6, "ponto fugiu");
      const right = panFrame(from, 50, 0, photo, box);
      assert.ok(Math.abs(at(right, 0.5 + 50 / box.width) - at(from, 0.5)) < 1e-6, "não segue o dedo");
      assert.equal(panFrame(from, 1e6, 0, photo, box).x, flip ? 1 : 0);
    }
  }
  // Espelhar mantém o que está à vista e não conta como enquadramento.
  const f = { ...DEFAULT_FRAME, zoom: 2, x: 0.1 };
  assert.deepEqual(framedCrop({ width: 400, height: 300 }, box, flipFrame(f)), framedCrop({ width: 400, height: 300 }, box, f));
  assert.ok(isFramed(f) && !isFramed(flipFrame(DEFAULT_FRAME)));
}

// Cor do texto: um tom do próprio fundo, como nos versículos marcados, legível
// (≥ 4,5:1) em qualquer fundo.
const hsvHex = (h: number, s: number, v: number) => {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return `#${[f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
};
for (let h = 0; h < 360; h += 15)
  for (const sat of [0, 0.3, 0.55, 0.65, 1])
    for (const v of [0.2, 0.5, 0.72, 0.9, 1]) {
      const bg = hsvHex(h, sat, v);
      const fg = statusTextColor(bg);
      assert.ok(contrastRatio(bg, fg) >= 4.5, `${bg}: contraste ${contrastRatio(bg, fg).toFixed(2)}`);
      const ink = hexToHsv(fg);
      const gap = Math.abs(ink.h - hexToHsv(bg).h);
      if (sat > 0 && ink.s > 0.1 && ink.v > 0.1) assert.ok(Math.min(gap, 360 - gap) < 6, `${bg} → ${fg}: outra matiz`);
    }
// Igual às marcas nas cores predefinidas; fundo escuro → texto claro.
for (const { hex } of VERSE_COLORS)
  for (const theme of ["light", "dark"] as const) {
    const tone = verseMarkTone(hex, theme);
    assert.equal(statusTextColor(tone.fill), tone.ink);
  }
assert.ok(hexToHsv(statusTextColor("#141413")).v === 1);
assert.ok(hexToHsv(statusTextColor(STATUS_DEFAULT_BG)).v === 1);

// Estilo guardado: válido passa, estranho volta ao padrão, tamanho antigo cai.
assert.deepEqual(parseStatusStyle(null), DEFAULT_STATUS_STYLE);
assert.deepEqual(parseStatusStyle({ color: "nope", font: "comic", align: "justify", size: "x" }), DEFAULT_STATUS_STYLE);
// Cores antigas por nome (1.ª versão, paleta fixa) → fundo por omissão.
assert.equal(parseStatusStyle({ color: "wine" }).color, STATUS_DEFAULT_BG);
assert.deepEqual(parseStatusStyle({ color: "#a1b2c3", font: "outfit", align: "left", size: 999 }), {
  color: "#A1B2C3",
  font: "outfit",
  align: "left",
});

// Toque cíclico (alinhamento); lista de fontes sem repetidas.
assert.equal(nextOf(STATUS_ALIGNS, "center"), "left");
assert.equal(nextOf(STATUS_ALIGNS, "right"), "center");
assert.equal(new Set(STATUS_FONTS.map((f) => f.id)).size, STATUS_FONTS.length);

// Fontes: retirada (guardada no aparelho) → Fraunces; cada uma tem a sua face
// e o ficheiro existe; a Fraunces não usa o eixo óptico (pernas finas).
for (const old of ["literata", "playfair", "sans", "lora", "dm-serif", "montserrat", "oswald", "caveat", "righteous", "yeseva", "syne"])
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

// Telas: nova a seguir à atual, com o mesmo aspeto e em branco; tirar passa à
// vizinha e nunca deixa a lista vazia; « Annuler » repõe no mesmo lugar.
{
  let deck = createDeck("Um", { ...DEFAULT_STATUS_STYLE, color: "#112233" });
  const first = deck.current;
  assert.equal(removeScreen(deck, first), deck);
  deck = patchScreen(deck, first, { headingOn: true, heading: "T", frame: { ...DEFAULT_FRAME, zoom: 2 } });
  deck = addScreen(deck);
  const second = currentScreen(deck);
  assert.notEqual(second.id, first);
  assert.deepEqual(
    [second.text, second.heading, second.photo, second.headingOn, second.style.color],
    ["", "", null, true, "#112233"],
  );
  assert.ok(isScreenEmpty(second) && !isScreenEmpty(deck.screens[0]!));
  deck = patchScreen(deck, second.id, { text: "Dois" });
  assert.deepEqual(deck.screens.map((s) => s.text), ["Um", "Dois"]);

  deck = addScreen({ ...deck, current: first });
  const middle = currentScreen(deck);
  assert.deepEqual(deck.screens.map((s) => s.id), [first, middle.id, second.id]);
  const less = removeScreen(deck, middle.id);
  assert.equal(less.current, second.id);
  assert.equal(removeScreen({ ...deck, current: second.id }, second.id).current, middle.id);
  assert.equal(removeScreen({ ...deck, current: first }, second.id).current, first);
  assert.deepEqual(restoreScreen(less, middle, 1), deck);

  // Título desligado não conta: a tela está vazia.
  assert.ok(isScreenEmpty({ ...second, headingOn: false, heading: "T" }));
  while (deck.screens.length < STATUS_SCREENS_MAX) deck = addScreen(deck);
  assert.equal(addScreen(deck), deck);
  assert.equal(new Set(deck.screens.map((s) => s.id)).size, STATUS_SCREENS_MAX);
  // O plugin Android aceita o mesmo número de imagens.
  const java = readFileSync(
    new URL("../android/app/src/main/java/app/biblos/mobile/ShareImagesPlugin.java", import.meta.url),
    "utf8",
  );
  assert.equal(Number(/MAX_IMAGES = (\d+)/.exec(java)![1]), STATUS_SCREENS_MAX);
}

console.log("TODOS OK");
