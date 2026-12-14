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
- 2026-12-14 · `558d06b` → corrigido na revisão · Crítica · nós de contexto:
  `nodes` corrompido (texto) lido como lista; mensagens com nó desconhecido
  (conversa regravada por versão antiga noutro aparelho) fora da contagem e
  da janela · `nodesOf` sem validação, `nodeOf` sem resolver órfãs · os
  testes só cobriram dados bem formados · **teste**: dados corrompidos e
  órfãos vindos da sync em `test:ai-study`; regra: todo o dado lido do
  histórico/sync é validado no domínio.
- 2026-12-14 · `558d06b` → coberto na revisão · Crítica · falha do resumo
  do Grok sem teste do lado do cliente (fallback local e pedido único) ·
  só o servidor (502) foi testado · **teste**: `summarizeFullNode` com
  serviço que falha.
- 2026-12-14 · anterior à sessão → corrigido na revisão · Baixa · gaveta IA
  « 1 jours de lecture … 1 jour(s) » · plural fixo no texto · revisão de
  texto não lia o caso n = 1 · **regra**: textos com número sem plural
  dependente (formato « rótulo : n »).
