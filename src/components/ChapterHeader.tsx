type ChapterHeaderProps = {
  /** Título principal — ex.: "Actes 1". */
  titulo: string;
  /** Tempo estimado — ex.: "4 min de lecture" (capitalização normal). */
  tempoLeitura?: string;
  className?: string;
};

/**
 * Cabeçalho editorial compacto do capítulo (linha única):
 * título serifado à esquerda · "4 min de lecture" à direita.
 * Em ecrã estreito quebra para título em cima e metadados por baixo.
 * Estilos em `.chapter-header*` (index.css).
 */
export function ChapterHeader({
  titulo,
  tempoLeitura,
  className = "",
}: ChapterHeaderProps) {
  return (
    <header className={`chapter-header${className ? ` ${className}` : ""}`}>
      <h1 className="chapter-header-title">{titulo}</h1>
      {tempoLeitura ? (
        <p className="chapter-header-meta">
          <span className="chapter-header-kicker">{tempoLeitura}</span>
        </p>
      ) : null}
    </header>
  );
}
