# Imagem de partilha do versículo — guia de implementação

> Guia autossuficiente: permite implementar (ou continuar) esta funcionalidade
> sem depender de quem a desenhou. Branch: `feat/share-verse-image` (não vai para
> `master` antes de revisão). Desenho validado no laboratório
> `share-card-lab.html` (removido no fim da implementação — ver histórico git
> da branch, commits `chore(dev): …`).

## 1. Objetivo

Ao tocar **Pataje / Partager** com versículos selecionados, o Biblos gera uma
imagem PNG que é **o próprio leitor em miniatura** e abre a folha de partilha
(pré-visualização + « Partager » / « Copier »). **Sem botões de personalização**:
tudo vem das preferências atuais do utilizador (partilha rápida).

## 2. Decisões tomadas (não reabrir sem o dono do produto)

| Tema | Decisão |
|---|---|
| Cabeçalho | Só o título da seleção na **fonte de leitura**, a negrito, como `ChapterHeader` (ex.: `Jean 3.16`, `Jean 3.16-18`, `Jean 3.16, 18`). **Sem** legenda « Livro N · versão ». Traço fino por baixo. |
| Corpo | Versículos na **fonte de leitura** do utilizador, com número em expoente. |
| Estilo da seleção | Se **todos** os versículos selecionados têm marca (cor) → **realce** com a cor de cada um (tinta a 64 % sobre o fundo, como no leitor). Senão → **sublinhado** do leitor. |
| Fundo / cores | Tema atual (claro / escuro). |
| Alinhamento | O do leitor: `left` ou `justify`. |
| Exibição | O do leitor: `verses` (um bloco por versículo) ou `paragraphs` (texto corrido). |
| Formato | **Automático**: o mais pequeno em que o texto cabe ao tamanho base — `1:1` (1080×1080) → `4:5` (1080×1350) → `9:16` (1080×1920). O **story é o máximo**. |
| Texto que não cabe | No story a letra encolhe até ao mínimo; se ainda não couber, ficam **só versículos inteiros** (nunca cortados a meio, **sem esbatido nem sobreposição**). O título descreve os versículos mostrados e o rodapé diz o resto: `+ 7 versets (7-13) · suite dans Biblos`. |
| Marca | `BIBLOS` em maiúsculas, **Unbounded 900** (tipografia oficial da marca), no rodapé à direita. |
| Fontes de leitura | As 5 atuais + **Newsreader** (alternativa gratuita, OFL, ao Azurio — o Azurio da Narrow Type é pago: licenças App + Web; desconto para sem fins lucrativos). |

## 3. Especificação visual (pixels a 1080 de largura)

O laboratório media o cartão a 360 px de largura; tudo abaixo é ×3.

| Elemento | Valor |
|---|---|
| Padding do cartão | topo 84 · lados 66 · fundo 60 |
| Título | fonte de leitura, 700, 84 px, `line-height` 1.15, `letter-spacing` −0.02em; padding vertical 54 |
| Traço sob o título / sobre o rodapé | 3 px, cor `rule` do tema |
| Área do texto | padding vertical 54; texto alinhado ao centro vertical quando sobra espaço |
| Texto | base **63 px** (21 px no lab), mínimo **39 px** (13 px), `line-height` da fonte (`bibleFontOption(id).lineHeight`) |
| Número do versículo | 0.62 em, peso 600, cor `meta`, expoente; margem direita 0.25 em |
| Entre versículos (modo `verses`) | 0.45 em |
| Realce | retângulo por linha, padding 0.05em × 0.1em, raio 0.15em, cor `mix(cor da marca adaptada ao tema 64 %, transparente)` |
| Sublinhado | espessura da fonte (≈ 0.06 em), offset 0.2 em, cor `mix(accent 55 %, texto)` |
| Rodapé | padding-top 36; à esquerda o aviso « + N versets (a-b) · suite dans Biblos » (Outfit 500, 33 px, cor `meta`); à direita `BIBLOS` (Unbounded 900, 45 px, maiúsculas, cor `text`) |

Paleta por tema (tokens de `src/index.css`):

| Token | Escuro | Claro |
|---|---|---|
| `bg` | `#0d1117` | `#ffffff` |
| `text` | `#f0f6fc` | `#0d1117` |
| `title` | `#eaeaea` | `#0d1117` |
| `meta` | `#8e929b` | `mix(#0d1117 55 %, #fff)` |
| `rule` | `#2a2d35` | `mix(#0d1117 14 %, #fff)` |
| `accent` | `--accent` do tema | `--accent` do tema |

## 4. Algoritmo de composição (canvas)

1. **Entrada**: `{ title, verses: [{number, text, markHex?}], theme, font:{cssFamily, lineHeight}, align, display, brand }`.
2. **Fontes**: `ensureBibleFontLoaded(id)` + `document.fonts.load()` da fonte de leitura (400 e 700) e de `Unbounded 900` antes de medir.
3. **Layout de texto** (próprio, `measureText`): tokens = palavras com estilo do versículo; número do versículo é um token menor. Quebra gulosa por largura. Parágrafo = cada versículo (`verses`) ou o texto todo (`paragraphs`). `justify`: distribui o espaço que sobra pelos espaços da linha, exceto na última linha de cada parágrafo.
4. **Formato**: mede a altura do texto ao tamanho base; escolhe o primeiro formato com `altura ≤ espaço útil` (altura do formato − cabeçalho − rodapé − paddings). Se nenhum: story, e reduz o tamanho em passos de 1.5 px até caber ou até ao mínimo.
5. **Versículos inteiros**: se ao mínimo ainda não cabe, mantém os primeiros versículos cuja última linha termina dentro do espaço (pelo menos 1), refaz o título com esses números e escreve o aviso do rodapé.
6. **Desenho**: fundo → título → traço → (realces) → texto/números → (sublinhados) → traço → aviso + marca. `toBlob("image/png")`.

## 5. Ficheiros

| Ficheiro | O quê |
|---|---|
| `src/shareVerseCard.ts` | Novo `renderVerseShareCard(input)` com o desenho acima (substitui o cartão escuro antigo; `renderPlanShareCard` fica). |
| `src/shareVerse.ts` | `shareVerseDirect` passa a receber o input novo. |
| `src/components/BibleShareSheet.tsx` | Recebe `card: VerseShareCardInput` (modo verso) em vez de `refLabel/verseText/accentHex` para o desenho. |
| `src/components/BibleReaderView.tsx` | Monta o input a partir do estado do leitor (tema, fonte, alinhamento, exibição, marcas de `useVerseMarksStore`) e o botão **Partager** abre a folha (`setShareSheetOpen(true)`). |
| `src/typography/bibleFonts.ts` + `src/i18n/uiCopy.ts` | Fonte `newsreader` (`@fontsource-variable/newsreader`), rótulo e descrição FR/HT. |
| `src/typography/fonts.ts` ou o módulo do cartão | `@fontsource/unbounded/900.css` (marca). |
| `share-card-lab.html`, `src/dev/` | Removidos (o laboratório só servia o desenho). |

## 6. Passos

1. `npm install @fontsource/unbounded @fontsource-variable/newsreader`.
2. Fonte de leitura `newsreader`: tipo `BibleFontId`, `BIBLE_FONT_OPTIONS` (`cssFamily: '"Newsreader Variable", Newsreader, Georgia, serif'`, `lineHeight: 1.65`), `LOADERS`, rótulos `bible.font.newsreader.label/desc` em FR e HT. Verificar o menu (6.º botão).
3. Marca: importar `@fontsource/unbounded/900.css` onde o cartão é gerado (carregamento só quando se partilha).
4. Reescrever `renderVerseShareCard` (secções 3 e 4). Funções puras de layout testáveis em Node (sem canvas): `selectionTitle`, `chooseFormat`, `visibleVerses`.
5. Teste `scripts/test-share-card-layout.ts` (+ `npm run test:share-card-layout`): títulos (`16`, `16-18`, `16, 18`), escolha de formato com medidor falso, corte por versículos inteiros e texto do rodapé.
6. Ligar no leitor: botão Partager → folha com pré-visualização; « Partager » usa o PNG + legenda (`buildShareText`).
7. Verificar no browser (preview `dev`): escuro/claro, 6 fontes, esquerda/justificado, versets/paragraphes, marcado/não marcado, 1 / 3 / 13 versículos. Sem erros na consola.
8. `npm run build`, `test:version-switch`, `test:study-nav`, `test:passage-viewstate`, `test:share-card-layout`.
9. Remover o laboratório; commit manual (ver regras do projeto: nunca commit automático).

## 7. Critérios de aceitação

- [ ] O botão Partager do painel do versículo abre a folha com a imagem (sem opções de estilo).
- [ ] A imagem segue tema, fonte, alinhamento e exibição atuais do leitor.
- [ ] Versículos todos marcados → realce na cor de cada um; senão sublinhado.
- [ ] 1 versículo curto → 1:1 ou 4:5; muitos → 9:16; nunca maior que 9:16.
- [ ] Nada cortado a meio, sem esbatido; título e rodapé coerentes com o que aparece.
- [ ] `BIBLOS` em Unbounded 900; Newsreader disponível no menu de fontes.
- [ ] Build e testes verdes.

## 8. Estado atual (onde o trabalho parou)

Branch `feat/share-verse-image`. `npx tsc --noEmit` limpo.

**Feito**

- [x] Passo 1 — `@fontsource/unbounded` e `@fontsource-variable/newsreader` instalados (`package.json`).
- [x] Passo 2 — fonte de leitura `newsreader` em `src/typography/bibleFonts.ts` (opção + loader) e rótulos FR/HT em `src/i18n/uiCopy.ts` (`bible.font.newsreader.*`). Ainda **não verificada no browser**.
- [x] Passos 3–4 — `src/shareVerseImage.ts` (novo): `renderVerseShareImage(input)` + funções puras `verseRanges`, `shareCardTitle`, `planShareCard`, `hiddenRange`. Carrega Unbounded 900 ao gerar. Ainda **não verificado no browser**.
- [x] Cartão antigo removido de `src/shareVerseCard.ts` (só fica `renderPlanShareCard`) e `shareVerseDirect` removido de `src/shareVerse.ts` (não tinha uso).
- [x] `src/components/BibleShareSheet.tsx`: nova prop `verseCard?: VerseShareImageInput | null`; no modo `verse` a pré-visualização usa `renderVerseShareImage(verseCard)`.

**Atualização:** os passos 1 (ligação no leitor: `shareVerseCard` + botão
Partager → `setShareSheetOpen(true)`) e as chaves i18n `share.cardMore` /
`share.cardMoreOne` (FR/HT) **já estão feitos**; `tsc` limpo. Continuar no
passo 2 (teste). As chaves `verse.shareCopied` / `verse.shareFailed` ficaram
sem uso no leitor — remover se a folha não as usar.

**Falta**

1. ~~**Ligar no leitor**~~ (feito) (`src/components/BibleReaderView.tsx`):
   - Hoje nada abre a folha (`setShareSheetOpen(true)` não existe) e o botão **Partager** do painel do versículo (`renderVerseActionsToolbar`, botão `bible-share-verse`) chama `sharePlainText`. Trocar o `onClick` por `setShareSheetOpen(true)` (a folha já tem « Partager » com PNG + legenda e « Copier »).
   - Montar o input e passá-lo ao `<BibleShareSheet … verseCard={shareVerseCard} />` (o componente está perto do fim do JSX, com `mode={shareMode}`):

     ```tsx
     // imports: bibleFontOption (../typography/bibleFonts), useVerseMarksStore
     // (../store/useVerseMarksStore), type VerseShareImageInput (../shareVerseImage)
     const shareVerseCard = useMemo<VerseShareImageInput | null>(() => {
       if (!selectedVerses.length || !passage?.verses) return null;
       const marks = useVerseMarksStore.getState().byVerse;
       const font = bibleFontOption(bibleFont);
       return {
         bookTitle: selectedBook?.title ?? bookId,
         chapter: chapterId,
         verses: passage.verses
           .filter((v) => selectedVerses.includes(v.number))
           .map((v) => ({ number: v.number, text: v.text, markHex: marks[v.number] ?? null })),
         theme: uiTheme,
         fontFamily: font.cssFamily,
         lineHeight: font.lineHeight,
         align: textAlign,
         display: displayMode,
         lang: bibleVersionDef(textVersion).languageCode,
         moreLabel: (n, range) => t(n > 1 ? "share.cardMore" : "share.cardMoreOne", { n, range }),
       };
     }, [selectedVerses, passage?.verses, selectedBook?.title, bookId, chapterId,
         uiTheme, bibleFont, textAlign, displayMode, textVersion, t]);
     ```
   - i18n novo em `src/i18n/uiCopy.ts` (tipo + FR + HT):
     `share.cardMore` FR « + {n} versets ({range}) · suite dans Biblos » / HT « + {n} vèsè ({range}) · kontinye nan Biblos »;
     `share.cardMoreOne` FR « + 1 verset ({range}) · suite dans Biblos » / HT « + 1 vèsè ({range}) · kontinye nan Biblos ».
     (Confirmar os nomes das variáveis no leitor: `uiTheme`, `bibleFont`, `textAlign`, `displayMode`, `selectedBook`, `passage`, `selectedVerses`, `t`.)
2. **Teste** `scripts/test-share-card-layout.ts` + script `"test:share-card-layout": "npx --yes tsx scripts/test-share-card-layout.ts"` em `package.json`:
   `verseRanges([16,17,18]) === "16-18"`, `verseRanges([16,18]) === "16, 18"`; `planShareCard` com `heightAt = (px, n) => n * px * 4` e salas fixas → escolhe `square`/`portrait`/`story` corretamente, encolhe até 39 e depois reduz `shown`; `hiddenRange`.
3. **Verificar no browser** (preview `dev` de `.claude/launch.json`): menu com 6 fontes (Newsreader); selecionar 1, 3 e 13 versículos → Partager → pré-visualização. Conferir escuro/claro, esquerda/justificado, versets/paragraphes, versículos marcados (realce) e não marcados (sublinhado), formato automático, corte por versículos inteiros com rodapé, `BIBLOS` em Unbounded. Sem erros na consola.
4. **Remover o laboratório**: `share-card-lab.html` e `src/dev/` (e a entrada `dev-5174` de `.claude/launch.json`, se não for precisa).
5. `npm run build`, `test:version-switch`, `test:study-nav`, `test:passage-viewstate`, `test:share-card-layout`.
6. Commit manual (bloco PowerShell); **não** fazer merge em `master` sem revisão.

## 9. Prompt pronto a usar (para outra pessoa / outra IA)

```text
Projeto: BiblosApp (Vite + React 19 + TypeScript + Capacitor), em
C:\Users\Clevy\Projects\BiblosApp. Branch: feat/share-verse-image (não fazer
merge em master). Comunicar em português. Nunca fazer git commit: terminar com
um bloco PowerShell `git add …` + `git commit -m @" … "@` para o utilizador.

Tarefa: implementar a imagem de partilha do versículo segundo
docs/plans/share-verse-image.md (ler o ficheiro inteiro primeiro). Resumo:
- PNG = leitor em miniatura: título da seleção na fonte de leitura (sem legenda),
  versículos na fonte de leitura com o estilo da seleção (realce da cor se todos
  marcados, senão sublinhado), fundo do tema, alinhamento e exibição do leitor.
- Formato automático 1:1 → 4:5 → 9:16 (máximo); no story a letra encolhe até
  39 px; se não couber, só versículos inteiros + rodapé « + N versets (a-b) ·
  suite dans Biblos ». Sem esbatido.
- Marca BIBLOS em Unbounded 900 (@fontsource/unbounded). Nova fonte de leitura
  Newsreader (@fontsource-variable/newsreader) no menu ao lado das 5 atuais.
- Sem botões de personalização: o botão Partager do painel do versículo abre
  BibleShareSheet com a pré-visualização e « Partager » / « Copier ».
Já está feito parte do trabalho: ver a secção 8 « Estado atual » e continuar
pela lista « Falta » (ligar no leitor, i18n, teste, verificação no browser,
remover o laboratório, build + testes). Critérios de aceitação: secção 7.
```
