# Jogador no Celular — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** jogador entra escolhendo personagem + PIN e joga pelo celular (Mapa, Chat, Ficha completa, Caderno), sobrevivendo a tela bloqueada; mestre (PC) vê PINs e cadernos.

**Architecture:** regras novas (PIN, decisão de entrada, ficha do jogador, caderno, reconexão, credenciais) ficam em módulos puros em `src/session/`, testados com o runner nativo do Node. A integração vive nos lugares de sempre: `SessionHost`/`SessionGuest` (transporte), `sessionContext.tsx` (estado), componentes em `src/components/Session/`. O host continua autoritativo: PIN e caderno são validados lá, lendo o SQLite na hora.

**Tech Stack:** React 18, TypeScript 5, Vite 5, CSS Modules, PeerJS, Konva, wa-sqlite; testes com `node --test` (Node 26, roda `.ts` direto — nenhuma dependência nova).

**Spec:** `docs/superpowers/specs/2026-11-30-jogador-mobile-design.md`

## Global Constraints

- Nenhuma dependência nova em `package.json`.
- Módulos em `src/session/` não importam React, PeerJS, DOM nem `db.ts`. Imports de tipos **sempre** na forma `import type { X } from '...'` (o Node apaga só essa forma; `import { type X }` vira import real e quebra o teste). Imports entre módulos de `src/session/` usam extensão `.ts` (permitido por `allowImportingTsExtensions`).
- Testes em `tests/session/*.test.ts`, importando `../../src/session/<arquivo>.ts`. Script: `"test": "node --test \"tests/**/*.test.ts\""`.
- Escrita SQLite só via `dbRun`/`dbQuery`/`dbExec` de `db.ts`.
- PIN: exatamente 4 dígitos (`/^\d{4}$/`); 5 erros seguidos → personagem bloqueado 30 s.
- Limite de jogadores conectados: 6.
- Caderno: até 50.000 caracteres; salva ~1 s após parar de digitar.
- Breakpoint do celular: largura ≤ 767px.
- Nunca enviar a guests: `Character.pin`, `Character.notes`, caderno de outro personagem. Caderno e ficha completa nunca entram em `SessionSnapshot` (o snapshot é broadcast).
- Sem `any`. Sem comentários óbvios.
- Commits locais ao fim de cada tarefa; **nunca** `git push` (push publica na Vercel) — publicar é decisão do usuário.
- Ambiente: este checkout não tem `node_modules`; rodar `npm install` (o `.npmrc` já trata o SSL) antes da primeira build.

## Review Focus

1. Celular volta de um bloqueio longo enquanto o host ainda acha a conexão antiga viva → o mesmo aparelho retoma o personagem (não "em jogo"). Teste: `decideJoin` — mesmo `deviceId` com peer conectado → `accept` com `replacePeerId` (Tarefa 1).
2. Dois celulares escolhem o mesmo personagem livre quase ao mesmo tempo → só o primeiro entra. Testes: `decideJoin` outro aparelho → `in_use`, e `createSerialQueue` executa um job por vez (Tarefa 1); o host processa entradas pela fila (Tarefa 3).
3. Mesa com 6 conectados e o dono de um deles retomando → aceitar, porque não aumenta a mesa. Teste: `decideJoin` com `connectedCount: 6` e dono conectado no mesmo aparelho → `accept` (Tarefa 1).
4. Gravação de caderno chegando de um aparelho que já foi substituído ou caiu → descartada. Teste: `acceptNotebookSave` com peer ausente ou `connected:false` → `null` (Tarefa 6).
5. Jogador escreve sem conexão e recarrega a página → texto preservado e reenviado. Teste: `resolveNotebookOnJoin` com rascunho do mesmo personagem → usa rascunho e `resend: true`; rascunho de outro personagem ignorado (Tarefa 6).

---

## Mapa de arquivos

**Criar**
- `src/session/pin.ts` — validação, geração e guarda de tentativas do PIN.
- `src/session/join.ts` — roster, decisão de entrada, fila serial.
- `src/session/guestCredentials.ts` — credenciais, `deviceId` e rascunho do caderno no `sessionStorage`.
- `src/session/reconnect.ts` — política de reconexão.
- `src/session/notebook.ts` — validação de gravação e reconciliação do rascunho.
- `src/session/playerSheet.ts` — ficha completa sem campos do mestre.
- `tests/session/{pin,join,guestCredentials,reconnect,notebook,playerSheet}.test.ts`
- `src/components/Session/SessionGuestShell/CharacterPicker.tsx` — lista + teclado de PIN.
- `src/components/Session/SessionGuestShell/PlayerSheetView.tsx` — ficha só leitura.
- `src/components/Session/SessionGuestShell/NotebookPanel.tsx` + `useNotebookDraft.ts`
- `src/components/Session/SessionGuestShell/MobileShell.tsx` — abas do celular.
- `src/components/Session/SessionGuestShell/useWakeLock.ts`, `useIsMobile.ts`
- `src/components/Session/MasterDashboard/NotebooksPanel.tsx`, `PinsSection.tsx`

**Modificar**
- `package.json` (script `test`), `index.html` (`viewport-fit=cover`)
- `src/types/character.ts` (`pin?`), `src/types/session.ts` (tipos novos), `src/net/protocol.ts`
- `src/net/SessionHost.ts`, `src/net/SessionGuest.ts`, `src/store/sessionContext.tsx`
- `src/utils/db.ts` (tabela), `src/utils/storageDB.ts` (CRUD caderno), `src/utils/avatarStorage.ts` (miniatura)
- `src/components/Characters/CharacterSheet/CharacterSheet.tsx` (campo PIN)
- `src/data/demoCharacters.ts` (PINs)
- `src/components/Session/MasterDashboard/MasterDashboard.tsx` (+ CSS)
- `src/components/Session/SessionLobby/SessionLobby.tsx` (form só com código)
- `src/components/Session/SessionGuestShell/SessionGuestShell.tsx` (+ CSS)
- `src/components/Session/BattleMap/BattleCanvas.tsx`, `GuestBattleView.tsx` (+ CSS)
- `CLAUDE.md`

---

### Task 1: Base de testes + regras de PIN e de entrada

**Files:**
- Modify: `package.json`, `src/types/character.ts` (interface `Character`, ~l.163), `src/types/session.ts`
- Create: `src/session/pin.ts`, `src/session/join.ts`, `tests/session/pin.test.ts`, `tests/session/join.test.ts`

**Interfaces:**
- Produces (tipos, em `src/types/session.ts`):
  ```ts
  export type JoinRejectReason = 'full' | 'banned' | 'wrong_pin' | 'locked' | 'in_use' | 'unknown_character';
  export interface RosterEntry { id: string; name: string; race: string; class: string; level: number;
    avatarThumb?: string; status: 'free' | 'in_use' | 'locked' }
  ```
  `Character` ganha `pin?: string`.
- Produces (`src/session/pin.ts`):
  `PIN_LENGTH = 4`, `MAX_PIN_ATTEMPTS = 5`, `PIN_LOCK_MS = 30_000`;
  `isValidPin(pin: unknown): pin is string`;
  `generatePin(random?: () => number): string`;
  `interface PinGuard { status(characterId: string, now: number): { locked: false } | { locked: true; retryInSec: number }; fail(characterId: string, now: number): { attemptsLeft: number; retryInSec?: number }; succeed(characterId: string): void }`;
  `createPinGuard(): PinGuard`.
- Produces (`src/session/join.ts`):
  `MAX_PLAYERS = 6`;
  `interface BoundPeer { peerId: string; connected: boolean; deviceId: string | null }`;
  `buildRoster(chars: Character[], peers: PeerInfo[], isLocked: (characterId: string) => boolean, thumbs: Record<string, string | undefined>): RosterEntry[]`;
  `type JoinDecision = { kind: 'accept'; replacePeerId: string | null } | { kind: 'reject'; reason: JoinRejectReason }`;
  `decideJoin(input: { character: Character | undefined; pin: string; deviceId: string; locked: boolean; bound: BoundPeer | null; connectedCount: number }): JoinDecision`;
  `createSerialQueue(): <T>(job: () => Promise<T>) => Promise<T>`.

- [ ] **Step 1: Preparar ambiente.** `npm install`, depois `npm run build`. Esperado: build passa (linha de base). Adicionar ao `package.json`: `"test": "node --test \"tests/**/*.test.ts\""`.

- [ ] **Step 2: Escrever os testes que falham.** Use um helper local `makeChar(over: Partial<Character>): Character` no arquivo de teste (objeto completo com valores neutros) — não importe `createDemoCharacters` (tem imports de runtime).

  `tests/session/pin.test.ts`:
  - `isValidPin`: `'1234'`, `'0000'` → true; `'123'`, `'12345'`, `' 1234'`, `'12a4'`, `1234`, `undefined` → false.
  - `generatePin(() => 0)` → `'0000'`; `generatePin(() => 0.9999)` → `'9999'`; `generatePin(() => 0.0042)` → `'0042'`; 50 chamadas com `Math.random` → todas `isValidPin`.
  - guarda: 4× `fail('a', 0)` → `attemptsLeft` 4,3,2,1 e `status('a', 0).locked === false`; 5º `fail` → `{ attemptsLeft: 0, retryInSec: 30 }`; `status('a', 1_000)` → `{ locked: true, retryInSec: 29 }`; `status('a', 30_000)` → `locked: false`; depois disso `fail('a', 30_000).attemptsLeft === 4` (contagem recomeça).
  - guarda: `succeed('a')` após 3 falhas zera (próximo `fail` → `attemptsLeft: 4`); falhas em `'a'` não afetam `'b'`.

  `tests/session/join.test.ts`:
  - `buildRoster`: ficha sem `pin` ou com `pin: '12'` fica de fora; peer conectado com `characterId` → `in_use`; peer `connected:false` com o personagem → `free`; `isLocked` true → `locked` (prevalece sobre `in_use`); ordenado por nome (`localeCompare` 'pt-BR'); entradas nunca têm a chave `pin` (`assert.ok(!('pin' in entry))`); `avatarThumb` vem de `thumbs[id]`.
  - `decideJoin` (personagem `c` com `pin: '1234'`, `deviceId: 'dev-A'`):
    - `character: undefined` → reject `unknown_character`; personagem sem PIN → `unknown_character`.
    - `locked: true` com PIN certo → `locked`.
    - PIN `'9999'` → `wrong_pin`.
    - `bound: { peerId: 'p1', connected: true, deviceId: 'dev-B' }` + PIN certo → `in_use`.
    - `bound: { peerId: 'p1', connected: true, deviceId: 'dev-A' }` → `{ kind: 'accept', replacePeerId: 'p1' }`.
    - `bound: { peerId: 'p1', connected: false, deviceId: 'dev-B' }` → `accept`, `replacePeerId: 'p1'`.
    - `bound: null`, `connectedCount: 6` → `full`; `bound` conectado no mesmo aparelho e `connectedCount: 6` → `accept`.
    - `bound: null`, `connectedCount: 0` → `{ kind: 'accept', replacePeerId: null }`.
  - `createSerialQueue`: dois jobs enfileirados onde o primeiro espera 20 ms e o segundo é imediato → ordem de término `[1, 2]`; um job que rejeita não impede o seguinte de rodar.

- [ ] **Step 3: Rodar e ver falhar.** `npm test` → FAIL (módulos não existem).

- [ ] **Step 4: Implementar** `pin.ts`, `join.ts` e os tipos. Ordem de checagem em `decideJoin`: personagem/PIN válido → `locked` → PIN → `in_use` → `full` (`connectedCount - (bound?.connected ? 1 : 0) >= MAX_PLAYERS`) → `accept` com `replacePeerId: bound?.peerId ?? null`. `generatePin`: `Math.floor(random() * 10000)` com `padStart(4, '0')`. A fila serial encadeia numa promise interna que engole a rejeição do job anterior.

- [ ] **Step 5: Rodar.** `npm test` → PASS; `npm run build` → sem erros.

- [ ] **Step 6: Commit.** `git add package.json src/types src/session tests && git commit -m "feat(sessao): regras puras de PIN e entrada por personagem"`

---

### Task 2: PIN no PC do mestre

**Files:**
- Modify: `src/components/Characters/CharacterSheet/CharacterSheet.tsx` (`TabBasico`, ~l.169), `src/data/demoCharacters.ts`, `src/components/Session/MasterDashboard/MasterDashboard.tsx` (coluna do `PeersPanel`, ~l.180), CSS dos dois componentes
- Create: `src/components/Session/MasterDashboard/PinsSection.tsx`

**Interfaces:**
- Consumes: `isValidPin`, `generatePin` (Tarefa 1).
- Produces: `PinsSection({ characters }: { characters: Character[] })`.

- [ ] **Step 1: Campo PIN na sub-aba Básico.** Input `inputMode="numeric"`, `maxLength={4}`, aceita só dígitos; botão "🎲 Gerar" (`generatePin()`); valor vazio grava `pin: undefined`. Dica abaixo: "Com PIN, o personagem aparece para os jogadores escolherem na sessão." Se o valor digitado tiver 1–3 dígitos, mostrar aviso "O PIN precisa de 4 números" e **não** gravar até completar.
- [ ] **Step 2: PINs do mundo-demo.** As 5 fichas `vhaleth-pc-*` ganham, na ordem do arquivo, `pin: '1111'`, `'2222'`, `'3333'`, `'4444'`, `'5555'`. NPCs sem PIN.
- [ ] **Step 3: `PinsSection`.** Seção colapsável "🔑 PINs dos personagens" na coluna do `PeersPanel`, abaixo de NPCs, nascendo colapsada (mesmo padrão de `NpcSection`). Lista `nome — PIN` das fichas com PIN válido, ordenadas por nome; vazia → "Nenhum personagem tem PIN. Defina na aba Fichas → Básico." Usa a lista `characters` que o `MasterDashboard` já carrega (~l.966).
- [ ] **Step 4: Verificar.** `npm run build` → sem erros. `npm run dev`: abrir uma ficha, gerar PIN, abrir sessão, conferir a seção.
- [ ] **Step 5: Commit.** `git commit -m "feat(fichas): PIN por personagem e lista de PINs no painel do mestre"`

---

### Task 3: Entrada por personagem — lado do host

**Files:**
- Modify: `src/net/protocol.ts`, `src/net/SessionHost.ts`, `src/store/sessionContext.tsx` (`openSession` ~l.537-676, `assignCharacter` ~l.1084, refs ~l.482-491), `src/types/session.ts` (`PersistedSessionData`), `src/utils/avatarStorage.ts`, `MasterDashboard.tsx` (dropdown "Ficha" do `PeersPanel`, ~l.275; `toAssignedCharacter` ~l.28 sai daqui)
- Create: `src/utils/assignedCharacter.ts` (recebe `toAssignedCharacter`, usado pelo host e pelo `MasterDashboard`)

**Interfaces:**
- Consumes: `buildRoster`, `decideJoin`, `createSerialQueue`, `createPinGuard`, `BoundPeer` (Tarefa 1).
- Produces (protocolo):
  ```ts
  | { type: 'ROSTER_REQUEST' }
  | { type: 'ROSTER'; characters: RosterEntry[] }
  | { type: 'JOIN_REQUEST'; peerId: string; characterId: string; pin: string; deviceId: string }
  | { type: 'JOIN_REJECTED'; reason: JoinRejectReason; attemptsLeft?: number; retryInSec?: number }
  ```
  (`JOIN_REQUEST` perde `playerName`; `JOIN_REJECTED` substitui o atual.)
- Produces (`SessionHost`): 5º parâmetro do construtor passa a ser
  ```ts
  interface HostHooks {
    onRosterRequest(): Promise<RosterEntry[]>;
    onJoinRequest(req: { peerId: string; characterId: string; pin: string; deviceId: string },
                  ctx: { bound: BoundPeer | null; connectedCount: number }): Promise<JoinVerdict>;
    onReturningPeer(oldPeerId: string, newPeerId: string): void;
    onJoined(peerId: string, characterId: string): void;
  }
  type JoinVerdict =
    | { kind: 'accept'; replacePeerId: string | null; playerName: string }
    | { kind: 'reject'; reason: JoinRejectReason; attemptsLeft?: number; retryInSec?: number };
  ```
- Produces: `makeAvatarThumb(dataUrl: string, size?: number): Promise<string>` em `avatarStorage.ts` (padrão 96, JPEG).
- Produces (contexto, usado nas Tarefas 6/7): `onJoined` é o ponto onde o host envia mensagens privadas ao dono.

- [ ] **Step 1: Protocolo e tipos.** Atualizar `protocol.ts`. `PersistedSessionData.assignmentsByPlayer` vira opcional (sessões antigas ainda carregam; não é mais escrito).
- [ ] **Step 2: `SessionHost`.**
  - O limite de 6 sai de `_accept` (conexões ainda não aceitas não contam e não recebem broadcast).
  - `ROSTER_REQUEST` → `conn.send({ type: 'ROSTER', characters: await hooks.onRosterRequest() })`.
  - `JOIN_REQUEST` passa por `createSerialQueue`. Montar `bound` a partir de `peerInfos` (peer com o mesmo `characterId`) + `Map<peerId, deviceId>` **privado** do host (`deviceId` nunca vai em `PeerInfo`). `connectedCount` = peers com `connected: true`.
  - Verdict `reject` → `conn.send(JOIN_REJECTED)`; fecha a conexão só se `reason === 'full'`.
  - Verdict `accept`: se `replacePeerId` existe e a conexão dele está aberta, fechá-la e apagá-la de `connections`; apagar `peerInfos[replacePeerId]` e chamar `onReturningPeer(replacePeerId, novo)`; registrar `PeerInfo { peerId, playerName: verdict.playerName, characterId, connected: true, ready: false }`; enviar `JOIN_ACCEPTED`; `PEER_JOINED`; `onPeersChange`; depois `hooks.onJoined(peerId, characterId)`.
  - O `close` de uma conexão substituída não pode marcar o peer novo: se `peerInfos` não tem mais o id, apenas ignorar.
  - Remover a reconexão por nome (`nameKey`/`stale`).
- [ ] **Step 3: `sessionContext` — ganchos do host.**
  - `pinGuardRef = useRef(createPinGuard())`, recriado em `openSession`.
  - `onRosterRequest`: `loadCharactersDB(worldId)` + `loadAvatars()`, miniatura via `makeAvatarThumb` (cache em `Map<avatarId, string>` por sessão), `buildRoster(chars, sessionRef.current.peers, id => pinGuard.status(id, Date.now()).locked, thumbs)`.
  - `onJoinRequest`: recarrega as fichas do SQLite, `decideJoin`. Em `wrong_pin`, `pinGuard.fail` e repassa `attemptsLeft`/`retryInSec`; se a falha bloqueou, a razão vira `locked`. Em `locked`, preencher `retryInSec`. Em `accept`, `pinGuard.succeed`, `playerName: character.name`.
  - `onJoined`: monta o `AssignedCharacter` (mover `toAssignedCharacter` de `MasterDashboard.tsx` para um módulo compartilhado, ex. `src/utils/assignedCharacter.ts`) e chama `assignCharacter`.
  - Remover `assignmentsRef`, `autoAssignAttemptedRef`, `assignCharacterRef`, o laço de auto-reatribuição em `onPeersChange` e o bloco de `assignmentsByPlayer` em `assignCharacter` e em `_persistSessionNow`.
  - Sessão sem `worldId`: `onRosterRequest` → `[]` e `onJoinRequest` → `unknown_character`.
- [ ] **Step 4: Remover o dropdown "Ficha" do `PeersPanel`.** O card mostra o personagem vinculado (o botão "Remover" de peer desconectado continua).
- [ ] **Step 5: Verificar.** `npm test` → PASS; `npm run build` → sem erros. O guest ainda não fala o protocolo novo; a verificação no navegador fica para a Tarefa 4.
- [ ] **Step 6: Commit.** `git commit -m "feat(sessao): host valida entrada por personagem e PIN"`

---

### Task 4: Entrada por personagem — lado do jogador

**Files:**
- Create: `src/session/guestCredentials.ts`, `tests/session/guestCredentials.test.ts`, `src/components/Session/SessionGuestShell/CharacterPicker.tsx`
- Modify: `src/net/SessionGuest.ts`, `src/store/sessionContext.tsx` (`joinSession` ~l.678, reducer `JOIN`/`CONNECT_TIMEOUT`, `SessionContextType` ~l.394), `src/types/session.ts`, `SessionLobby.tsx` (`JoinForm`), `SessionGuestShell.tsx` (`ConnectionStatusScreen`, raiz) + CSS

**Interfaces:**
- Produces (`guestCredentials.ts`; `type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>`):
  `interface GuestCredentials { hostId: string; characterId: string; pin: string }`;
  `loadCredentials(s: KV): GuestCredentials | null`; `saveCredentials(s: KV, c: GuestCredentials): void`;
  `clearCredentials(s: KV): void` (preserva o `deviceId`);
  `getDeviceId(s: KV, makeId?: () => string): string`;
  `loadNotebookDraft(s: KV, characterId: string): NotebookDraft | null`; `saveNotebookDraft(s: KV, d: NotebookDraft): void`; `clearNotebookDraft(s: KV, characterId: string): void`
  (`NotebookDraft = { characterId: string; text: string; rev: number }` é criado nesta tarefa em `src/session/notebook.ts` — só o tipo; as funções desse arquivo vêm na Tarefa 6).
  Chaves: `grimorio_join_host`, `grimorio_join_character`, `grimorio_join_pin`, `grimorio_device_id`, `grimorio_notebook_draft_<characterId>`. A antiga `grimorio_join_name` deixa de existir.
- Produces (estado): `ConnectionStatus = 'connecting' | 'choosing' | 'connected' | 'reconnecting' | 'failed'`; `SessionState.roster: RosterEntry[]`; `SessionState.joinError: { reason: JoinRejectReason; attemptsLeft?: number; retryInSec?: number } | null`.
- Produces (contexto): `joinSession(hostId: string, auto?: { characterId: string; pin: string }): void`; `chooseCharacter(characterId: string, pin: string): void`.
- Produces (`SessionGuest`): construtor `(hostId, deviceId, auto: { characterId; pin } | null, callbacks)`; callbacks novos `onRoster(characters)`, `onJoinRejected(reason, attemptsLeft?, retryInSec?)`; método `requestJoin(characterId, pin)`; `isOpen(): boolean`.

- [ ] **Step 1: Testes de `guestCredentials`** (com um `Map` fingindo de `Storage`): salvar → carregar devolve igual; faltando qualquer chave → `null`; `clearCredentials` apaga as três chaves e mantém `grimorio_device_id`; `getDeviceId` gera uma vez (com `makeId` fixo) e devolve o mesmo valor nas chamadas seguintes; rascunho: salvar/carregar/limpar por personagem; JSON corrompido na chave do rascunho → `null`.
- [ ] **Step 2: Rodar → FAIL. Implementar. Rodar → PASS.** `getDeviceId` padrão usa `crypto.randomUUID()`.
- [ ] **Step 3: `SessionGuest`.** Ao abrir a conexão envia `ROSTER_REQUEST`. O timeout de 10 s é cancelado ao chegar o `ROSTER` (a conexão P2P está provada). Com `auto`, envia `JOIN_REQUEST` direto ao receber o roster, senão chama `onRoster`. `JOIN_REJECTED` → `onJoinRejected`; só destrói o peer quando `reason === 'full'`.
- [ ] **Step 4: `sessionContext` — jogador.**
  - `joinSession`: lê/gera `deviceId`; despacha `JOIN` com status `connecting`. Ao receber roster, status `choosing` e `roster` preenchido. `chooseCharacter` chama `guest.requestJoin` e limpa `joinError`.
  - Em `JOIN_ACCEPTED`, `saveCredentials` (o PIN escolhido fica guardado). Em rejeição, preencher `joinError`. Com `auto`, uma rejeição apaga as credenciais e volta a `choosing` (ex.: o mestre trocou o PIN).
  - `myPlayerName` passa a ser o nome do personagem, recebido no `ASSIGN_CHARACTER`.
  - `closeSession` → `clearCredentials`.
- [ ] **Step 5: `JoinForm`** só com o código (some o campo nome). Com `?join=` e credenciais salvas para o mesmo host, chama `joinSession(host, { characterId, pin })` sozinho. Com `?join=` sem credenciais, entra direto (`joinSession(host)`) sem exigir clique.
- [ ] **Step 6: `CharacterPicker`** (renderizado pelo `SessionGuestShell` quando o status é `choosing`):
  - cards em lista com retrato/iniciais, nome, raça, classe e nível; `in_use` mostra "Em jogo" e fica desabilitado; `locked` mostra "Bloqueado";
  - tocar abre o PIN: 4 caixas, `inputMode="numeric"`, `autoComplete="one-time-code"`, fonte ≥16px, envia sozinho ao completar 4 dígitos;
  - mensagens: `wrong_pin` → "PIN incorreto. Restam N tentativas."; `locked` → "Muitas tentativas. Tente de novo em N s." (com contagem regressiva); `in_use` → "Esse personagem já está em jogo em outro aparelho."; `full` → "Mesa cheia (máx. 6 jogadores).";
  - roster vazio → "Nenhum personagem disponível. Peça ao mestre para definir um PIN na ficha do seu personagem.";
  - botão "← Sair" → `closeSession`.
- [ ] **Step 7: `ConnectionStatusScreen`:** "Tentar novamente" chama `joinSession(hostPeerId, credenciais salvas ?? undefined)`.
- [ ] **Step 8: Verificar.** `npm test` e `npm run build` → OK. No navegador, com duas janelas (mestre + jogador), mundo-demo: o jogador vê os 5 PCs (sem NPCs). PIN errado 5× → bloqueio de 30 s. PIN certo → entra e a ficha é vinculada sozinha. Numa terceira janela, o mesmo personagem aparece "Em jogo". F5 no jogador → volta sem mostrar a lista. No DevTools → Network/WS, conferir que a mensagem `ROSTER` não contém `pin`.
- [ ] **Step 9: Commit.** `git commit -m "feat(sessao): jogador escolhe personagem e digita PIN"`

---

### Task 5: Reconexão, tela bloqueada e tela acesa

**Files:**
- Create: `src/session/reconnect.ts`, `tests/session/reconnect.test.ts`, `src/components/Session/SessionGuestShell/useWakeLock.ts`
- Modify: `src/store/sessionContext.tsx` (`onDisconnect` ~l.895-925, `onConnectTimeout`), `SessionGuestShell.tsx` + CSS

**Interfaces:**
- Produces: `MAX_RECONNECT_ATTEMPTS = 5`, `RECONNECT_DELAY_MS = 2000`; `type ReconnectAction = 'stop' | 'wait-visible' | 'retry' | 'give-up'`; `nextReconnectAction(s: { intentional: boolean; hidden: boolean; attempts: number }): ReconnectAction`.
- Produces: `useWakeLock(): { supported: boolean; enabled: boolean; toggle(): void }`.

- [ ] **Step 1: Testes:** `intentional: true` → `stop` (mesmo oculto); `hidden: true, attempts: 0` → `wait-visible`; `hidden: true, attempts: 5` → `wait-visible` (oculto nunca desiste); visível com `attempts` 0..4 → `retry`; visível com 5 → `give-up`.
- [ ] **Step 2: FAIL → implementar → PASS.**
- [ ] **Step 3: Integrar no `sessionContext`.**
  - Queda inesperada e timeout de conexão durante uma reconexão passam pelo mesmo caminho, com guarda para não contar duas vezes a mesma tentativa (o `destroy()` do timeout também dispara `close`).
  - `retry` → status `reconnecting`, nova tentativa em `RECONNECT_DELAY_MS` com as credenciais salvas.
  - `wait-visible` → status `reconnecting`, sem timer.
  - `give-up` → status `failed`, mantendo as credenciais (não faz `RESET`).
  - Listener de `visibilitychange`: ao ficar visível, se o papel é guest e (status `reconnecting` ou `!guest.isOpen()`), zerar tentativas e reconectar na hora.
  - O `JOIN` de uma reconexão usa status `reconnecting`, não `connecting`.
- [ ] **Step 4: Shell.** Em `reconnecting` o layout normal continua na tela, com faixa fixa no topo "Reconectando ao mestre…". `ConnectionStatusScreen` só aparece em `connecting` e `failed`.
- [ ] **Step 5: `useWakeLock`.** `navigator.wakeLock.request('screen')` enquanto `enabled`, papel guest e página visível; pedir de novo ao voltar a ficar visível. Preferência em `localStorage` `grimorio_wake_lock`, padrão ligado. Botão no cabeçalho (☀️ ligado / 🌙 desligado, `title` explicativo), oculto se `!supported`.
- [ ] **Step 6: Verificar.** `npm test` e `npm run build` → OK. No navegador: no jogador, trocar de aba por 1 min e voltar → reconecta sozinho, mesma ficha. Fechar a janela do mestre → faixa "Reconectando…", depois tela de falha. Reabrir a sessão retomada → "Tentar novamente" entra sem pedir PIN.
- [ ] **Step 7: Commit.** `git commit -m "feat(sessao): reconexao ao desbloquear o celular e tela acesa"`

---

### Task 6: Caderno de anotações

**Files:**
- Create: `src/session/notebook.ts`, `tests/session/notebook.test.ts`, `SessionGuestShell/NotebookPanel.tsx`, `SessionGuestShell/useNotebookDraft.ts`, `MasterDashboard/NotebooksPanel.tsx`
- Modify: `src/utils/db.ts` (`_boot`, após `sessions`), `src/utils/storageDB.ts` (+ `deleteWorldFromDB`), `src/net/protocol.ts`, `src/types/session.ts`, `src/store/sessionContext.tsx`, `MasterDashboard.tsx` (`ConnectionBar` ~l.863), `SessionGuestShell.tsx`

**Interfaces:**
- Produces (`notebook.ts`): `NOTEBOOK_MAX_CHARS = 50_000`; `interface NotebookDraft { characterId: string; text: string; rev: number }`; `acceptNotebookSave(peer: PeerInfo | undefined, text: string): { characterId: string; text: string } | null`; `resolveNotebookOnJoin(hostText: string, draft: NotebookDraft | null, characterId: string): { text: string; resend: boolean }`.
- Produces (tipos/DB): `interface NotebookEntry { worldId: string; characterId: string; text: string; updatedAt: string }`; tabela `notebooks (world_id TEXT NOT NULL, character_id TEXT NOT NULL, text TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (world_id, character_id))`; `loadNotebooksDB(worldId: string): Promise<NotebookEntry[]>`; `upsertNotebookDB(e: NotebookEntry): Promise<void>`.
- Produces (protocolo): `{ type: 'NOTEBOOK'; text: string; updatedAt: string | null }` (host → dono); `{ type: 'NOTEBOOK_SAVE'; text: string; rev: number }`; `{ type: 'NOTEBOOK_SAVED'; rev: number; updatedAt: string }`.
- Produces (contexto): host `notebooks: Record<string, NotebookEntry>` (por `characterId`, carregado no `openSession`); guest `notebook: { text: string; updatedAt: string | null } | null` e `notebookAckRev: number`; `sendNotebook(text: string, rev: number): void`.

- [ ] **Step 1: Testes:**
  - `acceptNotebookSave(undefined, 'x')` → `null`; peer `connected:false` → `null`; peer sem `characterId` → `null`; peer válido → `{ characterId, text }`; texto de 50.001 caracteres → truncado para 50.000.
  - `resolveNotebookOnJoin('host', null, 'c1')` → `{ text: 'host', resend: false }`; rascunho de `c1` → `{ text: draft.text, resend: true }`; rascunho de `c2` → texto do host, `resend: false`.
- [ ] **Step 2: FAIL → implementar → PASS.**
- [ ] **Step 3: Persistência.** Tabela no `_boot`, funções em `storageDB.ts` com `persistDB()` fire-and-forget como as demais; `deleteWorldFromDB` também apaga os cadernos do mundo.
- [ ] **Step 4: Host.**
  - Em `onJoined`, `sendTo(peerId, NOTEBOOK)` com o texto salvo (ou vazio).
  - `NOTEBOOK_SAVE` → `acceptNotebookSave(peerInfo do remetente)`; se `null`, ignora. Senão `upsertNotebookDB`, atualiza `notebooks` e responde `NOTEBOOK_SAVED`.
  - Nunca colocar caderno em `_getSnapshot`.
- [ ] **Step 5: Jogador — `useNotebookDraft()`** (devolve `{ text, setText, status: 'saved' | 'saving' | 'offline' }`):
  - ao receber `NOTEBOOK`, aplica `resolveNotebookOnJoin` e reenvia se `resend`;
  - cada edição incrementa `rev`, grava o rascunho no `sessionStorage` e agenda envio em 1 s;
  - `NOTEBOOK_SAVED` com `rev >= rev atual` → apaga o rascunho, status `saved`;
  - status ≠ `connected` → `offline`; ao reconectar, o `NOTEBOOK` dispara o reenvio.
- [ ] **Step 6: `NotebookPanel`:** textarea que ocupa a área, fonte ≥16px, `maxLength` 50.000, indicador "✓ Salvo" / "Salvando…" / "Sem conexão — salvo neste aparelho". No PC, entra como seção colapsável "📝 Caderno" no painel direito.
- [ ] **Step 7: Mestre.** Toggle "📝" na `ConnectionBar`, mutuamente exclusivo com 🗺️/📖, abre o `NotebooksPanel`. Lista de personagens (todas as fichas do mundo com caderno não vazio ou PIN) à esquerda e texto só leitura à direita, com "atualizado às HH:MM" e indicação "● conectado". Atualiza ao vivo pelo `session.notebooks`.
- [ ] **Step 8: Verificar.** `npm test` e `npm run build` → OK. No navegador: o jogador escreve e o mestre vê em ~1 s. O jogador A nunca recebe texto do B (conferir na aba Network). Com o mestre fechado, o jogador escreve, dá F5 e o texto continua; reabrindo a sessão, o texto chega ao mestre.
- [ ] **Step 9: Commit.** `git commit -m "feat(sessao): caderno individual do jogador visivel ao mestre"`

---

### Task 7: Ficha completa do jogador

**Files:**
- Create: `src/session/playerSheet.ts`, `tests/session/playerSheet.test.ts`, `SessionGuestShell/PlayerSheetView.tsx`
- Modify: `src/types/session.ts`, `src/net/protocol.ts`, `src/store/sessionContext.tsx`, `SessionGuestShell.tsx` (substitui `CharacterPanel`, ~l.146-287) + CSS

**Interfaces:**
- Produces: `type PlayerSheet = Omit<Character, 'notes' | 'worldId' | 'createdAt' | 'updatedAt' | 'pin'> & { avatarDataUrl?: string }`; `toPlayerSheet(char: Character, avatarDataUrl?: string): PlayerSheet`; mensagem `{ type: 'MY_SHEET'; sheet: PlayerSheet }`; estado guest `mySheet: PlayerSheet | null`.

- [ ] **Step 1: Testes:** o resultado não tem as chaves `notes`, `pin`, `worldId`, `createdAt`, `updatedAt` (checar com `in`, não com valor); mantém `backstory`, `skills`, `spellSlots`, `abilities`; `avatarDataUrl` repassado; o objeto de entrada não é modificado.
- [ ] **Step 2: FAIL → implementar → PASS.** Desestruturar e omitir; não usar `delete` no original.
- [ ] **Step 3: Host:** em `onJoined`, `sendTo(peerId, MY_SHEET)` com o avatar completo do `loadAvatars()`. **Guest:** guarda em `mySheet`; limpar em `RESET`.
- [ ] **Step 4: `PlayerSheetView`** (só leitura, seções colapsáveis):
  - **cabeçalho:** retrato, nome, raça/classe/nível, HP (barra), CA, iniciativa, velocidade, condições com `title` de `CONDITION_DESCRIPTIONS`. HP e condições vêm do estado ao vivo (`InitiativeEntry` do próprio peer no combate, senão `myCharacter`), não de `mySheet`;
  - **atributos:** 6 caixas com valor e modificador (`abilityMod`/`formatMod`), tocar rola `1d20±mod` e anuncia;
  - **salvaguardas e perícias:** `savingThrowMod`/`skillMod`, marca de proficiência/especialização;
  - **ataques:** mover para cá o botão existente (rolar + anunciar);
  - **magias:** por nível, com slots `usados/total`, botão de anunciar existente;
  - **recursos:** botão de anunciar existente;
  - **personagem:** personalidade, ideais, vínculos, defeitos, aparência, história;
  - **dados livres:** mover o `DiceRoller` existente para o fim.
  - Sem `mySheet` → resumo atual como fallback.
- [ ] **Step 5: Verificar.** `npm test` e `npm run build` → OK. No navegador, a ficha do mundo-demo aparece completa. Uma anotação no campo "Notas do Mestre" da ficha não aparece no jogador nem no tráfego. O mestre aplica dano e o HP atualiza na ficha do jogador.
- [ ] **Step 6: Commit.** `git commit -m "feat(sessao): ficha completa so leitura para o jogador"`

---

### Task 8: Layout do celular

**Files:**
- Create: `SessionGuestShell/MobileShell.tsx`, `SessionGuestShell/useIsMobile.ts`
- Modify: `SessionGuestShell.tsx` + `.module.css`, `BattleCanvas.tsx` (`useBattleStage` e `BattleTokenNode`), `GuestBattleView.tsx`, `BattleMap.module.css`, `index.html`

**Interfaces:**
- Consumes: `PlayerSheetView` (T7), `NotebookPanel` (T6), `CharacterPicker` (T4), peças do `GuestSidePanel`.
- Produces: `useIsMobile(): boolean` (`matchMedia('(max-width: 767px)')`, reage a mudanças); `useBattleStage(...)` passa a retornar também `centerOn(point: { x: number; y: number }): void` (mantém o zoom, centraliza o ponto em coordenadas do mapa).

- [ ] **Step 1: Separar o `GuestSidePanel`** em componentes exportados e reutilizáveis — `PeersList`, `InitiativeList`, `LogFeed`, `ChatPanel`, `DiceRoller` —, sem mudar o comportamento no PC.
- [ ] **Step 2: `MobileShell`.**
  - Cabeçalho fixo: retrato, nome, `HP atual/máx`, botão compacto de pronto (⏳/✅), botão da tela acesa.
  - Área da aba.
  - Barra inferior com 4 abas: 🗺️ Mapa, 💬 Chat, 📜 Ficha, 📝 Caderno. Começa em Mapa e nunca troca de aba sozinha.
  - Aba Chat: controle segmentado Chat | Log | Mesa. Selo com o número de mensagens de chat não lidas na aba (zera ao abrir *Chat*).
  - Faixa "Reconectando…" e banner de áudio continuam acima da área da aba.
- [ ] **Step 3: Raiz do `SessionGuestShell`** escolhe `MobileShell` se `useIsMobile()`, senão as 3 colunas atuais com `PlayerSheetView` à esquerda e `NotebookPanel` no painel direito. O `ReadyBanner` grande fica só no PC.
- [ ] **Step 4: Mapa no celular.**
  - Com combate ativo, faixa sobreposta no topo do mapa: "Turno: X · Próximo: Y". Tocar expande a `InitiativeList`.
  - Botão flutuante "🎯" chama `centerOn` no centro do próprio token (oculto se não há token).
  - Em `BattleTokenNode`, a área de toque tem raio mínimo de `16 / stageScale` (≈32px na tela), via `hitFunc`, sem mudar o desenho. Isso também vale para o mestre e é inofensivo.
- [ ] **Step 5: Acertos de tela.**
  - `index.html`: `viewport-fit=cover`.
  - `.shell` do jogador: `height: 100vh; height: 100dvh;`.
  - Barra inferior com `padding-bottom: env(safe-area-inset-bottom)`.
  - Inputs, textareas e selects da tela do jogador com `font-size: 16px` no celular.
  - Alvos de toque das abas e botões com ≥44px.
- [ ] **Step 6: Verificar.** `npm run build` → OK. DevTools em modo dispositivo (iPhone 12 e Pixel 7), retrato:
  - as 4 abas funcionam;
  - o mapa ocupa a área, com zoom de 2 dedos (emulação de toque) e o token pequeno arrastável quando destravado;
  - o selo de não lidas aparece;
  - o teclado não cobre o campo do chat nem o caderno.

  Em 1280px, o layout de 3 colunas não regrediu.
- [ ] **Step 7: Commit.** `git commit -m "feat(sessao): layout do jogador para celular com abas"`

---

### Task 9: Verificação ponta a ponta e documentação

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Roteiro completo** com `npm run dev`, mestre numa janela desktop e dois jogadores em janelas com emulação de celular (usar a skill `run`/Playwright se disponível; senão, DevTools):
  1. Mundo-demo, abrir sessão.
  2. Jogador A entra como Alaric (1111) e B como Lyanea (2222).
  3. B tenta Alaric → "Em jogo".
  4. PIN errado 5× → bloqueio de 30 s com contagem.
  5. O mestre move tokens, aplica dano e condição → A e B veem no Log e na ficha.
  6. Chat entre A e B.
  7. A escreve no caderno → o mestre vê. B nunca recebe o caderno de A.
  8. A oculta a aba por 1 min e volta → reconecta sem PIN.
  9. A dá F5 → volta direto.
  10. O mestre troca o PIN de Lyanea, B dá F5 → volta para a lista e pede o PIN novo.
  11. Encerrar a sessão → as credenciais somem.

  Registrar qualquer falha e corrigir antes de seguir.
- [ ] **Step 2: `npm test` e `npm run build`** → ambos OK; colar o resumo da saída no relatório final.
- [ ] **Step 3: `CLAUDE.md`.**
  - Seção "✅ Fase 15 — Jogador no Celular", no formato das fases anteriores: itens, desvios, data.
  - Na Arquitetura: `src/session/` e `tests/`.
  - Nas Regras de Negócio da sessão: entrada por personagem + PIN, caderno e ficha só para o dono.
  - Tabela `notebooks` em Storage.
  - Script `npm test` no workflow.
  - Remover as menções à reatribuição por nome de jogador.
  - Atualizar "Próxima sessão" (Livro do Jogador em PDF adiado; teste em aparelhos reais pendente).
- [ ] **Step 4: Commit.** `git commit -m "docs: registra Fase 15 - jogador no celular"`. Não fazer push.
