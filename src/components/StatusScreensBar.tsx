/**
 * Telas do texto em estatuto em miniatura (como a vista de áreas de
 * trabalho): um toque muda de tela; a que está à vista tem o ✕ para a tirar.
 * As miniaturas usam o mesmo desenho da imagem partilhada.
 */
import { memo, useEffect, useRef } from "react";
import { useUiLocale } from "../i18n/UiLocaleContext";
import { drawStatus } from "../shareStatusImage";
import { STATUS_H, STATUS_W } from "../shareStatusLayout";
import { screenContent, type StatusScreen } from "../shareStatusScreens";
import { YvIcon } from "./YvIcon";

/** Largura desenhada: ~2,5× a do ecrã, nítida em densidades altas. */
const THUMB_W = 90;

const StatusThumb = memo(function StatusThumb({ screen }: { screen: StatusScreen }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    const photo = screen.photo && { photo: screen.photo, frame: screen.frame };
    const el = ref.current;
    if (el) void drawStatus(el, screenContent(screen), screen.style, photo, () => alive).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [screen]);
  return <canvas ref={ref} width={THUMB_W} height={(THUMB_W * STATUS_H) / STATUS_W} aria-hidden="true" />;
});

type Props = {
  screens: readonly StatusScreen[];
  current: number;
  onSelect: (id: number) => void;
  onRemove: (id: number) => void;
};

export function StatusScreensBar({ screens, current, onSelect, onRemove }: Props) {
  const { t } = useUiLocale();
  const currentRef = useRef<HTMLDivElement>(null);

  /* Tela nova ou escolhida: a miniatura dela fica à vista na faixa. */
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);

  return (
    <div className="share-status-screens" role="group" aria-label={t("status.screens")}>
      {screens.map((screen, i) => {
        const on = screen.id === current;
        return (
          <div key={screen.id} ref={on ? currentRef : undefined} className={`share-status-screen${on ? " is-on" : ""}`}>
            <button
              type="button"
              className="share-status-screen-pick"
              aria-label={t("status.screen", { n: i + 1 })}
              aria-current={on || undefined}
              onClick={() => onSelect(screen.id)}
            >
              <StatusThumb screen={screen} />
            </button>
            {on ? (
              <button
                type="button"
                className="share-status-screen-remove"
                aria-label={t("status.screenRemove", { n: i + 1 })}
                onClick={() => onRemove(screen.id)}
              >
                <YvIcon name="close" opsz={20} />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
