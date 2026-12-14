---
name: regression-test
description: >-
  Não-regressão no BiblosApp: garante que cada pedido novo não quebra o que já
  estava correto. Use em qualquer alteração de código — antes (mapear o que a
  mudança toca e o que já foi validado), durante (não mexer fora do escopo) e
  depois (portão `npm run test:regression`, registo de comportamentos validados).
---

# regression-test — Cada pedido novo não quebra o que já funcionava

Regra de ouro: **uma implementação validada é um contrato**. Um pedido novo só
pode mudar esse comportamento se o pedido o disser explicitamente.

Faz parte do CHECK da skill `pdca-dev` e segue o mesmo balanceamento de carga.

## 1. Antes de mexer (PLAN)
- Mapear **o que a mudança toca**: ficheiros + todos os consumidores do que for
  partilhado (hooks, stores, utilitários, tokens/classes CSS globais, i18n).
  Usar pesquisa (`grep`) — não assumir que só há um uso.
- Ler [`validated.md`](validated.md) e listar os comportamentos validados dessa
  área: são os que **não** podem mudar sem pedido explícito.
- Identificar os testes da área (tabela abaixo).

## 2. Durante (DO)
- Mudar só o que o pedido pede; nada de "aproveitar" para alterar comportamento
  vizinho. Refactors de passagem: só se forem 100% equivalentes.
- Remover código morto/legado da área tocada **é** equivalente (skill
  `architecture`): não é regressão — mas prova-se morto (`grep` por leitores,
  nenhum efeito visível) e o portão tem de continuar verde. Testes que só
  cobrem código apagado saem com ele; nenhum teste de comportamento vivo é
  enfraquecido.
- Alterar algo partilhado → rever cada consumidor encontrado no mapa.
- Reverter algo (ex. uma feature de teste) → repor exatamente o estado anterior
  validado (`git revert`, comparar com o commit de antes), sem sobras.

## 3. Depois (CHECK) — portão por nível do pedido
| Nível (`pdca-dev`) | Verificação mínima |
|--------------------|--------------------|
| Simples | `tsc` (se tocou em código) + teste da área, se existir |
| Médio / Complexo | `npm run test:regression` (tsc + todos os testes) |
| Nativo / build | o acima + indicar ao utilizador o teste em dispositivo (`mobile:sync`) |

- **Teste falhou → corrigir o código, não o teste.** Só se altera um teste quando
  o pedido mudou deliberadamente esse comportamento — e diz-se na resposta.
- **Proibido:** apagar, enfraquecer ou desligar testes/verificações para passar.
- **Bug corrigido em lógica testável** (funções puras, reducers, stores, parsers)
  → acrescentar o caso ao teste da área para a regressão ficar coberta.
- Relatar na resposta: o que correu e o resultado (ex. `test:regression 12/12`).
  Sem verificação não há "pronto".

## 4. Consolidar (ACT) — registo de validados
- Sem objeção do utilizador a uma entrega (regra `biblos-app`: silêncio = deu
  certo) → acrescentar uma linha a [`validated.md`](validated.md) na próxima
  resposta que mexa nessa área.
- Pedido novo que **contradiz** uma entrada → é mudança deliberada: atualizar a
  entrada (não apagar o histórico do porquê).
- Novo teste criado → acrescentá-lo à tabela abaixo e a `STEPS` em
  `scripts/test-regression.mjs`.

## Mapa área → testes
| Área | Teste (`npm run …`) |
|------|---------------------|
| Tipos / compilação (tudo) | `tsc` (incluído no portão) |
| Carregamento de capítulo, estados do leitor | `test:passage-viewstate` |
| Saltos de estudo, retorno, pilha de navegação | `test:study-nav` |
| Overlays do leitor (painel, menus, voltar) | `test:bible-overlay` |
| Troca de versão S21 / HT98 / APOC | `test:version-switch` |
| Cores de marca por tema | `test:verse-colors-theme` |
| Pesquisa de versículos S21 | `test:s21-search` |
| Cartão de partilha (imagem) | `test:share-card-layout` |
| Sync Firestore (marcas, notas, planos, atividade, conversas IA, memória da IA, cartões) | `test:user-sync` |
| Dicionário crioulo | `test:dict-rebuild` |
| Livro de Hénoch (import / integridade) | `test:henoch-import`, `test:henoch-integrity` |
| Catálogo de áudio S21 (RSS → episódios) | `test:bible-audio` |
| Skips entre marcas (fluxo Surlignages) | `test:mark-skip` |
| Skips do plano em dias com várias passagens | `test:plan-passages` |
| Estudo com IA (aba Étude, contrato do serviço, streaming, memória: hábitos e notas) | `test:ai-study` |
| Cartões de memorização (FSRS, fila, dicas, baralho) | `test:flashcards` |
| Proxy /api/bible-study (validação, prompt, perfil/hábitos/memória, streaming) | `test:bible-study-api` |
| Escopo do rodapé do leitor (Partager / painel / overlays / retornos / skips) | `test:reader-bottom-scope` |
| Navegação do leitor: voltar (Android / Escape / pill ‹), ✕ das jornadas e topo | `test:reader-nav` |
| **Tudo de uma vez** | `test:regression` |

Áreas sem teste automático (arranque/splash, CSS/layout, nativo Android, reprodução de áudio,
scroll/performance): verificar pelo diff + `validated.md` e dizer ao utilizador
exatamente o que testar manualmente.
