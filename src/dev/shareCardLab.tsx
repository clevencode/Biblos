/**
 * Laboratório (só dev) — imagem de partilha do versículo.
 * Abrir: http://localhost:5173/share-card-lab.html
 *
 * Proposta: o cartão é o próprio leitor em miniatura —
 *  - cabeçalho = ChapterHeader só com o título (« Jean 3.16 » /
 *    « Jean 3.16-18 ») na fonte de leitura, sem legenda;
 *  - corpo = versículos na fonte de leitura escolhida, com o estilo com que
 *    foram selecionados (sublinhado) ou marcados (tinta da cor);
 *  - fundo = tema atual (claro / escuro);
 *  - alinhamento e exibição = os escolhidos no leitor (à esquerda / justificado;
 *    um versículo por linha / parágrafo corrido).
 * Muitos versículos: o texto encolhe até um mínimo legível; abaixo disso o
 * cartão corta com esbatido e indica quantos versículos ficaram de fora.
 */
import { StrictMode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "../typography/fonts";
import "../index.css";
import "./shareCardLab.css";
import { ChapterHeader } from "../components/ChapterHeader";
import {
  BIBLE_FONT_OPTIONS,
  bibleFontOption,
  ensureBibleFontLoaded,
  type BibleFontId,
} from "../typography/bibleFonts";
import { VERSE_COLORS, adaptVerseColorForTheme } from "../verseColors";
import {
  DEFAULT_BIBLE_DISPLAY_MODE,
  DEFAULT_BIBLE_TEXT_ALIGN,
  type BibleDisplayMode,
  type BibleTextAlign,
} from "../typography/bibleLayout";

type Theme = "light" | "dark";
type VerseStyle = "selected" | "marked";
type Format = "portrait" | "square" | "story";

type Passage = {
  id: string;
  book: string;
  chapter: number;
  version: string;
  lang: string;
  verses: readonly [number, string][];
};

const PASSAGES: readonly Passage[] = [
  {
    id: "jn3",
    book: "Jean",
    chapter: 3,
    version: "Segond 21",
    lang: "fr",
    verses: [
      [16, "En effet, Dieu a tant aimé le monde qu'il a donné son Fils unique afin que quiconque croit en lui ne périsse pas mais ait la vie éternelle."],
      [17, "Dieu, en effet, n'a pas envoyé son Fils dans le monde pour juger le monde, mais pour que le monde soit sauvé par lui."],
      [18, "Celui qui croit en lui n'est pas jugé, mais celui qui ne croit pas est déjà jugé parce qu'il n'a pas cru au nom du Fils unique de Dieu."],
      [19, "Et voici quel est ce jugement: la lumière est venue dans le monde et les hommes ont préféré les ténèbres à la lumière parce que leur manière d’agir était mauvaise."],
      [20, "En effet, toute personne qui fait le mal déteste la lumière, et elle ne vient pas à la lumière pour éviter que ses actes soient dévoilés."],
      [21, "Mais celui qui agit conformément à la vérité vient à la lumière afin qu'il soit évident que ce qu’il a fait, il l’a fait en Dieu.»"],
    ],
  },
  {
    id: "ps23",
    book: "Psaumes",
    chapter: 23,
    version: "Segond 21",
    lang: "fr",
    verses: [
      [1, "Psaume de David. L’Eternel est mon berger: je ne manquerai de rien."],
      [2, "Il me fait prendre du repos dans des pâturages bien verts, il me dirige près d’une eau paisible."],
      [3, "Il me redonne des forces, il me conduit dans les sentiers de la justice à cause de son nom."],
      [4, "Même quand je marche dans la sombre vallée de la mort, je ne redoute aucun mal car tu es avec moi. Ta conduite et ton appui: voilà ce qui me réconforte."],
      [5, "Tu dresses une table devant moi, en face de mes adversaires; tu verses de l’huile sur ma tête et tu fais déborder ma coupe."],
      [6, "Oui, le bonheur et la grâce m’accompagneront tous les jours de ma vie et je reviendrai dans la maison de l’Eternel jusqu’à la fin de mes jours."],
    ],
  },
  {
    id: "1co13",
    book: "1 Corinthiens",
    chapter: 13,
    version: "Segond 21",
    lang: "fr",
    verses: [
      [1, "Si je parle les langues des hommes, et même celles des anges, mais que je n'ai pas l'amour, je suis un cuivre qui résonne ou une cymbale qui retentit."],
      [2, "Si j'ai le don de prophétie, la compréhension de tous les mystères et toute la connaissance, si j'ai même toute la foi jusqu'à transporter des montagnes, mais que je n'ai pas l'amour, je ne suis rien."],
      [3, "Et si je distribue tous mes biens aux pauvres, si même je livre mon corps aux flammes, mais que je n'ai pas l'amour, cela ne me sert à rien."],
      [4, "L'amour est patient, il est plein de bonté; l'amour n'est pas envieux; l'amour ne se vante pas, il ne s'enfle pas d'orgueil,"],
      [5, "il ne fait rien de malhonnête, il ne cherche pas son intérêt, il ne s'irrite pas, il ne soupçonne pas le mal,"],
      [6, "il ne se réjouit pas de l'injustice, mais il se réjouit de la vérité;"],
      [7, "il pardonne tout, il croit tout, il espère tout, il supporte tout."],
      [8, "L'amour ne meurt jamais. Les prophéties disparaîtront, les langues cesseront, la connaissance disparaîtra."],
      [9, "En effet, nous connaissons partiellement et nous prophétisons partiellement,"],
      [10, "mais quand ce qui est parfait sera venu, ce qui est partiel disparaîtra."],
      [11, "Lorsque j'étais enfant, je parlais comme un enfant, je pensais comme un enfant, je raisonnais comme un enfant; lorsque je suis devenu un homme, j'ai mis fin à ce qui était de l'enfant."],
      [12, "Aujourd'hui nous voyons au moyen d'un miroir, de manière peu claire, mais alors nous verrons face à face; aujourd'hui je connais partiellement, mais alors je connaîtrai complètement, tout comme j'ai été connu."],
      [13, "Maintenant donc ces trois choses restent: la foi, l'espérance, l'amour; mais la plus grande des trois, c'est l'amour."],
    ],
  },
  {
    id: "jan3",
    book: "Jan",
    chapter: 3,
    version: "1998 Haïtienne",
    lang: "ht",
    verses: [
      [16, "Bondye sitèlman renmen lèzòm, li bay sèl pitit li a pou yo. Konsa, moun ki mete konfyans yo nan li, yo p'ap peri. Okontrè, y'a gen lavi ki p'ap janm fini an."],
    ],
  },
  {
    id: "eno1",
    book: "Hénoch",
    chapter: 1,
    version: "Apocryphes",
    lang: "fr",
    verses: [
      [9, "Et voici, il vient, avec des myriades de saints pour exercer sur eux le jugement, et il anéantira les impies, et il châtiera tout ce qui est chair, pour tout ce qu'ont fait et commis contre lui les pécheurs et les impies."],
    ],
  },
];

/** Largura do cartão no ecrã (CSS px); a exportação seria ×(1080/CARD_W). */
const CARD_W = 360;

const FORMATS: Record<Format, { label: string; w: number; h: number }> = {
  square: { label: "1:1", w: 1080, h: 1080 },
  portrait: { label: "4:5 · post", w: 1080, h: 1350 },
  story: { label: "9:16 · story", w: 1080, h: 1920 },
};

/**
 * Formato automático: o mais pequeno em que a seleção cabe ao tamanho base;
 * o story (9:16) é o máximo — só lá a letra encolhe e, no limite, corta.
 */
const FORMAT_ORDER: readonly Format[] = ["square", "portrait", "story"];
/** Tamanho do texto no cartão (≈ 63 px a 1080), igual em todos os formatos. */
const BASE_FONT_PX = 21;
const cardHeightFor = (f: Format) => Math.round((CARD_W * FORMATS[f].h) / FORMATS[f].w);

/**
 * Fonte da marca « BIBLOS » no rodapé: grotescas Black gratuitas próximas da
 * Helvetica / Akzidenz-Grotesk Black (referência « DISSIP »). Carregadas só no
 * laboratório (Google Fonts); a escolhida entra depois na app via Fontsource.
 */
const BRAND_FONTS = [
  // Largas (eixo wdth): mais perto do « DISSIP » (Helvetica / Akzidenz Black alargada).
  { id: "archivoX", label: "Archivo Expanded 900", css: '"Archivo", sans-serif', weight: 900, stretch: "125%" },
  // Estilo PP Monument Extended Black (Pangram Pangram, licença App paga): alternativas OFL.
  { id: "unbounded", label: "Unbounded 900 · type Monument", css: '"Unbounded", sans-serif', weight: 900 },
  { id: "krona", label: "Krona One · type Monument", css: '"Krona One", sans-serif', weight: 400 },
  { id: "flex", label: "Roboto Flex largo 1000", css: '"Roboto Flex", sans-serif', weight: 1000, stretch: "151%" },
  { id: "archivo", label: "Archivo Black", css: '"Archivo Black", sans-serif', weight: 400 },
  { id: "inter", label: "Inter Tight 900", css: '"Inter Tight", sans-serif', weight: 900 },
  { id: "schibsted", label: "Schibsted 900", css: '"Schibsted Grotesk", sans-serif', weight: 900 },
  { id: "hanken", label: "Hanken 900", css: '"Hanken Grotesk", sans-serif', weight: 900 },
  { id: "ui", label: "Outfit (actuel)", css: "var(--font-ui)", weight: 650 },
] as const satisfies readonly { id: string; label: string; css: string; weight: number; stretch?: string }[];

/**
 * Serifadas gratuitas do género do Azurio (Narrow Type, pago): contemporâneas,
 * contraste moderado, x-height grande. Só para comparar no laboratório.
 */
const AZURIO_LIKE = [
  { id: "newsreader", label: "Newsreader", css: '"Newsreader", Georgia, serif', lineHeight: 1.65 },
  { id: "sourceSerif", label: "Source Serif 4", css: '"Source Serif 4", Georgia, serif', lineHeight: 1.65 },
] as const;
type ReadingFontId = BibleFontId | (typeof AZURIO_LIKE)[number]["id"];
type BrandFontId = (typeof BRAND_FONTS)[number]["id"];


/** Abaixo disto o texto deixa de ser confortável num telemóvel (≈ 40 px a 1080). */
const MIN_FONT_PX = 13;

/** « Jean 3.16 », « Jean 3.16-18 », « Jean 3.16, 18 » (seleção com saltos). */
function selectionTitle(p: Passage, numbers: readonly number[]): string {
  const parts: string[] = [];
  let i = 0;
  while (i < numbers.length) {
    let j = i;
    while (j + 1 < numbers.length && numbers[j + 1] === numbers[j]! + 1) j++;
    parts.push(i === j ? `${numbers[i]}` : `${numbers[i]}-${numbers[j]}`);
    i = j + 1;
  }
  return `${p.book} ${p.chapter}.${parts.join(", ")}`;
}

function Lab() {
  const [theme, setTheme] = useState<Theme>(
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
  );
  const [fontId, setFontId] = useState<ReadingFontId>("fraunces");
  const [style, setStyle] = useState<VerseStyle>("marked");
  /** Alinhamento escolhido no leitor (menu Texte): o cartão herda-o. */
  const [align, setAlign] = useState<BibleTextAlign>(DEFAULT_BIBLE_TEXT_ALIGN);
  /** Exibição escolhida no leitor: um versículo por linha ou parágrafo corrido. */
  const [display, setDisplay] = useState<BibleDisplayMode>(DEFAULT_BIBLE_DISPLAY_MODE);
  const [brandFontId, setBrandFontId] = useState<BrandFontId>("archivoX");
  const brandFont = BRAND_FONTS.find((f) => f.id === brandFontId) ?? BRAND_FONTS[0];
  const [colorHex, setColorHex] = useState<string>(VERSE_COLORS[1]!.hex);
  /** Escolhido pelo ajuste (não pelo utilizador). */
  const [format, setFormat] = useState<Format>("square");
  const [passageId, setPassageId] = useState(PASSAGES[0]!.id);
  const passage = PASSAGES.find((p) => p.id === passageId) ?? PASSAGES[0]!;
  const [count, setCount] = useState(3);
  const selected = passage.verses.slice(0, Math.min(count, passage.verses.length));

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const extra = AZURIO_LIKE.find((f) => f.id === fontId);
  useEffect(() => {
    if (!extra) void ensureBibleFontLoaded(fontId as BibleFontId);
  }, [fontId, extra]);

  const font = extra
    ? { cssFamily: extra.css, lineHeight: extra.lineHeight }
    : bibleFontOption(fontId as BibleFontId);
  const markInk = useMemo(() => adaptVerseColorForTheme(colorHex, theme), [colorHex, theme]);
  const fmt = FORMATS[format];
  const cardH = cardHeightFor(format);

  // Ajuste: formato mais pequeno em que cabe a BASE_FONT_PX; no story (máximo)
  // a letra encolhe até MIN_FONT_PX; se ainda não couber, ficam só os
  // versículos inteiros que cabem (nada cortado a meio, sem esbatido).
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLParagraphElement | null>(null);
  const [fit, setFit] = useState<{ size: number; shown: number }>({
    size: BASE_FONT_PX,
    shown: Number.POSITIVE_INFINITY,
  });
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const text = textRef.current;
    if (!body || !text) return;
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const card = body.closest<HTMLElement>(".scl-card")!;
      const pad = getComputedStyle(body);
      const padY = parseFloat(pad.paddingTop) + parseFloat(pad.paddingBottom);
      // Cabeçalho + rodapé + margens: o mesmo em todos os formatos (a largura é fixa).
      const chrome = card.offsetHeight - (body.clientHeight - padY);
      const roomFor = (f: Format) => cardHeightFor(f) - chrome;

      // Mede numa cópia invisível com todos os versículos (o ecrã não muda).
      const probe = text.cloneNode(true) as HTMLElement;
      for (const el of probe.querySelectorAll<HTMLElement>("[data-verse]")) el.hidden = false;
      Object.assign(probe.style, { position: "absolute", visibility: "hidden", left: "0", right: "0", top: "0" });
      body.appendChild(probe);
      const heightAt = (px: number) => {
        probe.style.fontSize = `${px}px`;
        return probe.scrollHeight;
      };

      const chosen = FORMAT_ORDER.find((f) => heightAt(BASE_FONT_PX) <= roomFor(f)) ?? "story";
      const room = roomFor(chosen);
      let size = BASE_FONT_PX;
      while (size > MIN_FONT_PX && heightAt(size) > room) size -= 0.5;
      heightAt(size);

      // Ainda não cabe: os versículos inteiros cujo fim fica dentro da área.
      let shown = Number.POSITIVE_INFINITY;
      if (probe.scrollHeight > room) {
        const top = probe.getBoundingClientRect().top;
        const verses = [...probe.querySelectorAll<HTMLElement>("[data-verse]")];
        shown = verses.findIndex((el) => {
          const rects = el.getClientRects();
          const bottom = rects.length ? rects[rects.length - 1]!.bottom : el.getBoundingClientRect().bottom;
          return bottom - top > room;
        });
        shown = Math.max(1, shown < 0 ? verses.length : shown);
      }
      probe.remove();
      setFormat(chosen);
      setFit({ size, shown });
    };
    measure();
    void document.fonts.ready.then(measure);
    return () => {
      cancelled = true;
    };
    // O formato é resultado do ajuste: não entra nas dependências.
  }, [fontId, passageId, count, style, align, display]);

  const visibleCount = Math.min(fit.shown, selected.length);
  const hiddenCount = selected.length - visibleCount;
  // O título descreve o que o cartão mostra; o rodapé diz o que ficou de fora.
  const title = selectionTitle(passage, selected.slice(0, visibleCount).map(([n]) => n));

  return (
    <main className="scl">
      <header className="scl-bar">
        <h1 className="scl-bar-title">Labo · image de partage</h1>
        <p className="scl-bar-hint">
          Le verset partagé reprend l'en-tête du lecteur, la police de lecture et le style de
          sélection, sur le fond du thème actuel.
        </p>
      </header>

      <section className="scl-controls" aria-label="Réglages">
        <Field label="Passage">
          {PASSAGES.map((p) => (
            <Chip
              key={p.id}
              on={passageId === p.id}
              onClick={() => {
                setPassageId(p.id);
                setCount((c) => Math.min(Math.max(c, 1), p.verses.length));
              }}
            >
              {p.book} {p.chapter}
            </Chip>
          ))}
        </Field>
        <Field label={`Versets sélectionnés : ${selected.length} / ${passage.verses.length}`}>
          <input
            className="scl-range"
            type="range"
            min={1}
            max={passage.verses.length}
            value={selected.length}
            disabled={passage.verses.length < 2}
            onChange={(e) => setCount(Number(e.target.value))}
            aria-label="Nombre de versets sélectionnés"
          />
        </Field>
        <Field label="Thème">
          {(["light", "dark"] as const).map((t) => (
            <Chip key={t} on={theme === t} onClick={() => setTheme(t)}>
              {t === "light" ? "Clair" : "Sombre"}
            </Chip>
          ))}
        </Field>
        <Field label="Police de lecture">
          {BIBLE_FONT_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              on={fontId === opt.id}
              onClick={() => setFontId(opt.id)}
              style={{ fontFamily: opt.cssFamily }}
            >
              {opt.id[0]!.toUpperCase() + opt.id.slice(1)}
            </Chip>
          ))}
          {AZURIO_LIKE.map((opt) => (
            <Chip
              key={opt.id}
              on={fontId === opt.id}
              onClick={() => setFontId(opt.id)}
              style={{ fontFamily: opt.css }}
            >
              {opt.label} · type Azurio
            </Chip>
          ))}
        </Field>
        <Field label="Alignement">
          <Chip on={align === "left"} onClick={() => setAlign("left")}>
            À gauche
          </Chip>
          <Chip on={align === "justify"} onClick={() => setAlign("justify")}>
            Justifié
          </Chip>
        </Field>
        <Field label="Affichage">
          <Chip on={display === "verses"} onClick={() => setDisplay("verses")}>
            Versets
          </Chip>
          <Chip on={display === "paragraphs"} onClick={() => setDisplay("paragraphs")}>
            Paragraphes
          </Chip>
        </Field>
        <Field label="Style du verset">
          <Chip on={style === "selected"} onClick={() => setStyle("selected")}>
            Sélectionné
          </Chip>
          <Chip on={style === "marked"} onClick={() => setStyle("marked")}>
            Surligné
          </Chip>
        </Field>
        {style === "marked" ? (
          <Field label="Couleur">
            {VERSE_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`scl-swatch${colorHex === c.hex ? " is-on" : ""}`}
                style={{ background: adaptVerseColorForTheme(c.hex, theme) }}
                aria-label={c.label}
                aria-pressed={colorHex === c.hex}
                onClick={() => setColorHex(c.hex)}
              />
            ))}
          </Field>
        ) : null}
        <Field label="Marque (style « DISSIP »)">
          {BRAND_FONTS.map((f) => (
            <Chip
              key={f.id}
              on={brandFontId === f.id}
              onClick={() => setBrandFontId(f.id)}
              style={{ fontFamily: f.css, fontWeight: f.weight, fontStretch: "stretch" in f ? f.stretch : undefined }}
            >
              {f.label}
            </Chip>
          ))}
        </Field>
        <p
          className="scl-specimen"
          style={{
            fontFamily: brandFont.css,
            fontWeight: brandFont.weight,
            fontStretch: "stretch" in brandFont ? brandFont.stretch : undefined,
          }}
          aria-label={`Spécimen ${brandFont.label}`}
        >
          BIBLOS
        </p>
        <Field label="Format (automatique : selon la place des versets)">
          {FORMAT_ORDER.map((f) => (
            <span
              key={f}
              className={`scl-chip is-readonly${format === f ? " is-on" : ""}`}
              aria-current={format === f ? "true" : undefined}
            >
              {FORMATS[f].label}
            </span>
          ))}
        </Field>
      </section>

      <section className="scl-stage" aria-label="Aperçu">
        <article
          className={`scl-card scl-card--${format}`}
          data-bible-align={align}
          data-bible-display={display}
          style={
            {
              width: CARD_W,
              height: cardH,
              ["--font-bible" as string]: font.cssFamily,
              ["--scl-line" as string]: String(font.lineHeight),
              ["--verse-mark" as string]: markInk,
            } as CSSProperties
          }
          lang={passage.lang}
        >
          <ChapterHeader titulo={title} />
          <div className="scl-body" ref={bodyRef}>
            <p
              className={`scl-verse is-${style}`}
              ref={textRef}
              style={{ fontSize: `${fit.size}px` }}
            >
              {selected.map(([n, text], i) => (
                <span key={n} data-verse={n} hidden={i >= fit.shown}>
                  {i > 0 ? " " : null}
                  <sup className="scl-verse-num">{n}</sup>
                  <span className="scl-verse-ink">
                    <span className="scl-verse-text">{text}</span>
                  </span>
                </span>
              ))}
            </p>
          </div>
          <footer className="scl-card-foot">
            {hiddenCount > 0 ? (
              <span className="scl-more">
                + {hiddenCount} verset{hiddenCount > 1 ? "s" : ""} (
                {selected[visibleCount]![0]}
                {hiddenCount > 1 ? `-${selected[selected.length - 1]![0]}` : ""}) · suite dans Biblos
              </span>
            ) : null}
            <span
              className={`scl-brand${brandFontId === "ui" ? "" : " is-heavy"}`}
              style={{
                fontFamily: brandFont.css,
                fontWeight: brandFont.weight,
                fontStretch: "stretch" in brandFont ? brandFont.stretch : undefined,
              }}
            >
              Biblos
            </span>
          </footer>
        </article>
        <p className="scl-size">
          {fmt.w} × {fmt.h} px · aperçu {CARD_W} × {cardH} · texte {fit.size} px
          {fit.size < BASE_FONT_PX ? ` (réduit de ${BASE_FONT_PX})` : ""}
        </p>
      </section>
    </main>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="scl-field" role="group" aria-label={label}>
      <span className="scl-field-label">{label}</span>
      <div className="scl-field-options">{children}</div>
    </div>
  );
}

function Chip({
  on,
  onClick,
  children,
  style,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      className={`scl-chip${on ? " is-on" : ""}`}
      aria-pressed={on}
      onClick={onClick}
      style={style}
    >
      {children}
    </button>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Lab />
  </StrictMode>,
);
