/**
 * Texto em estatuto (estilo Status do WhatsApp), aberto pela folha Partager.
 * Ecrã inteiro na cor de fundo; o texto escreve-se no meio, numa caixa 9:16
 * com as mesmas medidas da imagem (1080×1920), portanto o que se vê é o que
 * se partilha (só fundo e texto, sem marca). Cima: ✕, cor, fonte (toque
 * troca, como o « T » do WhatsApp) e alinhamento. Baixo: tamanho e
 * « Partager l’image ». A cor abre a mesma roda de cores das marcas
 * (CircularColorEditor, variante « panel »): o fundo muda ao vivo; « OK »
 * fica com ela, ✕ / Escape / voltar repõem a anterior.
 * « IA » (só com acesso à IA): o painel StatusTextAssist lê o texto e sugere
 * correções / versões; aplicar uma troca o texto e oferece « Annuler ».
 * O texto encolhe sozinho quando não cabe. O último estilo fica lembrado.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useUiLocale } from "../i18n/UiLocaleContext";
import { useBackLayer } from "../hooks/useBackLayer";
import { useResolvedUiTheme } from "../hooks/useResolvedUiTheme";
import { CircularColorEditor } from "./CircularColorEditor";
import { StatusTextAssist } from "./StatusTextAssist";
import { useAiStudyAccess } from "../features/ai-study/data/aiStudyAccess";
import { YvIcon } from "./YvIcon";
import { shareVersePayload } from "../shareVerse";
import {
  layoutStatusText,
  nextOf,
  STATUS_ALIGNS,
  STATUS_FONTS,
  STATUS_H,
  STATUS_INNER_W,
  STATUS_MAX_CHARS,
  STATUS_MAX_TEXT_H,
  STATUS_PAD_TOP,
  STATUS_SIZE_MAX,
  STATUS_SIZE_MIN,
  STATUS_W,
  statusFont,
  statusTextColor,
  type StatusAlign,
  type StatusStyle,
} from "../shareStatusLayout";
import {
  canvasStatusMeasure,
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
  const uiTheme = useResolvedUiTheme();
  /** Painel da IA aberto (exclusivo com a roda). */
  const [assistOpen, setAssistOpen] = useState(false);
  /** Texto antes da última versão aplicada pela IA (« Annuler »). */
  const [undoText, setUndoText] = useState<string | null>(null);
  const aiAllowed = useAiStudyAccess();
  const boxRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useBackLayer(true, onClose);
  /* Por cima do editor: a roda fecha primeiro (repõe a cor). */
  useBackLayer(wheel != null, () => setWheel(null));
  useBackLayer(assistOpen, () => setAssistOpen(false));

  const font = statusFont(style.font);
  const bg = wheel ?? style.color;
  const fg = statusTextColor(bg);

  useEffect(() => writeStatusStyle(style), [style]);

  /* Medidas só são certas com a fonte carregada: volta a medir depois. */
  useEffect(() => {
    let alive = true;
    void loadStatusFont(font).then(() => alive && setFontTick((n) => n + 1));
    return () => {
      alive = false;
    };
  }, [font]);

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

  const measure = useMemo(() => canvasStatusMeasure(font), [font]);
  const layout = useMemo(
    () => layoutStatusText(text, measure, style.size, font.lineHeight),
    // fontTick: medir de novo quando a fonte acaba de carregar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [text, measure, style.size, font.lineHeight, fontTick],
  );
  const scale = boxW / STATUS_W;

  /* Altura do campo = conteúdo (fica centrado na caixa). */
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text, layout.px, scale, style.font, style.align]);

  const update = (patch: Partial<StatusStyle>) => {
    setMsg(null);
    setStyle((s) => ({ ...s, ...patch }));
  };

  async function share() {
    if (busy || !text.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const blob = await renderStatusImage(text, style);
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
          if (wheel != null) setWheel(null);
          else if (assistOpen) setAssistOpen(false);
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
              setAssistOpen(false);
              setWheel((w) => (w == null ? style.color : null));
            }}
          >
            <span className="share-status-color-dot" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="share-status-tool is-font"
            aria-label={t("status.font", { font: font.label })}
            style={{ fontFamily: font.family, fontWeight: font.weight }}
            onClick={() => update({ font: nextOf(STATUS_FONTS, font).id })}
          >
            {font.label}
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

      <div className="share-status-stage" onClick={() => areaRef.current?.focus()}>
        <div ref={boxRef} className="share-status-box">
          <div
            className="share-status-text"
            style={{
              top: pct(STATUS_PAD_TOP, STATUS_H),
              height: pct(STATUS_MAX_TEXT_H, STATUS_H),
              width: pct(STATUS_INNER_W, STATUS_W),
            }}
          >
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
              }}
              onChange={(e) => {
                setMsg(null);
                setUndoText(null);
                setText(e.target.value);
              }}
            />
          </div>
        </div>
      </div>

      <footer className="share-status-foot">
        {assistOpen ? (
          <StatusTextAssist
            text={text}
            onClose={() => setAssistOpen(false)}
            onApply={(next) => {
              setUndoText(text);
              setText(next.slice(0, STATUS_MAX_CHARS));
              setAssistOpen(false);
              setMsg({ text: t("status.ai.applied") });
            }}
          />
        ) : wheel != null ? (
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
            {undoText != null ? (
              <button
                type="button"
                className="share-status-undo"
                onClick={() => {
                  setText(undoText);
                  setUndoText(null);
                  setMsg(null);
                }}
              >
                {t("status.ai.undo")}
              </button>
            ) : null}
          </p>
        ) : !layout.fits ? (
          <p className="share-status-msg" role="status">
            {t("status.tooLong")}
          </p>
        ) : null}
        <div className="share-status-actions">
          {aiAllowed ? (
            <button
              type="button"
              className="share-status-ai"
              disabled={!text.trim()}
              aria-label={t("status.ai.title")}
              title={text.trim() ? t("status.ai.title") : t("status.ai.empty")}
              onClick={() => {
                setWheel(null);
                setMsg(null);
                setAssistOpen(true);
              }}
            >
              <YvIcon name="sparkle" filled opsz={20} />
              <span>{t("status.ai")}</span>
            </button>
          ) : null}
          <button
            type="button"
            className="share-status-cta"
            disabled={busy || !text.trim()}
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
    </div>,
    document.body,
  );
}
