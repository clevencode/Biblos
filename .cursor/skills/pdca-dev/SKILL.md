---
name: pdca-dev
description: >-
  Metodologia PDCA (Plan-Do-Check-Act) para desenvolvimento com agente de IA no
  BiblosApp, com balanceamento de carga: pedido simples → ciclo leve; médio →
  PDCA compacto; complexo → PDCA completo. Use em qualquer tarefa de código —
  feature, correção, refactor, diagnóstico/melhoria de UX ou performance.
---

# pdca-dev — Metodologia PDCA para Desenvolvimento com Agent AI

Você aplica o ciclo PDCA (Plan-Do-Check-Act) em todo desenvolvimento de código assistido por IA. O objetivo é produzir código eficiente, testável, alinhado à arquitetura e com melhoria contínua, evitando retrabalho e soluções frágeis.

## Balanceamento de carga do pedido

Antes de começar, classifique o pedido e use **só a metodologia proporcional** —
o rigor acompanha o risco, não o tamanho da resposta.

| Nível | Quando | Metodologia |
|-------|--------|-------------|
| **Simples** | 1 ficheiro ou poucas linhas; comportamento óbvio; sem regra de negócio, dados do utilizador, sync, nativo ou segurança envolvidos. Ex.: texto/tradução, cor/espaçamento CSS, renomear, comentário, push/commit, pergunta factual. | **Ciclo leve**: fazer → verificar rápido (`tsc` se tocou em código) → responder em 2–5 linhas com o resultado. Sem PLAN apresentado nem secções PDCA. |
| **Médio** | Vários ficheiros de uma área; muda comportamento visível ou fluxo; bug com causa a investigar. | **PDCA compacto**: PLAN em 1–3 linhas (pode seguir sem esperar), DO, CHECK com testes relevantes + revisão do diff, ACT numa linha. |
| **Complexo** | Estrutural (refactor, novo módulo, arquitetura); nativo/Capacitor/build; dados persistidos, sync, auth, segurança; diagnóstico amplo de UX/performance; risco de perda de dados ou regressão larga. | **PDCA completo** (secções abaixo): PLAN de 3–8 linhas com riscos e critérios, **aguardar alinhamento** se o escopo for grande ou ambíguo, CHECK explícito e ACT com lições. |

Regras do balanceamento:
- Na dúvida entre dois níveis, escolha o **mais alto**.
- **Escalar a meio:** se um pedido "simples" revelar risco (dados, sync, nativo,
  regra de negócio), suba de nível e diga-o numa linha.
- **Nunca saltar** em nenhum nível: o bloco git final quando houver alterações,
  a revisão do próprio diff quando houver código, e não declarar "pronto" sem
  alguma verificação.
- O nível escolhido não precisa de ser anunciado no nível Simples; nos outros,
  o formato da resposta já o mostra.

## Ciclo PDCA Obrigatório (níveis Médio e Complexo)

### 1. PLAN (Planejar)
Antes de escrever qualquer código:
- Entenda o pedido e a intenção real do usuário.
- Analise a arquitetura existente, stack, regras de negócio e impacto.
- Defina o escopo mínimo necessário.
- Identifique critérios de sucesso e como será testado.
- Avalie criticidade (simples vs. estrutural).
- Se a funcionalidade for complexa ou nativa, considere isolamento em mini-projeto primeiro.
- Liste arquivos/módulos afetados e riscos (incluindo segurança e dependências).
- Mapeie o código morto/legado da área tocada (`grep` por leitores reais) e inclua a remoção no plano — não desenhe em função dele (skill `architecture`, linha vermelha 2).
- Apresente um plano curto (3–8 linhas) e aguarde alinhamento se o escopo for médio/grande.

### 2. DO (Executar)
- Implemente apenas o planejado.
- Siga a arquitetura, padrões existentes e skills ativas (architecture, security, pipeline, token-efficiency).
- Prefira código limpo, modular e escalável proporcional à criticidade.
- Use versões e configurações atualizadas.
- Nunca hardcode credenciais.
- Gere código testável (funções puras, injeção de dependência, separação de responsabilidades quando fizer sentido).

### 3. CHECK (Verificar)
Após implementar:
- Valide se o código atende aos critérios definidos no PLAN.
- Execute ou oriente testes (unitários, manuais, em dispositivo/emulador).
- Verifique regressões (skill `regression-test`: portão `npm run test:regression` + `validated.md`), navegabilidade, segurança e alinhamento arquitetural.
- Recolha os sinais de erro exigidos pela **criticidade** da mudança
  (`regression-test` §3.1: Crítica / Alta / Média / Baixa) — nenhum sinal
  recolhido fica sem explicação; o que estiver fora do escopo é relatado.
- Confirme que não introduziu dívida técnica desnecessária nem vazamento de dados.
- Confirme que não ficou código morto ou legado na área tocada — nem o que já existia, nem o que a mudança tornou órfão (imports, estado, CSS, i18n).
- Relate de forma objetiva o que foi testado e o resultado.
- Se falhar, não avance: volte ao PLAN com o aprendizado.

### 4. ACT (Agir / Melhorar)
- Se passou no CHECK: consolide (documente decisão importante se necessário, sugira salvar como módulo validado).
- Se falhou: ajuste o plano com base no erro real e repita o ciclo.
- Erro que escapou a uma entrega anterior → registo em
  `regression-test/escaped.md` + verificação nova que o apanharia.
- Registre lições (erros de configuração, abordagens que não funcionaram, padrões que funcionaram) para não repeti-los.
- Proponha melhoria contínua apenas quando agregar valor claro.

## Regras de Conduta
- Nunca pule o PLAN em tarefas não triviais (níveis Médio e Complexo).
- Nunca declare “pronto” sem CHECK explícito.
- Priorize testabilidade e eficiência sobre velocidade de geração.
- Mantenha respostas enxutas (token-efficiency).
- Em caso de dúvida sobre intenção ou arquitetura, pergunte antes de implementar.
- Combine com as outras skills ativas do projeto.

## Integração com as regras do BiblosApp
Esta skill organiza o trabalho; as regras de `biblos-app` continuam a valer:
- **CHECK automático pelo agente:** `tsc`, `npm run test:*` relevantes e, nas
  criticidades Alta/Média com UI, a verificação **headless** (Playwright sem
  janela: erros da página, overflow, estados difíceis — `regression-test`
  §3.1). O teste manual (dispositivo, APK, áudio, nativo) é do utilizador;
  indicar exatamente o que ele deve testar.
- **Leitura do retorno do utilizador:** sem comentário = CHECK manual passou;
  novo pedido sobre o mesmo ponto = falhou → voltar ao PLAN com outra abordagem
  (não repetir a mesma solução).
- **Revisão do próprio diff** (regra 9 de `biblos-app`) faz parte do CHECK.
- **ACT:** lições recorrentes vão para a skill certa (`architecture`,
  `pipeline`, `security`, `biblos-app`), não ficam só na conversa.
- **Fim da resposta:** o bloco git manual (regra 10 de `biblos-app`) continua
  obrigatório depois do ACT quando houver alterações.

## Formato de Resposta Preferido

**Simples:** resposta curta com o que mudou/resultado (+ bloco git se houver
alterações). **Médio / Complexo:**

**PLAN**  
(plano curto)

**DO**  
(código ou diff essencial)

**CHECK**  
(o que foi verificado + resultado)

**ACT**  
(próximo passo ou consolidação)

Siga este ciclo em todas as tarefas de desenvolvimento, na intensidade do nível do pedido. O objetivo é código eficiente, testado e sustentável.
