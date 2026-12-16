---
name: regression-test
description: >-
  Não-regressão no BiblosApp: garante que cada pedido novo não quebra o que já
  estava correto. Use em qualquer alteração de código — antes (mapear o que a
  mudança toca e o que já foi validado), durante (não mexer fora do escopo) e
  depois (portão proporcional: `npm run test:changed` / `test:regression`,
  registo de comportamentos validados).
  Inclui a deteção de erros por nível de criticidade: nenhum erro passa
  despercebido (portão bloqueante, sinais obrigatórios, registo de escapes).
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

## 3. Depois (CHECK) — portão proporcional à criticidade
Testar **só o necessário**, mas nunca menos do que a criticidade exige. O
runner (`scripts/test-regression.mjs`, lógica pura em `regression-plan.mjs`)
decide sozinho a partir dos ficheiros mudados, **orientado às áreas de negócio**
do app, e corre os passos **em paralelo**:

- Cada ficheiro → **área de negócio** (`AREAS`: servidor/API, sync, auth,
  armazenamento, build/nativo, IA, cartões, planos, áudio, marcas, pesquisa,
  partilha, arranque, leitor, textos bíblicos, i18n, docs, UI) com a
  criticidade de §3.1. A mudança fica com o nível mais alto.
- **Escalada pelo dado:** módulo importado por `syncedStores.ts` (formato que
  vai para o Firestore, ex. `conversationStore`, `aiMemory`, `flashcardStore`)
  → **Crítica**, esteja na pasta que estiver.
- Crítica / Alta → portão completo. Média / Baixa → `tsc` + os testes cujo
  **grafo de imports** chega ao código mudado (+ testes ligados a dados).
- Relatório: áreas tocadas · **regras validadas em jogo** (`validated.md`, pela
  etiqueta da área, com as últimas) · sinais obrigatórios do nível · testes que
  alcançam a mudança · `SEM COBERTURA AUTOMÁTICA` agrupado por área.

| Comando | Quando | O que corre |
|---------|--------|-------------|
| `npm run test:changed` | durante o trabalho | o que o nível exige (acima) |
| `npm run test:changed -- --base origin/master` | antes de commit/push | o mesmo, para tudo o que vai ser enviado |
| `npm run test:regression` | pedido complexo, crítica, ou dúvida | portão completo (tsc + todos) |
| `… --files a.ts,b.css --dry` | planear / simular | áreas, nível, regras em jogo e passos, sem correr |
| `npm run test:coverage` | PLAN de uma área / escolher onde acrescentar testes | cobertura por área de negócio + lógica sem teste |

- **Testes descobertos sozinhos:** cada script `test:<nome>` do `package.json`
  é um passo do portão (entrada lida do comando). Exceções (entrada real,
  dados lidos em runtime) em `STEP_OVERRIDES`. Ficheiro `scripts/test-*` sem
  script, script duplicado ou etiqueta de `validated.md` sem área → aviso no
  relatório **e** falha de `test:regression-plan` (nada fica fora do portão).
- **Rastreio de falhas:** cada linha de `SEM COBERTURA AUTOMÁTICA` é verificada
  pelo diff (e à mão, se for UI) **e dita na resposta**; se for lógica
  testável, acrescentar o caso ao teste da área.
- Nativo / build: o acima + indicar ao utilizador o teste em dispositivo
  (`mobile:sync`).
- Testes rápidos por construção: sem esperas reais (ritmo/tempos injetáveis,
  ex. `setMockPacing`, `setRetryTimeScale`), salvo quando o tempo é o que se
  verifica (ex. Retry-After).

- **Teste falhou → corrigir o código, não o teste.** Só se altera um teste quando
  o pedido mudou deliberadamente esse comportamento — e diz-se na resposta.
- **Proibido:** apagar, enfraquecer ou desligar testes/verificações para passar.
- **Bug corrigido em lógica testável** (funções puras, reducers, stores, parsers)
  → acrescentar o caso ao teste da área para a regressão ficar coberta.
- Relatar na resposta: o que correu, o nível escolhido e o resultado (ex.
  `test:changed — código → tsc + ai-study, 2/2`).
  Sem verificação não há "pronto".

## 3.1 Nenhum erro passa despercebido — deteção por criticidade
Cada mudança recebe um **nível de criticidade** (o mais alto que se aplicar;
na dúvida, subir). O nível define que sinais de erro **têm** de ser recolhidos
antes de dizer "pronto" — e nenhum sinal recolhido pode ser ignorado.

| Criticidade | Quando | Sinais obrigatórios (todos) |
|-------------|--------|-----------------------------|
| **Crítica** | Dados do utilizador (localStorage, migração), sync/Firestore, auth, segurança/chaves, custos de API (IA, limites), servidor `api/`, build/nativo | Portão completo · teste novo que cobre o caso (incl. caminho de falha: rede, quota, dados antigos) · revisão do diff linha a linha · migração provada com dados antigos · plano de reverter dito na resposta |
| **Alta** | Fluxo principal (leitor, navegação/voltar, IA: pedir/streaming/histórico), estado partilhado (stores, hooks, CSS global) | Portão completo · verificação **headless** do fluxo (abaixo) sem `pageerror`/erros de consola · consumidores do partilhado revistos (`grep`) |
| **Média** | UI/UX visível numa área (layout, componentes, CSS local) | `tsc` + teste da área · verificação headless a 360px: sem overflow horizontal, sem erros na página · tema claro **e** escuro quando mexe em cores |
| **Baixa** | Texto/i18n, comentários, docs | `tsc` · chave nova presente em **todas** as línguas (`fr` e `ht`) · `grep` sem chaves órfãs |

**Portão bloqueante (todos os níveis com código):** commit/push só numa cadeia
que pára sozinha se algo falhar — nunca correr o portão e enviar "à parte":

```bash
npm run -s test:changed -- --base origin/master 2>&1 | tail -1 | grep -q "SEM REGRESSÃO" && npm run -s build >/dev/null 2>&1 && git commit … && git fetch -q origin master && git merge-base --is-ancestor origin/master HEAD && git push …
```

**Verificação headless (Alta/Média):** Playwright sem janela (não é teste
manual — o teste em dispositivo continua do utilizador). Recolher sempre:
- `page.on("pageerror")` e `console` de nível `error` → lista vazia;
- overflow horizontal: para o ecrã tocado, nenhum elemento com
  `scrollWidth > clientWidth` no contentor de scroll nem
  `getBoundingClientRect().right` além da coluna;
- estados difíceis, não só o feliz: conversa/lista longa (itens fora do ecrã,
  `content-visibility`), vazio, erro, 360px de largura;
- screenshot lido pelo agente (não só "correu sem exceção").
- Geração da IA (pedir/streaming/erros): `scripts/e2e-ai-slow-network.cjs`
  — 11 cenários de rede (1.º byte lento, pausa a meio, queda a meio, falha e
  nova tentativa, servidor inalcançável, aparelho offline com fila, ocupado
  com Retry-After, limite longo, parar à espera, parar a meio).

**Regras:**
- **Sinal ignorado = erro escondido.** Aviso, falha intermitente, valor
  estranho num print (texto cortado, elemento sobreposto) → investigar antes
  de entregar; se for fora do escopo, **relatar** na resposta (nunca calar).
- **Falha nunca é "pré-existente" sem prova** (`git stash` / commit anterior).
  Pré-existente provado → relatar e propor correção.
- **Sem verificação possível** (nativo, áudio, dispositivo) → dizê-lo e dar o
  passo-a-passo exato do teste manual; não declarar "verificado".

**Erro que escapou** (o utilizador ou um print revelou-o depois da entrega):
1. Corrigir e acrescentar o caso a um teste ou à verificação headless.
2. Registar em [`escaped.md`](escaped.md): data · commit · criticidade ·
   sintoma · causa · **porque escapou** · que verificação passa a apanhá-lo.
3. Se a classe de erro for nova, acrescentar o sinal à tabela acima.

## 4. Consolidar (ACT) — registo de validados
- Sem objeção do utilizador a uma entrega (regra `biblos-app`: silêncio = deu
  certo) → acrescentar uma linha a [`validated.md`](validated.md) na próxima
  resposta que mexa nessa área.
- Pedido novo que **contradiz** uma entrada → é mudança deliberada: atualizar a
  entrada (não apagar o histórico do porquê).
- Novo teste criado → script `test:<nome>` no `package.json` (entra sozinho no
  portão; `STEP_OVERRIDES` só se ler dados em runtime) e linha na tabela abaixo.
- Nova etiqueta em `validated.md` → acrescentá-la a `AREAS[].tags` em
  `scripts/regression-plan.mjs` (o teste do plano exige-o).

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
| Última conta Google + modal de login automático | `test:last-account` |
| **Arranque no browser** (logo sai com o 1.º conteúdo, capítulo visível, sem erros nem overflow a 360px claro/escuro, retoma o lugar, dados locais corrompidos) — corre em qualquer mudança em `src/`, `public/`, `index.html`, config do Vite | `test:boot` |
| Portão em si (descoberta, áreas, criticidade, regras em jogo) | `test:regression-plan` |
| **Tudo de uma vez** | `test:regression` |

Áreas sem teste automático (CSS/layout fino, nativo Android, reprodução de áudio,
scroll/performance): verificar pelo diff + `validated.md` e dizer ao utilizador
exatamente o que testar manualmente.
