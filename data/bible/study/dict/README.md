# Diksyonè Kreyòl Vilsen — dados (desligado da app)

> **Desligado do leitor HT98.** As definições são de uso geral e ficam fora do
> contexto bíblico, por isso a app não carrega este dicionário. Os dados e os
> scripts ficam guardados aqui para uso futuro.

| Ficheiro | Conteúdo |
|----------|----------|
| `ht-vilsen.json` | 10 773 entradas `[id, lema, pos, gloss]` (sem o campo `raw`) |
| `ht-aliases.json` | Grafia HT98 → lema do dicionário (pares verificados à mão) |

## Fonte e direitos

- *Diksyonè Kreyòl Vilsen*, 3yèm edisyon — Féquière Vilsaint & Maude Heurtelou.
  © Educa Vision Inc. (1997, 2003, 2007, 2009), ISBN 978-1-58432-435-5. Todos os direitos reservados.
- Digitalização e OCR: repositório privado `clevencode/dicvilsen` (`data/entries.json`,
  ortografia IPN; os glosses podem conter ruído de OCR).
- Se voltar a ser usado na app: só sem fins lucrativos, público restrito e sem indexação,
  com a atribuição visível em cada definição. Qualquer mudança de distribuição (loja, uso
  comercial) exige rever esta decisão com o editor.

## Regenerar

```powershell
npm run dict:import
```

(Usa `gh api` sobre o repo privado; alternativa: `npm run dict:import -- --from ..\dicvilsen\data\entries.json`.)

## Reconstrução a partir do Creo.txt (trabalho parado)

`npm run dict:rebuild -- --creo <Creo.txt>` separa as duas colunas de cada página
do OCR só pelo texto (`scripts/dict-ocr/`) e gera o relatório
`docs/review/dicvilsen-rebuild-report.md`; `--write` aplicaria as entradas de
confiança alta. Estado quando parou: 84/85 linhas na coluna certa na página 131
(`npm run test:dict-rebuild`); numa amostra de 25 entradas de confiança alta, 3 a 5
ainda tinham texto de outra entrada. Nunca foi aplicado (`ht-vilsen.json` sem mudanças).
