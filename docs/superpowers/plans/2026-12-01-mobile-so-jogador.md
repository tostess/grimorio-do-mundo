# Celular e tablet só como jogador — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Celular/tablet abrem num app só de jogador (tela de código → personagem + PIN → jogo) que continua na sessão ao fechar o app até o jogador tocar em "Sair da sessão".

**Architecture:** `main.tsx` decide o modo uma vez (regra pura `isPlayerDevice`). Em modo jogador monta `SessionProvider > PlayerApp` (sem `WorldProvider`/SQLite). As credenciais do jogador passam de `sessionStorage` para `localStorage` via `guestStorage()`. O código da sessão é guardado já na entrada, separado de personagem/PIN.

**Tech Stack:** React 18 + TypeScript + CSS Modules; testes `node --test` (arquivos `tests/**/*.test.ts`, importam `.ts` com extensão).

**Spec:** `docs/superpowers/specs/2026-12-01-mobile-so-jogador-design.md`

## Global Constraints

- Sem dependências novas. Sem `any`. CSS Modules por componente.
- Computador: comportamento igual ao atual (exceto textos dos botões de saída e a tela "Conectando…" aparecer mais cedo).
- Nenhum componente do app do jogador pode usar `useWorldStore`/`useAppStore` nem chamar SQLite.
- Modo decidido uma vez na abertura; não muda ao girar a tela.
- Textos: botão "Sair da sessão"; confirmação "Sair da sessão? Para voltar você vai precisar do código e do PIN."
- Sair apaga código, personagem e PIN; preserva `deviceId` e rascunhos de caderno.

## Review Focus

1. Abrir o app sem internet/broker fora → em ~10 s aparece a tela de falha com "Tentar novamente" e "Sair da sessão" (nunca "Conectando…" eterno). → Task 3 (timeout antes do `open`) + Task 5 (offline emulado).
2. Sessão salva + link novo com outro código → entra na sessão nova, esquece a antiga. → Task 2 (`decidePlayerStart`).
3. Mestre trocou o PIN com o app fechado → personagem esquecido, código mantido, lista de personagens aparece. → Task 2 (`forgetCharacter`) + Task 3 (uso no `onJoinRejected`).
4. iPad em "modo desktop" (UA de Mac) e celular deitado → modo jogador; notebook com toque usado com mouse → modo mestre. → Task 1.
5. Sair e reabrir com `?join=` ainda na barra → tela do código vazia, sem reconectar sozinho. → Task 3 (`closeSession` limpa o endereço) + Task 5.

---

### Task 1: Regra de aparelho e armazenamento do jogador

**Files:**
- Create: `src/session/playerDevice.ts`
- Test: `tests/session/playerDevice.test.ts`

**Interfaces:**
- Produces:
  - `interface DeviceInfo { userAgent: string; platform: string; maxTouchPoints: number; coarsePointer: boolean; hoverNone: boolean }`
  - `isPlayerDevice(d: DeviceInfo): boolean` (pura)
  - `isPlayerMode(): boolean` — lê `navigator`/`matchMedia('(pointer: coarse)')`/`matchMedia('(hover: none)')` na primeira chamada e guarda o resultado em variável do módulo
  - `guestStorage(): Storage` — `localStorage` em modo jogador, senão `sessionStorage`

- [ ] **Step 1: Write the failing tests** (`tests/session/playerDevice.test.ts`), com um helper `dev(partial)` que parte de um computador (`userAgent` de Windows/Chrome, `platform: 'Win32'`, `maxTouchPoints: 0`, `coarsePointer: false`, `hoverNone: false`):
  - `android é jogador` — UA com `Android` → `true`
  - `iphone é jogador` — UA com `iPhone` → `true`
  - `ipad é jogador` — UA com `iPad` → `true`
  - `ipad em modo desktop é jogador` — UA de Mac Safari, `platform: 'MacIntel'`, `maxTouchPoints: 5` → `true`
  - `mac comum é mestre` — `platform: 'MacIntel'`, `maxTouchPoints: 0` → `false`
  - `computador comum é mestre` — padrão → `false`
  - `notebook com toque usado com mouse é mestre` — `maxTouchPoints: 10`, `coarsePointer: false`, `hoverNone: false` → `false`
  - `toque sem cursor e sistema desconhecido é jogador` — `coarsePointer: true`, `hoverNone: true` → `true`

- [ ] **Step 2: Run** `npm test` — Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implement `src/session/playerDevice.ts`.** Regra: `/Android|iPhone|iPad|iPod/i` no UA; ou `platform === 'MacIntel' && maxTouchPoints > 1`; ou `coarsePointer && hoverNone`. Funções de navegador não podem ser chamadas na carga do módulo (o teste roda em Node).

- [ ] **Step 4: Run** `npm test` — Expected: PASS (todos, incluindo os 43 existentes).

- [ ] **Step 5: Commit** — `feat(sessao): regra de aparelho de jogador`

### Task 2: Código da sessão salvo separado do personagem

**Files:**
- Modify: `src/session/guestCredentials.ts`
- Test: `tests/session/guestCredentials.test.ts`

**Interfaces:**
- Produces:
  - `saveSessionCode(s: KV, hostId: string): void` — grava só `grimorio_join_host`
  - `loadSessionCode(s: KV): string | null`
  - `forgetCharacter(s: KV): void` — remove personagem e PIN, mantém o código
  - `decidePlayerStart(s: KV, urlCode: string | null): { hostId: string; auto?: { characterId: string; pin: string } } | null`
  - `clearCredentials` inalterado (remove código, personagem e PIN)

- [ ] **Step 1: Write the failing tests** (no arquivo existente, reaproveitando `fakeStorage`):
  - `código salvo sem personagem não vira credencial` — `saveSessionCode(s,'abc123')` → `loadSessionCode(s) === 'abc123'` e `loadCredentials(s) === null`
  - `esquecer personagem mantém o código` — `saveCredentials(s, creds); forgetCharacter(s)` → `loadCredentials(s) === null`, `loadSessionCode(s) === 'abc123'`
  - `sair apaga o código e preserva rascunho` — `saveCredentials`, `saveNotebookDraft(s,{characterId:'c1',text:'x',rev:1})`, `clearCredentials(s)` → `loadSessionCode(s) === null`, `loadNotebookDraft(s,'c1')` não nulo
  - `start: nada salvo e sem link → null` — `decidePlayerStart(fakeStorage(), null) === null`
  - `start: só link` — `decidePlayerStart(s, 'xyz789')` → `{ hostId: 'xyz789' }` (sem `auto`)
  - `start: sessão salva sem link volta ao personagem` — `saveCredentials(s, creds)` → `{ hostId: 'abc123', auto: { characterId: 'c1', pin: '1234' } }`
  - `start: só código salvo volta à lista` — `saveSessionCode(s,'abc123')` → `{ hostId: 'abc123' }`
  - `start: link da mesma sessão mantém o personagem` — creds salvas, `urlCode 'ABC123'` → `{ hostId: 'abc123', auto: {...} }` (código em minúsculas)
  - `start: link de outra sessão troca a sessão` — creds salvas, `urlCode 'xyz789'` → `{ hostId: 'xyz789' }` e `loadCredentials(s) === null` depois da chamada

- [ ] **Step 2: Run** `npm test` — Expected: FAIL.

- [ ] **Step 3: Implement** as quatro funções. `decidePlayerStart` normaliza `urlCode` para minúsculas; se o link difere do código salvo, chama `clearCredentials(s)` antes de devolver.

- [ ] **Step 4: Run** `npm test` — Expected: PASS.

- [ ] **Step 5: Commit** — `feat(sessao): codigo da sessao salvo separado do personagem`

### Task 3: Sessão usa o armazenamento do jogador e nunca trava em "Conectando…"

**Files:**
- Modify: `src/store/sessionContext.tsx` (todos os `sessionStorage`; `joinSession` ~L818; `onJoinRejected` ~L912; `closeSession` ~L1171; reducer `case 'JOIN'` ~L249)
- Modify: `src/net/SessionGuest.ts` (construtor, timeout ~L48-61)
- Modify: `src/components/Session/SessionGuestShell/SessionGuestShell.tsx:81`, `src/components/Session/SessionLobby/SessionLobby.tsx:33` (`sessionStorage` → `guestStorage()`)

**Interfaces:**
- Consumes: `guestStorage`, `isPlayerMode` (Task 1); `saveSessionCode`, `forgetCharacter` (Task 2)
- Produces: nova action de reducer `{ type: 'JOIN_STARTED'; hostPeerId: string }` → `{ ...INITIAL_SESSION_STATE, role: 'guest', hostPeerId, connectionStatus: 'connecting' }`

- [ ] **Step 1:** Trocar toda referência a `sessionStorage` nesses arquivos por `guestStorage()`.
- [ ] **Step 2:** Em `joinSession`, antes de criar o `SessionGuest`: `saveSessionCode(guestStorage(), hostId)`; se `!reconnecting`, `dispatch({ type: 'JOIN_STARTED', hostPeerId: hostId })` (a tela "Conectando…" aparece já, e `CONNECT_TIMEOUT` passa a ter onde cair mesmo sem `open`).
- [ ] **Step 3:** Em `onJoinRejected` com `wasAuto && reason !== 'full'`: `forgetCharacter` no lugar de `clearCredentials`.
- [ ] **Step 4:** Em `closeSession`: se `isPlayerMode()`, remover `join` da query com `history.replaceState(null, '', location.pathname + location.hash)`.
- [ ] **Step 5:** `SessionGuest`: iniciar um timer de `CONNECT_TIMEOUT_MS` no construtor que, se `open` não disparar, chama `cb.onConnectTimeout()` e `peer.destroy()`; cancelar no `open` (o timer de handshake atual continua igual) e em `destroy()`.
- [ ] **Step 6: Run** `npm test` e `npm run build` — Expected: ambos passam, zero erros de tipo.
- [ ] **Step 7: Commit** — `feat(sessao): jogador continua na sessao ao fechar o app`

### Task 4: App do jogador e botões "Sair da sessão"

**Files:**
- Create: `src/components/Session/PlayerApp/PlayerApp.tsx`, `src/components/Session/PlayerApp/PlayerApp.module.css`
- Modify: `src/main.tsx`
- Modify: `src/components/Session/SessionGuestShell/MobileShell.tsx` (+ `.module.css` se precisar), `CharacterPicker.tsx:136`, `SessionGuestShell.tsx:100,114`

**Interfaces:**
- Consumes: `isPlayerMode` (Task 1); `decidePlayerStart` (Task 2); `guestStorage` (Task 1); `parseJoinCode` (`src/net/qr.ts`); `useSessionStore().joinSession/closeSession`
- Produces: `export function PlayerApp(): JSX.Element`

- [ ] **Step 1: `main.tsx`:** `isPlayerMode() ? <SessionProvider><PlayerApp /></SessionProvider> : <SessionProvider><WorldProvider><App /></WorldProvider></SessionProvider>` (dentro do `StrictMode`). Comentário de uma linha: ponto onde entrará a futura tela de escolha mestre/jogador.
- [ ] **Step 2: `PlayerApp`:** ao montar, `decidePlayerStart(guestStorage(), parseJoinCode())` → se houver, `joinSession(hostId, auto)`. Renderiza `<SessionGuestShell />` quando `session.role === 'guest'`; senão a tela do código: marca "⚔ Mesa Digital", campo "Código da sessão" (mesmas regras do `JoinForm`: minúsculas, `maxLength 6`, `autoCapitalize="none"`, fonte ≥16px) e botão "Entrar na Sessão". Centralizado, `100dvh`, tema existente.
- [ ] **Step 3: Saída:**
  - `MobileShell`: botão 🚪 no cabeçalho, depois do botão de tela acesa, `aria-label="Sair da sessão"`; `confirm('Sair da sessão? Para voltar você vai precisar do código e do PIN.')` → `closeSession()`. Remover o botão de Chat › Mesa.
  - `CharacterPicker`: "← Sair" → "Sair da sessão".
  - `SessionGuestShell` `ConnectionStatusScreen`: os dois "← Voltar" → "Sair da sessão".
- [ ] **Step 4: Run** `npm run build` — Expected: passa, zero erros de tipo.
- [ ] **Step 5: Commit** — `feat(sessao): celular e tablet abrem o app do jogador`

### Task 5: Verificação no navegador e registro

**Files:**
- Modify: `CLAUDE.md` (nova seção após a Fase 15; atualizar "Próxima sessão", árvore de arquivos e a regra "Modos de UI")

- [ ] **Step 1:** Com `npm run dev`, Playwright (`playwright-core` + Chrome do sistema, fora do projeto) com iPhone emulado e mestre em desktop, conferir: abrir sem link → tela do código; abrir com link → personagem/PIN → jogo; fechar o contexto e reabrir sem link → volta ao mesmo personagem sem PIN; fechar na lista e reabrir → lista; 🚪 → confirmação → tela do código vazia e sem `?join`; abrir com link de outra sessão estando em uma; `context.setOffline(true)` ao abrir → tela de falha com "Sair da sessão" em ~10 s; girar a tela (viewport paisagem) → continua jogador. Desktop: abertura, "Nova Sessão" e entrada por link inalteradas. Fechar/reabrir deve reaproveitar o mesmo `storageState`/perfil para simular o `localStorage`.
- [ ] **Step 2:** Atualizar `CLAUDE.md`.
- [ ] **Step 3: Run** `npm test` e `npm run build` — Expected: passam.
- [ ] **Step 4: Commit** — `docs: registra celular so como jogador`
