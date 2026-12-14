# Erros que escaparam — e o que passa a apanhá-los

Cada linha: data · commit · criticidade · sintoma · causa · porque escapou ·
nova verificação. Ler antes de mexer numa área que já tem entradas.

- 2026-12-14 · `73408f6` · Alta · teste `ai-study` falhava no `master`
  (`ERR_UNKNOWN_FILE_EXTENSION .css`) · import de CSS num componente lido
  pelos testes Node · o portão correu, mas o push foi feito à parte do
  resultado · **portão bloqueante**: commit/push só na cadeia `&&` que exige
  « SEM REGRESSÃO » (corrigido em `5231354`).
- 2026-12-14 · `40b2bda` → corrigido em `a624e82` · Média · no chat IA, texto
  e bolhas das respostas antigas cortados à direita · `contain-intrinsic-size:
  auto 360px` (valor único) fixava também a **largura** das trocas fora do
  ecrã · a verificação visual só olhou para a última troca (sempre viva) numa
  conversa curta · **headless**: conversa longa com itens fora do ecrã +
  medição de overflow horizontal a 360px; em CSS usar
  `contain-intrinsic-block-size` (só altura).
