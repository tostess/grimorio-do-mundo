# AGENTS.md — Grimório do Mundo

**Codex: comece por `docs/HANDOFF-CODEX.md`** — diz exatamente onde o trabalho parou (finalização da Fase 16 no
branch `feat/jogador-mobile`) e o que fazer em seguida.

Depois leia `CLAUDE.md`: é a fonte de verdade do projeto (visão geral, regras de negócio, arquitetura, convenções,
histórico de todas as fases). As regras dele valem para qualquer agente, não só para o Claude.

Resumo das regras que mais pesam:
- Responder ao usuário em português (pt-BR); textos da interface em pt-BR.
- Sem dependência nova, sem `any`, CSS Modules, reducer puro; SQLite só por `dbRun`/`dbQuery` (fila `_enqueue`).
- `npm test` (node --test); `npm run build` pelo PowerShell (Git Bash quebra um `import.meta.glob`).
- Não usar as portas 4173/4174. Não fazer merge/push na `main` sem o usuário pedir.
- Conteúdo de regras só do SRD 5.1 (CC-BY), nunca texto do Livro do Jogador.
