# Apócrifos — versão « Apocryphes » (teste)

> **Só na branch `test/livro-enoque`.** O `stage-bible-assets.mjs` copia os `.json`
> desta pasta para `public/bible/apocrypha/`, e a app mostra a versão **APOC — Apocryphes**
> no menu (Version), ao lado de S21 e HAT98 (`src/bible/apocrypha.ts`).
> Sem pesquisa por palavra, sem áudio nem referências cruzadas; o versículo do dia usa a S21.

| Ficheiro | Conteúdo |
|----------|----------|
| `eno-martin1906.json` | Livro de Enoque (1 Enoque), 108 capítulos, 1062 versículos, em francês |
| `eno-martin1906.manifest.json` | sha256 do JSON, versículos por capítulo, revisões da fonte, excepções revistas |
| `sources/henoch-wikisource.json` | Instantâneo do Wikisource (wikitext + revisão de cada página) |
| `sources/henoch-ocr-archive.json` | Segunda leitura independente (OCR archive.org), só para validação |

## Fonte

*Le Livre d'Hénoch*, traduit sur le texte éthiopien par François Martin, L. Delaporte,
J. Françon, R. Legris, J. Pressoir (Paris, Letouzey et Ané, 1906), na série
*Documents pour l'étude de la Bible — Les Apocryphes de l'Ancien Testament*.

- Obra de 1906, alojada no Wikisource francês (que só aceita obras em domínio público
  em França). A data de morte de F. Martin varia entre fontes (1917 / 1928); em qualquer
  caso > 70 anos. **Antes de publicar**, confirmar as datas dos coautores.

## Integridade

1. **Fonte fixa** — o texto vem das páginas do Wikisource
   (`Page:Michel Martin - Livre Henoch ethiopien, Letouzey, 1906.djvu/160–446`), que separam a
   tradução do aparato crítico. O instantâneo guarda a revisão de cada página: a importação é
   reprodutível e não muda se o Wikisource mudar (`--fetch` actualiza de propósito).
2. **Âncoras** — os capítulos seguem as âncoras `{{refancre|CHnnn}}` do Wikisource, não o
   título lido por OCR (ex.: p. 274 dizia « LVIII » onde é LVII).
3. **Duas leituras** — o OCR do archive.org é comparado versículo a versículo. Só repõe
   fronteiras de versículo perdidas (quando o ponto de corte é único); as palavras lidas de forma
   diferente vão para `docs/review/henoch-import-report.md` para revisão contra o scan.
4. **Selo** — o manifesto guarda o sha256 do JSON; `npm run test:henoch-integrity` falha se o
   ficheiro for editado à mão, se a numeração tiver falhas ou se o texto tiver restos de
   aparato, marcação wiki, latim, títulos, letras ou algarismos soltos (salvo as excepções
   revistas no manifesto).

Limite: 286 das 287 páginas estão no nível 1 do Wikisource (« non corrigé »). Erros de letras
em que as duas leituras concordam não são detectáveis automaticamente; os que divergem estão
listados no relatório.

## Formato

O dos livros do Biblos (`{ usfm, title, chapters: [{ chapter, verses: [{ number, text }] }] }`),
com dois campos a mais:

- `chapters[].heading` — título que Martin dá a cada capítulo (não faz parte do texto);
- `sections[]` — partes do livro (`Introduction`, `Ire partie`… `Appendice`) e o capítulo
  onde cada uma começa.

Só o texto da tradução: sem cabeçalhos de página, sem aparato crítico (variantes etíopes
e gregas), sem comentário e, no apêndice (CVI), sem a coluna latina paralela. Os sinais
`< >` (restituições) saem; ficam `[ ]` (interpolações) e `( )` (palavras dos tradutores).
Onde Martin imprime duas colunas (cap. XXII), fica a da esquerda (tradução do etíope). O bloco XCI, 12–17, que Martin imprime depois de XCIII, volta ao capítulo XCI.

## Regenerar

```powershell
npm run henoch:import -- --write
npm run test:henoch-integrity
npm run test:henoch-import
```

Sem `--write` só valida e gera o relatório. `--fetch` volta a descarregar o Wikisource;
`--src <lelivredhnoch00mart.txt> --write` regenera a leitura OCR de referência.
