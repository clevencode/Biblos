# Apócrifos — versão « Apocryphes » (teste)

> **Só na branch `test/livro-enoque`.** O `stage-bible-assets.mjs` copia os `.json`
> desta pasta para `public/bible/apocrypha/`, e a app mostra a versão **APOC — Apocryphes**
> no menu (Version), ao lado de S21 e HAT98 (`src/bible/apocrypha.ts`).
> Sem pesquisa por palavra, sem áudio nem referências cruzadas; o versículo do dia usa a S21.

| Ficheiro | Conteúdo |
|----------|----------|
| `eno-martin1906.json` | Livro de Enoque (1 Enoque), 108 capítulos, 1060 versículos, em francês |

## Fonte

*Le Livre d'Hénoch*, traduit sur le texte éthiopien par François Martin, L. Delaporte,
J. Françon, R. Legris, J. Pressoir (Paris, Letouzey et Ané, 1906), na série
*Documents pour l'étude de la Bible — Les Apocryphes de l'Ancien Testament*.

- Obra de 1906; François Martin morreu em 1917. **Antes de publicar**, confirmar as
  datas dos coautores para garantir o domínio público.
- Texto digital: OCR automático (`lelivredhnoch00mart.txt`, não revisto contra o scan).
  Os erros de letras do OCR passam para o JSON tal como estão.

## Formato

O dos livros do Biblos (`{ usfm, title, chapters: [{ chapter, verses: [{ number, text }] }] }`),
com dois campos a mais:

- `chapters[].heading` — título que Martin dá a cada capítulo (não faz parte do texto);
- `sections[]` — partes do livro (`Introduction`, `Ire partie`… `Appendice`) e o capítulo
  onde cada uma começa.

Só o texto da tradução: sem cabeçalhos de página, sem aparato crítico (variantes etíopes
e gregas), sem comentário e, no apêndice (CVI), sem a coluna latina paralela. Os sinais
`< >` (restituições) saem; ficam `[ ]` (interpolações) e `( )` (palavras dos tradutores).
O bloco XCI, 12–17, que Martin imprime depois de XCIII, volta ao capítulo XCI.

## Regenerar

```powershell
npm run henoch:import -- --src "C:\Users\Clevy\Downloads\lelivredhnoch00mart_ocr\lelivredhnoch00mart.txt" --write
npm run test:henoch-import
```

Sem `--write` só valida e gera o relatório `docs/review/henoch-import-report.md`
(capítulos, versículos por capítulo e avisos a rever contra o scan).
