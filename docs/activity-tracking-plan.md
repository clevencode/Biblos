# Plano — rastreamento das atividades de leitura

> Plano de implementação (PDCA **complexo**: dados persistidos + sync + IA).
> Skills aplicadas: `architecture` (stack real, anti-legado), `pdca-dev`
> (fases com critérios), `regression-test` (criticidade e portão),
> `biblos-app` (mapa do código). Estado de partida: commit `9edecf5`.

## 0. Decisões de arquitetura (o que NÃO muda)

| Decisão | Porquê |
|---|---|
| **Sem base nova, sem SQL, sem SDK de analytics** (Segment, GA, BigQuery…) | Restrição do dono: « não alterar a arquitetura do banco de dados ou autenticação ». Tudo usa o `user-sync` já existente (Firestore, 1 doc por store, fusão LWW por chave, fila `pendingSync`). |
| **Local-first** | O app funciona offline (S21, APK). Cada evento é gravado no aparelho primeiro; a sync é assíncrona e já tem fila persistente. |
| **3 camadas: journal → resumo diário → sinais derivados** | Journal bruto é curto (anel de N eventos); o resumo diário é minúsculo e eterno; os sinais (séries, atraso de plano, perfil da IA) são **funções puras** calculadas na hora — nada de agregados duplicados que possam divergir. |
| **Sem texto bíblico nem dados pessoais nos eventos** | Só ids (USFM, versão, cor, plano/dia). Notas e conversas já vivem nos seus stores; o tracking guarda só contagens. |
| **Indicadores autênticos** | Regra já validada: aberto ≠ lido (tempo ativo + fim do capítulo), dia vira às 4h, eventos no futuro ignorados, teto de tempo por visita. Todo o pilar novo segue o mesmo princípio: o número mostrado/enviado à IA diz exatamente o que mede. |

## 1. Inventário — o que já existe e o que falta

| Pilar | Já medido (ficheiro) | Falta |
|---|---|---|
| **1. Engajamento e ritmo** | Visita a capítulo com `read`/`activeSec`/`via` (`activityLog.ts`, `useChapterEngagement.ts`, `bible/readingEngagement.ts`); resumo diário `n/b/s/m/q/u/o` (`readingHabits.ts`); séries, períodos, dias da semana (`habitSummary.ts`) | Ritmo (palavras/min ativo), pausas longas, profundidade de scroll; séries com tolerância (« freeze ») |
| **2. Interação ativa** | `verse.mark` (cor + nº de versículos) em `App.tsx`; stores `highlights`, `notes`, `verseNotes` | Remoção de destaque, nota criada/editada, partilha (`shareVerse.ts` sem evento). **Favoritos não existem como função** — o ícone `bookmark` é a marca/destaque; não criar evento sem a função |
| **3. Profundidade de estudo** | Conversas IA (`aiConversations`), memória (`aiMemory`), flashcards | Abertura do estudo do versículo (`VerseStudyDrawer`: separadores contexto/referências/aplicação), troca de versão (`setTextVersion`), sessões de áudio, perguntas à IA como contagem diária. **Dicionário/comentário:** só existe o índice de pesquisa — evento reservado até haver superfície |
| **4. Planos** | `planProgress`: `startedAt`, `completedJours[]`, `lastJour` | **Data** de conclusão de cada dia (sem ela não há « atraso » nem « abandono » verificáveis), última atividade no plano, estado derivado (em dia / atrasado / pausado / abandonado) |

## 2. Arquitetura de eventos e schema

### 2.1 Taxonomia (tracking plan como código)

Convenção **`objeto_ação` em snake_case, verbo no particípio** (padrão
objeto + ação do Segment/Amplitude; snake_case porque é o formato das chaves
JSON do app e evita « Song Played ≠ song played »). Um conjunto **pequeno** de
eventos com propriedades ricas — o valor vai na propriedade, nunca no nome.

O catálogo vive num único módulo TS (`src/activity/events.ts`, mapa
`ActivityMetaByType`) e a porta única é `track(tipo, props)` em
`activityLog.ts` — o compilador recusa nomes/propriedades fora do plano (o
« tracking plan » é o tipo).

**Rollout expand/contract (obrigatório).** A sync propaga como remoção uma
chave que desaparece do store local, e um cliente antigo descarta tipos de
evento que não conhece: um nome novo escrito cedo demais apagaria eventos em
todos os aparelhos. Por isso: **F1a** (feito) leitor tolerante — guarda tipos
futuros bem formados, ignora-os nos leitores; **F1b** (só depois de todos os
clientes terem F1a: APK reconstruído, web publicada) renomeia para
`objeto_ação`, migra os eventos antigos e sobe o journal para 500 (um cliente
antigo cortaria a 300 e apagaria o resto). Teste: `test:user-sync` §17.

| Pilar | Evento | Propriedades (`p`) | Origem |
|---|---|---|---|
| 1 | `chapter_opened` | `u` USFM, `v` versão, `src` (`nav`/`ref`/`plan`/`search`/`resume`) | `onBibleRead` |
| 1 | `chapter_read_completed` | `u`, `v`, `sec` ativo, `via` (`read`/`listen`), `wpm`, `pz` pausas, `dep` % scroll | promoção da visita (hoje: `read:true`) |
| 2 | `verse_highlighted` | `u` USFM.verso, `c` cor, `k` nº versículos | `App.tsx` (substitui `verse.mark`) |
| 2 | `highlight_removed` | `u`, `k` | store `highlights` |
| 2 | `note_saved` | `u`, `new` (bool), `len` faixa (`s`/`m`/`l`) | stores `notes`/`verseNotes` |
| 2 | `verse_shared` | `u`, `fmt` (`text`/`image`), `ok` | `shareVerse.ts` |
| 3 | `study_opened` | `u`, `tab` (`context`/`refs`/`application`) | `VerseStudyDrawer` |
| 3 | `crossref_followed` | `from`, `to` | `studyJumpStack` |
| 3 | `version_switched` | `from`, `to` | `setTextVersion` |
| 3 | `audio_listened` | `u`, `sec`, `done` (bool) | controlos de áudio (1 evento por sessão, não por segundo) |
| 3 | `ai_question_asked` | `kind` (`explain`/`study`/`chat`/`continue`), `ctx` (tem versículo?) | `studyGeneration` |
| 4 | `plan_started` | `pl` id, `len` dias | `ensurePlanStart` |
| 4 | `plan_day_completed` | `pl`, `d` dia, `lag` dias de atraso no momento | `markJourComplete` |
| 4 | `plan_rescheduled` | `pl`, `mode` (`catch_up`/`spread`), `lag` | gatilho §4.3 |
| 4 | `plan_abandoned` / `plan_resumed` | `pl`, `idle` dias | **derivados** (§4.3), não emitidos pela UI |
| — | `theme_changed` | `pref` | `App.tsx` (substitui `theme.change`) |

Fora do plano de propósito: scroll bruto, posições, toques individuais,
texto de notas/perguntas — custo alto, valor baixo e risco de privacidade.

### 2.2 Payload (envelope compacto)

```json
{ "id": "a1f3…", "t": "chapter_read_completed", "at": "2026-12-15T20:26:03.120Z",
  "uid": "u_…", "p": { "u": "JHN.4", "v": "s21", "sec": 63, "via": "read", "wpm": 182, "pz": 1, "dep": 100 } }
```

- `id` UUID (idempotência: a chave do mapa na sync — reenvio = mesma entrada).
- `at` ISO UTC do relógio do aparelho; o **dia** é sempre derivado na leitura
  (`readingDay`, local, vira às 4h) — nunca gravado no evento.
- Chaves curtas (`t`, `p`, `u`, `v`): ~110–160 bytes/evento.
- Versão do schema no documento (`schema: 2`), não em cada evento.

### 2.3 Armazenamento (Firestore existente, mesmo padrão)

| Camada | Store / doc | Conteúdo | Tamanho | Retenção |
|---|---|---|---|---|
| Journal | `activity` → `users/{uid}/activity/state` (existe) | últimos **500** eventos (hoje 300), mapa `id → evento` | ~80 KB | anel (os antigos saem depois de dobrados) |
| Resumo diário | `readingHabits` → `users/{uid}/readingHabits/state` (existe; **estende-se o registo do dia**, sem doc novo) | 1 entrada `AAAA-MM-DD` por dia com contadores dos 4 pilares | ~250 B/dia ≈ 90 KB/ano | para sempre |
| Planos | `planProgress` (existe) | + `done: { [dia]: "AAAA-MM-DD" }`, `seen` (último dia ativo) | +~12 B/dia de plano | igual |
| Gatilhos | local (`biblos-nudges`), não sincronizado | último disparo/recusa por gatilho | < 1 KB | — |

Registo diário estendido (campos novos opcionais → clientes antigos ignoram):

```ts
type DayHabit = {
  n; b; s; at; m?; q?; u?; o?;          // já existem (leitura)
  h?: number;  // destaques feitos       (pilar 2)
  x?: number;  // notas guardadas
  sh?: number; // partilhas
  st?: number; // aberturas de estudo     (pilar 3)
  al?: number; // minutos de áudio
  ai?: number; // perguntas à IA
  vs?: number; // trocas de versão
  pd?: number; // dias de plano concluídos (pilar 4)
  wpm?: number;// ritmo mediano do dia    (pilar 1)
};
```

Consultas = leitura local do mapa (≤ ~3 650 entradas em 10 anos), O(dias),
sem rede nem índice. Firestore: 1 escrita por store por rajada (debounce
1,2 s já existente) — a sync não reenvia o journal a cada segundo.

**Migração** (exceção permitida pelo anti-legado: dados do utilizador):
`bible.read` → `chapter_opened` (+ `chapter_read_completed` se `read:true`),
`verse.mark` → `verse_highlighted`, `theme.change` → `theme_changed`, uma vez,
ao ler o journal (`normalizeStore`); o tipo antigo sai do código na mesma
mudança. `completedJours` sem data → `done` fica vazio para esses dias (o
atraso só é medido a partir da migração — dito à IA, como no `measuredSince`).

## 3. Coleta no cliente (sem travar a UI)

1. **Um só ponto de entrada**: `track(tipo, props)` em `activityLog.ts` —
   valida contra o catálogo, preenche `id/at/uid`, aplica dedupe e põe numa
   **fila em memória**. Nenhum componente escreve no `localStorage` direto.
2. **Escrita em lote**: a fila é gravada em `requestIdleCallback` (fallback
   `setTimeout(…, 500)`) e **sempre** em `visibilitychange → hidden` /
   `pagehide` (o Android mata a WebView sem aviso). A dobra no resumo diário
   corre no mesmo lote, nunca por evento.
3. **Tempo ativo** (já implementado, reutilizar): relógio de 1 s que só soma
   com página visível + leitor ativo + interação ≤ 90 s, ou áudio desse
   capítulo; passo máx. 5 s (app suspensa não soma); teto 3× estimado/10 min.
4. **Scroll sem custo**: um listener `passive` só marca « houve scroll »; a
   amostragem é no tick de 1 s já existente (lê `scrollTop` 1×/s, sem
   `getBoundingClientRect` por evento). Deriva por visita, não guarda séries:
   - `dep` profundidade máx. (% do capítulo visto);
   - `pz` pausas = trechos ≥ 20 s visíveis sem scroll (leitura atenta ou
     distração — só entra no ritmo, nunca em julgamento);
   - `wpm` = palavras do capítulo ÷ minutos ativos (só em visitas lidas;
     descarta < 60 ou > 600 wpm: folhear/ecrã esquecido).
5. **Dedupe e integridade**: mesma ação + mesma chave em ≤ 2 s = 1 evento
   (duplo toque); `chapter_opened` repetido em ≤ 90 s não cria evento (já
   existe); eventos com `at` > agora + 10 min ignorados na dobra (já existe).
6. **Offline**: nada a fazer de novo — o journal é local e o `pendingSync`
   marca o store como pendente antes do push e reenvia no arranque seguinte.
   Fusão entre aparelhos: journal por `id` (união), dia por `combineDayHabits`
   (fica o maior).
7. **Privacidade/controle**: « Ce que l’IA voit » mostra as contagens;
   « Tout oublier » limpa resumo + memória; `ACTIVITY_TRACKING_ENABLED` único
   interruptor.

## 4. Pipeline e gatilhos de UX

### 4.1 Fluxo

```
UI ──track()──▶ fila ──lote (idle/hidden)──▶ journal (anel 500)
                                   │
                                   └─ fold(dia de leitura, 4h) ─▶ resumo diário (eterno, sync)
                                                                      │
                     funções puras ◀──────────────────────────────────┘
          ┌──────────────┬──────────────────┬─────────────────────┐
   sinais de hábito  estado dos planos   perfil p/ IA     avaliador de gatilhos
   (séries, ritmo)   (atraso/abandono)   (texto curto)    (regras + cooldown)
```

### 4.2 Sinais (puros, testáveis, em `src/activity/signals.ts`)

- **Série honesta**: dias com leitura verificada; 1 dia de tolerância por
  semana (padrão « streak freeze » do Duolingo: a falta de um dia quase não
  afeta o hábito) — a IA recebe a série e quantas tolerâncias foram usadas.
- **Ritmo**: mediana de `wpm` dos últimos 30 dias; « capítulo/dia » só com
  lidos.
- **Profundidade**: estudo + IA + notas por capítulo lido (razão, não total).

### 4.3 Planos: atraso, abandono e recálculo

Definições (dia de leitura, vira às 4h):

```
esperado   = min(len, diasDesde(startedAt) + 1)
feitoAté   = maior d tal que 1..d estão em completedJours
atraso     = max(0, esperado − feitoAté − 1)      // o dia de hoje ainda não conta
inativo    = diasDesde(último done/seen)
estado     = concluído  se feitoAté = len
           | abandonado se inativo ≥ 30
           | pausado    se inativo ≥ 14
           | atrasado   se atraso ≥ 3
           | em dia
```

Gatilhos (só dentro do app — cartão no plano/leitor, sem push):

| Gatilho | Condição | Ação | Cooldown |
|---|---|---|---|
| `plan_behind` | estado = atrasado (≥ 3 dias) e app aberto no plano/leitor | Cartão « Rattraper » com 3 escolhas: **Reprendre ici** (desloca o início, como o « Catch Me Up » do YouVersion: hoje = dia seguinte ao último concluído), **Répartir** (os dias em falta distribuídos pelos próximos N dias, máx. +1 leitura/dia), **Continuer** (fecha) | 3 dias após recusa; nunca 2× no mesmo dia |
| `plan_paused` | inativo ≥ 14 | Cartão « Reprendre le plan ? » ao abrir Plans | 7 dias |
| `plan_abandoned` | inativo ≥ 30 | Plano sai de « em curso » (reversível, sem apagar progresso); evento derivado | uma vez |
| `streak_at_risk` | série ≥ 3, sem leitura hoje, ≥ 20h | Linha discreta no leitor | 1×/dia |
| `ai_context_refresh` | resumo mudou | Invalida o perfil em cache | — |

Regras gerais: avaliador puro `evaluatePlanNudge(plano, estado, …, histórico)`;
**no máximo 1 cartão por sessão**; cada decisão grava em `biblos-plan-nudges`
(local); « Reprendre ici » altera `startedAt` (dia puro), « Répartir » grava
`cu` (+1 leitura/dia até ficar em dia; termina sozinho) — nunca apaga `done`.
Sem nenhuma data de atividade (progresso antigo) o plano nunca é dado como
pausado/abandonado. O evento `plan_rescheduled` só entra com F1b (tipos novos).
Limite conhecido: um APK antigo, ao reescrever o progresso, troca a data de um
dia por `1` e larga `seen`/`cu` (o progresso fica intacto) até ser atualizado.

### 4.4 Perfil para a IA (contexto do prompt)

Já existe (`readerProfile.ts` → `normalizeProfile`/`habitLines` no servidor);
estender com o mesmo contrato:

1. **Relevância** (já validado): perfil completo só quando a pergunta é
   sobre o próprio leitor; caso contrário, nada ou uma linha.
2. **Orçamento**: ≤ 25 linhas / ~1,5 k tokens; cada pilar 1–2 linhas, só se
   tiver dados (`if (h.x)`).
3. **Linhas novas** (servidor valida tudo, números com teto):
   - `Interaction (30 j) : 12 surlignages, 3 notes, 2 partages`
   - `Étude (30 j) : 9 études de verset, 14 questions à l’IA, 25 min d’audio ; versions : S21 80 %, HT98 20 %`
   - `Plans : « Intégrité morale » jour 36/40, 2 jours de retard ; « Vaincre comme Jésus » terminé`
   - `Rythme : ~180 mots/min actifs, 1,2 pause par chapitre`
4. **Etiqueta de medição** em cada linha nova (desde quando é medido), como
   a linha « Mesure » atual — a IA nunca extrapola antes da data.

## 5. Fases de implementação (PDCA por fase)

| Fase | Entrega | Criticidade (§3.1) | Ficheiros | Testes / aceitação |
|---|---|---|---|---|
| **F1a** ✅ | `events.ts` (catálogo tipado), `track()` (fila + lote em idle/ao esconder + dedupe 2 s), leitor tolerante | **Crítica** (formato sincronizado) | `src/activity/events.ts`, `activityLog.ts`, `App.tsx` | `test:reading-engagement` (dedupe, fila, tipos), `test:user-sync` §17 (tipo futuro não é apagado), boot |
| **F1b** | Renomear para `objeto_ação` + migração dos 3 tipos antigos + journal 500 — **só após APK reconstruído e web publicada** | Crítica | `events.ts`, `activityLog.ts`, consumidores de `bible.read` | migração idempotente, `test:user-sync` (journal migrado nos 2 aparelhos) |
| **F2** | Pilar 2+3: eventos de destaque/nota/partilha/estudo/versão/áudio/IA + contadores no dia | Alta | `shareVerse.ts`, `VerseStudyDrawer.tsx`, controlos de áudio, `studyGeneration.ts`, `readingHabits.ts` | dobra dos contadores, `combineDayHabits`, headless: cada gesto → 1 evento |
| **F3** ✅ | Planos: `done` datado (valor da entrada `plano#dia` na sync; clientes antigos só leem a chave), `seen`, `cu`; `planStatus` (estado), `evaluatePlanNudge` + histórico local, cartão « Rattraper » / « Reprendre » com « Reprendre ici », « Répartir », « Plus tard »; dia de início local (era UTC) | **Crítica** (`planProgress` sincronizado) | `planProgress.ts`, `planCalendar.ts`, `planStatus.ts`, `planNudges.ts`, `PlanWorkspacePanel.tsx`, `syncedStores.ts` | `test:plan-status` (tabela de casos, 4h/fuso, cooldown, ações não apagam progresso), `test:user-sync` §18, headless claro/escuro |
| **F4** | Perfil da IA estendido + servidor | Crítica (API) | `readerProfile.ts`, `habitSummary.ts`, `api/_lib/bible-study-core.mjs` | `test:bible-study-api` (linhas, tetos, rótulo de medição), relevância |
| **F5** | Ritmo/pausas/profundidade no relógio | Média | `readingEngagement.ts`, `useChapterEngagement.ts` | relógio puro (wpm fora de faixa descartado), headless |

Cada fase: portão `test:regression` completo (Crítica/Alta), entrada em
`validated.md`, commit próprio. Ordem F1a → F3 → F1b → F2 → F4 → F5: o atraso
de plano é o gatilho de maior valor, só acrescenta campos ao `planProgress`
(clientes antigos preservam-nos) e não espera pela atualização dos aparelhos;
F2 escreve tipos novos, por isso vem depois de F1b.

## 6. Riscos e trade-offs

- **Journal mutável vs. append-only**: a visita é promovida no lugar
  (`chapter_opened` → `chapter_read_completed` partilham a visita) para gastar
  1 entrada na sync em vez de 2; troca pureza de event-sourcing por custo.
- **Doc do journal no Firestore** (limite 1 MiB): 500 × ~160 B ≈ 80 KB — folga
  de 12×; o resumo diário cresce ~90 KB/ano → rever em ~8 anos (partir por ano).
- **APK antigos** continuam a escrever o formato antigo até atualizar; a
  migração em `normalizeStore` absorve-os em qualquer aparelho novo.
- **Gatilhos que culpabilizam**: textos neutros, tolerância na série, sempre
  com « Continuer » e cooldown — o objetivo é ajudar a retomar, não pressionar.
- **Sem servidor de analytics**: não há painel agregado de todos os
  utilizadores. Se for preciso no futuro, exportar resumos diários anónimos —
  decisão separada (mexe no banco).

## 7. Fontes

- Segment — naming conventions / tracking plan best practices: https://www.twilio.com/docs/segment/protocols/tracking-plan/best-practices · https://www.twilio.com/en-us/resource-center/naming-conventions-for-clean-data
- Amplitude — tracking practices: https://amplitude.com/blog/analytics-tracking-practices
- YouVersion « Catch Me Up »: https://thesweetsetup.com/use-catch-feature-youversions-reading-plans/
- Duolingo — streak e streak freeze: https://blog.duolingo.com/how-duolingo-streak-builds-habit · https://blog.duolingo.com/improving-the-streak
- Análise de 859 designs de séries: https://mobbin.com/blog/streaks-are-about-losing-a-study-of-859-streak-designs
- GA4 — tempo de engajamento só em primeiro plano: https://support.google.com/analytics/answer/12798876
- Anki — dia seguinte às 4h: https://docs.ankiweb.net/deck-options.html
- Kindle KENP — contagem com teto: https://kdp.amazon.com/help/topic/G201541130
