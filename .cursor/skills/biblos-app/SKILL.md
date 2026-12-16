---
name: biblos-app
description: >-
  Engineering guidance for the Biblos Bible study app (Vite React, Capacitor
  Android, S21 offline, Firebase). Use when building or changing
  BiblosApp, Biblos, mobile APK, bible reader, offline S21, shell tabs Plan/Bible,
  or scripts bible:s21 / stage-bible-assets / mobile:sync.
---

# Biblos — engenharia do app

Skill de **criação e manutenção do produto**. Credenciais/segredos: skill `security`. Segurança de ficheiros de arquivo/áudio: skill `nao-destrutivo`. Pipeline ElevenLabs: skill `agentask`. Ambiente/builds: skill `pipeline`. Metodologia (PLAN → DO → CHECK → ACT): skill `pdca-dev`. Não-regressão (`test:regression`, validados): skill `regression-test`.

## Projecto

- App: `C:\Users\Clevy\Projects\BiblosApp` (npm name `biblos`)
- Android nativo relacionado: `C:\Users\Clevy\Projects\BiblosAndroid` (se necessário)
- Stack: Vite + React 19 + TypeScript, Capacitor 8, Firebase Auth, Vercel API
- Node `>=22.22.2`, npm `>=12`

## Arranque rápido

```text
cd C:\Users\Clevy\Projects\BiblosApp
npm run dev
npm run build
npm run mobile:sync
npm run mobile:apk
```

Scripts úteis: `bible:s21`, `bible:study:export`, `bible:study:stage`, `icons:generate`; testes: `test:regression` (todos) ou por área (ver skill `regression-test`).

## Arquitectura (mapa)

| Área | Onde |
|------|------|
| UI shell / abas | `src/shellNav.ts`, `src/shellRadial.ts`, `src/App.tsx` |
| Leitor Bíblia | `src/components/`, `src/features/`, `src/bibleEngine.ts` |
| S21 offline | `src/bibleOffline.ts`, `src/offlineStorageGuard.ts`, `data/bible/s21/` |
| Ambiente/build | skill `pipeline` (validar Node/Java/Gradle antes de install/sync/APK) |
| Canon S21, USFM, tipos de livro/passagem (nome histórico da pasta; sem API YouVersion) | `src/youversion/`, `src/bibleS21Canon.ts` |
| Áudio no app | `src/bibleAudioControls.ts`, `src/bibleNativeAudio.ts`, `src/bibleChapterAudio*` |
| API | `api/`, `src/apiBase.ts` |
| Assets build | `scripts/stage-bible-assets.mjs`, `scripts/stage-study-assets.mjs` |
| Conversão S21 | `scripts/convert-s21.mjs` → `data/bible/s21/books/*.json` + `manifest.json` |

## Dados bíblicos no app

- Formato livro: `{ version, book, usfm, bookId, title, chapters: [{ chapter, verses: [{ number, text }] }] }`
- Fonte MySword/export → `npm run bible:s21` (não editar JSON de livros à mão em massa)
- Offline-first: IndexedDB / preferências Capacitor; limpar slate só com confirmação explícita (`cleanSlate.ts`)

## Regras de engenharia

1. Mudanças mínimas e alinhadas ao código existente (componentes, tokens, i18n).
2. Abas principais: Plan e Bible (não reintroduzir shell antigo sem pedido).
3. **Anti-legado em toda mudança de arquitetura/engenharia:** só o caminho canónico — código morto e legado não são restrição; na área tocada saem na mesma mudança (sem dual paths nem wrappers deprecated). Ver skill `architecture` (linha vermelha 2).
4. Mobile: `build:mobile` + `cap sync` antes de APK; não commitar `.env` / `google-services` secrets.
5. Não misturar pasta `Downloads\Archiv1\Bible` (arquivo pessoal) com o repo — só importar via scripts/`data/`.
6. Commits só quando o utilizador pedir; push a `master` só com pedido explícito.
7. Preferir português na comunicação com o utilizador.
8. **Verificação manual é do utilizador:** não conduzir a app num browser
   visível nem no dispositivo — o utilizador testa. O agente corre as
   checagens automáticas exigidas pela criticidade (`tsc`, `test:*`, e nas
   criticidades Alta/Média com UI a verificação **headless** — skill
   `regression-test` §3.1: nenhum erro passa despercebido). Ler o retorno assim:
   - **sem comentário** sobre a mudança anterior = deu certo, seguir em frente;
   - **pedido de alteração** sobre o mesmo ponto = o resultado ainda não foi
     atingido — rever a abordagem, não repetir a mesma solução.
9. **Revisão obrigatória antes de concluir:** depois de implementar e antes de
   entregar, rever sempre o próprio diff do pedido — boas práticas
   padronizadas, alinhadas com a lógica de negócio, sempre que possível:
   - fluxos completos: estados de erro, carregamento, cancelamento/corrida
     (async), reabertura, nenhuma funcionalidade perdida pela mudança;
   - regras de negócio (versões, marcas, cores rápidas, conta) respeitadas e
     sem efeitos surpresa noutros overlays/ecrãs;
   - acessibilidade (roles/aria coerentes com o comportamento), i18n FR/HT
     (a UI muda de idioma com a versão), tokens/componentes existentes;
   - performance (renders desnecessários, reflow, efeitos com deps erradas);
   - comentários e docs ainda verdadeiros; sem código morto nem caminho duplo.
   Corrigir o que encontrar e listar na resposta o que foi revisto/corrigido.
10. **Bloco final git (manual) — obrigatório:** após qualquer alteração de código/config no repo, a resposta **deve sempre** terminar com o bloco pronto a copiar (`git add` + `git commit` + mensagem). **Não importa** o tamanho da resposta (mesmo 1 frase). **Não** omitir por resposta curta, “ajustes finos” ou follow-up. **Não** correr `git add` / `git commit` até pedido explícito. Só omitir se **não** houver mudanças no working tree nesta sessão de edição.

### Formato do bloco git (sempre no fim da resposta)

Preferir PowerShell (Windows / este repo):

```text
git add -A
git commit -m @"
<tipo>: <assunto em 1 linha>

<1–2 frases do porquê / impacto>
"@
```

Bash/macOS (alternativa):

```text
git add -A
git commit -m "$(cat <<'EOF'
<tipo>: <assunto em 1 linha>

<1–2 frases do porquê / impacto>
EOF
)"
```

## Ao criar funcionalidade nova

1. Localizar o feature folder / componente existente.
2. Reutilizar `bibleEngine` / `bibleOffline` / `youversion/client` (só assets) em vez de parsers paralelos.
3. Se precisar de novo dataset: script em `scripts/` + stage no build.
4. Testar com os scripts `test:*` relevantes.
5. Documentar caminhos de dados tocados (para não confundir com `agentask` / arquivo).

## Fora de âmbito

- Geração ElevenLabs / Proverbes compile → `agentask`
- Apagar/restaurar ficheiros em Downloads → `nao-destrutivo`
- Validação de ambiente/build → `pipeline`
