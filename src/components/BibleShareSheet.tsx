import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { YvIcon } from "./YvIcon";
import {
  buildPlanShareCaption,
  buildShareText,
  buildShareUrl,
  copyShareCaption,
  renderPlanShareBlob,
  shareVersePayload,
} from "../shareVerse";
import { renderVerseShareImage, type VerseShareImageInput } from "../shareVerseImage";

export type BibleShareSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Racine lecture : synchronise la réserve de scroll du passage avec la hauteur du sheet. */
  layoutRootRef?: RefObject<HTMLElement | null>;
  /** `plan` = cartão + texte du plan entier ; `verse` = verset sélectionné. */
  mode?: "verse" | "plan";
  refLabel: string;
  verseText: string;
  usfm: string;
  accentHex?: string | null;
  /**
   * Modo `verse`: imagem gerada com as preferências atuais do leitor (tema,
   * fonte, alinhamento, exibição, marcas) — sem opções de estilo na folha.
   */
  verseCard?: VerseShareImageInput | null;
  planTitle?: string;
  planDescription?: string;
  planMeta?: string;
  /** Id du plan dans Biblos (lien ?plan=). */
  planId?: string | null;
};

export function BibleShareSheet({
  open,
  onClose,
  mode = "verse",
  refLabel,
  verseText,
  usfm,
  accentHex,
  verseCard = null,
  planTitle = "",
  planDescription = "",
  planMeta = "",
  planId = null,
  layoutRootRef,
}: BibleShareSheetProps) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const planTextRef = useRef<string>("");
  const planUrlRef = useRef<string>("");
  const objectUrlRef = useRef<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const isPlan = mode === "plan";
  const displayLabel = isPlan
    ? planTitle.trim() || refLabel || "Plan de lecture"
    : refLabel;

  useLayoutEffect(() => {
    const root = layoutRootRef?.current;
    const sheet = sheetRef.current;
    if (!root) return;
    if (!open || !sheet) {
      root.style.removeProperty("--bible-share-sheet-measured-h");
      return;
    }
    const apply = () => {
      root.style.setProperty("--bible-share-sheet-measured-h", `${sheet.offsetHeight}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(sheet);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--bible-share-sheet-measured-h");
    };
  }, [open, layoutRootRef, previewUrl, previewBusy, previewError, msg, isPlan]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      blobRef.current = null;
      planTextRef.current = "";
      planUrlRef.current = "";
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      setPreviewUrl(null);
      setPreviewError(null);
      setMsg(null);
      setPreviewBusy(false);
      setCopyBusy(false);
      setShareBusy(false);
      return;
    }

    let cancelled = false;
    setPreviewBusy(true);
    setPreviewError(null);
    setMsg(null);

    void (async () => {
      try {
        let blob: Blob;
        if (isPlan) {
          const result = await renderPlanShareBlob({
            title: planTitle || refLabel || "Plan de lecture",
            description: planDescription,
            meta: planMeta,
            planId,
            accentHex,
          });
          blob = result.blob;
          planTextRef.current = result.text;
          planUrlRef.current = result.url;
        } else {
          if (!verseCard) throw new Error("Aucun verset");
          blob = await renderVerseShareImage(verseCard);
          planTextRef.current = "";
          planUrlRef.current = "";
        }
        if (cancelled) return;
        blobRef.current = blob;
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        const href = URL.createObjectURL(blob);
        objectUrlRef.current = href;
        setPreviewUrl(href);
      } catch {
        if (!cancelled) {
          blobRef.current = null;
          setPreviewUrl(null);
          setPreviewError("Impossible de générer l’image");
        }
      } finally {
        if (!cancelled) setPreviewBusy(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    open,
    isPlan,
    refLabel,
    verseText,
    usfm,
    accentHex,
    verseCard,
    planTitle,
    planDescription,
    planMeta,
    planId,
  ]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  async function handleCopy() {
    if (copyBusy) return;
    setCopyBusy(true);
    setMsg(null);
    try {
      const result = isPlan
        ? await copyShareCaption({
            mode: "plan",
            captionText:
              planTextRef.current.trim() ||
              buildPlanShareCaption({
                title: planTitle || refLabel || "Plan de lecture",
                description: planDescription,
                meta: planMeta,
                planId,
              }),
          })
        : await copyShareCaption({
            mode: "verse",
            refLabel,
            verseText,
            usfm,
          });
      if (result.ok) {
        setMsg("Texte copié");
        return;
      }
      setMsg(result.error || "Impossible de copier le texte");
    } catch {
      setMsg("Impossible de copier le texte");
    } finally {
      setCopyBusy(false);
    }
  }

  async function handleShare() {
    if (shareBusy || !blobRef.current) return;
    setShareBusy(true);
    setMsg(null);
    try {
      if (isPlan) {
        const result = await shareVersePayload({
          title: planTitle.trim() || "Biblos",
          text: planTextRef.current,
          url: planUrlRef.current,
          file: blobRef.current,
        });
        if (result.ok) {
          setMsg(
            result.method === "clipboard"
              ? "Image copiée"
              : result.method === "download"
                ? "Image téléchargée"
                : null,
          );
          return;
        }
        if (!result.cancelled) setMsg(result.error);
        return;
      }
      const shareUrl = buildShareUrl(usfm);
      const result = await shareVersePayload({
        title: refLabel.trim() || "Biblos",
        text: buildShareText(refLabel, verseText, shareUrl),
        url: shareUrl,
        file: blobRef.current,
      });
      if (result.ok) {
        setMsg(
          result.method === "clipboard"
            ? "Image copiée"
            : result.method === "download"
              ? "Image téléchargée"
              : null,
        );
        return;
      }
      if (!result.cancelled) setMsg(result.error);
    } catch {
      setMsg("Impossible de partager");
    } finally {
      setShareBusy(false);
    }
  }

  if (!open) return null;

  const canShare = Boolean(blobRef.current) && !previewBusy && !previewError;
  const canCopy = isPlan
    ? Boolean(
        planTitle.trim() ||
          planDescription.trim() ||
          planMeta.trim() ||
          displayLabel.trim(),
      )
    : Boolean(verseText.trim() || refLabel.trim());

  return (
      <div
        ref={sheetRef}
        className="bible-share-sheet is-sheet"
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
      >
        <header className="bible-share-sheet-head">
          <div className="bible-share-sheet-head-copy">
            <p id={titleId} className="bible-share-sheet-title">
              {isPlan ? "Partager le plan" : "Partager"}
            </p>
            <p className="bible-share-sheet-ref">{displayLabel}</p>
          </div>
          <button
            type="button"
            className="bible-share-sheet-close"
            onClick={onClose}
            aria-label="Fermer"
          >
            <YvIcon name="close" className="bible-share-sheet-close-icon" />
          </button>
        </header>

      <div className="bible-share-sheet-preview" aria-busy={previewBusy || undefined}>
        {previewBusy ? (
          <p className="bible-share-sheet-preview-status muted">Préparation…</p>
        ) : previewError ? (
          <p className="bible-share-sheet-preview-status" role="alert">
            {previewError}
          </p>
        ) : previewUrl ? (
          <img
            className="bible-share-sheet-card"
            src={previewUrl}
            alt={`Carte ${displayLabel}`}
          />
        ) : null}
      </div>

      <div className="bible-share-sheet-footer">
        <div className="bible-share-sheet-actions">
          <button
            type="button"
            className="bible-yv-chip bible-share-sheet-copy"
            disabled={copyBusy || !canCopy}
            onClick={() => void handleCopy()}
          >
            {copyBusy ? (
              "…"
            ) : (
              <>
                <YvIcon name="content_copy" className="bible-verse-cta-icon" />
                <span>Copier</span>
              </>
            )}
          </button>
          <button
            type="button"
            className="bible-yv-chip is-primary bible-share-sheet-share"
            disabled={shareBusy || !canShare}
            onClick={() => void handleShare()}
          >
            {shareBusy ? (
              "…"
            ) : (
              <>
                <YvIcon name="ios_share" className="bible-verse-cta-icon" />
                <span>Partager</span>
              </>
            )}
          </button>
        </div>
        {msg ? <p className="bible-share-sheet-msg">{msg}</p> : null}
      </div>
      </div>
  );
}
