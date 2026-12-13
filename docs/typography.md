# Tipografia (gratuita / OFL)

Pilha alinhada ao visual actual: pílulas suaves, acento dourado (`#c4a574`), ícones coolicons em traço fino.

| Papel | Família | Licença | Uso no Biblos |
|-------|---------|---------|----------------|
| UI | **Activ Grotesk** (Dalton Maag) se instalada no aparelho — uso pessoal; senão [Hanken Grotesk](https://fonts.google.com/specimen/Hanken+Grotesk) Variable | comercial / OFL-1.1 | tabs, botões, títulos, labels |
| Leitura | [Source Serif 4](https://fonts.google.com/specimen/Source+Serif+4) Variable | OFL-1.1 | versículos, planos, corpo longo |
| Mono | [JetBrains Mono](https://www.jetbrains.com/lp/mono/) Variable | OFL-1.1 | IDs, snippets técnicos |

## Tokens CSS

Definidos em `src/index.css` (app) e `brand/tokens.css` (marca):

- `--font-ui`, `--font-read`, `--font-bible`, `--font-mono`
- Escala: `--type-display-*` … `--type-caption-*`
- Classes utilitárias: `.type-title`, `.type-body`, `.type-label`, etc.

## Carregamento

`src/typography/fonts.ts` importa pacotes `@fontsource-variable/*` (auto-host, `font-display: swap`).

## Porque este par

- **Activ Grotesk → Hanken Grotesk** — a UI pede a Activ Grotesk pelo nome (instalada no sistema, uso pessoal, não é distribuída com a app); sem ela, usa a Hanken Grotesk Variable (grotesca livre de desenho próximo), servida de `public/fonts` e pré-carregada no `index.html`. A pilha está em `--font-ui` (CSS) e `UI_FONT_STACK` (`src/typography/uiFont.ts`, canvas). Para servir a Activ Grotesk com a app: pôr os `.woff2` em `public/fonts/` e acrescentar um `@font-face` « Activ Grotesk » no `index.html`.
- **Source Serif 4** — serif contemporânea pensada para ecrã; contraste claro com a UI sem parecer “app corporativa”.
- Ambas são **gratuitas** e não exigem conta Adobe nem fontes de sistema pagas.

## Adicionar peso ou itálico

Com variáveis, use `font-weight` / `font-style: italic` em CSS — não é preciso novo `@import` por peso.
