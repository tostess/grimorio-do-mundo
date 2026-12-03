# Combate por turnos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Combate por turnos iniciado pelo mestre (no mapa e nos painéis), com pronto como filtro de entrada, Turno de Vantagem, iniciativa rolada por cada jogador (celular e PC), faixa de retratos no topo do mapa com vez e X de caído.

**Architecture:** Regras puras em `src/session/combat.ts` (`(state, …) → state`). O host aplica a regra, grava no `SessionState` e faz broadcast de `COMBAT_STATE` com o combate inteiro; o jogador só envia `INITIATIVE_ROLL`. UI: `CombatStrip` compartilhada, `CombatSetupDialog` e controles de fase do mestre, `InitiativePrompt` do jogador.

**Tech Stack:** React 18 + TS + CSS Modules, PeerJS, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-02-combate-por-turnos-design.md`

## Global Constraints

- Textos em pt-BR; nome exato **"Turno de Vantagem"**.
- Sem dependência nova, sem `any`, CSS Modules, reducer puro.
- Host autoritativo; identidade do remetente sempre pela conexão (`from`), nunca por campo da mensagem.
- `COMBAT_STATE` não leva avatar.
- Funciona igual no celular (≤ 767 px) e no PC do jogador; alvos de toque ≥ 44 px; campos com fonte 16 px.
- Iniciativa aceita: inteiro de −20 a 60. Bônus extra do jogador: −20 a 20.
- `npm test` verde; build pelo PowerShell.
- Trabalho no worktree `feat/combate-turnos` (o checkout principal tem edições de outro agente).

## Review Focus

1. Jogador reconecta durante `rolling` sem ter rolado → janela de iniciativa volta (entrada migrada por `migratePeerId`).
2. Mestre remove o participante que está na vez → vez passa ao seguinte sem pular ninguém nem sair do índice.
3. `INITIATIVE_ROLL` repetido, fora da fase, ou de quem não está no combate → descartado.
4. Todos os NPCs caídos e `nextTurn` → não entra em laço infinito.
5. Faixa com 10+ participantes no celular de 360 px → rola na horizontal sem cobrir 🎲/🎯.

---

### Task 1: Regras puras do combate

**Files:**
- Modify: `src/types/session.ts` (`CombatPhase`, `AdvantageSide`, `InitiativeEntry.initiative: number | null`, `initBonus`, `color?`, `CombatState.phase/advantageSide`; `INITIAL_SESSION_STATE.combat`)
- Create: `src/session/combat.ts`
- Test: `tests/session/combat.test.ts`

**Interfaces — Produces (todas puras, `src/session/combat.ts`):**
- `IDLE_COMBAT: CombatState`
- `normalizeCombat(raw: unknown): CombatState` (sessões/snapshots antigos: `phase` a partir de `active`, `initBonus: 0`, `advantageSide: null`)
- `setupCombat(entries: InitiativeEntry[], side: AdvantageSide | null): CombatState`
- `endAdvantage(s): CombatState`
- `recordInitiative(s, entryId, total): CombatState` (só `rolling`, entrada existente com `null`, total válido; senão devolve `s`)
- `setInitiative(s, entryId, total | null): CombatState` (mestre: qualquer fase ≠ idle, sobrescreve)
- `rollNpcInitiatives(s, d20: () => number): CombatState`
- `canBegin(s): boolean`
- `beginRounds(s): CombatState` (desempate: total ↓, `initBonus` ↓, jogador antes de NPC, nome)
- `nextTurn(s): CombatState` (pula NPC com `hp <= 0`; se todos pulados, avança 1 normalmente)
- `moveEntry(s, entryId, toIndex): CombatState` (vez continua em quem estava)
- `removeEntry(s, entryId): CombatState`
- `addLateEntry(s, entry): CombatState` (em `running`: fim da fila com `initiative: null`; antes: participante normal com `null`)
- `isDown(e): boolean`, `isValidInitiative(n: unknown): n is number`
- `sideOf(e): AdvantageSide` (`isNPC` → `'enemies'`)

- [ ] Step 1: testes cobrindo cada função, incluindo os itens 2–4 da Review Focus, o desempate e `normalizeCombat({active:true, round:2, currentTurnIndex:1, entries:[…sem initBonus]})` → `phase: 'running'`.
- [ ] Step 2: `npm test` falha (módulo inexistente).
- [ ] Step 3: implementar tipos e `combat.ts`.
- [ ] Step 4: `npm test` verde.
- [ ] Step 5: commit `feat(combate): regras puras do combate por turnos`.

### Task 2: Protocolo e host

**Files:**
- Modify: `src/net/protocol.ts` — remover `COMBAT_START`, `COMBAT_END`, `TURN_ADVANCE`, `INITIATIVE_UPDATE`; adicionar `COMBAT_STATE { combat: CombatState }` e `INITIATIVE_ROLL { total: number }`.
- Modify: `src/net/SessionHost.ts` — `resetAllReady()` (zera e `onPeersChange`).
- Modify: `src/store/sessionContext.tsx`
- Modify (compilar): `Bestiary.tsx`, `MasterDashboard.tsx` (`NpcSection`, `InitiativeTracker`), `tablePanels.tsx`, `MobileShell.tsx`, `CombatReport` (iniciativa `null` → "—").

**Interfaces — Produces (contexto):**
- `combatSetup(entries, side)`, `combatEndAdvantage()`, `combatRollNpcs()`, `combatSetInitiative(entryId, total | null)`, `combatBegin()`, `combatNext()`, `combatMove(entryId, toIndex)`, `combatRemove(entryId)`, `combatAddLate(entry)`, `endCombat()` (zera pronto de todos), `setPeerReadyAsMaster(peerId, ready)` (com combate `running`/`rolling`/`advantage` e `ready = true`, chama `combatAddLate` com a entrada montada da ficha), `sendInitiativeRoll(total)` (guest).
- Helper interno `_commitCombat(next)`: `dispatch SET_COMBAT` + broadcast `COMBAT_STATE` + `updateSnapshot`.
- Host recebendo `INITIATIVE_ROLL`: entrada cujo `peerId === from`; `recordInitiative`; descarta se não mudou.
- Guest recebendo `COMBAT_STATE`: `normalizeCombat`; `APPLY_SNAPSHOT` também normaliza `combat`.
- Entrada de jogador montada de `assignedCharacters[peerId]` (`hp: hpCurrent`, `hpMax`, `ac`, `initBonus: initiative`); NPC do roster: `initBonus: 0`; bestiário: mod. DES.
- Log: "Combate iniciado", "Turno de Vantagem — Jogadores/Inimigos", "Iniciativa: rolem!", "X rolou iniciativa N", "Rodada N — vez de X", "X saiu da ordem", "Combate encerrado".

- [ ] Step 1: teste de `isValidInitiative` já cobre a borda; adicionar teste de `pickSnapshot` continuar copiando `combat`.
- [ ] Step 2: implementar; `npx tsc --noEmit` limpo.
- [ ] Step 3: `npm test` verde; commit `feat(combate): protocolo COMBAT_STATE e ações do host`.

### Task 3: Faixa de retratos

**Files:**
- Create: `src/components/Session/Combat/CombatStrip.tsx` + `.module.css`
- Modify: `GuestBattleView.tsx` (topo do canvas e estado sem mapa), `BattleMapView.tsx` (topo do canvas), `MobileShell.tsx` (substitui a faixa de turno; toque abre a gaveta de iniciativa), `MasterDashboard.tsx` (acima dos painéis).

**Interfaces:** `CombatStrip({ onEntryClick?: (entryId) => void, compact?: boolean })` — lê `session.combat`, `session.assignedCharacters`, `session.myPeerId`. Rótulo: fase `advantage` → "Turno de Vantagem — Jogadores|Inimigos"; `rolling` → "Rolando iniciativa"; `running` → "Rodada N · Vez de X". Retrato 40 px (vez: 52 px + anel dourado + ▶), X vermelho se `isDown`, ✅/⏳ em `rolling`, lado não favorecido esmaecido em `advantage`, "você" no próprio. Lista `sr-only`. Posição absoluta no topo do wrapper do canvas, `pointer-events` só nos retratos.

- [ ] Step 1: implementar e integrar; build limpo.
- [ ] Step 2: commit `feat(combate): faixa de retratos no mapa`.

### Task 4: Controles do mestre

**Files:**
- Create: `src/components/Session/Combat/CombatSetupDialog.tsx`, `CombatControls.tsx`, `EntryMenu.tsx` (+ um `.module.css`)
- Modify: `BattleMapView.tsx` (botão ⚔️ Combate + `CombatControls` na toolbar; clique no retrato abre `EntryMenu`), `MasterDashboard.tsx` (`InitiativeTracker` usa `CombatSetupDialog`/`CombatControls`/`EntryMenu`; toggle de pronto no `PeersPanel` via `setPeerReadyAsMaster`), `Bestiary.tsx` e `NpcSection` (usam `combatAddLate`).

**Interfaces:**
- `CombatSetupDialog({ characters, onClose })`: jogadores conectados com toggle ✅/⏳ (só prontos entram), NPCs do roster e tokens NPC do mapa ativo com checkbox, "+ NPC" (nome, PV, CA, bônus), seletor Turno de Vantagem (Nenhum/Jogadores/Inimigos), "Iniciar".
- `CombatControls()`: `advantage` → "Fim do Turno de Vantagem"; `rolling` → "Rolar NPCs", "Começar" (desabilitado sem `canBegin`); `running` → "Próximo →"; sempre "Encerrar" (chama o `onEndCombat` do dashboard para o `CombatReport`).
- `EntryMenu({ entryId, onClose })`: definir iniciativa (campo + 🎲), ← / → (mover), dano/cura, "Remover da ordem".

- [ ] Step 1: implementar; build limpo.
- [ ] Step 2: commit `feat(combate): controles do mestre`.

### Task 5: Janela de iniciativa do jogador

**Files:**
- Create: `src/components/Session/SessionGuestShell/InitiativePrompt.tsx` + `.module.css`
- Modify: `SessionGuestShell.tsx` e `MobileShell.tsx` (montam o prompt), `CombatStrip` (botão "🎲 Rolar iniciativa" quando minimizado).

**Interfaces:** abre quando `phase === 'rolling'` e a entrada com `peerId === myPeerId` tem `initiative === null`. Mostra "d20 + N" (N = `myCharacter.initiative`), Bônus extra com − / campo / + (−20…20), "Rolar" → `rollDice(notation, 'Iniciativa')` e `sendInitiativeRoll(total)`, mostra o total e fecha em ~1,5 s. "Minimizar" esconde até o botão da faixa. Portal, folha no celular, janela no PC (padrão do `DicePanel`).

- [ ] Step 1: implementar; build limpo.
- [ ] Step 2: commit `feat(combate): janela de iniciativa do jogador`.

### Task 6: Verificação e documentação

- [ ] Step 1: Playwright (fora do projeto): mestre 1400×900 + jogador iPhone 13 + jogador PC, mundo Vháleth. Cenários: pronto do jogador e pelo mestre; iniciar com Turno de Vantagem (Jogadores); fim do turno; janela no celular e no PC com bônus extra; mestre rola NPCs e define a de quem não rolou; começar e ordem correta; Próximo; dano até 0 → X em todos; remover; mover; atrasado entra no fim; reconectar no `rolling` reabre a janela; encerrar zera pronto; 360 px sem rolagem lateral.
- [ ] Step 2: `npm test` + build PowerShell.
- [ ] Step 3: seção "Fase 17 — Combate por turnos" no `CLAUDE.md` e protocolo atualizado em "Regras de Negócio".
- [ ] Step 4: commit e push do branch `feat/combate-turnos` (preview próprio na Vercel).
