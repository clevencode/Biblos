# Biblos — instruções para o Claude

## Git em sessões cloud (Claude Code na web / app)

- **Enviar sempre diretamente para `master`** após cada commit, sem perguntar
  (autorização permanente do dono do repositório para sessões cloud).
- Também fazer push para a branch da sessão (`claude/...`).
- Antes de enviar: `git fetch origin master` e confirmar que é fast-forward
  (`git merge-base --is-ancestor origin/master HEAD`). Se o `master` tiver
  commits novos, **não** forçar nem reescrever histórico — parar e perguntar.
- Nunca `push --force` para `master`.

## Contexto do projeto

- Guia de engenharia: `.cursor/skills/biblos-app/SKILL.md` (arquitetura,
  scripts, regras). Comunicação com o utilizador em português.
- Metodologia de trabalho: `.cursor/skills/pdca-dev/SKILL.md` — classificar
  o pedido (simples / médio / complexo) e aplicar a metodologia proporcional:
  ciclo leve, PDCA compacto ou PDCA completo (PLAN → DO → CHECK → ACT),
  combinado com as regras de `biblos-app`.
- Anti-legado: em **toda** mudança de arquitetura/engenharia, código morto e
  legado não se consideram — na área tocada saem na mesma mudança (provado com
  `grep` por leitores reais); exceção só para migração de dados do utilizador.
  Regra completa: `.cursor/skills/architecture/SKILL.md` (linha vermelha 2).
- Não-regressão: `.cursor/skills/regression-test/SKILL.md` — cada pedido novo
  não pode quebrar o que já foi validado (`validated.md`). Portão proporcional
  à criticidade: `npm run test:changed` (só o que a mudança toca; crítica →
  completo) e `npm run test:regression` (tsc + todos, em paralelo).
