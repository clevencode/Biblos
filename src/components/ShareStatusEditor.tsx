/**
 * Texto em estatuto (estilo Status do WhatsApp), aberto pela folha Partager.
 * Ecrã inteiro na cor de fundo; o texto escreve-se no meio, numa caixa 9:16
 * com as mesmas medidas da imagem (1080×1920), portanto o que se vê é o que
 * se partilha (só fundo e texto, sem marca). Cima: ✕, cor, fonte (abre a
 * lista num modal), título e marcadores (outro modal) e alinhamento. O
 * botão « “ » escolhe a âncora visual do topo (aspas, linha fina ou selo com a
 * categoria escrita no próprio selo). O título é um campo por cima do texto;
 * os marcadores (pontos, traços, vistos, números, barra de citação) desenham-se por parágrafo, em SVG, com as mesmas
 * formas da imagem. São deste texto: não ficam lembrados. Baixo: foto e
 * « Partager l’image ». A cor abre a mesma roda de cores das marcas
 * (CircularColorEditor, variante « panel »): o fundo muda ao vivo; « OK »
 * fica com ela, ✕ / Escape / voltar repõem a anterior.
 * O botão da foto (junto a Partager) escolhe uma imagem do aparelho
 * para a metade de cima, com enquadramento; o texto fica em baixo, sobre a cor.
 * A foto não sai do aparelho nem fica lembrada.
 * « + » abre outra tela de citação, com o mesmo aspeto e em branco; com duas
 * ou mais, uma faixa de miniaturas (StatusScreensBar) deixa mudar de tela e
 * tirar a atual (com « Annuler »). Partager envia todas as que têm texto.
 * As margens adaptam-se: largas com texto curto, estreitas com texto longo; só
 * depois é que o texto encolhe para caber. O último estilo fica lembrado.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useUiLocale } from "../i18n/UiLocaleContext";
import { useBackLayer } from "../hooks/useBackLayer";
import { useResolvedUiTheme } from "../hooks/useResolvedUiTheme";
import { CircularColorEditor } from "./CircularColorEditor";
import { loadStatusPhoto } from "../shareStatusPhoto";
import { StatusListModal } from "./StatusListModal";
import { StatusScreensBar } from "./StatusScreensBar";
import { YvIcon } from "./YvIcon";
import { shareImages } from "../shareImages";
import {
  layoutStatusText,
  nextOf,
  STATUS_ALIGNS,
  STATUS_ANCHORS,
  STATUS_BADGE,
  STATUS_CATEGORY_MAX,
  STATUS_FONTS,
  STATUS_H,
  STATUS_MARKERS,
  STATUS_MAX_CHARS,
  STATUS_PHOTO_H,
  STATUS_QUOTE,
  STATUS_RULE,
  STATUS_SIZE,
  STATUS_TITLE_MAX,
  STATUS_W,
  statusFont,
  statusMarks,
  statusPhotoCrop,
  statusTextArea,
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
import {
  addScreen,
  createDeck,
  currentScreen,
  isScreenEmpty,
  patchScreen,
  removeScreen,
  restoreScreen,
  screenContent,
  STATUS_SCREENS_MAX,
} from "../shareStatusScreens";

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
  /** Telas de citação e a que está à vista. */
  const [deck, setDeck] = useState(() => createDeck(initialText, readStatusStyle()));
  const screen = currentScreen(deck);
  const { text, style, photo, focus, anchor, category, headingOn, heading, marker } = screen;
  const [fontTick, setFontTick] = useState(0);
  const [boxW, setBoxW] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean; undo?: () => void } | null>(null);
  /** Roda de cores aberta: cor em pré-visualização (o estilo só muda no OK). */
  const [wheel, setWheel] = useState<string | null>(null);
  /** Controlos da foto no rodapé (exclusivos com a roda). */
  const [photoOpen, setPhotoOpen] = useState(false);
  const uiTheme = useResolvedUiTheme();
  /** Lista aberta (modal por cima de tudo): fontes, âncora, ou título e marcadores. */
  const [list, setList] = useState<"fonts" | "anchor" | "elements" | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const headingRef = useRef<HTMLTextAreaElement>(null);
  const fontBtnRef = useRef<HTMLButtonElement>(null);
  const anchorBtnRef = useRef<HTMLButtonElement>(null);
  const elementsBtnRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLInputElement>(null);
  /** Campo a focar assim que aparecer (tela nova, título ou selo ligados). */
  const focusNext = useRef<"text" | "heading" | "category" | null>("text");
  /** Fotos abertas aqui: ficam até fechar o editor (« Annuler » repõe-nas). */
  const photoUrls = useRef(new Set<string>());

  const patch = (change: Parameters<typeof patchScreen>[2], id = deck.current) => {
    setMsg(null);
    setDeck((d) => patchScreen(d, id, change));
  };

  const closeList = () => {
    const opener = list === "fonts" ? fontBtnRef : list === "anchor" ? anchorBtnRef : elementsBtnRef;
    opener.current?.focus({ preventScroll: true });
    setList(null);
  };

  useBackLayer(true, onClose);
  /* Por cima do editor: a roda fecha primeiro (repõe a cor). */
  useBackLayer(wheel != null, () => setWheel(null));
  useBackLayer(photoOpen, () => setPhotoOpen(false));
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
    const urls = photoUrls.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const apply = () => setBoxW(el.clientWidth);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* Cursor no fim, como ao abrir o Status. Mudar de tela não abre o teclado. */
  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    const el = target === "text" ? areaRef.current : target === "heading" ? headingRef.current : target ? categoryRef.current : null;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [deck.current, headingOn, anchor]);

  const type = useMemo(() => canvasStatusTypography(font), [font]);
  const content = useMemo(() => screenContent(screen), [screen]);
  const toShare = deck.screens.filter((s) => !isScreenEmpty(s));
  const area = statusTextArea(photo != null);
  const { layout, marks } = useMemo(
    () => {
      const next = layoutStatusText(content, type, STATUS_SIZE, area.height);
      return { layout: next, marks: statusMarks(next, marker, style.align, type) };
    },
    // fontTick: medir de novo quando a fonte acaba de carregar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [content, marker, type, style.align, area.height, fontTick],
  );
  const scale = boxW / STATUS_W;
  const lineH = layout.px * font.lineHeight;
  const photoSize = photo ? { width: photo.image.naturalWidth, height: photo.image.naturalHeight } : null;
  /* Foto já nas proporções da caixa: não há nada para enquadrar. */
  const crop = photoSize && statusPhotoCrop(photoSize, { width: STATUS_W, height: STATUS_PHOTO_H }, 1);
  const canFrame = !!crop && crop.x + crop.y > 1;

  /* Altura dos campos = conteúdo (o bloco fica centrado na caixa). */
  useLayoutEffect(() => {
    for (const el of [headingRef.current, areaRef.current]) {
      if (!el) continue;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [headingOn, heading, text, layout.px, layout.innerW, layout.gutter, scale, style.font, style.align]);

  const update = (change: Partial<StatusStyle>) => patch({ style: { ...style, ...change } });

  function openNewScreen() {
    setMsg(null);
    focusNext.current = "text";
    setDeck(addScreen);
  }

  function dropScreen(id: number) {
    const at = deck.screens.findIndex((s) => s.id === id);
    const removed = deck.screens[at];
    if (!removed) return;
    setDeck((d) => removeScreen(d, id));
    setMsg({
      text: t("status.screenRemoved"),
      undo: () => {
        setMsg(null);
        setDeck((d) => restoreScreen(d, removed, at));
      },
    });
  }

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setMsg(null);
    try {
      const photo = await loadStatusPhoto(file);
      photoUrls.current.add(photo.url);
      patch({ photo, focus: 0.5 });
      setWheel(null);
      setPhotoOpen(true);
    } catch {
      setPhotoOpen(false);
      setMsg({ text: t("status.photoFailed"), error: true });
    }
  }

  async function share() {
    if (busy || !toShare.length) return;
    const many = toShare.length > 1;
    const failed = { text: t(many ? "status.failedMany" : "status.failed"), error: true };
    setBusy(true);
    setMsg(null);
    try {
      const images: Blob[] = [];
      for (const s of toShare) {
        images.push(await renderStatusImage(screenContent(s), s.style, s.photo && { photo: s.photo, focus: s.focus }));
      }
      const result = await shareImages(title.trim() || "Biblos", images);
      if (result.ok) {
        if (result.method === "clipboard") setMsg({ text: t("status.copied") });
        else if (result.method === "download") setMsg({ text: t(many ? "status.downloadedMany" : "status.downloaded") });
      } else if (!result.cancelled) {
        setMsg(failed);
      }
    } catch {
      setMsg(failed);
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
          else if (photoOpen) setPhotoOpen(false);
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
              setPhotoOpen(false);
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
          {photo ? (
            <div className="share-status-photo" style={{ height: pct(STATUS_PHOTO_H, STATUS_H) }} aria-hidden="true">
              <img src={photo.url} alt="" style={{ objectPosition: `${focus * 100}% ${focus * 100}%` }} />
            </div>
          ) : null}
          <div
            className="share-status-text"
            style={{
              top: pct(area.top, STATUS_H),
              height: pct(area.height, STATUS_H),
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
                          (type.measureTitle(category || t("status.category"), STATUS_BADGE.px) +
                            STATUS_BADGE.padX * 2) *
                            scale +
                          2,
                        height: STATUS_BADGE.height * scale,
                        fontFamily: titleFont.family,
                        fontWeight: titleFont.weight,
                        fontSize: `${STATUS_BADGE.px * scale}px`,
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                        e.preventDefault();
                        (headingRef.current ?? areaRef.current)?.focus();
                      }}
                      onChange={(e) => patch({ category: e.target.value })}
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
                  onChange={(e) => patch({ heading: e.target.value.replace(/\s*\n\s*/g, " ") })}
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
                  onChange={(e) => patch({ text: e.target.value })}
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
        ) : photo && photoOpen ? (
          <div className="share-status-wheel share-status-photo-panel">
            <label className="share-status-framing">
              <span>{t("status.photoFrame")}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(focus * 100)}
                disabled={!canFrame}
                onChange={(e) => patch({ focus: Number(e.target.value) / 100 })}
              />
            </label>
            <div className="share-status-photo-actions">
              <button
                type="button"
                onClick={() => {
                  setPhotoOpen(false);
                  patch({ photo: null });
                }}
              >
                {t("status.photoRemove")}
              </button>
              <button type="button" onClick={() => fileRef.current?.click()}>
                {t("status.photoChange")}
              </button>
              <button type="button" className="is-main" onClick={() => setPhotoOpen(false)}>
                {t("status.colorOk")}
              </button>
            </div>
          </div>
        ) : (
          <>
        {msg ? (
          <p className="share-status-msg" role={msg.error ? "alert" : "status"}>
            {msg.text}
            {msg.undo ? (
              <button type="button" className="share-status-undo" onClick={msg.undo}>
                {t("status.undo")}
              </button>
            ) : null}
          </p>
        ) : !layout.fits ? (
          <p className="share-status-msg" role="status">
            {t("status.tooLong")}
          </p>
        ) : null}
        {deck.screens.length > 1 ? (
          <StatusScreensBar
            screens={deck.screens}
            current={deck.current}
            onSelect={(id) => {
              setMsg(null);
              setDeck((d) => ({ ...d, current: id }));
            }}
            onRemove={dropScreen}
          />
        ) : null}
        <div className="share-status-actions">
          <button
            type="button"
            className={`share-status-tool${photo ? " is-on" : ""}`}
            aria-label={t("status.photo")}
            title={t("status.photo")}
            onClick={() => (photo ? setPhotoOpen(true) : fileRef.current?.click())}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <circle cx="8.5" cy="9.5" r="1.5" />
              <path d="m4 18 5-4.500 3 2.500 4-4 5 4.500" />
            </svg>
          </button>
          <button
            type="button"
            className="share-status-tool"
            aria-label={t("status.screenAdd")}
            title={t("status.screenAdd")}
            disabled={deck.screens.length >= STATUS_SCREENS_MAX}
            onClick={openNewScreen}
          >
            <YvIcon name="add" opsz={24} />
          </button>
          <button
            type="button"
            className="share-status-cta"
            disabled={busy || !toShare.length}
            aria-busy={busy || undefined}
            onClick={() => void share()}
          >
            <YvIcon name="ios_share" opsz={20} />
            <span>
              {toShare.length > 1
                ? t(busy ? "status.makingMany" : "status.shareMany", { n: toShare.length })
                : t(busy ? "status.making" : "status.share")}
            </span>
          </button>
        </div>
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            /* Permite voltar a escolher a mesma foto. */
            e.target.value = "";
            void pickPhoto(file);
          }}
        />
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
            if (id === "badge") focusNext.current = "category";
            patch({ anchor: id });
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
            patch({ marker: id });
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
              closeList();
              if (!headingOn) focusNext.current = "heading";
              patch({ headingOn: !headingOn });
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
