# Handoff para o Codex — Grimório do Mundo (02/12/2026)

> Leia isto primeiro, depois `CLAUDE.md` (fonte de verdade do projeto: regras, arquitetura, fases).
> O Claude Code ficou sem limite no meio da **finalização da Fase 16**. Tudo está commitado; nada ficou pela metade no código.

## 1. Onde parou (estado exato)

- **Branch:** `feat/jogador-mobile` (NÃO é a `main`). HEAD = `5144131 docs: registra ficha interativa` (ou o commit deste handoff, logo acima dele).
- **16 commits à frente de `origin/feat/jogador-mobile` — ainda NÃO enviados (`git push` pendente).**
- **Fase 16 (ficha interativa) — 7 de 7 tarefas implementadas, cada uma revisada e aprovada.** `npm test` = 345/345; `npm run build` OK.
- **ATUALIZAÇÃO 02/12 ~20h:** a revisão final **foi concluída** (resultado na seção 8) e o branch **foi enviado** (`git push` de `c9c55e6`).
  Há **edições não commitadas de outro agente** no working tree (13 arquivos: `engine.ts`, `migrate.ts`, `sheetDiff.ts`,
  `sheetPolicy.ts`, `sessionContext.tsx`, `ChangesPanel.tsx`, `protocol.ts`, `inventory.ts`, `normalizeCharacter.ts`,
  `character.ts` + 3 testes) — ver seção 8 sobre o que elas cobrem. Não foram revisadas nem testadas.
- **O que faltava fazer (nesta ordem):**
  1. ~~Revisão final do branch inteiro~~ — **feita** (seção 8); falta revisar as áreas listadas em "8.4 Não revisado".
  2. **Uma rodada de correções**: o Importante 8.1 + terminar/commitar as edições pendentes com teste; depois `npm test` e build.
  3. ~~`git push`~~ — feito para `c9c55e6`; fazer de novo após as correções → a Vercel gera o preview `https://grimorio-do-mundo-git-feat-jogador-mobile-tostess-projects.vercel.app` (preview tem login da Vercel; o usuário abre logado no celular).
  4. **Oferecer sessão de teste ao usuário** (ver seção 6) e entregar o relatório final em pt-BR, incluindo a lista "Decisões que tomei" (seção 5).
  5. **Perguntar ao usuário** como integrar o branch: merge local na `main`, PR, ou manter. **Não fazer merge nem push na `main` sem ele pedir.**
- Depois disso, o próximo trabalho natural é a **criação guiada de personagem** (fora do escopo da Fase 16; o usuário disse que viria "na próxima atualização").

## 2. Como trabalhar neste repo

- Usuário fala português (pt-BR); textos de interface em pt-BR. Ele testa pelo **celular** (jogador) e PC (mestre).
- O usuário pediu explicitamente: **executar sem ficar perguntando**; tomar decisões e reportar no fim.
- `npm test` → `node --test "tests/**/*.test.ts"` (Node roda `.ts` direto; imports com extensão `.ts`).
- **Build pelo PowerShell** (`npm run build`). No Git Bash um `import.meta.glob` quebra (problema pré-existente, não é bug).
- `npm install` precisa de `--strict-ssl=false` (proxy/antivírus; `.npmrc` já cuida).
- **Não use as portas 4173/4174** (servidores de teste do usuário). Use outra porta para dev/preview.
- Regras fixas: sem dependência nova, sem `any`, CSS Modules, reducer puro, SQLite só via `dbRun`/`dbQuery` (fila `_enqueue`), host autoritativo (personagem do remetente sempre por `getPeerInfo(from).characterId`).
- Celular ≤ 767 px: sem rolagem lateral a 360 px, campos com fonte 16 px, alvos de toque ≥ 44 px.
- Conteúdo de regras: **só SRD 5.1 (CC-BY 4.0)**, tradução nossa. Nunca copiar texto do Livro do Jogador (PHB). O que falta no SRD entra pela "Biblioteca de conteúdo próprio" do mestre.
- Commits do Claude usavam o trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; use o seu próprio padrão.

## 3. O que a Fase 16 entregou (resumo; detalhes em CLAUDE.md › "Fase 16")

- **Escolhas + calculadora + ajustes.** `Character.build` (classe/subclasse/raça/sub-raça/antecedente/atributos-base/ASI/talentos/escolhas/perícias/`raceAbilityChoices`/`autoProfs`), `inventory`, `coins`, `overrides`. Números calculados continuam gravados nos campos antigos (`hpMax`, `armorClass`, `attacks`, `spellSlots`, …) para o resto do app não mudar. `build === null` = ficha antiga (banner "Ativar cálculo automático" → `migrateToBuild`).
- **`src/rules/`** (puro, testado): `content.ts` (tipos/`buildContent`), `engine.ts` (`applyBuild`/`computeDerived`), `overrides.ts` (✎/❗: `setOverride`, `recalc`, `keep`, `commitOverride`, `sheetAlerts`, `overrideLabel`), `migrate.ts`, `inventory.ts`, `sheetDiff.ts` (`diffSheets`/`revertChange`), `useContent.ts`, `contentSource.ts`, `masterContent.ts`, `libraryOps`.
  - **Nunca chamar `applyBuild` sem conteúdo carregado** (ele descarta automáticos que não consegue resolver).
- **Conteúdo SRD pt-BR** em `src/data/srd/` (`srdCore.json`: 12 classes, 12 subclasses, 322 habilidades, 9 raças, 4 sub-raças, 38 traços, 1 antecedente, 1 talento; `srdItems.json`: 599 itens/362 mágicos; carregados sob demanda por `loadSrdContent()`).
- **Biblioteca própria por mundo** (tabela `custom_content`; tela em Fichas › 3ª sub-vista). Enviada ao celular por `CONTENT_LIBRARY` **antes** de `MY_SHEET`; o guest fica com conteúdo `null` até ela chegar.
- **Cadeado:** travada ainda permite equipar/desequipar e diminuir quantidade; liberada aceita `build`/`inventory`/`coins`/`overrides` validados em `src/session/sheetPolicy.ts`.
- **Registro de alterações só do mestre** (tabela `sheet_changes`, 200 por ficha; botão 📋 no painel; `ChangesPanel.tsx`; desfazer por linha com aviso de conflito). Com a calculadora ligada, registra só as **causas** (nível, item, ASI, ajuste), não os números derivados.
- **Mundo-demo Vháleth:** os 5 PCs (PIN 1111–5555) já usam a calculadora. Mundos-demo carregados antes continuam com fichas antigas (o carregamento é idempotente).

## 4. Foco da revisão final (o que ainda não foi olhado em conjunto)

- **Segurança/host autoritativo:** `SHEET_UPDATE` com `build`/`inventory`/`overrides` absurdos ou maliciosos; campos protegidos; editar ficha de outro; burlar o cadeado; validação de `CONTENT_LIBRARY` no guest (`parseContentLibrary`).
- **Integridade:** patches concorrentes (`patchCharacterDB`), desfazer do registro restaurando o estado certo, migração de ficha antiga sem perder dados, sessões/fichas antigas carregando.
- **Regras 5e comuns:** PV, CA, bônus de ataque/dano, espaços, proficiência, salvaguardas/perícias; ❗ falso ou valor manual perdido.
- **Celular:** 360 px sem rolagem lateral; fontes 16 px; alvos 44 px.
- **Desempenho:** recálculo a cada tecla; tamanho de biblioteca + ficha pelo P2P.

**Pendências menores já conhecidas (decidir se alguma vira obrigatória antes do merge):**
- T1: `applyBuild` descarta automáticos sem conteúdo resolvível; migração marca proficiências de classe/raça/antecedente; notas de ataque automático sobrescritas no recálculo; `normalizeBuild` não checa tipos de `baseAbilities` (a política checa); classes sem magia zeram `spellSlots`.
- T2: treino de armas do alto elfo; seletor de ancestral dracônico; invocações `choose:8`; dano líquido `''`.
- T3: inputs de lista sem `maxLength`; erro genérico para nome vazio; limites fixos no SpellCard; biblioteca inicial inválida deixa o guest com conteúdo `null`; "Carregando biblioteca…" sem fim em falhas repetidas; ids órfãos após excluir; biblioteca inteira reenviada a cada gravação.
- T4: `autoProfs` vazio em fichas migradas (proficiências antigas nunca desmarcadas sozinhas); faixa no singular para N=1; inputs de nível/base voltam ao vazio; `CharacterSheet.tsx` com 826 linhas; Duelismo não confere arma na outra mão; Especialização detectada por substring do id.
- T6: conflito do `build:activate` só olha `build`; desfazer marca "desfeito" mesmo sem mudar nada; flag `undone` não atômica; evento emitido mesmo se a gravação falhar; itens re-adicionados vão para o fim; heurística do rótulo "Manter".
- T7: indentação da árvore no CLAUDE.md; `computeDemoSheet` duplica o laço de `migrateToBuild`; teste monta `ContentData` à mão; último teste do demo fraco; mundos-demo antigos mantêm fichas antigas; texto livre de subclasse antiga fica no cabeçalho após trocar de classe no celular.

## 5. Decisões que o Claude tomou sozinho (reportar ao usuário no fim)

1. Executar no branch existente `feat/jogador-mobile` — custo se errado: mover commits (barato).
2. Usuário dispensou perguntas; design e plano saíram das decisões do executor (listadas em "Decisões do executor" no design) — custo: retrabalho no que ele discordar.
3. T4 incorporou ajustes do motor: sem ❗ quando o novo cálculo = valor atual; escolha +1/+1 do meio-elfo; desmarcar proficiências automáticas que deixam de valer; Estilo de Luta Defesa +1 CA; preservar notas em ataques automáticos — custo: diff um pouco maior.
4. Pendências menores da T5 (checagem de quantidade com a ficha travada só no que mudou; ler o cadeado dentro do callback de gravação; aviso de FOR "−10 pés") foram feitas na T6 — custo: diff extra pequeno.
5. Com a calculadora ligada, o registro mostra só as causas (nível, item, ASI, ajuste), não os números derivados; desfazer a causa recalcula — custo: o mestre não vê explicitamente a mudança de um número derivado.
6. Ficha do Trapaceiro Arcano (Lyanea, demo) fica com 3 ajustes ✎ porque a subclasse não está no SRD; Kaelith PV 33→32 e Brenna CAR 15→16 para bater com o cálculo.
7. Regras de 2014 (SRD 5.1), uma classe por personagem; sobrecarga de peso só exibida, sem penalidade.

## 6. Sessão de teste para o usuário

- Mestre: rodar local (`npm run build` + `npx vite preview --port 4180 --host`, ou `npm run dev -- --port 5180 --host`), abrir no PC, "✨ Carregar mundo de exemplo (Vháleth)", aba ⚔️ Sessão → "Nova Sessão", **liberar 🔓 as fichas** dos jogadores (o usuário entra como jogador e não consegue destravar sozinho).
- Jogador (celular): `https://grimorio-do-mundo-git-feat-jogador-mobile-tostess-projects.vercel.app/?join=<código>` (mesma versão do mestre, após o push), PINs 1111 (Alaric) … 5555 (Kaelith).
- Roteiro de verificação no navegador usado pelo Claude (playwright-core + Chrome do sistema, mestre 1400×900 + iPhone 13 emulado) ficou fora do repo, em
  `C:\Users\gabri\AppData\Local\Temp\claude\90a25ec81f07fff2\db601944-d75b-4bf4-86a9-daffb7c193b8\scratchpad\e2e\f16.mjs` (pode ter sido apagado pelo sistema).

## 7. Arquivos de apoio

- Design: `docs/superpowers/specs/2026-12-02-ficha-interativa-design.md`
- Plano (7 tarefas, restrições globais, foco de revisão): `docs/superpowers/plans/2026-12-02-ficha-interativa.md`
- Registro detalhado do processo (fora do git, pode ser apagado depois): `.superpowers/sdd/2026-12-02-ficha-interativa/` (`progress.md`, briefs e relatórios por tarefa).
- Outros pendentes de fases anteriores: ver "Próxima sessão" em `CLAUDE.md` (caderno editável pelo mestre aguardando aprovação; teste em aparelhos reais; Livro do Jogador em PDF adiado).

## 8. Revisão final do branch — CONCLUÍDA (02/12/2026, ~20h)

Revisor independente (modelo mais forte) sobre `8128139..5144131`, sem os JSON do SRD. **Veredito: pronto para merge com correções.** Nenhum problema crítico; nenhuma brecha de segurança ou perda de dados encontrada nas sondagens.

**Confirmado como sólido:** host autoritativo no `SHEET_UPDATE` (personagem pela conexão, cadeado relido dentro da fila do `patchCharacterDB`, `applyBuild` no host com o conteúdo do mestre — números derivados enviados pelo jogador não sobrevivem; campos protegidos restaurados); `sheetPolicy` travada/liberada; `CONTENT_LIBRARY` tudo-ou-nada; `useContent` nulo até carregar tudo; modelo ✎/❗ (`autoAck`) sem ❗ falso em migração e subida de nível; desfazer dentro da fila com confirmação de conflito; spot-check dos ids do SRD; regras de 16 px / 44 px no CSS do celular.

### 8.1 Importante (corrigir antes do merge)
- **Registro de alterações não anota marcações manuais de perícia/Especialização/salvaguarda com a calculadora ligada.** Em `src/rules/sheetDiff.ts`, `diffSheets` só compara `abilities`/`skills`/`savingThrows` dentro de `if (!calc)`. O jogador (ficha liberada) marca Especialização em Furtividade → a política aceita, `applyBuild` mantém a marca manual, mas o mestre não vê linha nem pode desfazer. **Correção:** sempre comparar `skills` e `savingThrows`, ignorando diferenças que vêm só de `build.autoProfs` (antes/depois); teste: calc ligada + marcar Especialização → 1 linha e desfazer funciona.

### 8.2 Menores (podem esperar; os 3 primeiros são baratos)
1. `BuildPanel.tsx`: nível muda a cada tecla (digitar "12" passa pelo nível 1 e pode cortar espaços/recursos) → gravar no blur/Enter.
2. Texto antigo de subclasse fica no cabeçalho após trocar de classe → limpar `subclass` quando `build.classId` muda.
3. `deleteCharacterDB` não apaga as linhas de `sheet_changes` daquele personagem.
4. Excluir conteúdo da biblioteca muda números das fichas que o usam sem ❗ (só o aviso de exclusão menciona).
5. Registro guarda antes/depois inteiros (textos e inventário) → inchaço; considerar juntar linhas seguidas do mesmo campo.
6. Itens mágicos +N fora da CA/ataque (já adiado); zarabatana com dano `"1"` e rede com dano `""`.
7. Contadores de jogo só ocultos, não agrupados (o design diz "agrupados").
8. Pré-existente: `CharacterList.handleChange` pode regravar cópia velha; corrida inofensiva de desfazer antes de subir `sheetVersion`.

**Triagem das pendências adiadas do ledger:** nenhuma é obrigatória antes do merge. Ruling "registrar só causas" vale, com a emenda do 8.1.

### 8.3 Edições não commitadas no working tree (de outro agente)
O revisor só olhou o `git diff` (não fazem parte do veredito): cobrem o conflito do `build:activate` (T6), a migração que marcava proficiências que a ficha antiga não tinha (`build.legacyProfs`, validado na política), item equipado com quantidade 0 e parte da corrida do desfazer. **Não cobrem o 8.1.** Precisam de teste e commit.

### 8.4 Não revisado (falta revisar)
- `src/components/Characters/ContentLibrary/ContentForms.tsx`; `ContentLibrary.tsx` (exceto a confirmação de exclusão); `src/rules/libraryOps.ts`
- `CharacterSheet/TabHabilidades.tsx`, `AttackList.tsx`, `pickerItems.ts`, `sheetShared.ts`, `Dialog.tsx`; `BuildPanel.tsx` abaixo da parte de cima
- `src/rules/progression.ts`
- `src/data/demoCharacters.ts` e seus testes (a revisão da Tarefa 7 cobriu, aprovada)
- Mudança no `SpellCard`; diff do `protocol.ts` em detalhe
- A maioria dos arquivos de teste (inclusive `srdContent.test`)
- JSON do SRD além de verificações pontuais
- Documentação da Fase 16 (CLAUDE.md e `docs/`)
- As edições não commitadas da seção 8.3

### 8.5 Sessão de teste em andamento (02/12 ~20h)
Mestre rodando no PC do usuário a partir de um worktree limpo em `c9c55e6` (scratchpad `wt-test`, `vite preview` porta 4180) com o mundo-demo e sessão aberta; o script libera 🔓 automaticamente a ficha de quem entra. Jogador pelo preview da Vercel do mesmo commit.
