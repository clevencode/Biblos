/**
 * Texto em estatuto (estilo Status do WhatsApp), aberto pela folha Partager.
 * Ecrã inteiro na cor de fundo; o texto escreve-se no meio, numa caixa 9:16
 * com as mesmas medidas da imagem (1080×1920), portanto o que se vê é o que
 * se partilha (só fundo e texto, sem marca). Cima: ✕, cor, fonte (abre a
 * lista num modal), título e marcadores (outro modal) e alinhamento. O
 * botão « “ » escolhe a âncora visual do topo (aspas, linha fina ou selo com a
 * categoria escrita no próprio selo). O título é um campo por cima do texto;
 * os marcadores (pontos, traços, vistos, números, barra de citação) desenham-se por parágrafo, em SVG, com as mesmas
 * formas da imagem. São deste texto: não ficam lembrados. Baixo: tamanho e
 * « Partager l’image ». A cor abre a mesma roda de cores das marcas
 * (CircularColorEditor, variante « panel »): o fundo muda ao vivo; « OK »
 * fica com ela, ✕ / Escape / voltar repõem a anterior.
 * « Carte », junto a Partager, põe um cartão atrás do texto (cores trocadas) e
 * abre no rodapé os seus cantos e tamanho.
 * As margens adaptam-se: largas com texto curto, estreitas com texto longo; só
 * depois é que o texto encolhe para caber. O último estilo fica lembrado.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useUiLocale } from "../i18n/UiLocaleContext";
import { useBackLayer } from "../hooks/useBackLayer";
import { useResolvedUiTheme } from "../hooks/useResolvedUiTheme";
import { CircularColorEditor } from "./CircularColorEditor";
import { StatusListModal } from "./StatusListModal";
import { YvIcon } from "./YvIcon";
import { shareVersePayload } from "../shareVerse";
import {
  layoutStatusText,
  nextOf,
  STATUS_ALIGNS,
  STATUS_ANCHORS,
  STATUS_BADGE,
  STATUS_CARD_RADIUS_MAX,
  STATUS_CARD_SIZE_MAX,
  STATUS_CARD_SIZE_MIN,
  STATUS_CATEGORY_MAX,
  STATUS_FONTS,
  STATUS_H,
  STATUS_MARKERS,
  STATUS_MAX_CHARS,
  STATUS_MAX_TEXT_H,
  STATUS_PAD_TOP,
  STATUS_QUOTE,
  STATUS_RULE,
  STATUS_SIZE_MAX,
  STATUS_SIZE_MIN,
  STATUS_TITLE_MAX,
  STATUS_W,
  statusCard,
  statusFont,
  statusMarks,
  statusTextColor,
  statusTitleFont,
  type StatusAlign,
  type StatusAnchor,
  type StatusMarker,
  type StatusStyle,
} from "../shareStatusLayout";
import {
  canvasStatusTypography,
  loadStatusFont,
  readStatusStyle,
  renderStatusImage,
  writeStatusStyle,
} from "../shareStatusImage";

type Props = {
  initialText: string;
  /** Referência (título da partilha). */
  title: string;
  onClose: () => void;
};

const ALIGN_ICON: Record<StatusAlign, "text_align_center" | "text_align_left" | "text_align_right"> = {
  center: "text_align_center",
  left: "text_align_left",
  right: "text_align_right",
};

const MARKER_SIGN: Record<StatusMarker, string> = {
  none: "",
  bullet: "•",
  dash: "–",
  check: "✓",
  number: "1.",
  quote: "▎",
};

const ANCHOR_SIGN: Record<StatusAnchor, string> = {
  none: "",
  quote: "“",
  line: "—",
  badge: "▬",
};

export function ShareStatusEditor({ initialText, title, onClose }: Props) {
  const { t } = useUiLocale();
  const [text, setText] = useState(initialText);
  const [style, setStyle] = useState<StatusStyle>(() => readStatusStyle());
  const [fontTick, setFontTick] = useState(0);
  const [boxW, setBoxW] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  /** Roda de cores aberta: cor em pré-visualização (o estilo só muda no OK). */
  const [wheel, setWheel] = useState<string | null>(null);
  /** Controlos do cartão abertos no rodapé (exclusivo com a roda). */
  const [cardOpen, setCardOpen] = useState(false);
  const uiTheme = useResolvedUiTheme();
  /** Lista aberta (modal por cima de tudo): fontes, âncora, ou título e marcadores. */
  const [list, setList] = useState<"fonts" | "anchor" | "elements" | null>(null);
  /** Âncora visual do topo; a categoria guarda-se ao trocar de âncora. */
  const [anchor, setAnchor] = useState<StatusAnchor>("none");
  const [category, setCategory] = useState("");
  /** Título: desligar esconde-o sem apagar o que lá está. */
  const [headingOn, setHeadingOn] = useState(false);
  const [heading, setHeading] = useState("");
  const [marker, setMarker] = useState<StatusMarker>("none");
  const boxRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const headingRef = useRef<HTMLTextAreaElement>(null);
  const fontBtnRef = useRef<HTMLButtonElement>(null);
  const anchorBtnRef = useRef<HTMLButtonElement>(null);
  const elementsBtnRef = useRef<HTMLButtonElement>(null);
  const cardSwitchRef = useRef<HTMLButtonElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);

  const closeList = () => {
    const opener = list === "fonts" ? fontBtnRef : list === "anchor" ? anchorBtnRef : elementsBtnRef;
    opener.current?.focus({ preventScroll: true });
    setList(null);
  };

  useBackLayer(true, onClose);
  /* Por cima do editor: a roda fecha primeiro (repõe a cor). */
  useBackLayer(wheel != null, () => setWheel(null));
  useBackLayer(cardOpen, () => setCardOpen(false));
  useBackLayer(list != null, closeList);

  const font = statusFont(style.font);
  const titleFont = useMemo(() => statusTitleFont(font), [font]);
  const bg = wheel ?? style.color;
  const fg = statusTextColor(bg);

  useEffect(() => writeStatusStyle(style), [style]);

  /* Medidas só são certas com a fonte carregada: volta a medir depois. */
  useEffect(() => {
    let alive = true;
    void Promise.all([loadStatusFont(font), loadStatusFont(titleFont)]).then(() => alive && setFontTick((n) => n + 1));
    return () => {
      alive = false;
    };
  }, [font, titleFont]);

  /* Lista de fontes aberta: todas carregadas, para os nomes saírem certos. */
  useEffect(() => {
    if (list === "fonts") STATUS_FONTS.forEach((option) => void loadStatusFont(option));
  }, [list]);

  useEffect(() => {
    if (cardOpen) cardSwitchRef.current?.focus({ preventScroll: true });
  }, [cardOpen]);

  /* Título acabado de ligar: escreve-se logo. */
  useEffect(() => {
    if (headingOn) headingRef.current?.focus({ preventScroll: true });
  }, [headingOn]);

  /* Selo acabado de escolher: escreve-se logo a categoria. */
  useEffect(() => {
    if (anchor === "badge") categoryRef.current?.focus({ preventScroll: true });
  }, [anchor]);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const apply = () => setBoxW(el.clientWidth);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* Foco no texto com o cursor no fim (como ao abrir o Status). */
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const type = useMemo(() => canvasStatusTypography(font), [font]);
  const content = useMemo(
    () => ({ anchor, category, title: headingOn ? heading : "", text, marker }),
    [anchor, category, headingOn, heading, text, marker],
  );
  const empty = !content.title.trim() && !text.trim();
  const { layout, marks } = useMemo(
    () => {
      const next = layoutStatusText(content, type, style);
      return { layout: next, marks: statusMarks(next, marker, style.align, type) };
    },
    // fontTick: medir de novo quando a fonte acaba de carregar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [content, marker, type, style.size, style.align, style.card, style.cardSize, fontTick],
  );
  const scale = boxW / STATUS_W;
  const lineH = layout.px * font.lineHeight;
  /* Título ou selo ainda por escrever: o cartão já lhes dá lugar. */
  const pendingH =
    (headingOn && !heading.trim() ? layout.titlePx * titleFont.lineHeight + layout.px * 0.5 : 0) +
    (anchor === "badge" && !category.trim() ? STATUS_BADGE.height + layout.anchorGap : 0);
  const card = statusCard(style, layout.height + pendingH);
  const badgePx = layout.anchor?.px ?? STATUS_BADGE.px;

  /* Altura dos campos = conteúdo (o bloco fica centrado na caixa). */
  useLayoutEffect(() => {
    for (const el of [headingRef.current, areaRef.current]) {
      if (!el) continue;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [headingOn, heading, text, layout.px, layout.innerW, layout.gutter, scale, style.font, style.align]);

  const update = (patch: Partial<StatusStyle>) => {
    setMsg(null);
    setStyle((s) => ({ ...s, ...patch }));
  };

  async function share() {
    if (busy || empty) return;
    setBusy(true);
    setMsg(null);
    try {
      const blob = await renderStatusImage(content, style);
      const file = new File([blob], "biblos-statut.png", { type: "image/png" });
      const result = await shareVersePayload({ title: title.trim() || "Biblos", file });
      if (result.ok) {
        if (result.method === "clipboard") setMsg({ text: t("status.copied") });
        else if (result.method === "download") setMsg({ text: t("status.downloaded") });
      } else if (!result.cancelled) {
        setMsg({ text: t("status.failed"), error: true });
      }
    } catch {
      setMsg({ text: t("status.failed"), error: true });
    } finally {
      setBusy(false);
    }
  }

  const alignLabel = t(`status.align.${style.align}`);
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;

  return createPortal(
    <div
      className="share-status"
      role="dialog"
      aria-modal="true"
      aria-label={t("status.title")}
      style={{ ["--status-bg" as string]: bg, ["--status-fg" as string]: fg }}
      onKeyDown={(e) => {
        /* O portal sobe pela árvore React até ao leitor (setas, Escape no
           campo fecharia a folha também): as teclas ficam aqui; Escape fecha
           só este ecrã. */
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          if (list) closeList();
          else if (wheel != null) setWheel(null);
          else if (cardOpen) setCardOpen(false);
          else onClose();
        }
      }}
    >
      <header className="share-status-head">
        <button type="button" className="share-status-tool" aria-label={t("status.close")} onClick={onClose}>
          <YvIcon name="close" opsz={24} />
        </button>
        <div className="share-status-tools">
          <button
            type="button"
            className={`share-status-tool is-color${wheel != null ? " is-on" : ""}`}
            aria-label={t("status.colors")}
            aria-expanded={wheel != null}
            onClick={() => {
              setCardOpen(false);
              setWheel((w) => (w == null ? style.color : null));
            }}
          >
            <span className="share-status-color-dot" aria-hidden="true" />
          </button>
          <button
            ref={fontBtnRef}
            type="button"
            className="share-status-tool is-font"
            aria-haspopup="dialog"
            aria-expanded={list === "fonts"}
            aria-label={t("status.font", { font: font.label })}
            style={{ fontFamily: font.family, fontWeight: font.weight }}
            onClick={() => setList("fonts")}
          >
            Aa
          </button>
          <button
            ref={anchorBtnRef}
            type="button"
            className={`share-status-tool${anchor !== "none" ? " is-on" : ""}`}
            aria-haspopup="dialog"
            aria-expanded={list === "anchor"}
            aria-label={t("status.anchor")}
            title={t("status.anchor")}
            onClick={() => setList("anchor")}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
              <path d={STATUS_QUOTE.path} />
            </svg>
          </button>
          <button
            ref={elementsBtnRef}
            type="button"
            className={`share-status-tool${headingOn || marker !== "none" ? " is-on" : ""}`}
            aria-haspopup="dialog"
            aria-expanded={list === "elements"}
            aria-label={t("status.elements")}
            title={t("status.elements")}
            onClick={() => setList("elements")}
          >
            <YvIcon name="format_list_numbered" opsz={24} />
          </button>
          <button
            type="button"
            className="share-status-tool"
            aria-label={alignLabel}
            title={alignLabel}
            onClick={() => update({ align: nextOf(STATUS_ALIGNS, style.align) })}
          >
            <YvIcon name={ALIGN_ICON[style.align]} opsz={24} />
          </button>
        </div>
      </header>

      <div
        className="share-status-stage"
        onClick={(e) => {
          const onField = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement;
          if (!onField) areaRef.current?.focus();
        }}
      >
        <div ref={boxRef} className="share-status-box">
          {card ? (
            <div
              className="share-status-card"
              aria-hidden="true"
              style={{
                left: card.x * scale,
                top: card.y * scale,
                width: card.width * scale,
                height: card.height * scale,
                borderRadius: card.radius * scale,
              }}
            />
          ) : null}
          <div
            className={`share-status-text${card ? " is-on-card" : ""}`}
            style={{
              /* No cartão as cores trocam (texto, marcas e selo). */
              ...(card ? { ["--status-bg" as string]: fg, ["--status-fg" as string]: bg } : null),
              top: pct(STATUS_PAD_TOP, STATUS_H),
              height: pct(STATUS_MAX_TEXT_H, STATUS_H),
              width: pct(layout.innerW, STATUS_W),
            }}
          >
            <div className="share-status-block">
              {anchor !== "none" ? (
                <div
                  className={`share-status-anchor is-${style.align}`}
                  style={{ marginBottom: `${layout.anchorGap * scale}px` }}
                >
                  {anchor === "quote" ? (
                    <svg
                      viewBox={`${STATUS_QUOTE.x} ${STATUS_QUOTE.y} ${STATUS_QUOTE.width / STATUS_QUOTE.scale} ${STATUS_QUOTE.height / STATUS_QUOTE.scale}`}
                      width={STATUS_QUOTE.width * scale}
                      height={STATUS_QUOTE.height * scale}
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d={STATUS_QUOTE.path} />
                    </svg>
                  ) : anchor === "line" ? (
                    <span
                      className="share-status-rule"
                      style={{ width: STATUS_RULE.width * scale, height: STATUS_RULE.height * scale }}
                    />
                  ) : (
                    <input
                      ref={categoryRef}
                      className="share-status-badge"
                      value={category}
                      maxLength={STATUS_CATEGORY_MAX}
                      enterKeyHint="next"
                      placeholder={t("status.category")}
                      aria-label={t("status.category")}
                      style={{
                        /* Vazio: largura do texto de ajuda. +2: espaço do cursor. */
                        width:
                          (layout.anchor?.width ??
                            type.measureTitle(t("status.category"), badgePx) + STATUS_BADGE.padX * 2) *
                            scale +
                          2,
                        height: STATUS_BADGE.height * scale,
                        fontFamily: titleFont.family,
                        fontWeight: titleFont.weight,
                        fontSize: `${badgePx * scale}px`,
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                        e.preventDefault();
                        (headingRef.current ?? areaRef.current)?.focus();
                      }}
                      onChange={(e) => {
                        setMsg(null);
                        setCategory(e.target.value);
                      }}
                    />
                  )}
                </div>
              ) : null}
              {headingOn ? (
                <textarea
                  ref={headingRef}
                  className="share-status-area"
                  value={heading}
                  rows={1}
                  maxLength={STATUS_TITLE_MAX}
                  enterKeyHint="next"
                  placeholder={t("status.heading")}
                  aria-label={t("status.heading")}
                  spellCheck
                  style={{
                    marginBottom: `${(layout.gap || layout.px * 0.5) * scale}px`,
                    fontFamily: titleFont.family,
                    fontWeight: titleFont.weight,
                    fontSize: `${layout.titlePx * scale}px`,
                    lineHeight: titleFont.lineHeight,
                    textAlign: style.align,
                  }}
                  onKeyDown={(e) => {
                    /* Entrar passa ao texto (o título é uma só frase). */
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    areaRef.current?.focus();
                  }}
                  onChange={(e) => {
                    setMsg(null);
                    setHeading(e.target.value.replace(/\s*\n\s*/g, " "));
                  }}
                />
              ) : null}
              <div className="share-status-body">
                {marks.length ? (
                  <svg
                    className="share-status-marks"
                    viewBox={`0 0 ${layout.innerW} ${layout.lines.length * lineH}`}
                    aria-hidden="true"
                  >
                    {marks.map((mark, i) =>
                      mark.kind === "dot" ? (
                        <circle key={i} cx={mark.x} cy={mark.y} r={mark.r} fill="currentColor" />
                      ) : mark.kind === "stroke" ? (
                        <polyline
                          key={i}
                          points={mark.points.join(" ")}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={mark.width}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ) : null,
                    )}
                  </svg>
                ) : null}
                {marks.map((mark, i) =>
                  /* Número: texto na mesma linha de base do parágrafo. */
                  mark.kind === "number" ? (
                    <span
                      key={i}
                      className="share-status-number"
                      aria-hidden="true"
                      style={{
                        left: `${mark.x * scale}px`,
                        top: `${(mark.y - lineH / 2) * scale}px`,
                        fontFamily: font.family,
                        fontWeight: font.weight,
                        fontSize: `${layout.px * scale}px`,
                        lineHeight: font.lineHeight,
                      }}
                    >
                      {mark.text}
                    </span>
                  ) : null,
                )}
                <textarea
                  ref={areaRef}
                  className="share-status-area"
                  value={text}
                  rows={1}
                  maxLength={STATUS_MAX_CHARS}
                  placeholder={t("status.placeholder")}
                  aria-label={t("status.placeholder")}
                  spellCheck
                  style={{
                    fontFamily: font.family,
                    fontWeight: font.weight,
                    fontSize: `${layout.px * scale}px`,
                    lineHeight: font.lineHeight,
                    textAlign: style.align,
                    paddingLeft: `${layout.gutter * scale}px`,
                  }}
                  onChange={(e) => {
                    setMsg(null);
                    setText(e.target.value);
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="share-status-foot">
        {wheel != null ? (
          <div className="share-status-wheel">
            <CircularColorEditor
              open
              variant="panel"
              initialHex={style.color}
              theme={uiTheme}
              applyLabel={t("status.colorOk")}
              onPreview={setWheel}
              onConfirm={(hex) => {
                update({ color: hex.toUpperCase() });
                setWheel(null);
              }}
            />
          </div>
        ) : cardOpen ? (
          <div className="share-status-wheel share-status-card-panel">
            <button
              ref={cardSwitchRef}
              type="button"
              role="switch"
              aria-checked={style.card}
              className="status-list-option status-list-switch"
              onClick={() => update({ card: !style.card })}
            >
              <span className="status-list-name">{t("status.card")}</span>
              <span className="status-list-toggle" aria-hidden="true" />
            </button>
            <label className="share-status-card-row">
              <span>{t("status.cardRadius")}</span>
              <input
                type="range"
                min={0}
                max={STATUS_CARD_RADIUS_MAX}
                step={4}
                value={style.cardRadius}
                disabled={!style.card}
                onChange={(e) => update({ cardRadius: Number(e.target.value) })}
              />
            </label>
            <label className="share-status-card-row">
              <span>{t("status.cardSize")}</span>
              <input
                type="range"
                min={STATUS_CARD_SIZE_MIN}
                max={STATUS_CARD_SIZE_MAX}
                value={style.cardSize}
                disabled={!style.card}
                onChange={(e) => update({ cardSize: Number(e.target.value) })}
              />
            </label>
            <button type="button" className="share-status-card-ok" onClick={() => setCardOpen(false)}>
              {t("status.colorOk")}
            </button>
          </div>
        ) : (
          <>
        <label className="share-status-size">
          <span className="share-status-size-a is-small" aria-hidden="true">
            A
          </span>
          <input
            type="range"
            min={STATUS_SIZE_MIN}
            max={STATUS_SIZE_MAX}
            step={2}
            value={style.size}
            aria-label={t("status.size")}
            onChange={(e) => update({ size: Number(e.target.value) })}
          />
          <span className="share-status-size-a" aria-hidden="true">
            A
          </span>
        </label>
        {msg ? (
          <p className="share-status-msg" role={msg.error ? "alert" : "status"}>
            {msg.text}
          </p>
        ) : !layout.fits ? (
          <p className="share-status-msg" role="status">
            {t("status.tooLong")}
          </p>
        ) : null}
        <div className="share-status-actions">
          <button
            type="button"
            className={`share-status-tool${style.card ? " is-on" : ""}`}
            aria-label={t("status.card")}
            title={t("status.card")}
            onClick={() => {
              /* Desligado: um toque já o mostra; desliga-se no painel. */
              update({ card: true });
              setCardOpen(true);
            }}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="4" fill="none" stroke="currentColor" strokeWidth="2" />
              <rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" />
            </svg>
          </button>
          <button
            type="button"
            className="share-status-cta"
            disabled={busy || empty}
            aria-busy={busy || undefined}
            onClick={() => void share()}
          >
            <YvIcon name="ios_share" opsz={20} />
            <span>{busy ? t("status.making") : t("status.share")}</span>
          </button>
        </div>
          </>
        )}
      </footer>
      {list === "fonts" ? (
        <StatusListModal
          title={t("status.fontTitle")}
          listLabel={t("status.fontGroup")}
          options={STATUS_FONTS.map((option) => ({
            id: option.id,
            label: option.label,
            style: { fontFamily: option.family, fontWeight: option.weight },
          }))}
          value={font.id}
          onPick={(id) => {
            update({ font: id });
            closeList();
          }}
          onClose={closeList}
        >
          <p className="status-list-label">{t("status.fontGroup")}</p>
        </StatusListModal>
      ) : list === "anchor" ? (
        <StatusListModal
          title={t("status.anchor")}
          options={STATUS_ANCHORS.map((id) => ({
            id,
            label: t(`status.anchor.${id}`),
            sign: ANCHOR_SIGN[id],
          }))}
          value={anchor}
          onPick={(id) => {
            setMsg(null);
            setAnchor(id);
            closeList();
          }}
          onClose={closeList}
        />
      ) : list === "elements" ? (
        <StatusListModal
          title={t("status.elements")}
          listLabel={t("status.markers")}
          options={STATUS_MARKERS.map((id) => ({
            id,
            label: t(`status.marker.${id}`),
            sign: MARKER_SIGN[id],
          }))}
          value={marker}
          onPick={(id) => {
            setMsg(null);
            setMarker(id);
            closeList();
          }}
          onClose={closeList}
        >
          <button
            type="button"
            role="switch"
            aria-checked={headingOn}
            className="status-list-option status-list-switch"
            onClick={() => {
              setMsg(null);
              closeList();
              setHeadingOn(!headingOn);
            }}
          >
            <span className="status-list-sign" aria-hidden="true">
              T
            </span>
            <span className="status-list-name">{t("status.heading")}</span>
            <span className="status-list-toggle" aria-hidden="true" />
          </button>
          <p className="status-list-label">{t("status.markers")}</p>
        </StatusListModal>
      ) : null}
    </div>,
    document.body,
  );
}
