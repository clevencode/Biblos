/**
 * Gaveta IA → « Versets lus récemment »: últimas leituras do leitor (histórico de
 * atividade, o mesmo do painel Histórico), numa linha cada. Tocar abre o
 * versículo no leitor, com « Retourner à IA ». Nome do livro na versão da
 * leitura (HT98 « Jenèz », S21 « Genèse »).
 */
import { useEffect, useState } from "react";
import { useUiLocale } from "../../../i18n/UiLocaleContext";
import { YvIcon } from "../../../components/YvIcon";
import {
  listBibleReadingHistory,
  subscribeActivity,
} from "../../../activityLog";
import { toReadingHistoryItem } from "../../../bible/readingHistoryRepository";
import type { ReadingHistoryItem } from "../../../bible/readingScope";
import { resolveBookDisplay } from "../../../bible/bibleCatalogRepository";

/** Linhas visíveis (a lista completa vive no Histórico do leitor). */
const RECENT_LIMIT = 6;

function recentItems(): ReadingHistoryItem[] {
  const seen = new Set<string>();
  const items: ReadingHistoryItem[] = [];
  for (const event of listBibleReadingHistory()) {
    const item = toReadingHistoryItem(event);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
    if (items.length === RECENT_LIMIT) break;
  }
  return items;
}

/** « Jenèz 3.2 » / « Genèse 3 » — nunca o código USFM. */
function verseHistoryLabel(item: ReadingHistoryItem): string {
  const stored = item.localizedBookName.trim();
  const book =
    stored && stored.toUpperCase() !== item.usfm.toUpperCase()
      ? stored
      : resolveBookDisplay(item.usfm);
  return item.verse != null
    ? `${book} ${item.chapter}.${item.verse}`
    : `${book} ${item.chapter}`;
}

type Props = {
  /** Gaveta aberta: relê o histórico (leituras feitas entretanto). */
  open: boolean;
  onOpenVerse: (item: ReadingHistoryItem) => void;
};

export function AiVerseHistory({ open, onOpenVerse }: Props) {
  const { t } = useUiLocale();
  const [items, setItems] = useState<ReadingHistoryItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setItems(recentItems());
    return subscribeActivity(() => setItems(recentItems()));
  }, [open]);

  if (!items.length) return null;

  return (
    <section className="ai-drawer-section">
      <h2 className="ai-drawer-label">{t("aiHistory.verses")}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="ai-drawer-row"
              onClick={() => onOpenVerse(item)}
            >
              <YvIcon name="history" opsz={20} className="ai-drawer-row-icon" />
              <span className="ai-drawer-row-label">
                <span className="ai-drawer-ref">{verseHistoryLabel(item)}</span>
                {item.versionId !== "s21" ? (
                  <span className="ai-drawer-snippet">
                    {" "}
                    · {item.versionBadge}
                  </span>
                ) : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
