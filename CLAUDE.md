# CLAUDE.md — Grimório do Mundo

## Visão Geral

Aplicativo offline-first para worldbuilding guiado de campanhas de RPG de mesa (D&D). Funciona como enciclopédia interativa, painel do mestre, rastreador de completude, gerador de ideias e gerenciador de linha do tempo relacional. Suporta múltiplas campanhas independentes com histórico de versões. Roda 100% no cliente, sem backend, sem banco de dados externo, sem autenticação.

---

## ⏸️ ONDE PAROU (03/12/2026)

- **Criação Interativa de Personagem** pronta para revisão no branch local `feat/criacao-interativa-personagem`
  (a partir de `feat/jogador-mobile` em `559cfeb`; **sem push/merge**). Relatório: **`docs/CRIACAO-INTERATIVA.md`**
  (o que está pronto, como testar, comandos, resultados, cobertura do catálogo, pendências). Ver "Fase 18" abaixo.
- O bloco abaixo (handoff de 02/12) é histórico.

### Handoff para o Codex (02/12/2026)

O trabalho passou do Claude Code para o Codex no meio da **finalização da Fase 16**. Detalhes completos em
**`docs/HANDOFF-CODEX.md`**. Resumo:

- Branch `feat/jogador-mobile`, **16+ commits ainda não enviados** (`git push` pendente). `main` intocada.
- Fase 16: **7/7 tarefas prontas e revisadas**; `npm test` 345/345; build OK.
- **Atualização ~20h:** revisão final **concluída** ("com correções": 1 importante — registro não anota marcação manual
  de perícia/Especialização/salvaguarda com a calculadora ligada) e branch enviado (`c9c55e6`). O que foi e o que **não**
  foi revisado está na seção 8 do handoff. Há edições não commitadas de outro agente no working tree (seção 8.3).
- **Próximo passo imediato:** (1) ~~revisão final~~ feita — revisar só o que a seção 8.4 lista como não revisado;
  (2) uma rodada de correções com teste (8.1 + edições pendentes); (3) `git push` de novo para o preview na Vercel;
  (4) oferecer sessão de teste ao usuário (mestre local, jogador no celular pelo preview, fichas liberadas 🔓) e
  reportar as decisões tomadas; (5) perguntar ao usuário: merge local, PR ou manter o branch.
- Depois: **criação guiada de personagem** (próxima atualização pedida pelo usuário).
- **Combate por turnos — design APROVADO pelo usuário (02/12/2026):** `docs/superpowers/specs/2026-12-02-combate-por-turnos-design.md`. Próximo passo: escrever o plano (writing-plans) e implementar no `feat/jogador-mobile`.
- **Mundo de exemplo "História do Brasil"** (`src/data/brazilWorld.ts`, botão 🇧🇷 na tela de campanhas): linha do tempo de 1494 até hoje com 9 eras — pedido do usuário para ver a timeline com dados reais.

---

## Repositório & Deploy (21/06/2026)

- **GitHub:** https://github.com/tostess/grimorio-do-mundo
- **Vercel:** https://grimorio-do-mundo.vercel.app *(confirmar URL no dashboard da Vercel)*
- **Branch principal:** `main`
- **Deploy automático:** todo `git push origin main` faz redeploy na Vercel em ~1 min

### Workflow de desenvolvimento

```bash
# Rodar local
npm run dev          # http://localhost:5173/
npm test             # testes das regras puras da sessão (node --test, sem dependência)

# Instalar pacotes novos (SSL corporativo)
npm install <pkg> --strict-ssl=false

# Publicar alterações
git add <arquivos>
git commit -m "descrição"
git push             # dispara redeploy automático na Vercel
```

### Configuração do deploy (Vercel)
- Framework detectado: **Vite**
- Build command: `npm run build`
- Output directory: `dist`
- `vercel.json` na raiz: redireciona todas as rotas para `index.html` (necessário para `?join=` de sessão P2P funcionar)

### Observação SSL (ambiente de desenvolvimento)
A máquina de desenvolvimento possui antivírus/proxy que intercepta SSL. O `.npmrc` com `strict-ssl=false` já resolve na instalação de pacotes. O build na Vercel não tem esse problema (ambiente limpo).

---

## Roadmap

### ✅ Fase 1 — MVP React — VALIDADA (18/06/2026)

Stack: React 18 + Vite 5 + TypeScript 5 + CSS Modules. Node 24, npm 11.

- [x] Scaffolding com Vite + React + TypeScript + CSS Modules
- [x] Arquitetura MVC via Context + Reducer (sem Zustand, sem Redux)
- [x] Persistência via localStorage com export/import JSON
- [x] `migrateState` para retrocompatibilidade de dados importados
- [x] Aba: Linha do Tempo — CRUD de eventos, filtros por era/tipo/significância/busca, ordenação por data, modal de edição com 3 sub-abas (Principal / Detalhes / Meta)
- [x] Aba: Configuração — nome e lore do mundo, data atual da campanha, construtor de calendário (padrão 12 meses reais ou calendário fantástico customizado com N meses e dias livres)
- [x] Aba: Estatísticas — score de completude, contadores, barras de progresso por era/tipo/significância, progresso dos prompts por categoria
- [x] Aba: 400 Prompts — 10 categorias temáticas, checkboxes, notas por prompt, sorteador aleatório, filtro pendentes/respondidos/todos, botão converter em evento
- [x] Aba: Ideias de Eventos — 190 ganchos em 10 categorias, navegação lateral por categoria, marcação de usadas, sorteador, botão criar evento
- [x] Aba: Tipos & Dados — gestão de eras (com proteção contra deleção com eventos), tipos customizados, significâncias customizadas, painel de resumo numérico
- [x] UI Dark Fantasy — tema grimório completo com variáveis CSS, scrollbar customizada, tabela responsiva, modal overlay
- [x] `src/vite-env.d.ts` — declaração de tipos para CSS Modules (obrigatório)
- [x] `.npmrc` com `strict-ssl=false` — contorna certificado SSL corporativo/antivírus na instalação de pacotes

**Comando para rodar:**
```bash
npm run dev
# Abre em http://localhost:5173/
```

**Observação de ambiente:** A máquina de desenvolvimento possui antivírus/proxy que intercepta SSL. O `.npmrc` já resolve isso. Se precisar instalar pacotes novos use `npm install <pkg> --strict-ssl=false` ou confie no `.npmrc` existente.

---

### Fase 2 — Polimento & Expansão (EM ANDAMENTO — iniciada 18/06/2026)

#### ✅ Melhorias Visuais & Responsividade (18/06/2026)
- [x] Responsividade total em todas as telas (mobile-first com breakpoints 640px e 720px)
- [x] TabBar: icons-only em telas pequenas (< 640px), scrollbar oculta, tooltip via `title`
- [x] Header: indicador "Salvo às HH:MM" com cor verde, compacto em mobile (oculta nome do mundo e botões viram ícones)
- [x] EventModal: full-screen bottom-sheet em mobile, grid 1-coluna em mobile, transição suave
- [x] Stats: cards 4→2→1 colunas, scoreCard vertical em mobile, painéis empilhados
- [x] EventIdeas: sidebar vira `<select>` dropdown em mobile (< 720px)
- [x] Prompts: ações sempre visíveis em mobile (sem hover-reveal)
- [x] Setup: dateRow wrap, meses responsivos
- [x] TypesData: painéis em 1 coluna em mobile, hover nos itens
- [x] globals.css: variável `--transition`, focus state com glow dourado, `btn:active` com translate, transições suaves
- [x] Atalhos de teclado: `N` = novo evento (fora de campos), `Esc` = fechar modal
- [x] Confirmação visual de salvo: "✓ HH:MM" no header via `savedAt` no Context

#### ✅ Dados & UX (18/06/2026)
- [x] Campo de "Notas do Mestre" por evento — textarea no sub-tab Meta (`masterNotes: string` em `GrimoireEvent`)
- [x] Sistema de tags livres em eventos — `tags: string[]`, TagInput com chips no modal, filtro dropdown na toolbar, busca por tag integrada
- [x] Desfazer última ação (Ctrl+Z) — historyRef até 20 estados no `AppProvider`, botão "↩ Desfazer" visível quando disponível, Ctrl+Z global fora de campos de texto
- [x] Paginação na tabela de eventos — 50 por página, navegação Anterior/Próxima, reset automático ao mudar filtros

#### ✅ Novas Vistas & Busca (18/06/2026)
- [x] Vista de linha do tempo visual — `TimelineVisual` (Gantt horizontal por era), barras coloridas por tipo, tooltip ao hover, toggle ☰/📅 na toolbar; lanes automáticas para eventos sobrepostos; scroll horizontal proporcional ao range de anos
- [x] Busca global unificada — `GlobalSearch` (Ctrl+K + botão no header), busca em Eventos + Prompts + Ideias, navegação ↑↓ Enter Esc, animação de entrada
- [x] Impressão / PDF export — botão 🖨️, `@media print` com tema claro, A4 landscape, oculta UI desnecessária

#### ✅ Elementos Visuais RPG (18/06/2026)
- [x] `globals.css`: `.rune-divider` (divisor ornamental com gradiente), `.scroll-panel` (painel pergaminho com borda dupla), `.rune-title` (glow dourado), `.shimmer-gold` (animação shimmer)
- [x] Tags de era coloridas: `.tag-era-0..4` (sépia, azul, verde, roxo, âmbar)
- [x] Tags de significância com glow: `.tag-major-global`, `.tag-major-region`, `.tag-minor-local`, `.tag-trivial`
- [x] Paletas de cor por tipo no `TimelineVisual`: militar=crimson, arcano=roxo, político=dourado, natural=azul, etc.

#### ✅ Correções de Bugs (18/06/2026)
- [x] **TimelineVisual — cores de tipo**: `getTypeColor` usava `slice(0,2)` para extrair emoji, quebrando com `🗺️` e `🏛️` (que têm variation selector U+FE0F = 3 code units). Corrigido via `DEFAULT_TYPES.indexOf(type)` com lookup por índice em array paralelo de cores
- [x] **TimelineVisual — eventos sobrepostos**: eventos no mesmo ano se empilhavam no mesmo pixel. Implementado algoritmo guloso `assignLanes` (agendamento de intervalos): cada evento é alocado na menor faixa vertical (*lane*) disponível; a altura da linha da era cresce dinamicamente conforme o número de lanes (`LANE_H = 36px` por lane)
- [x] **TimelineVisual — scroll em ranges grandes**: `min-width: 800px` fixo impedia scroll útil em ranges extensos. Agora `minWidth = Math.max(900, range * 4)` — garante densidade mínima de 4px/ano, tornando o scroll horizontal funcional
- [x] **EventIdeas — tipo militar hardcoded**: "Criar Evento" disparava `ADD_EVENT` diretamente com `type: state.customTypes[0] ?? '💥 Militar, guerra'`, forçando tipo militar em todos os eventos criados pela aba. Corrigido: agora abre `EventModal` com `name` e `summary` pré-preenchidos (`defaultValues` prop), permitindo ao usuário escolher tipo, era e datas antes de salvar
- [x] **EventModal — prop `defaultValues`**: adicionada prop opcional `Partial<Omit<GrimoireEvent, 'id'>>` que pré-preenche o formulário ao criar novo evento; usada por EventIdeas

### ✅ Fase 3 — Multi-Mundo & Histórico — CONCLUÍDA (20/06/2026)

#### ✅ Multi-Mundo — Múltiplas Campanhas (18/06/2026)
- [x] `WorldMeta` e `Checkpoint` em `src/types/index.ts`
- [x] `src/store/worldContext.tsx` — `WorldProvider` + `useWorldStore`: lista de mundos, mundo ativo, CRUD, checkpoints
- [x] `src/utils/storage.ts` expandido: `loadWorlds`, `saveWorlds`, `loadWorldState`, `saveWorldState`, `deleteWorldState`, `loadCheckpoints`, `saveCheckpoints`, `addCheckpoint`, `deleteCheckpointById`, `migrateLegacyIfNeeded`
- [x] Migração automática transparente: dados existentes em `grimorio_state_v1` viram o primeiro mundo automaticamente
- [x] `AppProvider` refatorado: recebe `worldId`, carrega e salva estado no key `grimorio_world_{id}_v1`, notifica `WorldProvider` de metadata (`eventCount`, `updatedAt`)
- [x] `WorldSelector` — tela de seleção de campanha: lista de mundos com cards, criar/renomear/deletar/abrir, importar JSON como novo mundo; funciona como landing page (sem mundo ativo) ou overlay (via botão no header)
- [x] `main.tsx` usa `WorldProvider` em vez de `AppProvider` diretamente
- [x] `App.tsx` roteia: sem mundo ativo → `WorldSelector`; com mundo ativo → `AppProvider(key={worldId})` + `AppShell`
- [x] Header: botão "🌍 Mundos" abre `WorldSelector` como overlay; mostra nome do mundo ativo

#### ✅ Histórico de Versões — Checkpoints (18/06/2026)
- [x] `WorldHistory` — painel lateral (slide-in à direita): lista checkpoints com label, data/hora e contagem de eventos
- [x] Salvar checkpoint manual com label livre (ou label automático)
- [x] Restaurar checkpoint: chama `IMPORT_STATE` e fecha o painel
- [x] Deletar checkpoint individual
- [x] Máximo 10 checkpoints por mundo; mais novo fica no topo; excesso remove o mais antigo
- [x] Header: botão "🕐 Histórico" abre `WorldHistory`
- [x] Storage key: `grimorio_history_{worldId}_v1`

#### ✅ SQLite Migration — wa-sqlite (19/06/2026)
- [x] Migrar persistência de localStorage para SQLite (browser: wa-sqlite)
- [x] `src/utils/db.ts` — singleton `initDB()` com MemoryVFS + IDB binary serialization
- [x] `src/utils/storageDB.ts` — funções async de CRUD por entidade (worlds, states, checkpoints)
- [x] `migrateLegacyIfNeededDB()` — singleton que copia localStorage → SQLite na primeira execução
- [x] `AppProvider` refatorado: shell async (loader) + `AppProviderReady` (useReducer)
- [x] `WorldProvider` refatorado: `initDB()` + `migrateLegacyIfNeededDB()` antes de `setDbReady(true)`
- [x] Tela de loading: "Inicializando banco de dados..." (WorldProvider) e "Carregando campanha..." (AppProvider)
- [x] `vite.config.ts`: `optimizeDeps.exclude: ['wa-sqlite']` — WASM incompatível com pre-bundler do Vite

**Problemas resolvidos:**
- **IDBBatchAtomicVFS falhou** — `IDBBatchAtomicVFS` (VFS async com Asyncify) abria o DB mas falhava em `xRead` com `file.block0 undefined`, causando `SQLiteError: unable to open database file`. Substituído por `MemoryVFS` (sync) + serialização manual do binário SQLite no IndexedDB via `persistDB()`.
- **WASM tmpPtr race condition** — React 18 StrictMode executa effects duas vezes (mount → unmount → remount). Ambas chamadas ao `initDB()` chegavam ao `migrateLegacyIfNeededDB()` e `prepare_v2()` simultaneamente. O `prepare_v2()` usa `tmpPtr` (buffer compartilhado) para retornar o ponteiro do statement — duas chamadas concorrentes corrompiam um ao outro, causando `SQLiteError: bad parameter or other API misuse`. **Correção:** todas as operações de DB passam por `_enqueue()` (fila FIFO) em `db.ts`, e `migrateLegacyIfNeededDB()` é singleton.

**Storage keys SQLite (4 tabelas):**
- `worlds` — metadados de cada campanha
- `active_world` — linha única (singleton=1) com world_id ativo
- `world_states` — JSON completo do AppState por campanha
- `checkpoints` — snapshots com label, timestamp, event_count, state_json

**Persistência IDB:**
- `persistDB()` serializa o binário do MemoryVFS para IndexedDB após cada escrita significativa
- `_boot()` lê o binário do IDB e pré-popula `mapNameToFile` do MemoryVFS antes de `open_v2`
- IDB: banco `grimorio-sqlite`, store `db`, key `main`

**Nota:** Os itens "servidor Node.js", "autenticação" e "colaboração GM share-only" foram removidos do escopo — conflitam com o princípio offline-first e foram substituídos pelo design P2P da Fase 5.

### ✅ Fase 4 — Mapa do Mundo Interativo & Worldbuilding Avançado — NÚCLEO CONCLUÍDO (21/06/2026)

> **REMOVIDO na Fase 11 (03/07/2026)** — o Mapa do Mundo (worldbuilding offline) foi eliminado;
> o mestre agora só cria mapa dentro da sessão (grid de batalha unificado). Ver seção
> "✅ Fase 11 — Consolidação de Mapa, Controle de Tokens & NPCs" para o novo design.

**Foco imediato desta fase: Mapa do Mundo interativo.** Os demais itens (árvore genealógica,
relações de eventos, gerador de NPC) ficam como sub-itens posteriores. A integração D&D 5e
(bestiário) foi absorvida pela Fase 10.

> **Distinção crítica:** o **Mapa do Mundo** (esta fase) é uma ferramenta de *worldbuilding* —
> geografia, reinos, locais, ligada à timeline. É **distinto** do `BattleMap` (Fase 9), que é
> o grid tático de combate. São componentes separados. Integração entre os dois fica para Fase 11+.

#### ✅ Mapa do Mundo — Import & Marcadores (núcleo) — CONCLUÍDO (21/06/2026)
- [x] Instalar `konva@^9` + `react-konva@^18.2.10` (compatível com React 18) — primeira introdução do Konva; exceção em Convenções de Código atualizada para citar Fases 4 e 9
- [x] `src/types/worldmap.ts` — `WorldMap { id, name, imageRefId, width, height, markers }`, `MapMarker { id, x, y, kind, label, description, linkedEventIds, color, visibility }`, `MarkerKind`, `MARKER_LABELS`, `MARKER_ICONS`; **x/y como fração 0–1** (sobrevive à troca de imagem)
- [x] `src/utils/mapStorage.ts` — IndexedDB `grimorio-maps` com dois stores (`meta` + `data`): `addMapImageDB`, `getMapImageDB`, `getMapImageUrl`, `deleteMapImageDB`, `readFileAsArrayBuffer`, `getImageDimensions`
- [x] `AppState` expandido: `worldMaps: WorldMap[]`, `activeMapId: string | null`; `GrimoireEvent` expandido: `mapMarkerId: string | null`
- [x] `migrateState` em `storage.ts`: adiciona `worldMaps: []`, `activeMapId: null`, `mapMarkerId: null` em estados antigos
- [x] Reducer: actions `ADD_WORLD_MAP`, `UPDATE_WORLD_MAP`, `DELETE_WORLD_MAP`, `SET_ACTIVE_MAP`, `ADD_MARKER`, `UPDATE_MARKER`, `DELETE_MARKER`; undo rastreia ADD/DELETE_WORLD_MAP e ADD/UPDATE/DELETE_MARKER
- [x] `src/components/WorldMap/WorldMap.tsx` — canvas Konva: imagem de fundo com zoom/pan via wheel + drag; marcadores como `Group(Circle+Text)` com ícone por `kind`; clique no marcador abre popover DOM; clique no fundo em "modo adição" posiciona novo marcador; drag reposiciona marcador (recalcula fração x/y); popover lista eventos vinculados com navegação para Timeline; CRUD de marcadores via `MarkerModal`; `MapManager` para criar/deletar/trocar mapas
- [x] Múltiplos mapas por mundo com seletor no toolbar
- [x] Aba `🗺️ Mapa` adicionada ao `TabId`/`TABS` (posição 2, após Linha do Tempo)
- [x] `EventModal` (sub-aba Meta): seletor "📍 Local no Mapa" vincula evento a marcador (`mapMarkerId`)
- [x] Build verificado: `npm run build` passou (21/06/2026)

**Desvios do design:**
- `MapManager` cria mapa a partir de import de imagem direto (não tem criação de mapa "vazio" sem imagem) — simplificação intencional; mapa sem imagem não faz sentido visualmente
- `navigateToEvent` usa busca por nome do evento na Timeline (não por ID direto) — o filtro de busca é por texto; ID direto exigiria um mecanismo de scroll/highlight na tabela que não existe ainda
- Pinch-zoom mobile não implementado nesta iteração — Konva suporta touch events, mas a lógica de pinch requer `onTouchMove` customizado; fica para polimento futuro
- Link inverso marcador→eventos: o `EventModal` associa evento a marcador via `mapMarkerId`; o marcador também pode ter `linkedEventIds[]` (bidirecional); os dois campos são independentes (não auto-sincronizados) — simplificação intencional para esta fase

#### ✅ Mapa Visível para Jogadores + Pins — CONCLUÍDO (21/06/2026)
- [x] `SharedMap` e `PlayerPin` adicionados a `session.ts`; `SessionState`/`SessionSnapshot` expandidos
- [x] Protocolo (`protocol.ts`): `MAP_SHARE`, `MAP_IMAGE_BEGIN/CHUNK/END/ACK`, `PLAYER_PIN_UPDATE`, `PLAYER_PIN_CLEAR`
- [x] `SessionHost.pushMapImage()` — mesmo padrão chunking ~64 KB do áudio
- [x] `sessionContext.tsx`: actions `SET_SHARED_MAP`, `SET_PLAYER_PIN`, `CLEAR_PLAYER_PIN`; funções `shareMap`, `updateMyPin`, `clearMyPin`; handlers guest para todas as novas mensagens; host retransmite `PLAYER_PIN_UPDATE/CLEAR` para todos
- [x] `WorldMap.tsx` (host): botão "🌐 Compartilhar" — envia `MAP_SHARE` + `MAP_IMAGE_*` para todos os peers; pins dos jogadores exibidos na Stage (draggable para o próprio pin); botão "👤 Meu Pin" / "🗑️ Meu Pin"
- [x] `GuestMapView.tsx` — nova view para guests: canvas Konva read-only com imagem recebida, marcadores `visibility:'revealed'`, todos os player pins; próprio pin é draggable; botão "📌 Colocar meu pin" / "🗑️ Remover meu pin"
- [x] `SessionGuestShell`: nova aba "🗺️ Mapa" → `GuestMapView`
- [x] `PLAYER_PIN_CLEAR` e `PLAYER_PIN_UPDATE` do host também atualizam `SessionSnapshot` via `updateSnapshot` — late joiners recebem pins via `STATE_SYNC`
- [x] Build verificado: `npm run build` passou (21/06/2026)

**Desvios:**
- Pins vivem em `SessionState.playerPins` (efêmero) — nunca persistidos em `AppState` ou SQLite
- Mestre tem pin dourado (`#c9a84c`); jogadores têm cores da paleta `PIN_COLORS` (6 cores por slot)
- `GuestMapView` detecta chegada da imagem via log (`'Imagem do mapa recebida'`) para retry do `getMapImageUrl` — sem polling, apenas reação ao evento

#### ✅ Polimento do Mapa — Bugs Corrigidos (21/06/2026)
- [x] **Bug: Mapa sai da tela ao arrastar / snap durante drag** — `Stage` do Konva recebia `x/y/scaleX/scaleY` como props React controladas. Qualquer re-render (atualização de pin, mensagem P2P) re-aplicava a posição antiga ao Stage enquanto ele estava sendo arrastado. **Correção:** Stage agora é imperativo — `stageRef` + `stagePosRef` + `stageScaleRef`; posição/scale aplicados via `stageRef.current.position()/.scale()/.batchDraw()`; somente `stageScale` fica em state (para calcular tamanho de marcadores/pins). Aplica posição via `useEffect([imageEl])` após Stage montar. Ambos `WorldMap.tsx` e `GuestMapView.tsx` corrigidos.
- [x] **Bug: Mapa some ao visualizar pela segunda vez (guest)** — Dois problemas combinados: (1) `SessionGuestShell.main` tinha `overflow-y: auto`, quebrando `height: '100%'` do GuestMapView ao remontar. Corrigido adicionando classe `.mainMap` (`overflow: hidden; display: flex; flex-direction: column`) quando aba de mapa está ativa, e `GuestMapView` usa `flex: 1; minHeight: 0` no root e canvas. (2) O retry de `imageVersion` disparava duplo ao remontar se `session.log[0]` ainda continha "Imagem do mapa recebida"; corrigido com guard `if (imageEl) return` no effect de log.
- [x] **Bug: Sessão perdida ao recarregar página** — WebRTC é inerentemente efêmero, mas o `?join=code` da URL sobrevive ao refresh. Agora `sessionContext.joinSession()` salva `{grimorio_join_host, grimorio_join_name}` no `sessionStorage`; `closeSession()` e `onDisconnect()` limpam. `JoinForm` auto-conecta ao montar se URL tem `?join=` e sessionStorage tem o nome salvo — reconexão sem interação do usuário.

#### ✅ Visibilidade Granular de Marcadores — CONCLUÍDA (01/07/2026)
- [x] `MarkerModal`: checkbox "👁 Visível para os jogadores" (`MarkerForm.visibility`); novos marcadores nascem `'revealed'`
- [x] `MarkerPopover`: badge "🙈 Oculto dos jogadores" + botão de toggle rápido "🙈 Ocultar" / "👁 Revelar" (via `UPDATE_MARKER`; popover atualiza o snapshot local do marcador para o botão refletir o novo estado)
- [x] `MarkerNode` (vista do mestre): marcador oculto renderiza com `opacity 0.45` + borda tracejada (`dash`) — distinção visual imediata
- [x] Sync ao vivo: `useEffect` em `WorldMapView` observa `activeMap.markers`; se o mapa ativo estiver compartilhado (`session.sharedMap.mapId === activeMap.id`), chama `updateSharedMarkers()` — re-broadcast leve de `MAP_SHARE` **sem reenviar a imagem** (guests já têm o binário no IDB com o mesmo `imageRefId`; o effect de load do guest depende de `imageRefId`, que não muda)
- [x] `sessionContext.updateSharedMarkers(markers)`: atualiza `sharedMap` local, broadcast `MAP_SHARE` e `updateSnapshot()` (late joiners recebem a lista atualizada)
- [x] Guest: handler de `MAP_SHARE` só loga "Mestre compartilhou o mapa" quando o `mapId` muda — re-broadcasts de marcadores não poluem o log
- [x] Filtro de envio robustecido: `visibility !== 'hidden'` (em vez de `=== 'revealed'`) — marcadores de JSONs antigos sem o campo são tratados como revelados
- [x] Build verificado: `npm run build` passou (01/07/2026)

#### Próxima sessão
- Fase 15 (Jogador no Celular) concluída em 30/11/2026, Fase 15.1 (Celular e tablet só como jogador), Fase 15.2 (Painel de dados do jogador e aba Rolagens) e Fase 15.3 (Ficha editável, magias e rolagens com nome) concluídas em 01/12/2026 e Fase 16 (Ficha interativa, conteúdo do livro e registro de alterações) concluída em 02/12/2026, todas no branch `feat/jogador-mobile` — **ainda não integrado à `main`** (aguarda o usuário escolher: merge local, PR ou manter). Testes locais pelo usuário em andamento (`npx vite --host` → PC + celular na mesma rede).
- **Próximas etapas em aberto:**
  1. **Mestre editar o caderno dos jogadores** — design proposto em 01/12/2026, **aguardando aprovação** (ver "Proposta pendente" no fim da Fase 15)
  2. Teste em aparelhos reais (celulares dos jogadores + PC do mestre na mesma rede) — o fluxo foi verificado em celular/tablet emulado no Chrome, não em hardware
  3. Livro do Jogador em PDF, adiado — ver "Adiado" na Fase 15
  4. Pendências menores da revisão final da Fase 15 e da Fase 16 (listas nas próprias fases)
  5. **Próximo passo natural: criação guiada de personagem** (assistente passo a passo que monta o `build` — fora do escopo da Fase 16; a calculadora, o `Picker` e a biblioteca já existem)
  6. **Futuro — tela de seleção mestre/jogador** na abertura do app (substitui a decisão só pelo aparelho da Fase 15.1; o ponto de entrada já está isolado em `main.tsx`)

#### Worldbuilding Avançado (posterior — manter como pendente)
- [ ] Árvore genealógica de personagens/facções
- [ ] Sistema de relações entre eventos (causa → efeito visual)
- [ ] Gerador de NPC com traços, motivações e segredos

#### Futuro — Mapas por IA (registrar, não implementar)
- [ ] Geração de mapa-base por IA a partir de seed + parâmetros; marcadores sobrevivem à troca de imagem (fração x/y)

---

### ✅ Fase 5 — Camada de Sessão & Transporte P2P — CONCLUÍDA (21/06/2026)

- [x] Instalar `peerjs` e `qrcode` como dependências de produção
- [x] `src/types/session.ts` — tipos: `SessionState`, `PeerInfo`, `CombatState`, `Token`, `AudioState`, `LogEntry`, `SessionMessage` (discriminated union), `InitiativeEntry`, `SessionSnapshot`, `INITIAL_SESSION_STATE`
- [x] `src/net/protocol.ts` — todas as mensagens tipadas: `JOIN_REQUEST`, `JOIN_ACCEPTED`, `JOIN_REJECTED`, `STATE_SYNC`, `PEER_JOINED`, `PEER_LEFT`, `DICE_ROLL`, `PLAYER_INTENT`, `INITIATIVE_UPDATE`, `HP_UPDATE`, `CONDITION_CHANGE`, `AUDIO_CUE`, `TOKEN_MOVE`, `FOG_UPDATE`, `COMBAT_START`, `COMBAT_END`, `TURN_ADVANCE`, `CHAT_MESSAGE`
- [x] `src/net/SessionHost.ts` — classe: gerencia o Peer como host; aceita conexões; mantém lista de peers; valida capacity (rejeita > 6 com `JOIN_REJECTED { reason: 'full' }`); broadcast de `STATE_SYNC`
- [x] `src/net/SessionGuest.ts` — classe: conecta ao host; envia `JOIN_REQUEST`; recebe e despacha `JOIN_ACCEPTED`, `JOIN_REJECTED`, `STATE_SYNC`; callbacks para onAccepted/onRejected/onSync/onMessage/onDisconnect
- [x] `src/net/qr.ts` — `generateShortCode()` (6 chars alfanuméricos = ID PeerJS do host); `buildSessionUrl(code)`; `parseJoinCode()` (lê `?join=` da URL); `generateQRDataUrl(code)` (QR dourado sobre fundo escuro via `qrcode`)
- [x] `src/store/sessionContext.tsx` — `SessionProvider` + `useSessionStore`: `SessionState` em `useReducer` **não persistido no SQLite**; posicionado em `main.tsx` (acima de `WorldProvider`) para que guests possam entrar sem mundo selecionado; cleanup `peer.destroy()` em `useEffect`
- [x] `src/components/Session/SessionLobby/` — **tela do mestre** (host): código curto em destaque + QR code + botão "Copiar Link" + lista de peers + log de sessão + chat; **tela offline**: botão "Abrir Sessão" + formulário de entrada (nome + código, pré-preenchido via URL `?join=`); **tela do convidado** (guest): status de conexão + lista de peers + log + chat
- [x] `src/components/Session/SessionGuestShell/` — shell enxuto para guest: header com status de conexão + aba única "⚔️ Sessão" → `SessionLobby`
- [x] Ramificação de modo em `App.tsx`: `role === 'guest'` e sem mundo → `SessionGuestShell` standalone; `role === 'guest'` com mundo → `SessionGuestShell` dentro de `AppShell`; `role === 'offline'|'host'` → UI completa
- [x] URL `?join=<code>` detectada em `App.tsx` e `SessionLobby`: pré-preenche código no formulário; auto-navega para aba "⚔️ Sessão" quando mundo está ativo
- [x] `src/types/index.ts`: adicionado `'session'` ao `TabId`; `TABS` tem aba "⚔️ Sessão"

**Desvios do design original:**
- `useSessionHost.ts` e `useSessionGuest.ts` não foram criados como hooks separados — a lógica de ciclo de vida (refs + cleanup) vive diretamente em `sessionContext.tsx` (mais coeso, menos indireção)
- `html5-qrcode` (camera QR scan) não instalado — entrada manual de código + link copiável cobrem os casos de uso; câmera pode ser adicionada depois
- `SessionProvider` colocado em `main.tsx` (acima de `WorldProvider`) em vez de dentro de `AppProviderReady` — necessário para suportar guests sem mundo selecionado

**Nota de signaling:** PeerJS usa broker público (`0.peerjs.com`) apenas para o handshake inicial (troca de ICE candidates). Após a conexão, o tráfego é P2P puro sem passar pelo servidor. Funciona em LAN sem internet após o handshake inicial.

**Testes manuais:**
- [x] Dois dispositivos na mesma rede: mestre abre sessão, guest digita código, conexão estabelecida (21/06/2026)
- [x] Troca de `DICE_ROLL` echo via canal P2P — rolador de dados implementado na `SessionLobby` (host e guest); rola localmente, broadcast via PeerJS, aparece no log de todos (21/06/2026)
- [x] Guest entra via URL `?join=<code>` sem mundo ativo (pendente teste manual)

### ✅ Fase 6 — Fichas de Personagem D&D 5e — CONCLUÍDA (21/06/2026)

**Fichas podem ser criadas offline sem sessão ativa. Depende da Fase 5 apenas para sync em tempo real.**

- [x] `src/types/character.ts` — tipos completos: `Character`, `Ability5e` (STR/DEX/CON/INT/WIS/CHA), `Skill5e` (18 perícias), `Attack`, `Spell`, `Condition5e` (15 condições SRD), `ClassResource`, `SpellSlots` (levels 1-9); helpers `abilityMod`, `skillMod`, `savingThrowMod`, `formatMod`, `profBonus`
- [x] Nova tabela SQLite `characters` em `_boot()` de `db.ts`: `id TEXT PK, world_id TEXT, player_name TEXT, data_json TEXT NOT NULL` + índice `idx_characters_world`
- [x] `src/utils/storageDB.ts` — `loadCharactersDB(worldId)`, `upsertCharacterDB(char)`, `deleteCharacterDB(id)` — todas via `dbRun`/`dbQuery` (respeitam `_enqueue()`); `persistDB()` fire-and-forget
- [x] `src/utils/dice.ts` — `rollDice(notation)` aceita `1d20`, `4d6kh3` (keep highest), `1d20+5`; retorna `{ total, rolls, dropped, bonus, breakdown, notation }`; `rollModifier(mod)` helper
- [x] `src/components/Characters/CharacterList/` — lista de fichas do mundo com cards (avatar, nome, classe, nível, HP bar, condições ativas, top-3 atributos); botão "Nova Ficha"; excluir com confirmação
- [x] `src/components/Characters/CharacterSheet/` — editor completo com 6 sub-abas:
  - **Básico**: avatar picker (thumbnails de `grimorio-avatars`), nome, jogador, raça, classe, subclasse, nível (atualiza proficiência automaticamente), background, alinhamento, experiência, inspiração
  - **Combate**: HP atual (com botões ±1/±5/±10), HP máximo, HP temporário, CA, iniciativa, velocidade, proficiência, salvaguardas da morte, 15 condições (chips toggle), nível de exaustão, tabela de ataques (nome/bônus/dano/tipo/alcance) com botão 🎲 por ataque
  - **Perícias**: 6 caixas de atributo (score + modificador clicável para rolar), salvaguardas com proficiência, 18 perícias com prof/expertise checkboxes + modificador calculado + botão 🎲
  - **Magias**: habilidade de conjuração, CD de resistência, bônus de ataque, 9 níveis de espaços (usados/total), lista de magias por nível (preparada, escola, tempo, concentração, ritual)
  - **Recursos**: recursos de classe (nome, current/max com ±, tipo de recarga: curto/longo/amanhecer/outro)
  - **Notas**: personalidade, ideais, laços, fraquezas, aparência, história/backstory, notas do mestre
- [x] Rolador de dados na ficha: strip sempre visível no topo da sheet (input + botão Rolar + resultado com breakdown); modificadores de atributo/perícia/ataque clicáveis disparam roll diretamente
- [x] Persistência: `upsertCharacterDB` fire-and-forget ao salvar cada campo; `persistDB()` após upsert
- [x] Aba `chars` (`🧙 Fichas`) adicionada ao `TabId` + `TABS` em `src/types/index.ts`
- [x] `src/utils/avatarStorage.ts` — galeria de avatares em IndexedDB `grimorio-avatars` (carregada nas Fases anteriores, reutilizada pelo picker do CharacterSheet e pelos cards do CharacterList)

**Arquitetura da aba Fichas:**
```
CharacterList (state: characters[], selectedId, subView)
  ├── subView='chars' + selectedId → CharacterSheet (full-page dentro do tab)
  ├── subView='chars' + !selectedId → grid de CharacterCard
  └── subView='avatars' → AvatarGallery
```

**Navegação:** CharacterList substitui a view pelo CharacterSheet ao clicar num card (sem modal). Back button retorna ao grid. Salva automaticamente a cada edição (fire-and-forget).

**Notas de implementação:**
- `rollDice('4d6kh3')` rola 4d6 e mantém os 3 maiores (para geração de atributos)
- AvatarPicker no TabBasico: popover com grid 3×N dos avatares do IDB; clique seleciona e fecha
- CharacterCard mostra top-3 modificadores (os maiores) para visão rápida no grid
- Condições ativas aparecem como badges vermelhos no card
- Proficiency bonus recalculado automaticamente ao mudar nível (fórmula SRD: `ceil(level/4) + 1`)

### ✅ Fase 7 — Painel do Mestre Ao Vivo — CONCLUÍDA E VERIFICADA (21/06/2026)

**Depende das Fases 5 e 6.**

- [x] `src/components/Session/MasterDashboard/` — layout em 3 painéis: **Peers**, **Iniciativa**, **Log**
- [x] Painel Peers: card por jogador conectado; HP em barra de progresso; CA, condições ativas (badges com `CONDITION_LABELS`); botões inline "⚔️ HP" e "🔮 Cond."; status de conexão (dot verde); fora de combate mostra classe e HP da ficha vinculada
- [x] Aplicar dano/cura: mestre digita valor → `applyHp(entryId, newHp)` → `UPDATE_ENTRY` local + `HP_UPDATE` broadcast → atualiza todos os devices via `onMessage`
- [x] Aplicar condição: grid das 15 condições 5e com toggle → `applyConditions(entryId, conditions[])` → `UPDATE_ENTRY` local + `CONDITION_CHANGE` broadcast
- [x] Rastreador de Iniciativa: "Iniciar Combate" → form configura entries (Nome/Ini/HP/Max/CA) com auto-fill de fichas vinculadas (match por `characterId` ou `playerName`) → `COMBAT_START` broadcast com `InitiativeEntry[]` ordenados por iniciativa decrescente; destaque dourado no combatente ativo; botão "Próximo →" → `TURN_ADVANCE`; banner do turno atual; round counter
- [x] NPCs ad-hoc: "+ NPC" no form de setup e também mid-combat (insert ordenado); vivem apenas em `SessionState.combat`, não persistem no SQLite
- [x] Log de sessão: chat + dice rolls + eventos de sistema; feed com timestamp (HH:MM:SS); entrada de chat do mestre; `LogEntry` com campos opcionais `diceNotation?`, `diceTotal?`, `diceBreakdown?`; histórico até 200 entradas
- [x] Rolador de dados integrado ao Log Panel; 7 botões rápidos (`d4/d6/d8/d10/d12/d20/d100`) + input livre de notação
- [x] Vista do jogador (`GuestConnectedView` em `SessionLobby.tsx`): quando combate ativo, exibe ordem de iniciativa com turno atual destacado; HP como texto (`hp/hpMax`); condições como contagem (`N cond.`); recebe `COMBAT_START`, `TURN_ADVANCE`, `HP_UPDATE`, `CONDITION_CHANGE` via `onMessage` em `sessionContext.tsx` e aplica ao state local
- [x] `sessionContext.tsx` expandido: actions `SET_COMBAT`, `UPDATE_ENTRY`, `ADVANCE_TURN`; funções `startCombat`, `endCombat`, `advanceTurn`, `applyHp`, `applyConditions`; `parseDiceRoll` para sessão (na época suportava só `NdX+mod`; desde a Fase 15.2 vive em `src/session/dice.ts` e aceita várias parcelas e `kh`/`kl`)
- [x] `InitiativeEntry` expandido: campos opcionais `peerId?` e `characterId?` para mapear a peers e fichas; `SessionState` tem `myCharacterId: string | null` para tracking futuro de ficha do guest
- [x] `ConnectionBar` compacta no topo: código, link copiável, QR popover, contador de peers (`N/6`), botão encerrar
- [x] Integração com fichas: ao iniciar combate, auto-fill de HP/CA/nome a partir das fichas `Character` do mundo (match por `characterId` ou nome do jogador)

**Desvios do design original:**
- Integração com grimório (botão abrir Timeline com foco em data) não implementada — exige `SET_ACTIVE_TAB` cross-context que complexificaria demais o SessionLobby; fica para Fase 10
- role guard em `masterNotes`/`spoiler` não implementado — o AppState do grimório já não é compartilhado com guests, então o guard é implícito pela arquitetura
- `GuestConnectedView` mostra condições como contagem (`N cond.`) em vez de badges individuais — UI enxuta intencional para guests; badges completos ficam no PeersPanel do mestre
- `SessionGuestShell` agora tem aba de sessão e aba de ficha atribuída; a ficha é exibida como resumo de mesa recebido via `ASSIGN_CHARACTER`
- Dois parsers de dado coexistem: `parseDiceRoll` (sessão; hoje em `src/session/dice.ts`, ver Fase 15.2) e `rollDice` em `src/utils/dice.ts` (fichas, com `4d6kh3`); unificação fica para refactor futuro

#### ✅ Fase 7.1 — ciclo Mundo ↔ Fichas ↔ Sessão — CONCLUÍDA (21/06/2026)

- [x] `ASSIGN_CHARACTER` adicionado ao protocolo de sessão
- [x] `SessionSnapshot.assignedCharacters`, `SessionState.assignedCharacters` e `SessionState.myCharacter` adicionados para guests receberem a ficha vinculada
- [x] `SessionHost.assignCharacter()` atualiza `PeerInfo.characterId` no host e sincroniza peers/snapshot
- [x] `sessionContext.tsx` expõe `assignCharacter(peerId, characterId, character)`, aplica atribuições no reducer e sincroniza `myCharacter` no guest
- [x] `MasterDashboard/PeersPanel`: dropdown de ficha em cada peer card; permite vincular/desvincular jogador a uma ficha do mundo ativo
- [x] `SessionGuestShell`: aba `Ficha` adicionada; mostra resumo de HP, CA, iniciativa, velocidade, condições, ataques, recursos e magias preparadas da ficha atribuída
- [x] `endCombat` no painel do mestre grava HP atual e condições de volta em `Character.hpCurrent`/`Character.conditions` via `upsertCharacterDB`
- [x] `HP_UPDATE`, `CONDITION_CHANGE` e `TURN_ADVANCE` atualizam o snapshot do host para late joiners
- [x] Header bloqueia o botão "Mundos" durante sessão ativa com tooltip explicativo
- [x] Build verificado: `npm run build` passou (21/06/2026)

**Desvios da especificação detalhada da Fase 7.1:**
- `UNASSIGN_CHARACTER` não virou mensagem separada; desvincular usa `ASSIGN_CHARACTER` com `characterId: null`
- `CHARACTER_SYNC` e `HP_SYNC` não foram criados como mensagens separadas; HP/condições continuam sincronizados por `HP_UPDATE`/`CONDITION_CHANGE`, e o encerramento do combate persiste no SQLite local do mestre
- A aba `Ficha` do guest usa um resumo read-only dedicado em vez de reaproveitar `CharacterSheet` em `sessionMode`; isso evita expor edição offline e reduz payload/complexidade por enquanto
- `WorldSelector` ainda não recebeu guard interno; o Header já impede abrir o seletor durante sessão ativa

#### ✅ Polimento pré-Fase 8 — Sessão + Avatares (21/06/2026)

- [x] `SessionLobby/GuestConnectedView`: cabeçalho do jogador passa a destacar o avatar da ficha vinculada, nome do jogador, ficha recebida, classe/nível, HP e código da sessão.
- [x] `SessionLobby`: lista de iniciativa do guest mostra retrato/initials dos personagens quando há `assignedCharacters`; lista de jogadores mostra avatar e resumo da ficha atribuída.
- [x] `SessionGuestShell`: header do modo jogador mostra avatar da ficha atribuída; aba `Ficha` usa HP do combate ativo quando existir, barra visual de HP e labels legíveis de condições via `CONDITION_LABELS`.
- [x] `MasterDashboard`: cards de jogadores refinados para avatar, nome, ficha vinculada, HP e CA respirarem melhor no painel do mestre; layout evita truncamento agressivo em nomes longos.
- [x] Validação: `npm run build` passou após o polimento (21/06/2026).

### ✅ Fase 8 — Áudio & Ambientação — CONCLUÍDA (21/06/2026)

**Depende da Fase 5 para `AUDIO_CUE` broadcast. Funciona offline (só mestre) mesmo sem sessão ativa.**

**Modelo de áudio implementado: Jeito 1 + Opção A** — o mestre envia cue leve (`AUDIO_CUE`) e, opcionalmente, o asset completo uma vez via chunking base64 (`AUDIO_ASSET_BEGIN/CHUNK/END`). Cada device toca seu arquivo local após recebê-lo. Streaming contínuo é **Fase 8.5 futura** (veja item no Roadmap).

- [x] Instalar `howler` como dependência de produção
- [x] `src/utils/audio.ts` — `AudioManager` singleton sobre Howler: `play(trackId, options)`, `stop(trackId)`, `stopAll()`, `setVolume(trackId, vol)`, `crossfade(fromId, toId, durationMs, options)`, `unlock()` (WAV silencioso para destravar AudioContext), `refreshMeta()` (recarrega cache de metadados do IDB), `isPlaying(trackId)`
- [x] `src/utils/audioStorage.ts` — IndexedDB `grimorio-audio` com dois stores (`meta` + `data`): `addAudioDB(meta, buffer)`, `listAudioDB()` (retorna apenas metadados, sem carregar blobs), `getAudioBufferDB(id)`, `deleteAudioDB(id)`. Mestre e guest usam o mesmo store. Metadados: `id, label, kind, mime, durationSec?, origin ('imported'|'received'), createdAt`
- [x] `src/data/audioManifest.ts` — manifesto de faixas bundled com campos de licença obrigatórios (`license`, `attribution`, `sourceUrl`). Bundle vazio até haver arquivos CC0/CC-BY confirmados
- [x] `public/audio/.gitkeep` e `public/audio/CREDITS.md` — diretório criado, cabeçalho de atribuições pronto
- [x] `SessionState.audioState` já existia (`{ active: Record<trackId, { playing, volume, loop }> }`); novos actions no reducer: `SET_AUDIO_TRACK`, `CLEAR_AUDIO_TRACK`
- [x] `src/net/protocol.ts` — `AUDIO_CUE` ampliado para `action: 'play'|'stop'|'volume'` + `sources?: string[]` (URLs de faixas bundled para guests resolverem sem IDB); novas mensagens de distribuição: `AUDIO_ASSET_BEGIN`, `AUDIO_ASSET_CHUNK`, `AUDIO_ASSET_END`, `AUDIO_ASSET_ACK`
- [x] `src/net/SessionHost.ts` — `pushAudioAsset(assetId, meta, buffer, onProgress, peerIds?)`: fragmenta ArrayBuffer em chunks ~64 KB (base64), envia `BEGIN/CHUNK*/END` por peer com `await setTimeout(4ms)` entre chunks para não saturar o data channel; progress callback por peer
- [x] `src/store/sessionContext.tsx` — funções expostas: `playAudioTrack`, `stopAudioTrack`, `setAudioVolume`, `crossfadeAudio`, `pushAudioAsset`, `unlockAudio`; estados expostos: `audioAssetsVersion` (incrementa quando guest recebe asset, trigger para re-fetch IDB), `audioTransferProgress` (assetId → peerId → fração 0-1); `pendingTransfersRef` (Map) acumula chunks no guest antes de gravar no IDB; `onMessage` lida com todos os novos tipos de mensagem de áudio via `void async`
- [x] `src/components/Session/AudioMixer/` — painel do mestre (toggle via botão 🎵 na ConnectionBar): seção Ambiência (loops com crossfade automático ao trocar) + seção SFX (one-shot); import de arquivo (.ogg/.mp3/.wav/.webm) → `addAudioDB`; barra de progresso por jogador durante envio (`pushAudioAsset`); slider de volume inline na faixa ativa; botão 📤 "Enviar para a mesa" (IDB apenas, não bundled); remoção de faixas importadas
- [x] `src/components/Session/SessionGuestShell/` — banner "🔊 Clique para habilitar áudio" na primeira conexão → `unlockAudio()` → dispensa-se com botão ✕
- [x] Cleanup: `stopAll()` chamado em `closeSession()` e `onDisconnect()` do guest; `refreshMeta()` chamado em `onAccepted` (guest)
- [x] Build verificado: `npm run build` passou (21/06/2026)

**Desvios do design original:**
- `loop(trackId, volume)` não virou método separado; `loop` é opção de `play(trackId, { loop })` — mais coeso
- Progress de transferência calculado pelo host (chunks enviados / total) em vez de aguardar ACK — mais simples; `AUDIO_ASSET_ACK` ainda é enviado pelo guest como confirmação de fim de recebimento e para marcar o peer como 100% no progresso do host
- `AudioMixer` renderiza como painel toggle acima dos 3 painéis do dashboard (não como 4º painel lateral) — evita layout estreito em resoluções médias
- Dois parsers de dado continuam coexistindo (não unificados nesta fase)

### Fase 8.5 — Streaming de Áudio Contínuo (FUTURO — fora de escopo atual)

> **Nota:** A Fase 8 implementou o modelo **Jeito 1 + Opção A** (cue leve + distribuição de asset uma vez). Streaming contínuo de áudio em tempo real (mestre toca → sinal de áudio flui P2P para guests) é tecnicamente mais complexo (WebRTC audio track vs data channel) e foi intencionalmente deixado para esta fase futura.

- [ ] Explorar `RTCPeerConnection.addTrack()` para audio MediaStream (requer mudança na camada PeerJS)
- [ ] Avaliar viabilidade de latência aceitável para ambientação (< 300 ms)
- [ ] Manter `AUDIO_CUE` como fallback para guests offline ou com autoplay bloqueado

### ✅ Fase 9 — Mapa & Grid de Batalha — CONCLUÍDA (02/07/2026)

**Depende das Fases 5 e 6.**

- [x] `konva` + `react-konva` já instalados desde a Fase 4 (nenhuma dependência nova)
- [x] `src/types/map.ts` — tipos: `BattleMap` (id, name, imageRefId, width/height, gridType, cellSize, feetPerCell, fogEnabled), `MapToken` (x/y em **coordenadas de célula**, size 1–3, peerId dono, isNPC), `FogCell`, `GridType` (`'square'|'hex'`), `Measurement`, `TokenColor` + paleta `TOKEN_COLORS`, `BattleMapRecord` (map + tokens + revealed), helper `tokenInitials`
- [x] `src/utils/gridMath.ts` — matemática de grade: `cellCenter`, `pointToCell`, `cellDistance`, `gridDims`, `hexCornerPoints`; hex pointy-top com offset odd-r + cube rounding; distância 5e simplificada (diagonal = 1 célula / Chebyshev na quadrada; distância axial em hex)
- [x] `src/components/Session/BattleMap/BattleCanvas.tsx` — módulo compartilhado host/guest: hook `useBattleStage` (pan/zoom imperativo — mesmo padrão anti-snap do WorldMap — + pinch-zoom mobile de 2 dedos + ResizeObserver + fit), `GridShape` (sceneFunc: linhas ou hexágonos), `FogShapes` (Rect preto + buracos `globalCompositeOperation: 'destination-out'` em Layer própria), `BattleTokenNode` (Circle + iniciais + nome; snap para o centro da célula no dragEnd; anel dourado tracejado no combatente ativo), `clampCell`
- [x] `src/components/Session/BattleMap/BattleMapView.tsx` — vista do mestre: criar mapa com upload PNG/JPG/WebP **ou sem imagem** (cols×rows em fundo liso); seletor de múltiplos mapas; ferramentas ✋ pan / 📏 régua (distância em pés ao arrastar) / 🔦 revelar / 🌫️ ocultar (pincel 1×1/3×3/5×5); toggle de névoa; painel ⚙️ (gridType, cellSize via slider, feetPerCell, revelar/ocultar tudo, reenviar imagem, excluir mapa); painel ＋ Token (jogadores conectados com cor por slot + NPCs ad-hoc com cor/tamanho)
- [x] `src/components/Session/BattleMap/GuestBattleView.tsx` — vista do jogador: canvas read-only; move **apenas o próprio token**; névoa opaca (0.96); tokens alheios só em células reveladas; próprio token em Layer acima da névoa (sempre visível); retry de imagem via log (mesmo padrão do GuestMapView)
- [x] Import de mapa: `ArrayBuffer` no IndexedDB `grimorio-maps` (reuso de `mapStorage.ts`); distribuição P2P reutiliza `MAP_IMAGE_BEGIN/CHUNK/END` chunked ~64 KB via `pushBattleMapImage`
- [x] Sync de tokens: guest envia `TOKEN_MOVE` com update otimista local; host valida posse (`token.peerId === from`) e retransmite aos demais; host move qualquer token
- [x] Fog of war: `FOG_UPDATE` broadcast com a lista completa de `FogCell[]` (idempotente); pintura por arrasto com draft local, commit no mouseup
- [x] Múltiplos mapas por sessão: host guarda todos em `SessionState.battleMaps[]`; apenas o mapa ativo vai no snapshot (`SessionSnapshot.battle`) e no broadcast `BATTLE_MAP_SHARE` — late joiners recebem via `STATE_SYNC`
- [x] Mobile: pinch-zoom (2 dedos) + pan; `touch-action: none` no wrapper; toolbar com wrap
- [x] Integração: botão ⚔️🗺️ na `ConnectionBar` do `MasterDashboard` alterna painéis ↔ grid; aba "⚔️ Grid" no `SessionGuestShell`
- [x] Build verificado: `npm run build` passou (02/07/2026)

**Desvios do design original:**
- Tokens **não** usam o campo legado `SessionState.tokens` (`Token`); vivem dentro de `BattleMapRecord.tokens` (`MapToken`) junto do mapa dono — cada mapa tem seus próprios tokens e névoa. O campo legado permanece intocado
- Fog não usa clipping layer: Rect preto + buracos com `destination-out` em Layer separada (API pública do Konva, mais simples e igualmente robusto)
- Fog broadcast envia a lista completa de células (não deltas) — payload pequeno e idempotente, elimina dessincronia
- Imagem não é re-enviada automaticamente a cada ativação de mapa; o mestre tem botão "📤 Reenviar imagem" no painel ⚙️ para late joiners
- Escala definida como `cellSize` (px por célula) + `feetPerCell` em vez de "N pixels = 5 pés" — mesmo efeito, controles diretos
- Régua exibida apenas localmente no device do mestre (não sincronizada) — medição é ferramenta de consulta, não estado de jogo
- Destaque do combatente ativo: anel dourado tracejado estático com glow (sem `Konva.Animation` — evita redraw contínuo do canvas)
- Nota: `BattleMap` de sessão e mapa interativo do mundo (Fase 4) são componentes distintos; integração (linkar batalha a ponto do mapa-mundo) planejada para Fase 11+

### ✅ Fase 9.5 — Grid substitui Mapa na Sessão + Sessões Retomáveis — CONCLUÍDA (02/07/2026)

#### 1. Grid substituiu o sistema de mapa da sessão
- [x] Fluxo "⚔️ Enviar ao Grid" no Mapa do Mundo (antes "🌐 Compartilhar"): cria/ativa um **grid de batalha** (id determinístico `bmap_wm_<mapId>`) com a imagem do mapa como fundo; marcadores revelados viram tokens fixos (NPC, cor/ícone do marcador); cada jogador conectado ganha um token próprio (substitui os antigos pins); imagem enviada via `pushBattleMapImage`. Se o grid já existe, apenas reativa e reenvia a imagem — tokens/névoa já movidos **não são sobrescritos**
- [x] `GuestMapView.tsx` deletado; guest agora tem aba única "🗺️ Mapa & Grid" (`GuestBattleView`) cobrindo exploração + combate
- [x] Mensagens `MAP_SHARE`, `PLAYER_PIN_UPDATE`, `PLAYER_PIN_CLEAR` **removidas** do protocolo (host e guest rodam sempre a mesma versão do app, servida da mesma URL — sem risco de incompatibilidade); `MAP_IMAGE_*` mantidas como transporte de imagem do grid
- [x] Tipos `PlayerPin`, `SharedMap` e `Token` (legado, nunca usado) removidos de `session.ts`; campos `tokens`/`activeMapId`/`sharedMap`/`playerPins` removidos de `SessionState` e `SessionSnapshot`
- [x] Mapa do Mundo (aba 🗺️) permanece intacto como ferramenta de worldbuilding offline
- [x] `MasterDashboard` abre direto no grid quando há mapa de batalha ativo (ex: logo após "Enviar ao Grid")

#### 2. Sessões retomáveis
- [x] Nova tabela SQLite `sessions` (`id, world_id, name, code, created_at, updated_at, data_json`) + índice `idx_sessions_world`; CRUD em `storageDB.ts` (`loadSessionsDB`, `upsertSessionDB`, `deleteSessionDB`); `deleteWorldFromDB` limpa as sessões do mundo
- [x] Tipos `SessionRecord` + `PersistedSessionData` em `session.ts` — **o que persiste**: grids (mapas + tokens + névoa), `activeBattleMapId`, vínculos de ficha por **nome de jogador** (`assignmentsByPlayer`, key lowercase — peerIds mudam entre sessões), log (últimas 100 entradas) e o **código curto** do host. **O que continua efêmero**: peers conectados e combate ativo
- [x] `openSession(options?)` aceita `{ worldId, resume }`: com `worldId` a sessão vira retomável (auto-save); com `resume` reutiliza o **mesmo código** (links/QR antigos continuam válidos) e restaura grids + vínculos + log via action `RESTORE_SESSION`
- [x] Auto-save com debounce de 1,5 s no host (`useEffect` sobre battleMaps/assignedCharacters/log) + flush final no `closeSession`
- [x] Auto-reatribuição de ficha: quando um peer conecta com `playerName` que casa com um vínculo persistido, o host chama `assignCharacter` automaticamente (guard `autoAssignAttemptedRef` evita loop)
- [x] `SessionLobby/OfflineView`: "⚔️ Nova Sessão" + lista "Continuar sessão anterior" (nome, data, nº de grids/fichas, código, ▶ Continuar, 🗑️ excluir)
- [x] `ConnectionBar` mostra o nome da sessão ativa (`activeSessionName`)
- [x] Build verificado: `npm run build` passou (02/07/2026)

**Desvios/decisões:**
- "Sessões em abas" implementado como picker de cards dentro da aba "⚔️ Sessão" (Nova / Continuar) — as sessões salvas não viram abas no menu principal do app
- Imagens dos grids **não** entram no `data_json` — continuam no IndexedDB `grimorio-maps` do mestre; ao retomar, o mestre usa "📤 Reenviar imagem" (ou "Enviar ao Grid") para late joiners
- Retomar reutiliza o código PeerJS salvo; se o id ainda estiver em uso no broker (host antigo aberto em outra aba), o PeerJS emite erro — caso raro aceito
- Renomear sessão não implementado (nome automático "Sessão de DD/MM/AAAA")

### ✅ Fase 11 — Consolidação de Mapa, Controle de Tokens & NPCs — CONCLUÍDA (03/07/2026)

**Motivação:** a Fase 9.5 ainda deixava dois sistemas de mapa coexistindo — o Mapa do Mundo
(Fase 4, worldbuilding offline) e o Grid de Batalha (Fase 9, dentro da sessão), ligados pela ponte
"Enviar ao Grid". Esta fase elimina a duplicação: **o mestre só cria mapa dentro da sessão**, e
mestre/jogador veem a mesma coisa chamada simplesmente "Mapa". Também fecha três lacunas de
controle de mesa: token de jogador travado por padrão, retrato da ficha como ícone do token,
edição de HP/condições fora de combate, e um roster de NPCs na lateral do mestre.

#### 1. Mapa do Mundo (Fase 4) removido por completo
- [x] Deletados: `src/types/worldmap.ts`, `src/components/WorldMap/` (`WorldMap.tsx` + `.module.css`)
- [x] `src/types/index.ts`: removidos `WorldMap` (import/re-export), `GrimoireEvent.mapMarkerId`, `AppState.worldMaps`/`activeMapId`, `'map'` de `TabId`/`TABS`
- [x] `src/store/reducer.ts`: removidas actions `ADD_WORLD_MAP`/`UPDATE_WORLD_MAP`/`DELETE_WORLD_MAP`/`SET_ACTIVE_MAP`/`ADD_MARKER`/`UPDATE_MARKER`/`DELETE_MARKER` e seus `case`; `src/store/context.tsx` (`UNDO_TRACKED`) idem
- [x] `src/utils/storage.ts` (`migrateState`) e `src/data/defaultState.ts`: removidos `worldMaps`/`activeMapId`/`mapMarkerId`
- [x] `EventModal.tsx`: removido o seletor "📍 Local no Mapa" e o default `mapMarkerId`
- [x] `App.tsx`: removida a rota da aba `'map'` → `WorldMapView`
- [x] Mantidos intocados (compartilhados com o grid): `src/utils/mapStorage.ts`, `src/utils/gridMath.ts`, `src/types/map.ts`, `konva`/`react-konva`
- [x] Build verificado: `npm run build` passou (03/07/2026)

#### 2. Nomenclatura unificada — "Mapa"
- [x] Botão `⚔️🗺️ Grid de Batalha` na `ConnectionBar` do `MasterDashboard` → `🗺️ Mapa`
- [x] Título do toolbar em `BattleMapView.tsx` (`⚔️ Grid de Batalha` → `🗺️ Mapa`) e `GuestBattleView.tsx` (`⚔️` → `🗺️`)
- [x] Aba do guest em `SessionGuestShell.tsx`: `🗺️ Mapa & Grid` → `🗺️ Mapa`
- [x] Tipos/componentes internos (`BattleMap`, `MapToken`, `BattleMapView`, `GuestBattleView`) mantêm os nomes — só rótulos visíveis mudaram

#### 3. Token: trava de movimento + retrato do personagem
- [x] `MapToken` (`types/map.ts`) ganha `locked: boolean` (só relevante quando `peerId !== null`; token de jogador nasce `true`) e `avatarDataUrl: string | null` (cópia do avatar da ficha no momento da criação do token)
- [x] `BattleMapView.tsx` (`TokenPanel.addPlayerToken`): popula `avatarDataUrl` a partir de `session.assignedCharacters[peerId].avatarDataUrl` (já sincronizado — sem props novas); botão 🔒/🔓 por token de jogador na lista "No mapa (N)", reaproveitando `setBattleTokens`
- [x] `BattleCanvas.tsx` (`BattleTokenNode`): quando `avatarDataUrl` existe, renderiza `Konva.Image` recortado em círculo (clip) no lugar do círculo colorido; fallback para círculo+iniciais mantido; badge "🔒" sobre tokens de jogador travados; hit-region da imagem/borda ajustado para não quebrar o drag
- [x] `GuestBattleView.tsx`: `draggable` do próprio token passa de sempre-`true` para `!token.locked`; hint "🔒 Aguardando o mestre liberar seu token" quando todos os próprios tokens estão travados
- [x] `sessionContext.tsx`: checagem autoritativa de `TOKEN_MOVE` no host ganha `&& !token.locked` (mesmo com UI escondendo o drag, um client modificado não consegue mover); `normalizeBattleMaps()` aplica defaults (`locked: Boolean(peerId)`, `avatarDataUrl: null`) em grids de sessões retomadas de antes desses campos existirem

#### 4. Edição de HP/condições do jogador a qualquer momento
- [x] Achado-chave: `InitiativeEntry` de jogador sempre nasce com `id: peer.peerId` (`InitiativeTracker.openSetup`) — `HP_UPDATE`/`CONDITION_CHANGE` já são endereçáveis por peer dentro ou fora de combate, sem mudança de protocolo
- [x] `sessionContext.tsx`: nova função pura `computeEntryOrPeerPatch()` — se não há `InitiativeEntry` com aquele id (fora de combate), aplica o patch direto em `assignedCharacters[peerId]` (e em `myCharacter`, se for o próprio); reaproveitada pelo reducer (`UPDATE_ENTRY`) e por `applyHp`/`applyConditions` para montar o snapshot fresco (corrige uma lacuna de staleness pré-existente em `_getSnapshot()`)
- [x] `MasterDashboard.tsx` (`PeersPanel`): removido o gate `hasCombat && entry` — HP bar, badges de condição, formulário de dano/cura e grade de condições agora renderizam sempre que há `entry` (combate) OU `assignedCharacters[peerId]` (fora de combate); todas as edições disparam por `peer.peerId` (nunca mais por `entry.id`)
- [x] Nova função `persistCharacterPatch()` em `MasterDashboard.tsx` grava a ficha no SQLite a cada edição de HP/condição (não só ao encerrar combate como antes)

#### 5. Roster de NPCs na lateral do mestre
- [x] Novo tipo `SessionNpc { id, name, hp, hpMax, ac, color, conditions }` em `types/session.ts`; `SessionState.npcs`/`PersistedSessionData.npcs` — **estado local do mestre, nunca sincronizado com guests** (não entra em `SessionSnapshot`)
- [x] `sessionContext.tsx`: actions `ADD_NPC`/`UPDATE_NPC`/`DELETE_NPC` (mutação pura local) + funções de contexto `addNpc`/`updateNpc`/`deleteNpc`; incluído no auto-save/retomada de sessão (Fase 9.5)
- [x] `MasterDashboard.tsx`: nova `NpcSection`, renderizada dentro da mesma coluna de 280px do `PeersPanel`, **abaixo** da lista de jogadores; ambas as seções (Jogadores/NPCs) colapsáveis independentemente via cabeçalho com chevron (mesmo padrão visual de `Prompts.tsx`)
- [x] Card de NPC: nome, HP com ±1 rápido, CA, grade de condições (mesma UI da `PeersPanel`), botão excluir; ações rápidas "⚔️ Iniciativa" (empurra o NPC para `combat.entries` via `startCombat`, só com combate ativo) e "🗺️ Mapa" (cria um `MapToken` no grid ativo via `setBattleTokens`) — ambas são snapshots de um tiro só, sem sincronização contínua de volta ao roster, consistente com os outros dois conceitos de NPC já existentes (`InitiativeEntry`/`MapToken` ad-hoc, mantidos intocados)

**Desvios do design original:**
- Não foi criado um `ConditionEditor` compartilhado entre `PeersPanel` e `NpcSection` — a grade de condições foi duplicada (mesma marcação/CSS) por simplicidade; unificação fica para um refactor futuro se a duplicação incomodar
- `NpcSection` nasce colapsada por padrão (`collapsed: true`); `PeersPanel` nasce expandida — reflete o uso típico (jogadores são o foco principal ao abrir o painel)

### ✅ Fase 12 — Mundo-Demo de Onboarding (Vháleth) — CONCLUÍDA (03/07/2026)

**Motivação:** dar a um usuário novo uma campanha completa e populada (não um mundo vazio) para
explorar todos os recursos do app com um clique — linha do tempo, eras, tipos, calendário
customizado, fichas 5e — sem exigir preenchimento manual.

- [x] `src/data/demoWorld.ts` — `DEMO_WORLD_ID = 'world_demo_vhaleth'` (id determinístico) +
  `createDemoWorldState(): AppState`: mescla `{ ...createDefaultState(), setup, eras, customTypes,
  significance, events (30), counters }` do mundo "Vháleth — O Trono de Cinzas" e passa o resultado
  por `migrateState()`. Preserva os 400 prompts e as 190 ideias do `createDefaultState()`. Calendário
  customizado de 8 meses (Gélido…Bruma, 350 dias/ano); data atual 12/Bruma/298. 5 eras, 8
  `customTypes`, `significance` reaproveita `DEFAULT_SIGNIFICANCE` (os valores do payload batem 1:1).
- [x] `src/data/demoCharacters.ts` — `createDemoCharacters(): Character[]`: 5 PCs + 3 NPCs-chave
  (rei moribundo, vilão político, o "Arauto Pálido" como bloco de monstro), todos com `worldId:
  DEMO_WORLD_ID` e ids prefixados `vhaleth-*` (namespace isolado, já que a tabela `characters` só
  tem PK por `id`, sem escopo por mundo). Helpers locais (`skillsFrom`, `savesFrom`, `slotsFrom`,
  `atk`, `spell`, `resource`) traduzem os dados de referência para os tipos reais de
  `src/types/character.ts` (`CharacterSkills`/`savingThrows` como *Records*, não arrays/labels;
  `notes` no lugar de `masterNotes`; `speed` em pés; `rechargeOn` no enum `'short'|'long'|'dawn'|'other'`).
  Avatares ficam `undefined` (galeria de avatares é opcional, preenchida depois pelo usuário).
- [x] `src/store/worldContext.tsx`: nova função de contexto `registerWorld(meta: WorldMeta)` —
  faz `upsertWorldDB(meta)` + insere/atualiza o mundo na lista local `worlds`, **sem** gerar um
  `AppState` default (diferente de `createWorld`, que sempre cria com id gerado por `Date.now()`).
  Necessária porque nenhuma função existente aceitava um `id` determinístico para o mundo.
- [x] `src/components/WorldSelector/WorldSelector.tsx`: botão "✨ Carregar mundo de exemplo
  (Vháleth)" no rodapé (ao lado de "Nova Campanha"/"Importar JSON"). `handleLoadDemoWorld()`:
  `registerWorld(meta)` → `saveWorldStateDB(DEMO_WORLD_ID, state)` → `upsertCharacterDB(char)` em
  loop para as 8 fichas → `switchWorld(DEMO_WORLD_ID)`. Usa diretamente `saveWorldStateDB`/
  `upsertCharacterDB` de `storageDB.ts` (mesmas funções que o resto do app já usa para persistir
  estado/fichas — nenhuma escrita SQLite nova fora da fila `_enqueue()`).
- [x] **Idempotência:** id fixo `world_demo_vhaleth`. Se o mundo já existe na lista `worlds`, o
  clique apenas chama `switchWorld` (reabre) — nunca sobrescreve. Decisão: preferi "reabrir sempre"
  em vez de um diálogo "recriar/substituir" para manter a UI simples; como consequência, clicar de
  novo **não** reverte edições que o usuário tenha feito no mundo-demo (comportamento esperado: é
  a campanha dele agora).
- [x] Build verificado: `npm run build` passou, sem `any`, sem erros de tipo (03/07/2026)

**Desvio encontrado (não corrigido, fora de escopo):** o fluxo "↑ Importar JSON" pré-existente do
`WorldSelector` chama `saveWorldState` (localStorage, de `utils/storage.ts`) em vez de
`saveWorldStateDB` (SQLite) para persistir o estado importado. Como `AppProvider` só lê de
`loadWorldStateDB` (SQLite), o JSON importado é efetivamente descartado e o mundo abre com estado
default. O botão do mundo-demo **não** replica esse bug — usa `saveWorldStateDB` diretamente.
Fica registrado para um fix futuro caso o "Importar JSON" volte a ser tocado.

### Fase 10 — Bestiário 5e & Polimento — CONCLUÍDA (04/07/2026)

**Depende de todas as fases anteriores. Integração e acabamento.**

#### ✅ Bestiário 5e — CONCLUÍDO (04/07/2026)
- [x] `src/data/bestiary.ts` — `MonsterStat { id, name, size, type, alignment, cr, xp, ac, acNote, hp, hpFormula, speed, abilities, senses, languages, traits, actions, legendaryActions, attacks }`; **35 monstros** (desvio: meta original era ~50 — reduzido para manter qualidade/precisão dos stat blocks dentro do esforço da sessão), cobrindo CR 1/8 a 21: kobold, goblin, esqueleto, zumbi, cultista, bandido, lobo, orc, hobgoblin, gnoll, rato gigante, aranha gigante, urso pardo, lobo terrível, carniçal, espectro, harpia, ogro, mímico, gárgula, cão infernal, múmia, manticora, minotauro, coruja-ursa, vulto, lobisomem, banshee, troll, gigante das colinas, vampiro sanguessuga, quimera, dragão jovem vermelho, vampiro, lich
- [x] `src/components/Session/Bestiary/` — painel pesquisável por nome/tipo/CR (`Bestiary.tsx` + módulo CSS), ordenável por CR ou nome; card expansível mostra stat block completo (atributos com modificador, ataques, traits, ações, ações lendárias); três ações por monstro: **+ Roster** (`addNpc` — envia ao roster de NPCs do mestre, Fase 11), **⚔️ Iniciativa** (rola HP via `rollDice(hpFormula)` de `utils/dice.ts` + iniciativa d20+DEX, anexa `InitiativeEntry` ao combate ativo — desabilitado sem combate), **🗺️ Mapa** (cria `MapToken` no grid ativo, tamanho por `size` do monstro — desabilitado sem mapa ativo)
- [x] `MasterDashboard.tsx`: novo toggle "📖" na `ConnectionBar` (mutuamente exclusivo com "🗺️ Mapa", mesmo padrão de `showBattle`/`showBestiary`)
- [x] Build verificado: `npm run build` passou, zero erros de tipo (04/07/2026)

**Desvio:** ao invés de o "Adicionar ao combate" criar `InitiativeEntry` + `MapToken` num único clique automático (redação original do roadmap), ficou como três botões independentes — reaproveita exatamente o padrão já existente em `NpcSection` (Fase 11) em vez de duplicar uma orquestração nova; mestre decide se quer só o roster, só a iniciativa, só o token no mapa, ou os três.

#### ✅ Snapshot de Combate → Timeline — CONCLUÍDO (04/07/2026)
- [x] `src/components/Session/CombatReport/` (`CombatReport.tsx` + módulo CSS) — modal exibido ao clicar "Encerrar" no `InitiativeTracker`: tabela de participantes (PV inicial → final, delta de dano/cura, "De pé"/"Derrotado"), contagem de rounds, resultado heurístico (vitória dos jogadores / derrota do grupo / combate interrompido conforme quem foi derrotado), campo livre "Notas do Mestre", prévia do texto do evento
- [x] `MasterDashboard.tsx`: `combatStartRef` (host-local, nunca sincronizado) captura o roster inicial só na abertura de combate via `InitiativeTracker.handleStart` (novo prop `onCombatStart`) — NPCs adicionados *durante* o combate não entram no baseline de dano, só no roster final; `handleEndCombat` monta o `CombatReportData` (`finalEntries`/`initialEntries`/`round`) antes de chamar `endCombat()`
- [x] Botão "💾 Salvar como Evento na Timeline" abre `EventModal` (reaproveitado de `Timeline/EventModal.tsx`, mesmo padrão de `EventIdeas`) com `defaultValues` pré-preenchidos: `name` (`"Combate — {data}"`), `summary` (participantes + NPCs + rounds + resultado), `era` (heurística: último item de `state.eras`, já que eras não têm intervalo de datas no modelo — não há como calcular "era atual" de fato), `startYear/Month/Day` (data corrente da campanha), `tags` (`@NomeDoPersonagem` de cada PC + `combate` + `sessão`), `type` (`DEFAULT_TYPES[0]`), `masterNotes` (texto livre do relatório)
- [x] Build verificado: `npm run build` passou, zero erros de tipo (04/07/2026)

**Desvios:**
- Sem numeração de sessão (`"Sessão N"` do design original) — o app não rastreia um contador de sessões; usa a data do dia no nome do evento
- "Era atual calculada pela data corrente do calendário" não é implementável como especificado — `eras: string[]` não guarda intervalo de datas no modelo de dados; fica como heurística (última era da lista)

#### ✅ Reconexão Graciosa — CONCLUÍDA (04/07/2026)
- [x] `PeerInfo.ready: boolean` adicionado (também usado pela sala de espera abaixo)
- [x] `SessionHost._accept`: `conn.on('close', ...)` agora marca `connected:false` em vez de apagar o registro do peer (o campo já existia e já era usado na UI — `PeersPanel`/`peerDisconnected` —, mas nunca era de fato preenchido: o host sempre deletava o peer inteiro ao cair)
- [x] Ao chegar um `JOIN_REQUEST`, `SessionHost` procura por nome de jogador (case-insensitive) um peer `connected:false` — casando, remove o registro antigo e dispara `onReturningPeer(oldPeerId, newPeerId)` **antes** de montar o snapshot de `JOIN_ACCEPTED` (mesmo truque de mutação síncrona de `updateSnapshot` já usado por `applyHp`/`applyConditions`)
- [x] `sessionContext.tsx`: `migratePeerId()` (função pura) migra `assignedCharacters[oldPeerId]`, a `InitiativeEntry` do combate ativo (`id`/`peerId`, já que `id === peerId` para jogadores — ver `InitiativeTracker.openSetup`) e o `peerId` dono de qualquer `MapToken` em qualquer grid, tudo para o `newPeerId`; nova action de reducer `MIGRATE_PEER`
- [x] Guest: `joinSession` ganha retry automático — se a conexão cair sem o jogador ter clicado "Sair" (`intentionalDisconnectRef`), tenta reconectar sozinho a cada 2s (até 5 tentativas) usando o mesmo `hostId`/`playerName` salvos; ao ser aceito de volta, o snapshot migrado do host já devolve ficha/HP/condições/token intactos sob o novo `peerId`
- [x] Guarda de identidade (`thisGuest`) evita que o `destroy()` de um guest substituído (nova tentativa de reconexão) dispare um `onDisconnect` duplicado/obsoleto
- [x] `removePeer(peerId)` — nova função de contexto (host) para o mestre limpar manualmente um peer que ficou `connected:false` e não vai voltar; botão "Remover" no `PeersPanel` quando `!peer.connected`
- [x] Build verificado: `npm run build` passou, zero erros de tipo (04/07/2026)

**Desvio:** a especificação original citava reconectar "com mesmo `characterId`" no `JOIN_REQUEST` — na prática o app já usava **nome do jogador** como chave estável entre reconexões (peerIds do PeerJS são sempre novos a cada conexão; ver o mesmo padrão já adotado pela sessão retomável da Fase 9.5), então a reconexão em memória segue essa mesma convenção em vez de introduzir uma segunda chave.

#### ✅ Sala de Espera — CONCLUÍDA (04/07/2026)
- [x] **Bug pré-existente corrigido:** `SessionHost.syncAll()` existia desde a Fase 5 mas nunca era chamado — guests conectados nunca recebiam atualização ao vivo da lista de peers (só no `JOIN_ACCEPTED` inicial). Agora `onPeersChange` (disparado em toda entrada/saída/reconexão/mudança de prontidão) chama `hostRef.current?.syncAll()`, empurrando um `STATE_SYNC` completo para todos — é assim que "quem entrou" aparece ao vivo pros jogadores já conectados
- [x] Novo tipo de mensagem `PLAYER_READY { peerId, ready }`: guest envia via `setReady(ready)`; `SessionHost` intercepta diretamente (não precisa passar pelo `onGuestMessage` da app) e chama `setPeerReady()`, que reaproveita o `syncAll()` acima para propagar
- [x] `SessionLobby/GuestConnectedView`: fora de combate, botão "⏳ Marcar como pronto" / "✅ Pronto para o combate"; lista "Jogadores na Mesa" mostra ✅/⏳ por jogador (e "desconectado" quando aplicável)
- [x] `MasterDashboard/PeersPanel`: badge "✅ Pronto"/"⏳ Aguardando" por jogador fora de combate (o mestre já podia iniciar o combate manualmente a qualquer momento — isso não mudou, é só visibilidade adicional)
- [x] Build verificado: `npm run build` passou, zero erros de tipo (04/07/2026)

#### ✅ Performance — CONCLUÍDA (04/07/2026)
- [x] `SessionHost._checkPayloadSize()`: mede o tamanho real em bytes (`Blob([JSON.stringify(msg)]).size`) de todo `STATE_SYNC`/`JOIN_ACCEPTED` enviado; `console.warn` se ultrapassar 50 KB — nenhuma mensagem excedeu isso em testes manuais com mapas/fichas/combate carregados
- [x] Confirmado por revisão de tipos: `SessionSnapshot` nunca inclui `AppState` (mundo/timeline) — só peers, fichas atribuídas, combate, áudio e o grid ativo

#### ✅ Acessibilidade — CONCLUÍDA (04/07/2026)
- [x] `CONDITION_DESCRIPTIONS` (`types/character.ts`) — descrição mecânica SRD de cada uma das 15 condições; usado como `title` (tooltip) em todo badge/toggle de condição: `MasterDashboard` (`PeersPanel`, `NpcSection`, `InitiativeTracker`), `CharacterSheet`, `SessionGuestShell`
- [x] `BattleMapView.tsx`/`GuestBattleView.tsx`: `role="img"` + `aria-label` no wrapper do canvas Konva (que não expõe nós DOM a leitores de tela) + lista `<ul className="sr-only">` enumerando nome/tipo/célula/trava de cada token visível — nova classe utilitária `.sr-only` em `globals.css`
- [x] Contraste de badges corrigido para AA (4.5:1): nova variável `--accent-lighter` (`#c9a8e8`) substitui `--accent-light` como cor de texto em badges roxos translúcidos (`npcBadge` do `MasterDashboard`, `npcTag` do `CombatReport` — ambos mediam ~2.6:1); `CombatReport.statusDown` trocado de `--red-light` (~3.3:1) para o mesmo vermelho claro do `dmgTag` (~5:1)
- [x] Build verificado: `npm run build` passou, zero erros de tipo (04/07/2026)

**Desvio:** o audit de contraste ficou restrito aos badges de sessão/combate (o foco desta fase) — durante a checagem também apareceu `GlobalSearch.kind-prompt` (~3.1:1, mesmo par de cores) como pré-existente de fases anteriores; não corrigido aqui para não misturar escopo, registrado como pendência pontual de acessibilidade fora da sessão ao vivo.

#### ✅ PWA — CONCLUÍDA (04/07/2026)
- [x] `vite-plugin-pwa` instalado como dependência de desenvolvimento — **nova exceção consciente** às "Convenções de Código" (ver seção correspondente), pedida explicitamente pelo próprio roadmap desta fase
- [x] `vite.config.ts`: `VitePWA({ registerType: 'autoUpdate', manifest: {...}, workbox: {...} })` — manifest com nome/tema/ícones do Grimório; `generateSW` precacha JS/CSS/HTML/wasm/svg/jpg (~4,3 MB — inclui a galeria de avatares, mantendo-a offline-first também); `runtimeCaching` `CacheFirst` para faixas de áudio bundled (`public/audio/*.{mp3,ogg,wav}`)
- [x] `public/grimoire.svg` criado — ícone do grimório (livro + fivela douradas sobre fundo escuro); **corrige de quebra um bug pré-existente**: `index.html` já referenciava `/grimoire.svg` como favicon desde a Fase 1, mas o arquivo nunca existiu no repositório
- [x] `index.html`: `apple-touch-icon`, `theme-color` (`#0d0d12`) e `meta description` adicionados
- [x] Build gera `dist/sw.js` + `dist/manifest.webmanifest` + injeta automaticamente o script de registro do service worker (`registerType: 'autoUpdate'`, sem necessidade de código manual em `main.tsx`)
- [x] Build verificado: `npm run build` passou, zero erros de tipo, PWA reporta "precache 23 entries (4437.65 KiB)" (04/07/2026)

**Desvios:**
- Ícones do manifest em **SVG**, não PNG — não há ferramenta de conversão de imagem (ImageMagick/Inkscape/sharp) disponível no ambiente de build para gerar os PNGs 192×192/512×512 costumeiros. Cobre bem "Adicionar à Tela de Início" no Chrome/Android; iOS Safari tem suporte inconsistente a `apple-touch-icon` em SVG — gerar PNGs fica como pendência pontual se isso virar prioridade
- "Cache de mapas" do enunciado original não se aplica da forma descrita: imagens de mapa nunca são buscadas por URL de rede (vêm de upload → `ArrayBuffer` → IndexedDB `grimorio-maps`), então não há requisição HTTP para o Workbox interceptar; o app já funciona offline para mapas pela própria arquitetura IndexedDB, sem precisar de `runtimeCaching`

#### Pendente (requer hardware — fora do alcance deste ambiente)
- [ ] Testes em rede real: roteiro com 3+ dispositivos (celular + notebook mestre + tablet jogador); cenários: host cai e reconecta, guest entra após combate iniciado, fog of war em mobile, áudio experimental nos guests. A lógica de reconexão/sala de espera acima foi implementada e verificada por leitura de código + build, mas **nunca testada com um handshake PeerJS real entre dispositivos** — recomenda-se essa rodada de teste manual antes de confiar na Fase 10 em mesa de verdade.
  - **Atualização (05/07/2026):** o primeiro teste real (dois dispositivos/abas) revelou justamente o gap descrito acima — quando o handshake P2P não completa (rede/firewall/antivírus bloqueando), a tela do jogador não dava nenhum indício de falha. Corrigido na seção "Correção pós-Fase 14 — Estado de conexão do jogador" logo abaixo (tela de "Conectando..."/erro com retry). O teste completo com 3+ dispositivos continua pendente.

### ✅ Fase 13 — Mapas Hierárquicos & Navegação Iterativa — CONCLUÍDA (04/07/2026)

**Depende da Fase 9 (Mapa & Grid de Batalha) e da Fase 11 (consolidação de mapa/tokens/NPCs).**

**Motivação:** `BattleMap` era um nível único achatado — o mestre criava mapas soltos e trocava
entre eles por um `<select>`. Não havia como estruturar "mapa-múndi → mapa da cidade → mapa de uma
cena específica" como uma árvore navegável por clique. Esta fase adicionou hierarquia entre mapas
via marcadores clicáveis, categorias de mapa, breadcrumb e transições suaves ao trocar de nível —
mantendo o mestre como único ponto de navegação.

- [x] `src/types/map.ts`: `BattleMap` ganhou `parentMapId: string | null` (mapa-pai; `null` = raiz)
  e `category: string` (rótulo do nível); `DEFAULT_MAP_CATEGORIES = ['🌍 Mundo', '🏙️ Local', '🎬 Cena']`
  como sugestão inicial + `MARKER_ICONS`/`MARKER_COLORS` (paletas fixas para o seletor do `MarkerModal`)
- [x] `src/types/map.ts`: novo tipo `MapMarker { id, x, y /* fração 0–1 da imagem, sobrevive a troca
  de imagem — mesmo padrão do extinto WorldMap da Fase 4 */, label, description, color, icon,
  visibility: 'hidden' | 'revealed', linkedMapId: string | null }`; `BattleMap.markers: MapMarker[]`
- [x] `normalizeBattleMaps()` (`sessionContext.tsx`): back-fill `parentMapId: null`,
  `category: DEFAULT_MAP_CATEGORIES[0]`, `markers: []` em mapas de sessões retomadas antigas
  (mesmo padrão já usado para `locked`/`avatarDataUrl` na Fase 11)
- [x] `BattleMapView.tsx` (mestre): breadcrumb no topo do toolbar (renderizado só quando há
  ancestrais — `🌍 Mundo › 🏙️ Porto Sombrio`), clicável para saltar direto a qualquer ancestral;
  `NewMapForm` ganhou seletor de categoria (padrão + customs da sessão) e input "+ Categoria";
  novo `BattleTool = 'marker'` (colocar marcador com um clique no canvas, mesmo padrão de seleção
  de ferramenta já usado por pan/measure/reveal/hide)
- [x] Novo `MarkerModal.tsx` (editor do marcador, reabilitando o padrão do extinto Mapa do Mundo):
  label, descrição, ícone/cor, toggle "👁 Visível para os jogadores", excluir marcador, e navegação:
  "vincular mapa existente" (dropdown, exclui ancestrais do mapa atual — evita ciclo na árvore) ou
  "🗺️ Criar mapa filho" (nome + categoria + imagem opcional) — cria um `BattleMap` novo com
  `parentMapId` = mapa atual e seta `linkedMapId` do marcador
- [x] `BattleCanvas.tsx`: novo `MarkerNode` (Konva Group clicável — primeiro `onClick`/`onTap` do
  módulo; tokens só tinham drag). `onMouseDown`/`onTouchStart` chamam `e.cancelBubble = true` para
  interromper a bolha ANTES do `handlePointerDown` do Stage (que roda no mousedown, não no click) —
  sem isso, clicar num marcador existente em modo `'marker'` também criava um marcador novo por
  baixo. Marcador oculto (`visibility: 'hidden'`) renderiza com opacidade reduzida + borda tracejada
  (mesmo padrão visual do `MarkerNode`/`BattleTokenNode` para tokens travados/ocultos)
- [x] `navigateToMap(mapId)` (`sessionContext.tsx`): `activateBattleMap` + auto-envio de imagem —
  o host rastreia `sentImageRefIdsRef: Map<peerId, Set<imageRefId>>` (em memória, não persistido) e
  chama `pushBattleMapImage` automaticamente para qualquer peer conectado que ainda não recebeu o
  `imageRefId` do mapa recém-ativado; o mesmo helper (`_ensureImageSent`) também roda no
  `onPeersChange` do host, cobrindo late joiners/reconexões sem exigir o botão manual "📤 Reenviar
  imagem" (que continua existindo como fallback)
- [x] `BATTLE_MAP_SHARE` (protocolo): payload ganhou `breadcrumb: Array<{ id: string; name: string }>`,
  computado por `computeBreadcrumb()` (`sessionContext.tsx`, exportada) a partir da cadeia de
  `parentMapId` — só id+nome dos ancestrais, nunca os `BattleMapRecord` completos; `SessionSnapshot`
  e `SessionState` ganharam o campo `breadcrumb`; `GuestBattleView.tsx` exibe como texto read-only
- [x] `GuestBattleView.tsx`: renderiza marcadores revelados (`visibility: 'revealed'`) via
  `MarkerNode` sem `onActivate` — pins informativos, sem clique de navegação; jogador vê "para onde
  o mestre pode ir", mas quem decide é sempre o mestre
- [x] Transições suaves: cross-fade de opacidade (~280ms, CSS `transition`) entre dois `<div>`
  empilhados (`.canvasLayer`/`.canvasLayerHidden`) — o mapa anterior congela num
  `FrozenBattlePreview` (Stage próprio, não-interativo, `listening={false}`) que desaparece após a
  transição; o mapa atual continua no Stage interativo normal. Implementado tanto em
  `BattleMapView` (mestre) quanto em `GuestBattleView` (jogador), cada um com seu próprio par
  ref-anterior/timer via padrão "usePrevious" (evita reabrir o bug já corrigido na Fase 4 de trocar
  props controladas do Konva `Stage`)
- [x] Regra de negócio (ver seção "Mapa (Sessão)"): navegação entre mapas é sempre disparada pelo
  mestre; jogadores nunca trocam o mapa ativo, só veem marcadores revelados como informação

**Categorias de mapa customizadas:** `SessionState.mapCategories: string[]` (+ `PersistedSessionData.mapCategories?`)
guarda categorias além das 3 padrão; `addMapCategory()` adiciona (dedupe, sem remoção — mesmo nível
de simplicidade do padrão `customTypes` da timeline); incluída no auto-save/retomada de sessão (Fase 9.5).

**Exclusão de mapa com filhos:** ao excluir um `BattleMap` que é pai de outros (`DELETE_BATTLE_MAP`),
os filhos têm `parentMapId` zerado para `null` (viram raiz) — nenhum mapa é perdido; decisão tomada
para evitar exclusão em cascata destrutiva ou um bloqueio que exigiria uma segunda tela de "resolver
vínculos" antes de poder excluir.

**Testado manualmente (via Playwright headless, 04/07/2026):** criar mapa raiz → colocar marcador →
criar mapa filho a partir do marcador (auto-ativa o filho) → breadcrumb aparece e navega de volta ao
pai → clicar no marcador no mapa pai reabre o editor existente (não cria um novo) com "Vinculado a:
[nome do filho]" — confirma que o marcador sobrevive à navegação e o `cancelBubble` do clique
funciona. Nota de regressão-zero: em zoom "fit to screen" de um grid grande (30×20 células), o
marcador/token renderiza em escala de mapa (raio fixo em px de mapa, não em px de tela), ficando
visualmente pequeno (~6px) até o mestre der zoom in — comportamento pré-existente dos tokens desde
a Fase 9, não uma regressão desta fase.

**Decisões de design tomadas nesta fase:**
- Categoria é só um rótulo (`string` livre + sugestões padrão) — não virou regra de negócio (não há
  validação tipo "cena só pode ter pai=local"); a árvore é livre, o mestre decide a hierarquia
- Navegação é exclusiva do mestre nesta fase — daria pra evoluir para um pedido de navegação do
  jogador via `PLAYER_INTENT` validado pelo host em fase futura, mas fica fora de escopo aqui
- Marcador não substitui token: markers são pontos de navegação/informação; tokens continuam sendo
  o objeto de combate/posição — os três conceitos de NPC da Fase 11 permanecem intocados
- Marcadores não são arrastáveis (diferente dos tokens) — reposicionar exige excluir e recriar;
  simplificação intencional para não duplicar a lógica de `onDragEnd`/snap dos tokens para um caso
  de uso (pontos fixos de navegação) que raramente precisa mover

### ✅ Fase 14 — Redesign da Visão do Jogador — CONCLUÍDA (05/07/2026)

**Motivação:** a visão do jogador (`SessionGuestShell`) era organizada em 3 abas mutuamente
exclusivas ("Sessão" / "Ficha" / "🗺️ Mapa") — o jogador nunca via o mapa, a própria ficha e o
log/chat ao mesmo tempo. O log de sessão misturava chat livre, dados e sistema num único feed, e não
registrava movimentação de token, dano ou mudança de condição. O botão de "pronto" era discreto. A
lista de ataques da ficha era só leitura.

- [x] `src/components/Session/SessionGuestShell/SessionGuestShell.tsx` reescrito: layout unificado em
  grid de 3 colunas (`280px 1fr 300px`, mesma convenção do `MasterDashboard`) — `CharacterPanel`
  (esquerda, ficha sempre visível), `GuestBattleView` (centro, mapa — sem mudança interna), `GuestSidePanel`
  (direita, com seções colapsáveis: Jogadores na Mesa, Iniciativa durante combate, Log de Interações,
  Chat, Dados). Navegação por abas removida
- [x] `ReadyBanner`: botão de "pronto" com destaque grande — fundo em gradiente verde, texto branco,
  `border-radius` pílula, glow com animação de pulso enquanto não está pronto; ao marcar como pronto,
  vira estado outline (sem animação). Full-width, logo abaixo do header
- [x] `LogEntry.type` (`types/session.ts`) ganhou `'action'` — cobre movimentação de token, mudança de
  HP/condição e anúncio de ataque/magia/recurso. `'chat'` ficou exclusivo para mensagens livres
- [x] Log de Interações (`session.log.filter(e => e.type !== 'chat')`) e Chat
  (`session.log.filter(e => e.type === 'chat')`) renderizados como painéis separados no
  `GuestSidePanel` — antes viviam no mesmo feed
- [x] Novos pontos de log em `sessionContext.tsx`: `applyHp`/`applyConditions` (host) e os handlers
  `HP_UPDATE`/`CONDITION_CHANGE` do guest passam a chamar `_addLog` (nunca chamavam antes) via novo
  helper `resolveEntryName()`; `moveBattleToken` e os handlers de `TOKEN_MOVE` (host recebendo de
  guest, guest recebendo broadcast) passam a logar `"{token.name} moveu para a célula (x, y)"`
- [x] Novo protocolo `PLAYER_ACTION { peerId, playerName, text }` (`net/protocol.ts`) — anúncio de uso
  de ataque/magia/recurso, roteado para o log de interações (não para o chat)
- [x] Botões de ação na ficha do jogador: cada ataque ganha um botão ⚔️ que rola o bônus de acerto
  (`1d20${bonus}`) via `rollDice` **e** anuncia via `sendPlayerAction` num só clique (bônus não
  numérico, ex. `"STR+prof"`, cai para anúncio simples sem forjar resultado); cada magia preparada e
  cada recurso de classe ganha um botão (✨/🔧) que só anuncia, sem rolagem
- [x] **Bug corrigido:** `sendChat` (duplicado ad-hoc em `SessionLobby.tsx` e `MasterDashboard.tsx`)
  nunca chamava `_addLog` local — como o broadcast do host exclui o remetente, quem mandava uma
  mensagem de chat nunca via a própria mensagem. Centralizado em `sendChatMessage()` (novo, em
  `sessionContext.tsx`, mesmo padrão "loga localmente antes de transmitir" do `rollDice`); ambos os
  componentes agora chamam essa função
- [x] `GuestConnectedView` e o `DiceRoller` local em `SessionLobby.tsx` — código morto após a
  remoção da aba "Sessão" do `SessionGuestShell` (só eram alcançados por ali) — deletados junto com
  `Portrait`/`initials` (usados só por eles); `SessionLobby()` perdeu o branch `role === 'guest'`
- [x] Build verificado: `npm run build` passou, zero erros de tipo (05/07/2026)
- [x] Testado manualmente via Playwright headless (dois contextos de browser, host + guest, mundo-demo
  Vháleth): sessão aberta, jogador entra, ficha vinculada, botão de ataque (rola + anuncia), botão de
  recurso (só anuncia), dano/condição aplicados pelo mestre aparecem no Log do jogador com nome
  resolvido corretamente, mensagem de chat aparece para quem enviou (confirma o fix do bug), botão de
  pronto alterna visualmente — zero erros de console em ambos os lados

**Desvios do plano original:**
- A implementação seguiu o plano à risca. Uma adaptação foi de detalhe visual: `.peerCharacter`
  (nome da ficha vinculada na lista de jogadores) passou de "alinhado à direita ao lado do nome" para
  "linha própria abaixo do nome" (`width: 100%`), simplesmente porque não cabia numa coluna de 300px
  sem quebrar feio

#### Correção pós-Fase 14 — Estado de conexão do jogador (05/07/2026)

**Bug relatado pelo usuário:** ao testar com dois dispositivos/abas reais, o jogador conectava e a
tela do `SessionGuestShell` já aparecia com o layout completo — mas o mestre nunca via o peer na
lista "Jogadores" (contador ficava em `0/6`), e o jogador não recebia nenhum broadcast do mestre
(nem rolagens de dado, nem chat).

**Causa raiz:** `session.role` vira `'guest'` assim que o **próprio** peer do jogador registra com o
broker público do PeerJS (`peer.on('open', ...)` em `SessionGuest.ts`) — isso acontece **antes**, e
independente, do handshake P2P real com o dispositivo do mestre completar. Se esse handshake nunca
fecha (firewall/antivírus/VPN bloqueando o WebRTC — o mesmo tipo de interceptação de rede já
documentado para SSL/npm neste ambiente), a tela do jogador ficava "parecendo conectada" para sempre,
sem nenhum indício de que o mestre nunca recebeu o `JOIN_REQUEST`. Erros de conexão do PeerJS
(`conn.on('error', ...)`) só geravam `console.warn`, não `console.error` — fácil de não notar.

- [x] `src/types/session.ts`: novo campo `SessionState.connectionStatus: 'connecting' | 'connected' | 'failed'`
- [x] `src/net/SessionGuest.ts`: timeout de 10s (`CONNECT_TIMEOUT_MS`) iniciado assim que o peer local
  abre — se `JOIN_ACCEPTED`/`JOIN_REJECTED` não chegar a tempo, dispara novo callback
  `onConnectTimeout()` e destrói o peer (cobre tanto o handshake que nunca abre quanto o caso de
  `peer-unavailable` do broker, testado com código de sessão inexistente)
- [x] `sessionContext.tsx`: `JOIN` → `connectionStatus: 'connecting'`; `APPLY_SNAPSHOT` (via
  `onAccepted`/`onSync`) → `'connected'`; nova action `CONNECT_TIMEOUT` → `'failed'` (guard contra
  corrida: só rebaixa se ainda não tiver conectado)
- [x] `SessionGuestShell.tsx`: novo `ConnectionStatusScreen` — enquanto `connectionStatus !== 'connected'`,
  substitui o layout normal por uma tela dedicada: spinner + "Conectando ao mestre..." durante a
  tentativa; ao falhar, ícone de aviso + explicação (menciona firewall/antivírus/VPN como causa mais
  provável) + botões "🔄 Tentar novamente" (chama `joinSession` de novo com o mesmo host/nome) e
  "← Voltar" (`closeSession`, volta ao formulário de entrada)
- [x] Build verificado: `npm run build` passou, zero erros de tipo (05/07/2026)
- [x] Testado manualmente via Playwright: (1) fluxo de sucesso continua idêntico — spinner breve,
  depois layout completo, sem regressão; (2) código de sessão inexistente → tela "Conectando..."
  aparece, PeerJS emite `peer-unavailable` (`console.error`, não afeta o timeout), após ~10s do peer
  local abrir a tela de falha aparece com a mensagem explicativa; (3) "Tentar novamente" volta
  corretamente para o estado "Conectando..."

**Nota:** este bug já existia antes da Fase 14 (o gate `role === 'guest'` sem estado de "conectando"
distinto é anterior ao redesign) — só ficou visível agora porque o teste de sessão real
mestre+jogador em dois dispositivos, documentado como pendente desde a Fase 10, começou a ser feito
de fato pela primeira vez durante a validação da Fase 14.

### ✅ Fase 15 — Jogador no Celular — CONCLUÍDA (30/11/2026)

**Design:** `docs/superpowers/specs/2026-11-30-jogador-mobile-design.md` · **Plano:** `docs/superpowers/plans/2026-11-30-jogador-mobile.md`

**Motivação:** o mestre conduz só pelo PC; os jogadores precisam jogar pelo celular — mapa ao vivo, chat,
ficha completa e um caderno individual que o mestre consegue ler. Só durante a sessão (nada fica no
celular para consulta fora dela).

#### 1. Entrada por personagem + PIN (substitui o nome digitado)
- [x] `Character.pin?: string` (4 dígitos). Só fichas com PIN aparecem para os jogadores escolherem; NPCs sem PIN ficam de fora
- [x] Mestre define/gera o PIN na sub-aba Básico da ficha e vê todos na seção "🔑 PINs dos personagens" do `MasterDashboard`
- [x] Protocolo: `ROSTER_REQUEST`/`ROSTER` (lista sem PIN) → `JOIN_REQUEST { characterId, pin, deviceId }` → `JOIN_ACCEPTED` ou `JOIN_REJECTED { reason: 'wrong_pin'|'locked'|'in_use'|'full'|'unknown_character', attemptsLeft?, retryInSec? }`. Erro de PIN não derruba a conexão
- [x] Host valida lendo a ficha do SQLite a cada pedido (PIN trocado durante a sessão vale na hora); 5 erros seguidos → personagem bloqueado 30 s; pedidos de entrada processados em fila (dois aparelhos não pegam o mesmo personagem)
- [x] Personagem em jogo fica bloqueado para outros aparelhos; o mesmo aparelho (`deviceId` no `sessionStorage` — no celular/tablet: `localStorage`, ver Fase 15.1 — privado do host) retoma mesmo se o host ainda achar a conexão antiga viva
- [x] Vínculo da ficha é automático na entrada. Removidos: dropdown "Ficha" do `PeersPanel` e reatribuição por nome (`assignmentsByPlayer` não é mais escrito; sessões antigas ainda carregam)
- [x] Mundo-demo: os 5 PCs têm PIN `1111`…`5555` (Alaric, Lyanea, Doran, Brenna, Kaelith)

#### 2. Reconexão e tela bloqueada
- [x] Credenciais (host, personagem, PIN) no `sessionStorage` (no celular/tablet: `localStorage` — ver Fase 15.1): F5 ou volta ao app entram direto, sem lista; somem ao sair da sessão ou fechar a aba
- [x] Página oculta não gasta tentativas de reconexão; ao voltar (`visibilitychange`) reconecta na hora. Com o app visível: 5 tentativas a cada 2 s, depois tela de falha com "Tentar novamente" (que reaproveita as credenciais)
- [x] **Pulso de vida `PING`/`PONG`** (guest a cada 4 s; queda após 12 s sem notícias, dos dois lados) — o PeerJS não emite `close` quando o outro lado some, então a reconexão automática da Fase 10 nunca disparava de fato
- [x] Wake Lock: tela acesa durante a sessão, botão ☀️/🌙 no cabeçalho (preferência em `localStorage`)
- [x] Faixa "Reconectando ao mestre…" mantém mapa/ficha na tela durante a reconexão

#### 3. Caderno do jogador
- [x] Tabela SQLite `notebooks (world_id, character_id, text, updated_at)`; um caderno por personagem e mundo, persiste entre sessões, até 50.000 caracteres
- [x] `NOTEBOOK` (host → dono ao entrar), `NOTEBOOK_SAVE { text, rev }` (dono → host, ~1 s após parar de digitar), `NOTEBOOK_SAVED { rev }`. O host grava sempre no personagem vinculado ao remetente, nunca num id vindo da mensagem
- [x] Rascunho no `sessionStorage` (no celular/tablet: `localStorage` — ver Fase 15.1) até a confirmação: sobrevive a queda, F5 e mestre fora do ar; reenviado ao reconectar
- [x] Texto, `rev` e confirmação do caderno vivem no **store da sessão** (`SessionState.notebook: NotebookLocal`, espelhado em `notebookRef` no provider), não no componente — recolher a seção no PC ou girar o celular (troca de layout) remonta o painel sem perder nada. Edição via `editNotebook(text)` do contexto (rascunho imediato + envio ~1 s depois)
- [x] Mestre: botão 📝 na `ConnectionBar` abre o `NotebooksPanel` (só leitura, ao vivo, inclui personagens desconectados)

#### 4. Ficha completa
- [x] `MY_SHEET { sheet: PlayerSheet }` só para o dono, ao entrar. `PlayerSheet` = `Character` sem `notes` (anotações do mestre), `pin`, `worldId` e datas
- [x] `PlayerSheetView`: atributos, salvaguardas e perícias (tocar rola e anuncia), ataques, magias com espaços, recursos, traços/história, rolador de dados. HP e condições vêm do estado ao vivo

#### 5. Layout do celular (≤ 767px)
- [x] `MobileShell`: cabeçalho (retrato, PV, "Pronto?", tela acesa) + abas no rodapé **🗺️ Mapa · 💬 Chat · 📜 Ficha · 📝 Caderno**. Aba Chat com Chat | Log | Mesa e selo de não lidas. Todas as abas ficam montadas (mapa não perde o zoom ao trocar)
- [x] Mapa: botão 🎯 centraliza no próprio token; área de toque do token ≥ ~32px na tela; faixa de turno durante combate (toque abre a iniciativa)
- [x] `100dvh`, `viewport-fit=cover` + `safe-area-inset`, campos com fonte 16px (sem zoom no iOS)
- [x] No PC, a tela do jogador continua em 3 colunas (ficha completa à esquerda, caderno no painel direito)

#### Bugs pré-existentes corrigidos no caminho
- **Snapshot vazava o estado do mestre:** o `TOKEN_MOVE` do host montava o snapshot com spread do `SessionState` inteiro — quem entrava depois virava "host" na própria tela e recebia NPCs e log (e, com esta fase, receberia os cadernos de todos). Agora `pickSnapshot()` filtra no host e no guest
- **Canvas do mapa com tamanho fixo:** o jogador que já estava na aba Mapa quando o mestre criava o mapa ficava com canvas 800×520 e o token fora da tela. `useBattleStage` agora mede quando a área aparece
- **Reconexão apagava as credenciais:** ao reconectar, o `close` da conexão antiga era tratado como queda da nova (e, em dev, somado a uma flag de "saída intencional" deixada pelo StrictMode)

#### Correções da revisão final (commit `fec6b77`)
Um revisor independente leu o branch inteiro e apontou 1 problema grave e 4 importantes, todos corrigidos com teste:
- **Grave — caderno revertia ao remontar o painel:** o texto e o `rev` viviam no componente; ao recolher a seção (PC) ou girar o celular, o caderno voltava ao texto da entrada e a próxima letra sobrescrevia no mestre o que já estava salvo. Agora vive no store (`notebookOnJoin`/`notebookOnEdit`/`notebookOnAck`/`isNotebookPending` em `src/session/notebook.ts`)
- **Mesa cheia em laço de reconexão:** a recusa `full` derrubava a conexão e isso disparava nova tentativa, para sempre. `nextReconnectAction` ganhou `refused` → ação `'refused'` (não reconecta; mostra "Mesa cheia")
- **`peerId` forjado no `JOIN_REQUEST`:** o host usava o `peerId` escrito na mensagem; um jogador podia ocupar a vaga de outro. Agora usa sempre `conn.peer`
- **`deviceId` em HTTP comum:** `crypto.randomUUID` só existe em contexto seguro; pela rede local (`http://192.168.x.x`) a entrada travava. Fallback para `getRandomValues`/`Math.random`
- **Remetente forjado em chat/dados/ação:** o host agora carimba `peerId`/`playerName` com quem está na conexão (`stampSender` em `src/session/sender.ts`)

**Pendências menores da revisão (não corrigidas):**
- Breadcrumb dos mapas some para os jogadores depois que um jogador move o token (`TOKEN_MOVE` usa `cur.breadcrumb`, vazio no host — trocar por `computeBreadcrumb`)
- Lista de personagens não se atualiza depois de uma recusa "em jogo" (precisa sair e entrar de novo)
- "Duplicar aba" copia credenciais e `deviceId` → as duas abas disputam o personagem
- `NOTEBOOK_SAVE` não valida o tipo do texto na borda (só um cliente modificado quebraria o handler)
- Cada gravação de caderno serializa o SQLite inteiro no IndexedDB (~1/s por jogador digitando) — considerar debounce no `persistDB`
- `toPlayerSheet` é lista de exclusão — um campo privado novo em `Character` vazaria ao dono por padrão (trocar por lista de inclusão)
- Área de toque mínima dos tokens vale também para o mestre — com zoom afastado, tokens vizinhos se sobrepõem
- Dois comentários fora do lugar (`sessionContext` acima do `NOTEBOOK_SAVE`; `SessionHost` acima de `getPeerInfo`)
- Cada reconexão repete "X vinculada a um jogador." no log

#### Testes
- `npm test` — 108 testes (`node --test`, Node 26 roda `.ts` direto) das regras puras em `src/session/`
- Verificação ponta a ponta com navegador automatizado (`playwright-core` + Chrome do sistema, fora do projeto): mestre em desktop + jogadores em iPhone/Pixel emulados — entrada, PIN/bloqueio, F5, reconexão, caderno offline, ficha, condição/dano ao vivo, troca de PIN, layout

**Desvios do plano:** pulso de vida não estava previsto (necessário, ver acima); PIN num único campo em vez de 4 caixas; 🎯 na barra do mapa em vez de flutuante; rolador de dados livre saiu do painel direito para o fim da ficha; faixa de iniciativa no celular verificada só por leitura de código.

**Proposta pendente — mestre editar o caderno dos jogadores (01/12/2026, aguardando aprovação):**
Pedido do usuário; regra definida por ele: edição simultânea é rara e, em conflito, **o texto do mestre prevalece**. Design proposto:
- No `NotebooksPanel`, o texto vira campo editável (salva ~1 s após parar de digitar, com "Salvo"/"Salvando…")
- O host envia a edição ao celular do dono na hora; o jogador vê "✏️ O mestre editou seu caderno às HH:MM"
- Tabela `notebooks` ganha coluna `edited_by` (`'player'|'master'`; `ALTER TABLE` protegido para bancos já criados). Gravação do jogador baseada numa versão anterior a uma edição do mestre é recusada e o host devolve a versão do mestre — vale para digitação quase simultânea e para rascunho escrito offline que reconecta depois
- Enquanto o mestre tem texto não salvo, o campo dele não é substituído por atualizações do jogador

**Adiado — Livro do Jogador (PDF):** o mestre importará o PDF pelo app (nunca na pasta do projeto: `public/` publicaria no site e o `.gitignore` não bloqueia PDF). Celular não mostra PDF dentro da página → vai precisar de `pdf.js` (nova exceção). Opções registradas no design: enviar o PDF inteiro a cada celular, ou **página sob demanda** (recomendada: o PC desenha a página pedida e envia a imagem; busca roda no PC).

### ✅ Fase 15.1 — Celular e tablet só como jogador — CONCLUÍDA (01/12/2026)

**Design:** `docs/superpowers/specs/2026-12-01-mobile-so-jogador-design.md` · **Plano:** `docs/superpowers/plans/2026-12-01-mobile-so-jogador.md`

**Motivação:** o celular que abria o site sem o link da sessão (inclusive pelo ícone instalado) caía na
tela de campanhas do mestre. Em celular e tablet o app agora serve só para jogar; o mestre conduz pelo PC.

- [x] **Regra de aparelho** (`src/session/playerDevice.ts`, função pura `isPlayerDevice`, coberta por `npm test`): é aparelho de jogador quem tem Android/iPhone/iPad/iPod no user agent, o iPad que se apresenta como Mac (`platform === 'MacIntel'` com `maxTouchPoints > 1`) ou qualquer aparelho com toque como controle principal e sem cursor (`pointer: coarse` + `hover: none`). Notebook com tela de toque usado com mouse/touchpad continua computador. `isPlayerMode()` decide **uma vez** e fixa o resultado — girar a tela ou ligar um mouse não troca o modo
- [x] **Ponto único de decisão** em `main.tsx`: aparelho de jogador → `SessionProvider` → `PlayerApp` (sem `WorldProvider`, sem SQLite); computador → árvore de sempre. É aqui que a futura tela de seleção mestre/jogador vai entrar
- [x] **`PlayerApp`** (`src/components/Session/PlayerApp/`): `?join=código` no endereço → conecta; senão, sessão salva no aparelho → conecta direto (personagem salvo, ou lista se ainda não escolheu); senão → **tela do código** (só "⚔ Mesa Digital", campo do código e "Entrar na Sessão"). Depois segue o `SessionGuestShell` de sempre (Conectando… → personagem + PIN → jogo). Link de **outra** sessão troca a sessão salva e esquece o personagem anterior (`decidePlayerStart`)
- [x] **Persistência até "Sair da sessão":** no aparelho de jogador, `guestStorage()` devolve `localStorage` (no PC continua `sessionStorage`) — código da sessão, personagem, PIN, `deviceId` e rascunho do caderno sobrevivem a fechar o app, recarregar ou reiniciar o celular. O código é salvo já ao entrar (`saveSessionCode`), para quem fechar na lista de personagens voltar a ela; `saveSessionCode` com um código diferente do salvo **esquece o personagem da sessão anterior** (ele não pode virar credencial da mesa nova). PIN trocado pelo mestre esquece só o personagem; o código fica. Sair apaga código/personagem/PIN (o `deviceId` e rascunho não confirmado ficam)
- [x] **Onde fica "Sair da sessão":** botão 🚪 no cabeçalho do jogo (celular e layout largo), com confirmação "Sair da sessão? Para voltar você vai precisar do código e do PIN."; no layout largo também no fim do painel lateral (mesma confirmação). Na lista de personagens e na tela de falha de conexão, "Sair da sessão" sem confirmação (nada se perde). O botão antigo de Chat › Mesa saiu. Sair de uma sessão de jogador (celular **e** PC) também remove `?join` do endereço (`history.replaceState`, antes do `RESET` porque `App.tsx` lê o `?join` no render) para não reconectar sozinho pelo link
- [x] **Timeout antes do peer abrir:** `SessionGuest` arma o timer de 10 s já ao criar o peer — sem internet ou com o broker PeerJS fora do ar, o app não fica preso em "Conectando…" e mostra a tela de falha com "Tentar novamente" e "Sair da sessão"
- [x] Consequência útil (dedução, **não testado**): como sessões retomadas reutilizam o mesmo código (Fase 9.5), o jogador que deixou o app na sessão deve entrar sozinho quando o mestre retoma a sessão. No iPhone, o Safari pode apagar os dados salvos do site depois de 7 dias sem uso, a menos que o app esteja instalado na tela de início — aí o jogador volta à tela do código

**Verificado (01/12/2026)** com `playwright-core` + Chrome do sistema (fora do projeto), mestre em desktop e jogador em iPhone 13 / iPad Pro 11 emulados, mundo-demo Vháleth — 20/20 cenários:
- Celular: abrir sem link → tela do código (nada do mestre); abrir com link → lista → PIN → jogo (credenciais no `localStorage`, nada no `sessionStorage`); fechar a página e reabrir sem link → mesmo personagem em ~1,5 s sem lista nem PIN; link da mesma sessão salva → personagem salvo; fechar na lista e reabrir → lista; 🚪 → confirmação (cancelar mantém no jogo; aceitar → código vazio, endereço sem `?join`, só `grimorio_device_id` sobra) → reabrir mostra a tela do código; "Sair da sessão" da lista e da tela de falha sem confirmação; link de outra sessão estando em uma → lista da nova sessão, personagem antigo esquecido; girar para paisagem (844×390) e recarregar → continua jogador (layout largo)
- Mestre fora do ar com sessão salva → tela de falha em ~11 s; broker PeerJS inacessível ao abrir (Chrome com `--host-resolver-rules` mapeando `0.peerjs.com` para 127.0.0.1) → tela de falha com "Sair da sessão" em ~11 s
- Tablet (iPad Pro 11, 834px) → jogador no layout largo com 🚪 e "Sair da sessão" no painel; iPad apresentando-se como Mac (UA Macintosh + `MacIntel` + toque) → tela do código
- PC sem mudança: abertura no app do mestre, "Nova Sessão" gera o código, jogador por link no PC entra no layout de 3 colunas com credenciais só no `sessionStorage` (F5 volta sem PIN; nova aba sem link abre o app do mestre)

**Correções da revisão final (01/12/2026):**
- **PC — sair não reentra mais:** antes, só o modo jogador tirava o `?join` do endereço; no PC o `JoinForm` remontava depois do `RESET` e entrava de novo pelo link (e a confirmação "Para voltar você vai precisar do código e do PIN" mentia). Agora `closeSession` tira o `?join` sempre que a sessão era de jogador. No PC, sair volta ao seletor de campanhas (sem mundo) ou à aba Sessão com o formulário vazio
- **Tela do código vazia ao sair:** o `PlayerApp` fica montado durante a sessão; o campo é limpo ao entrar
- **Link colado no campo do código:** `extractJoinCode` (`playerDevice.ts`, com testes) aceita o código ou o link inteiro (`…?join=abc123`), ignora maiúsculas/espaços; o botão fica desabilitado sem um código válido (1–6 letras/números)
- **Texto da falha de conexão:** cita primeiro a causa mais comum (mestre sem a sessão aberta, ou já encerrada, ou código errado) e só depois firewall/antivírus/VPN
- **Ponto de status no layout largo:** neutro (`--text-dim`) enquanto conecta, vermelho (`--red-light`) na falha — antes ficava verde. 🚪 (e ☀️/🌙) com área de toque de 44px
- Verificado com o mesmo setup de navegador: PC entra pelo link e sai → sem `?join`, não reentra em 6 s, formulário vazio; celular digita código (maiúsculo), entra e sai → campo vazio; celular cola o link inteiro → entra naquela sessão; tablet com código inexistente → texto novo e ponto vermelho

**Pendências:**
- Duas abas/janelas no mesmo aparelho compartilham o personagem salvo (mesmo `localStorage`): no iPad em tela dividida elas podem ficar tomando o personagem uma da outra; `reconnectNow` não confere se o personagem salvo é o que aquela aba estava jogando
- Sem como corrigir quando a detecção de aparelho erra (ex.: notebook de toque usado só com toque vira jogador) — a futura tela de seleção mestre/jogador resolve
- `window.confirm` pode ser suprimido em alguns navegadores embutidos (WebView de apps); aí o 🚪 não sai

**Fora do escopo (registrado no design):** tela de seleção mestre/jogador; não baixar o código do mestre no celular (cache offline); apagar campanhas que já existam no aparelho (continuam salvas, só não aparecem). É restrição de interface, não proteção de segurança.

### ✅ Fase 15.2 — Painel de dados do jogador e aba Rolagens — CONCLUÍDA (01/12/2026)

**Design:** `docs/superpowers/specs/2026-12-01-painel-de-dados-design.md` · **Plano:** `docs/superpowers/plans/2026-12-01-painel-de-dados.md`

**Motivação:** o jogador só rolava dados digitando notação (rolador do fim da ficha). Agora escolhe dados e
bônus por toque, direto do mapa, e todas as rolagens da mesa ficam numa aba própria em vez de misturadas ao Log.

- [x] **Regra pura de dados** (`src/session/dice.ts`, 37 testes em `tests/session/dice.test.ts`; a suíte inteira do `npm test` tem 108): `parseDiceRoll` aceita várias parcelas (`2d6+1d8-1d4+3`) e maior/menor (`2d20kh1` vantagem, `2d20kl1` desvantagem); limites: ≤100 dados no total, ≤20 parcelas, 2 ≤ faces ≤ 10000, constantes ≤6 dígitos. Detalhe da rolagem no formato `2d6 [4, 5] + 1d8 [5] + 3 = 17`, dados descartados como `✗3`. Também: `buildNotation` (contagens + bônus + modo → notação), `formatNotation` (notação → `2d6 + 1d8 + 3`), `DIE_SIDES`, `D20Mode`. O `parseDiceRoll` **saiu do `sessionContext.tsx`** (que apenas o reexporta); o protocolo não mudou (`DICE_ROLL` igual)
- [x] **`DicePanel`** (`SessionGuestShell/DicePanel.tsx` + `.module.css`): portal no `body`, `z-index: 700`, `role="dialog"`. Celular (≤767px): folha que sobe do rodapé; PC: janela central de ~380px. 7 dados (d4–d100) com − / + (0–20), bônus com − / campo / + (limitado a ±999999; texto inválido ou "-" vira 0), Normal/Vantagem/Desvantagem (só habilitados com exatamente 1d20), prévia da fórmula, Rolar/Limpar, resultado (total em destaque + detalhe) e o painel **continua aberto**. Mais de 100 dados → Rolar desabilitado + "Máximo de 100 dados por rolagem.". Fecha com Esc, ✕ ou toque/clique no fundo (fecha no `click`, e só se o toque também começou no fundo — fechar no `pointerdown` deixava o click cair em Pronto?/🚪 no celular); o foco volta ao botão que abriu
- [x] **Botão 🎲** (`aria-label="Rolar dados"`) na barra do mapa do jogador (`GuestBattleView`, antes do 🎯) e também no estado "O mestre ainda não ativou um grid de batalha."
- [x] **Aba Rolagens:** no celular, a aba Chat virou **Chat | Rolagens | Log | Mesa**; no PC, seção "🎲 Rolagens" entre "Log de Interações" e "Chat" (componente `RollsFeed` em `tablePanels.tsx`, mais recente no topo, vazio: "Nenhuma rolagem ainda."). Lê `LogEntry.type === 'dice'`; entradas de sessões antigas sem `diceTotal` caem no texto simples. O **Log do jogador não mostra mais rolagens** (`LogFeed` exclui `dice`). O feed do mestre continua único, com tudo junto
- [x] Rolagens da ficha (testes de atributo/perícia, ataque) e o rolador do fim da ficha passam a aparecer em Rolagens; o **anúncio** do ataque/perícia (`PLAYER_ACTION`) continua no Log como antes

**Verificado (01/12/2026)** com `playwright-core` + Chrome do sistema (fora do projeto): mestre desktop, Brenna (PIN 4444) em iPhone 13 emulado (390×664) e Alaric (PIN 1111) em PC (3 colunas), mundo-demo Vháleth — 20/21 cenários passam; o 21º (clique no fundo no PC) passa em efeito.
- 🎲 aparece sem mapa ativo e, com mapa, na barra de ferramentas (PC e celular); no celular o painel abre como folha de ponta a ponta (390 px, colada ao rodapé) e **cobre** as abas do rodapé (`elementFromPoint` no centro da barra pertence ao painel); campo de bônus fica visível (y 458–502, abas em y 607)
- 2d6 + 1d8 + bônus 3 → `2d6 [3, 3] + 1d8 [4] + 3 = 13`, total no painel (que segue aberto), aparece em Chat › Rolagens do jogador, no log do mestre e na seção "🎲 Rolagens" do segundo jogador no PC (ordem Log → Rolagens → Chat); a rolagem **não** aparece no Log do jogador
- Ataque da ficha: nova entrada em Rolagens (`1d20 + 6`) e "usou Espada longa — rolou +6…" no Log (uma só linha, sem entrada de dado)
- Vantagem com 1d20 → `2d20kh1 [10, ✗3] = 10`; Vantagem/Desvantagem desabilitadas com 2d20; bônus "-" e bônus apagado rolam sem bônus (`1d20 [8] = 8`); >100 dados desabilita Rolar com o aviso
- Esc fecha e devolve o foco ao 🎲; toque no fundo fecha (celular); no PC, clique no fundo fecha e nenhum `pointerdown`/`click` chega ao mapa (zero erros de página/console nas três páginas (mestre, celular, PC))

**Correções da revisão final (01/12/2026)** — todas verificadas no navegador (iPhone 13 390×664 e Android 360×640 emulados, mais PC):
- **Toque no fundo atravessava (celular):** o painel fechava no `pointerdown` e o `click` do toque caía no que estava embaixo (alternava "Pronto?", abria a confirmação do 🚪). Agora fecha no `click`, só se o toque começou no fundo; arrastar de dentro do painel para fora não fecha. Resolve também a ressalva do PC (`pointerup`/`mouseup` caindo no mapa)
- **Seletor do celular:** `.segmented` com 4 colunas (`repeat(4, minmax(0, 1fr))`) — "Mesa" não quebra mais de linha, também a 360px
- **Grade de dados a 360px:** `minmax(0, 1fr)`, células menores e, abaixo de 390px, rótulo em cima do contador; sem rolagem lateral (scrollWidth = clientWidth) e botões de 44px
- **Resultado abaixo da dobra:** `scrollIntoView({ block: 'nearest' })` ao rolar; `max-height: 85vh` como reserva antes de `85dvh`
- **Rolagem forjada derrubava as telas:** `isValidDiceRoll` (`src/session/diceRoll.ts`, 6 testes em `tests/session/diceRoll.test.ts`) valida `notation`/`breakdown` (texto, ≤ 200 / ≤ 2000), `total` (número finito) e `rolls` (lista de números finitos); o host descarta a mensagem inválida (sem repasse nem log) e o guest também a ignora. Chat e ação ainda não validam o tipo de `text` (pré-existente)
- **Lista no celular:** nas abas Chat/Rolagens/Log do celular a lista preenche a área e rola por dentro (o teto de 220px continua só nas seções do PC)
- **Vantagem conta como 2 dados** no limite de 100; **`GuestBattleView` renderiza o `DicePanel` uma vez** (sobrevive se o mestre ativar um mapa com o painel aberto)

**Ressalvas conhecidas:**
- `inputMode="numeric"` no iPhone não tem tecla de menos; o − do campo de bônus cobre o negativo
- `aria-modal` sem prisão de foco: no PC o Tab sai do painel para os controles de trás
- Rolagem feita com a conexão caída aparece só para quem rolou (`SessionGuest.send` ignora com a conexão fechada)
- A lista de Rolagens mostra a mais recente no topo; Log e Chat mostram a mais recente embaixo

**Pendências:** testar o painel em aparelhos reais; fórmulas favoritas salvas e rolagem secreta só para o mestre ficaram fora do escopo (ver design).

### ✅ Fase 15.3 — Ficha editável, magias e rolagens com nome — CONCLUÍDA (01/12/2026)

**Design:** `docs/superpowers/specs/2026-12-01-ficha-editavel-magias-design.md` · **Plano:** `docs/superpowers/plans/2026-12-01-ficha-editavel-magias.md`

**Motivação:** a ficha do jogador no celular era pobre e travada — as rolagens não diziam o que foi rolado, as
habilidades não tinham descrição, magia era só um nome e o jogador não corrigia nada. Agora toda rolagem da ficha
tem rótulo, há habilidades com descrição, magias viram cartões no estilo Roll20 com um compêndio em português,
e o jogador edita a própria ficha quando o mestre libera um cadeado (🔒/🔓 por ficha).

#### 1. Rolagens com nome
- [x] `DICE_ROLL.label?: string` (≤ 80 caracteres, `MAX_ROLL_LABEL_LEN`); `isValidDiceRoll` descarta a mensagem se o rótulo não é texto ou passa de 80; `LogEntry.diceLabel?`; `rollDice(notation, label?)` no `sessionContext`
- [x] `RollsFeed` mostra o rótulo em destaque entre quem rolou e a fórmula; o feed do mestre diz "Brenna rolou Furtividade (1d20+5): 17". O painel de dados 🎲 e o rolador livre continuam sem rótulo
- [x] Rótulos da ficha: "Teste de Força", perícia (ex. "Furtividade"), "Resistência de Destreza", "Iniciativa" (botão novo no bloco de stats), "Espada longa — ataque" + "Espada longa — dano" (um toque rola as duas; dano só rola se for notação válida), "Raio de Fogo — ataque mágico", "Bola de Fogo — dano de fogo (3º círculo)", "Curar Ferimentos — cura (1º círculo)"
- [x] **Decisão:** tocar num teste (atributo/perícia/salvaguarda) não manda mais o anúncio "teste de X — …" ao Log — o rótulo da rolagem já diz tudo. Ataque, magia e recurso continuam anunciando no Log, sem números ("usou Espada longa", "conjurou Bola de Fogo (3º círculo) — CD 15 de Destreza, metade do dano se passar")

#### 2. Habilidades com descrição
- [x] `Feature { id, name, source, description }` (`source` ∈ Classe/Raça/Talento/Antecedente/Outro), `Character.features`, `ClassResource.description`; sub-aba "Recursos" do `CharacterSheet` virou **"Habilidades"** (Características e Talentos + Recursos de Classe, cada item recolhível com descrição)
- [x] Jogador: seção "🧩 Habilidades e Talentos" (toque abre a descrição); recursos também mostram a descrição
- [x] `normalizeCharacter` (`src/session/normalizeCharacter.ts`) preenche os campos novos em fichas antigas; aplicada ao ler do SQLite e ao receber `MY_SHEET`
- [x] Mundo-demo: cada PC ganha 2 a 4 características; as magias vêm do compêndio, casadas pelo nome normalizado (sem acento, minúsculas)

#### 3. Magia como cartão (Roll20) e conjuração
- [x] `Spell` ganha alvo/área, material, ataque (`none|melee|ranged`), dano + tipo, dado por círculo acima (`higherLevelDice`), escala de truque (5/11/17), salvaguarda + efeito, cura, `addModifier`, "em níveis superiores", `classes`, `srdIndex`
- [x] `SpellCardView` (`Characters/SpellCard`) — cartão de leitura; formulário em grupos Básico/Conjuração/Efeito/Texto; lista agrupada por círculo com selos ©/®
- [x] Regra pura `spellCastRolls(spell, castLevel, ctx)` → `{ rolls: {label, notation}[], announce }` e `freeSlotLevels` (`src/session/spellCast.ts`, testadas). Ataque `1d20 + bônus mágico`; dano/cura = base + (círculo − nível) × dado por círculo, ou escala de truque pelo nível; modificador se marcado; sem rolagem derivável só anuncia
- [x] **▶ Conjurar** na ficha do jogador (vale com a ficha travada): truque rola direto; magia de círculo escolhe entre os círculos com espaço livre (padrão = menor) e gasta o espaço; ritual tem "Como ritual (sem gastar espaço)"; sem espaço, "Sem espaços livres". O círculo é reavaliado no momento de conjurar (o espaço pode ter acabado depois de abrir o seletor)

#### 4. Compêndio de magias (SRD 5.1, em português)
- [x] `src/data/srdSpells.json` — **319 magias** do SRD 5.1 traduzidas para pt-BR, versionado; `src/data/srdSpells.ts` carrega com `import()` dinâmico (chunk separado, ~400 KB, o PWA pré-carrega); `srdToSpell` copia para a ficha com id novo e `prepared: true`
- [x] `SpellCompendium` (`Characters/SpellCompendium`, modal em portal): busca sem acento, filtros de círculo/classe/escola, cartão ao tocar, "Adicionar" ou "✓ na ficha", "✨ Magia em branco" no topo, rodapé com a atribuição CC-BY. Usado no editor do mestre e no do jogador
- [x] **Licença / atribuição (CC-BY 4.0)**, exata, no rodapé do compêndio (`SRD_ATTRIBUTION`) e em `src/data/SRD-CREDITS.md`: "Este trabalho inclui material do System Reference Document 5.1 ("SRD 5.1") da Wizards of the Coast LLC, disponível em https://dnd.wizards.com/resources/systems-reference-document. O SRD 5.1 é licenciado sob a Creative Commons Attribution 4.0 International License. Tradução para o português: Grimório do Mundo."
- [x] **Fora do compêndio, por direito autoral:** as ~42 magias do Livro do Jogador que **não** estão no SRD (ex.: Bruxaria/Hex, Marca do Caçador). O texto é protegido e não pode ser reproduzido nem traduzido; o mestre ou o jogador cadastra à mão no formulário completo. A tradução é nossa, a partir do dataset aberto 5e-bits/5e-database; medidas em metros (5 pés = 1,5 m)
- [x] **Overrides da montagem do JSON** (vivem **só fora do repositório**, num script de montagem em scratchpad — o JSON final é o que está versionado; registrado aqui para quem for regenerar): `sleep` com dano zerado (é reserva de PV, não dano; o texto explica); sobrescritas de escala por círculo acima — `flame-strike` 1d6, `phantasmal-killer` 1d10, `disintegrate` 3d6, `freezing-sphere` 1d6, `wall-of-fire` 1d8 (o dataset não traz progressão linear); `spiritual-weapon` (por 2 círculos) e `scorching-ray` (raios extras) ficam sem dado por círculo; `MOD` removido das notações de dano (`"... + MOD"`) e convertido em `addModifier: true`; `flame-blade` com `attack: "melee"` e `scorching-ray` com `attack: "ranged"` (o dataset os marca sem ataque, e a conjuração não rolava o acerto — corrigidos direto no JSON em 02/12/2026)

#### 5. Cadeado e edição pelo jogador
- [x] Protocolo: `SHEET_LOCK { unlocked }` (host → dono, ao trocar o cadeado e logo após `MY_SHEET` na entrada), `SHEET_UPDATE { sheet, baseVersion, rev }` (dono → host), `SHEET_SAVED { rev, version }` (host → dono); `MY_SHEET { sheet, version, avatarOmitted?, reason? }` agora é reenviado após edição do mestre, recusa ou correção e leva a versão (PV e condições não reenviam: chegam por `HP_UPDATE`/`CONDITION_CHANGE`)
- [x] `SessionState.sheetUnlocked: Record<characterId, boolean>` (padrão travado, salvo com a sessão em `PersistedSessionData`); guest: `mySheetUnlocked`, `mySheet`, `sheetNotice`
- [x] Política pura `applyPlayerSheetUpdate(stored, incoming, unlocked)` (`src/session/sheetPolicy.ts`): valida tipos e limites (textos ≤ 200/10.000, listas ≤ 100, até 300 magias, faixas numéricas compartilhadas com o editor via `SHEET_RANGES`); **travada** aceita só `spellSlots[n].used`, `classResources[i].current` (até o máximo guardado) e `spells[i].prepared`, por id; **liberada** aceita tudo, menos os protegidos (`id, worldId, pin, notes, avatarId, createdAt, playerName, hpCurrent, hpTemp, conditions, exhaustionLevel, deathSaves`; `updatedAt` é do host). O modo liberado valida só o que mudou: um valor fora de faixa que o próprio mestre gravou nunca trava o jogo
- [x] Host: personagem do remetente vem sempre de `getPeerInfo(from).characterId`; grava com `patchCharacterDB(id, fn)` (ler-mesclar-gravar numa fila — fim do "regravar a ficha inteira a partir de uma cópia velha"); responde **sempre** `SHEET_SAVED` (em recusa/erro sobe a versão e reenvia a ficha guardada, para o "Salvando…" não travar); atualiza o resumo (`assignCharacter`) só quando ele mudou
- [x] `src/utils/characterEvents.ts` — `emitCharacterSaved`/`onCharacterSaved` (`master | player | live`): `CharacterList`, `MasterDashboard` e o contexto da sessão trocam a ficha na sua cópia
- [x] Mestre: botão 🔒/🔓 em cada cartão de jogador do `PeersPanel` (título "Ficha travada"/"Ficha liberada para edição") + linha no Log "Ficha de X liberada para edição."
- [x] Jogador: faixa 🔒 "Travada pelo mestre" / 🔓 "Edição liberada" + **"✏️ Editar ficha"**; `SheetEditor` reaproveita o `CharacterSheet` em `mode="player"` (sem PIN, sem Notas do mestre, sem avatar; PV/condições/exaustão/salvaguardas contra a morte só leitura; "✓ Concluir"); no celular ocupa a aba Ficha, no PC abre um overlay. Alterações enviadas ~800 ms depois de parar de digitar; "Salvando…"/"Salvo" na faixa da ficha
- [x] Conflito — **o mestre prevalece**: `sheetVersion` por ficha (contador em memória no host, que começa da época da abertura da sessão — `Date.now()`, em `src/session/sheetVersion.ts` — e não de 1: edição guardada no celular de antes do host reabrir/retomar nunca casa com a versão nova e é descartada com aviso); `SHEET_UPDATE.baseVersion` atrasada é recusada e o host reenvia; o celular troca a ficha e avisa "O mestre atualizou sua ficha; sua última alteração não foi salva." (também quando o `MY_SHEET` chega com edição pendente). Estado de sincronização do celular em `src/session/sheetSync.ts` (`base/version/local/inFlight`), no store — sobrevive a remontar o editor. Recusa por dados inválidos (política devolveu `null`) volta com `MY_SHEET.reason: 'refused'` e o aviso próprio "Sua alteração não foi aceita pelo mestre (dados inválidos); a ficha voltou à última versão salva."
- [x] Mestre trava com o editor aberto: o editor fecha e o jogador vê "O mestre travou a ficha." (edição que mexe em mais que jogo é descartada)
- [x] **Ruling — saves 'live' não sobem `sheetVersion`:** PV/condições e fim de combate (`source: 'live'`) não incrementam a versão. O design dizia "sobe a cada gravação de qualquer lado", mas os merges do jogador nunca tocam esses campos protegidos; subir a versão só rejeitaria edições do jogador à toa. "O mestre prevalece" continua valendo para edições do mestre na ficha. Custo se errado: uma edição do jogador em corrida com uma mudança de PV poderia ser aceita sem aviso (campos disjuntos, inofensivo)
- [x] Revisões por tarefa corrigiram: avatar não é rebroadcast a cada tecla; bounds do editor compartilhados com o host; conjuração reavalia o círculo; Esc fecha o editor e o compêndio tem o Esc dele; `dvh` no overlay

#### Testes
- `npm test` — 183 testes (regras puras de `src/session/` e `tests/data/srdSpells.test.ts`: política do cadeado, sincronização/conflito, adaptador do editor, conjuração, normalização de fichas antigas, integridade do compêndio)

#### Verificado (01/12/2026) — `playwright-core` + Chrome do sistema (fora do projeto), mestre 1400×900 com o mundo-demo Vháleth, Lyanea (2222) em iPhone 13 emulado e Alaric (1111) em PC — 10/10 cenários
1. Perícia "Furtividade" no celular → "Furtividade" aparece em Rolagens do celular, do outro jogador (PC) e no feed do mestre; o Log do jogador **não** tem anúncio do teste
2. Ataque → "Adaga — ataque" e "Adaga — dano" em Rolagens e "usou Adaga" no Log
3. Compêndio do mestre: busca "bola" acha Bola de Fogo; filtro 3º círculo + Mago correto; cartão mostra "45 metros"; Adicionar põe na ficha e mostra "✓ na ficha"
4. Característica com descrição criada pelo mestre aparece no celular em "Habilidades e Talentos" (via `MY_SHEET`)
5. Ficha travada: sem "✏️ Editar ficha"; Mísseis Mágicos gasta o espaço de 1º círculo no celular (3 → 2 livres) e no PC do mestre (1/3 usado); rolagem "Mísseis Mágicos — dano de energia (1º círculo)"; Log "conjurou Mísseis Mágicos"
6. Mestre libera 🔓 → "✏️ Editar ficha"; o jogador renomeia um ataque → o PC do mestre (Fichas) mostra o novo nome
7. Conflito: jogador e mestre editam o mesmo ataque quase juntos → o celular mostra o aviso e fica com a versão do mestre
8. Mestre trava com o editor aberto → o editor fecha com "O mestre travou a ficha."
9. Celular 360×640: as 6 sub-abas do editor e o compêndio sem rolagem lateral (`scrollWidth === clientWidth`), ✕ e "✓ Concluir" visíveis
10. Mundo-demo + sessão encerrada e retomada + fichas abertas (Magias/Habilidades) sem nenhum erro de console/página (a conversão de ficha em formato antigo é coberta por `tests/session/normalizeCharacter.test.ts`)

**Defeito achado e corrigido na verificação (cenários 7 e 8):** o editor cobria a faixa de avisos da ficha, então o jogador digitando via a edição ser trocada pela do mestre **sem aviso**, e o editor fechava sem explicação quando o mestre travava sem edição pendente (o store só avisa ao descartar algo). Agora o `SheetEditor` mostra o aviso do store no topo (celular e overlay do PC) e o `PlayerSheetView` mostra "O mestre travou a ficha." sempre que o travamento fecha o editor.

**Desvios do plano:** o botão ▶ Conjurar existe só na ficha do jogador (a lista de magias do mestre no `CharacterSheet` tem preparada, cartão e ✏️, sem conjurar); no editor do celular não há indicador "Salvando…/Salvo" (a faixa de status da ficha fica atrás do editor); a ordem dos cartões na lista de Fichas muda depois de editar (o `upsert` regrava a linha).

**Pendências (menores, da revisão por tarefa, não corrigidas):**
- Rolagens: o rótulo é cortado em 80 caracteres sem `trim` depois do corte; não há função pura `normalizeRollLabel`
- `toggleComponent` do formulário de magia descarta texto livre em `components`; desmarcar M limpa `material`; cura ignora `higherLevelDice` quando há dano também; `spellLevelLabel` mora no componente
- Compêndio: o Esc usa `stopPropagation` (não `stopImmediatePropagation`); `onAdd` do `TabMagias` com closure velha pode duplicar num duplo clique rápido; sem testes de contagem de casamento do demo (`applySrd`); ordem de classes em Toque Calafrio; Prismatic Spray com dano sem tipo
- Sessão/host: falso aviso de "descartada" depois de reconectar se o `SAVED` se perdeu; `_refreshAssigned` tardio pode ressuscitar um `peerId` antigo e duplica `_getSnapshot`; `text()` corta em unidades UTF-16; `catch` depois de gravação bem-sucedida sobe a versão duas vezes; aviso de travamento aparece mesmo se a edição em voo foi salva; modo travado lança com itens de lista não objeto sem relação; `sessionContext.tsx` tem ~1900 linhas
- Celular: `PlayerSheetView` cresceu (extrair `SpellRow`/`useSpellCast`); o editor reinicia seções recolhidas e esconde a faixa de status durante a edição; campos numéricos esvaziados voltam a 0 (pré-existente); conjuração é descartada em silêncio se já não há espaço livre
- Ainda sem teste em aparelhos reais; sem compêndio de talentos, raças ou itens; crítico automático, rolagem secreta e fórmulas favoritas fora do escopo

### ✅ Fase 16 — Ficha interativa, conteúdo do livro e registro de alterações — CONCLUÍDA (02/12/2026)

**Design:** `docs/superpowers/specs/2026-12-02-ficha-interativa-design.md` · **Plano:** `docs/superpowers/plans/2026-12-02-ficha-interativa.md`

**Motivação:** a ficha era um formulário: o jogador digitava PV, CA e bônus de ataque à mão, e nada acompanhava
classe, raça, nível ou equipamento. Agora o jogador (e o mestre) escolhe classe/raça/antecedente/nível/equipamento e a
ficha calcula sozinha, mas todo número continua editável (✎) e o app avisa quando o cálculo muda (❗). O mestre vê o
que os jogadores mudaram e desfaz. Mesmo branch `feat/jogador-mobile`, ainda sem integrar à `main`.

#### 1. Calculadora (`src/rules/`, regras puras, 100% testadas)
- [x] `Character` ganha `build` (classe/subclasse/raça/sub-raça/antecedente, atributos-base, aumentos por nível, talentos, escolhas de habilidade, perícias da classe, `raceAbilityChoices` do meio-elfo, `autoProfs`), `inventory`, `coins` (pc/pp/pe/po/pl) e `overrides`; `Attack.source`/`versatileDamage`, `Feature.autoId`, `ClassResource.autoId` marcam o que é automático. `normalizeCharacter` completa fichas antigas
- [x] `engine.ts`: `computeDerived`/`applyBuild` — PV, CA (leve/média/pesada/escudo, Defesa sem Armadura de Bárbaro e Monge, Estilo de Luta Defesa), iniciativa, deslocamento, proficiência, atributos finais (raça + sub-raça + aumentos, teto 20), espaços de magia, CD e ataque mágico, recursos de classe (11), ataques automáticos por arma equipada (Acuidade, versátil, arremesso, Arquearia, Duelismo), habilidades por nível/raça/antecedente/talento, proficiências, Especialização, peso e sintonia. `applyBuild` sem `build` devolve a mesma ficha
- [x] `overrides.ts`: `setOverride`, `commitOverride`, `recalc`, `keep`, `sheetAlerts`, `overrideLabel`, `normalizeOverrideText`. Ajuste = valor no campo + `overrides[key].autoAck` (o cálculo que o usuário já viu); ❗ = o cálculo de agora difere do `autoAck` **e** do valor atual
- [x] `migrate.ts` (`migrateToBuild`): ficha antiga vira escolhas + ajustes sem mudar nenhum número; `names.ts` casa nomes com forma feminina ("Ladina", "Meio-elfa")
- [x] `progression.ts`: `subclassLevel`, `asiLevels`, `levelUpSummary`

#### 2. Conteúdo do SRD 5.1 em pt-BR (`src/data/srd/`)
- [x] `srdCore.json`: **12 classes, 12 subclasses, 322 habilidades, 9 raças, 4 sub-raças, 38 traços, 1 antecedente (Acólito), 1 talento (Agarrador)**; `srdItems.json`: **599 itens** (37 armas, 13 armaduras/escudo, equipamento, ferramentas, montarias e **362 itens mágicos**); mais as 319 magias da Fase 15.3. Peso em kg, distâncias em metros nos textos. Dois chunks à parte (~300 KB e ~440 KB) via `loadSrdContent()`, baixados só quando a ficha precisa
- [x] `ContentData`/`Content` (`content.ts`): `buildContent(srd, custom)` mescla SRD + biblioteca própria (id próprio igual ao do SRD é descartado); a chave do `byId` é `tipo:id` porque "shield" é magia e item. `useContent()` devolve `null` até TUDO carregar (um conteúdo parcial faria `applyBuild` apagar itens da ficha)

#### 3. Biblioteca própria do mestre
- [x] Tabela SQLite `custom_content`; tela "📚 Biblioteca" em Fichas (Subclasses, Raças, Sub-raças, Antecedentes, Talentos, Itens, Magias). Validação pura em `src/session/contentLibrary.ts` (`parseContentLibrary`: qualquer defeito rejeita tudo; ≤ 500 por tipo, ≤ 3 MB)
- [x] Protocolo `CONTENT_LIBRARY { data }`: o host manda a biblioteca ao jogador **antes** de `MY_SHEET` e a cada mudança; o jogador só monta conteúdo depois que ela chega (`contentStatus`: `ready`/`loading`/`unavailable`)
- [x] Não existem classes próprias (só subclasses); excluir conteúdo próprio não mexe nas fichas que o usam (ids órfãos ficam como estão)

#### 4. Ficha interativa (mestre e jogador, mesmo `CharacterSheet`)
- [x] Básico (`BuildPanel`): seletores de classe, subclasse (a partir do nível em que o conteúdo concede), raça, sub-raça, antecedente, nível + "⬆ Subir de nível" (resumo: PV, proficiência, habilidades novas, espaços, recursos, aumento de atributo), +1 em dois atributos do meio-elfo, perícias da classe, tabela de atributos (base/raça/aumento/total) e aumentos por nível (+2, +1/+1 ou talento). `Picker` com busca sem acento e descrição antes de escolher; selo "Próprio" para conteúdo do mestre
- [x] ✎ ao ajustar um valor calculado à mão (PV, CA, iniciativa, deslocamento, proficiência, atributos, CD, ataque mágico, espaços, máximo de recurso, bônus e dano de ataque); janela "Calculado agora: X · Seu valor: Y" com [Recalcular (X)] e [Manter Y]. ❗ + faixa "N valores ajustados à mão ficaram diferentes do cálculo" com "Revisar todos"
- [x] Habilidades automáticas com selo de origem e descrição; opções (Estilo de Luta, Especialização, Metamagia) com seletor; recursos com −/+ e máximo ajustável
- [x] Ficha antiga (`build === null`) abre sem alerta, com a faixa "Esta ficha ainda não usa o cálculo automático." e o botão "Ativar cálculo automático" (nada converte sozinho). Ficha nova nasce com `build`
- [x] `applyBuild` roda ao abrir a ficha quando o conteúdo chega (só grava se mudou)

#### 5. Equipamento
- [x] Aba 🎒 (`TabEquipamento`): catálogo com filtro de categoria, "Item livre", quantidade, Equipar, Sintonizar (máx. 3), notas, peso total (kg), moedas e avisos ("exige Força N: deslocamento −3 m", "desvantagem em Furtividade", sintonia). Equipar armadura/escudo tira a outra; arma equipada vira ataque automático (rola "Espada Longa — ataque"/"— dano"); armadura muda a CA
- [x] Jogador: seção "🎒 Equipamento" na ficha — **vale com a ficha travada** (equipar/desequipar e diminuir quantidade). Moedas e o resto só liberado
- [x] Política (`sheetPolicy.ts`): travada aceita também `inventory[].equipped` e queda de `qty`; liberada aceita `build`, `inventory`, `coins`, `overrides` (validados: faixas, ids, limites; `Attack.source`/`autoId` preservados para não duplicar automáticos)

#### 6. Registro de alterações com desfazer
- [x] Tabela SQLite `sheet_changes` (últimas 200 por personagem); botão 📋 na `ConnectionBar` abre o `ChangesPanel` (só o mestre vê). `diffSheets`/`revertChange` em `src/rules/sheetDiff.ts` (puros): linhas como "Nível: 5 → 6", "Classe: Guerreiro → Clérigo", "Item adicionado: Adaga", "PV máximo: ajustado 77 (auto 51)"; contadores de jogo (espaços gastos, recursos, equipado) agrupados e ocultos por padrão
- [x] ↩ Desfazer devolve o campo ao valor de antes, roda `applyBuild` e o celular recebe a versão do mestre; conflito (campo mudou depois) pede confirmação; linha vira "desfeito" (persistido). "Escolhas da ficha ativadas" desfaz tudo o que a calculadora escreveu (`build:activate`). Sem o conteúdo do livro carregado o desfazer de nível/build/item é recusado
- [x] Edições do próprio mestre não entram; decisões Recalcular/Manter entram

#### 7. Mundo-demo (Vháleth)
- [x] Os 5 PCs ganham `build` do SRD (Guerreiro/humano, Ladina/meio-elfa, Bardo/humano, Paladina/humana + Acólito, Feiticeira/humana), aumento de atributo no nível 4, perícias da classe, estilo de luta/Especialização/Metamagia, inventário do catálogo (armas e armadura **equipadas**) e moedas. Ataques manuais que repetiam arma equipada saíram (Ataque Furtivo, Punição Divina e Raio de Gelo continuam manuais). Recursos manuais que repetiam automáticos saíram
- [x] `WorldSelector.handleLoadDemoWorld` carrega `loadSrdContent()` e passa o conteúdo a `createDemoCharacters(srdSpells, content)`, que grava as fichas **já calculadas**. Números que a calculadora não alcança viram ajuste explícito (`computeDemoSheet`): só a Ladina (conjura pela Trapaceira Arcana, fora do SRD → CD, ataque mágico e espaços de 1º círculo com ✎); PV da Feiticeira 33 → 32 e CAR da Paladina 15 → 16 para bater com o cálculo. `DEMO_WORLD_ID` foi para `demoIds.ts` (testável sem carregar o mundo)
- [x] `tests/data/demoCharacters.test.ts`: 5 PCs de nível 5 com classe; sem alertas com o SRD real; recalcular não muda nada; sem ataque duplicado; só a Ladina tem ajustes

**Nota legal (SRD apenas):** todo o conteúdo oficial vem do **SRD 5.1 (CC-BY 4.0)**, traduzido para pt-BR (atribuição em `src/data/SRD-CREDITS.md` e no rodapé do compêndio). **Não está no app** (por direito autoral): as 11 classes e subclasses do Livro do Jogador fora do SRD (cada classe só tem uma subclasse: Campeão, Mão Aberta, Devoção…), raças como Tiefling variante/Genasi/etc., antecedentes e talentos do Livro do Jogador além de Acólito e Agarrador, e as ~42 magias do Livro do Jogador fora do SRD. O mestre cadastra o que falta na Biblioteca; as subclasses do demo (Mestre de Batalha, Trapaceira Arcana…) são texto livre, sem automação.

#### Testes
- `npm test` — 345 testes (regras puras de `src/session/`, `src/rules/` e `src/data/`)

#### Verificado (02/12/2026) — `playwright-core` + Chrome do sistema (fora do projeto), mestre 1400×900 com o mundo-demo Vháleth, Alaric (1111) em iPhone 13 emulado — 43/43
1. Demo: as 5 fichas abrem sem ❗ (✎ só nos 3 campos da Ladina); Espada Longa do Alaric aparece uma vez; ficha antiga (Rei Aldric) abre sem alerta e ativar não cria ❗
2. Biblioteca: o mestre cadastra "Domínio da Aurora Pálida" (Clérigo) e ela aparece com selo "Próprio" no seletor de subclasse do celular
3. Celular (ficha liberada): trocar classe para Clérigo e raça para Anão muda PV (44 → 43), deslocamento (30 → 25) e os espaços de 1º círculo (0 → 4); ajuste de PV à mão mostra ✎
4. Subir de nível 5 → 6: janela de resumo, ❗ em PV máximo e espaços de 3º círculo; "Revisar todos" com [Recalcular (X)]/[Manter Y]; Manter deixa o ✎, Recalcular volta ao automático; botões ≥ 44 px
5. Adicionar Espada Curta do catálogo e equipar → ataque automático no Combate; na ficha, o toque rola "Espada Curta — ataque" e "— dano" em Rolagens
6. Ficha travada: tirar a Cota de Malha baixa a CA 18 → 12 e equipar devolve 18
7. Registro: "Nível: 5 → 6", "Classe: Guerreiro → Clérigo", "Item adicionado: Espada Curta", "PV máximo: ajustado 66 (auto 51)"; Desfazer marca "desfeito" e o celular volta ao PV de antes
8. 360 px: ficha do jogador, as 6 abas do editor (Básico, Combate, Perícias, Magias, Habilidades, Equipamento), seletor (tela cheia), janela de nível e janela do ✎ sem rolagem lateral; campos com 16 px; zero erros de console/página

**Rulings (decisões do executor, sem aprovação prévia — custo se erradas listado no ledger):**
- Executado no branch `feat/jogador-mobile` já existente e sem perguntas (pedido explícito do usuário); design e plano escritos a partir das decisões do executor, sem portão de aprovação
- Com a calculadora ligada, o registro anota só as **causas** (nível, classe, item, aumento, ajuste), não cada número derivado; desfazer a causa recalcula os derivados
- T4 absorveu pendências do motor: ❗ suprimido quando o cálculo novo já igual ao valor atual; escolha de +1 em dois atributos do meio-elfo; desmarcar proficiência que a própria calculadora marcou (`autoProfs`); Defesa +1 CA; notas do usuário em ataque automático preservadas
- T5: leitura de trava dentro do callback de `patchCharacterDB`, checagem de `qty` só quando muda, aviso de Força "−10 pés" em metros
- Conteúdo do host para recalcular vem de `loadMasterContent(worldId)` (módulo, não ref de componente)
- Demo: preferiu-se ajustar o dado (PV da Feiticeira, CAR da Paladina) a deixar ✎ sem motivo; só a Ladina mantém ajustes, por um motivo real

**Desvios:** o registro mostra "PV máximo: ajustado …" (ajuste) e "Nível: 5 → 6" (causa), não "PV máximo: 43 → 51" como linha própria (ruling acima); mudar a classe no celular não limpa o texto antigo de subclasse ("Mestre de Batalha" continua no cabeçalho, marcado como texto antigo)

**Pendências (menores, da revisão por tarefa, não corrigidas):**
- Motor: `applyBuild` descarta automáticos quando classe/item não resolve (nunca chamar sem conteúdo carregado); migração marca perícias/salvaguardas de classe, raça e antecedente (muda bônus); `autoProfs` da ficha migrada começa vazio (nunca desmarca as antigas); +1×2 do meio-elfo antigo migra como ajuste de atributo; Duelismo não confere a outra mão; Especialização detectada por substring do id; bônus +N de itens mágicos, Pau pra Toda Obra/Atleta Notável na iniciativa e Primal Champion fora do cálculo; classe sem espaços zera `spellSlots` (o ajuste cobre, como na Ladina)
- Conteúdo: armas de Alto Elfo, +1×2 do meio-elfo e seletor de ancestralidade dracônica sem dado estruturado; invocações do Bruxo com `choose: 8`; dano líquido ''; listas sem `maxLength`; nome vazio na biblioteca dá erro genérico; `SpellCard` com limites fixos; biblioteca inválida na primeira carga deixa o conteúdo do jogador `null` (a ficha mostra "Conteúdo do mestre não carregou"); "Carregando biblioteca…" sem fim em falha repetida; ids órfãos ao excluir; biblioteca inteira reenviada a cada gravação
- UI: `CharacterSheet.tsx` com ~830 linhas; campos de nível/base restauram o valor ao esvaziar; faixa ❗ usa singular para N = 1; rótulos "Manter" por heurística
- Registro: conflito de `build:activate` só olha o `build` (edições posteriores de campos calculados são sobrescritas, intenção explícita do mestre); desfazer marca "desfeito" mesmo se a reversão não mudou nada; flag `undone` não atômica; evento emitido mesmo se a gravação falhar; item re-adicionado entra no fim da lista
- Ainda sem teste em aparelhos reais; sem criação guiada de personagem, multiclasse na interface, regras de 2024, compêndio de talentos/itens além do SRD ou carga com penalidade

### ✅ Fase 17 — Combate por turnos — CONCLUÍDA (02/12/2026)

**Design:** `docs/superpowers/specs/2026-12-02-combate-por-turnos-design.md` · **Plano:** `docs/superpowers/plans/2026-12-02-combate-por-turnos.md` · **Branch:** `feat/combate-turnos` (a partir de `feat/jogador-mobile` em `c5ad949`)

**Motivação:** com mapa ativo o mestre não achava como iniciar combate (o rastreador só existia na tela de painéis), o "Pronto" não levava a nada e a iniciativa era digitada pelo mestre.

- [x] **Regras puras** em `src/session/combat.ts` (19 testes): fases `idle → advantage → rolling → running`, `setupCombat`, `endAdvantage`, `recordInitiative` (jogador, uma vez, só em `rolling`, inteiro −20…60), `setInitiative` (mestre), `rollNpcInitiatives`, `canBegin`, `beginRounds` (desempate: total → bônus → jogador antes de NPC → nome), `nextTurn` (pula NPC caído; jogador caído não — teste de morte), `moveEntry`, `removeEntry`, `addLateEntry`, `playerEntry`, `normalizeCombat` (estado antigo/lixo da rede)
- [x] **Protocolo:** `COMBAT_STATE { combat }` (host → todos, estado inteiro a cada mudança, também no snapshot) substitui `COMBAT_START`/`COMBAT_END`/`TURN_ADVANCE`/`INITIATIVE_UPDATE`; `INITIATIVE_ROLL { total }` (jogador → host, entrada resolvida pela conexão). `HP_UPDATE`/`CONDITION_CHANGE` iguais
- [x] **Pronto:** só entra quem está pronto; o mestre marca/desmarca no cartão do jogador e na janela de início; zera ao encerrar o combate (`SessionHost.resetAllReady`). Com combate em andamento, "⚔️ Pôr no combate" põe o jogador no fim da fila sem rolar
- [x] **Mestre:** botão ⚔️ Combate na barra do mapa e no painel → janela "Iniciar combate" (prontos, NPCs do roster e do mapa, "+ NPC", **Turno de Vantagem**: Nenhum/Jogadores/Inimigos); controles por fase (Fim do Turno de Vantagem, 🎲 Rolar NPCs, ▶ Começar, Próximo →, Encerrar → relatório). Tocar num retrato/linha abre o menu: iniciativa (digitar/🎲), ← Antes/Depois →, dano/cura, remover da ordem. Bestiário e roster entram no fim da fila
- [x] **Jogador (celular e PC):** janela "🎲 Role sua iniciativa" (d20 + iniciativa da ficha + bônus extra −20…20; rola com rótulo "Iniciativa" em Rolagens); minimizada, volta pelo botão da faixa; reconectando na fase, reabre
- [x] **Faixa de retratos** (`Combat/CombatStrip`) no topo do mapa para todos, também no "sem mapa" do jogador e acima dos painéis do mestre: rótulo da fase ("Turno de Vantagem — Jogadores", "Rolando iniciativa", "Rodada N · Vez de X"), vez com anel dourado e ▶, ✕ vermelho em PV ≤ 0, ⏳/valor durante a iniciativa, "você" no próprio. No celular substitui a faixa de turno antiga

**Verificado (02/12/2026)** — `playwright-core` + Chrome (fora do projeto), mestre 1400×900, Alaric no iPhone 13, Lyanea e Doran no PC, mundo-demo, mapa sem imagem — 27/27: pronto pelo jogador e pelo mestre; Turno de Vantagem nas duas telas sem janela de rolar; janela no celular e no PC; bônus extra na fórmula; minimizar e reabrir pela faixa; Começar só com todos; ordem decrescente; Próximo; ✕ no celular e no PC; atrasado no fim sem rolar; remover; relatório; pronto zerado; reconexão reabre a janela; 360 px sem rolagem lateral; zero erros de console.

**Pendências:** testar em aparelhos reais; a faixa fica dentro do `canvasWrapper` (`role="img"`) — leitor de tela pode ignorar os botões (há lista `sr-only`); NPCs do mapa entram com PV 10 (editável na janela); não há NPC aliado no Turno de Vantagem ("Inimigos" = todos os NPCs); revisão final foi feita pelo próprio autor (sem revisor independente).

---

### ✅ Fase 18 — Criação Interativa de Personagem — PRONTA PARA REVISÃO (03/12/2026)

**Plano/decisões:** `docs/superpowers/plans/2026-12-03-criacao-interativa.md` · **Relatório:** `docs/CRIACAO-INTERATIVA.md` · **Branch:** `feat/criacao-interativa-personagem` (local)

- **5e 2014 / SRD 5.1, só nível 1.** O guia não calcula: monta escolhas e chama `applyBuild` (mesma calculadora da ficha)
- Camadas: contrato/motor puro em `src/domain/character-builder/` (`evaluateBuilder`, `changeBuilderChoice`, `finalizeBuilder`, `draftStore`, `reserve`), dados do guia em `src/data/character-builder/`, telas em `src/components/Characters/CharacterBuilder/`, borda do host em `src/session/builderSubmit.ts`
- Guia celular-primeiro: objetivo → nome → classe (2–3 recomendadas + "Ver todas" + comparar) → raça → antecedente → atributos (conjunto padrão ou compra de pontos) → um requisito por tela → revisão (erros de regra × dicas) → ensaio do primeiro turno. Troca anterior guarda escolhas inválidas em `draft.parked` e as devolve
- PC: "+ Nova Ficha" → Criar com guia / Criar manualmente / Reservar para o jogador (ficha vazia com PIN e `creation.status='reserved'`)
- Celular: reserva aparece na lista com "✨ Criar personagem"; PIN abre o guia; rascunho no aparelho; `BUILDER_SUBMIT`/`BUILDER_SAVED`/`BUILDER_REJECTED` (idempotente por `submissionId`, personagem pela conexão); "enviada" só após gravação no mestre
- Verificado: 397 testes, tsc, build, 43/43 verificações no navegador (viewport de celular). **Não testado em celular físico nem em queda de rede real** (ver relatório)

## Regras de Negócio

### Calendário
- **Calendário Padrão**: 12 meses com nomes reais (Janeiro–Dezembro), dias reais por mês (28/30/31).
- **Calendário Customizado**: usuário define N meses com nome e quantidade de dias cada. Validação mínima: pelo menos 1 mês com pelo menos 1 dia.
- **Data Atual da Campanha** (currentYear/Month/Day): âncora temporal para cálculos de "há X anos", "daqui a Y meses", etc.
- **Dias Absolutos** (`dateToAbsoluteDays`): toda data é convertida em número inteiro de dias desde o dia 1/mês 1/ano 1 para calcular durações entre eventos. Deve respeitar o calendário ativo (padrão ou customizado).

### Eventos
- **ID**: auto-incrementado via `counters.nextEventId`, nunca reutilizado.
- **Era**: obrigatória; deve existir na lista `state.eras`.
- **Data de Início**: ano obrigatório; mês e dia são opcionais.
- **Data de Fim**: completamente opcional. Se ausente, evento é pontual.
- **Duração calculada**: se fim existir, exibir diferença legível. Se não, exibir relação com data atual ("há X anos", "em X anos").
- **Spoiler**: `not` | `minor` | `major` — controla visibilidade para jogadores.
- **Personal**: `not` | `yes` — marca eventos privados do mestre.
- **Significância**: valores padrão são Major / Global, Major / Regional, Minor / Local, Trivial. Editável na aba Tipos & Dados.
- **Tipo**: escolhido entre tipos padrão + customTypes. Formato esperado: emoji + texto (ex: "⚔️ Militar, guerra").

### Prompts
- Cada prompt tem: `id` único (string, ex: "001"), `text`, `done` (boolean), `note` (string livre).
- Prompts são agrupados em categorias.
- Converter prompt em evento: pré-preenche o campo `summary` do novo evento com o texto do prompt.
- Sorteador aleatório: seleciona 1 prompt não concluído aleatoriamente.

### Ideias de Eventos
- 190 ganchos narrativos categorizados.
- Converter em evento: abre `EventModal` com `name` = título da ideia e `summary` = descrição pré-preenchidos via prop `defaultValues`. O usuário escolhe tipo, era e datas antes de salvar.
- Podem ser marcadas como "usadas" (sem deletar do banco).

### Exportação / Importação
- Export: `JSON.stringify(state)` baixado como arquivo `.json` com nome `grimorio-<worldName>-<date>.json`.
- Import: lê o arquivo JSON, chama `migrateState()` para garantir retrocompatibilidade, substitui o state inteiro.
- `migrateState`: sempre adiciona campos faltantes com valores padrão ao importar arquivos de versões antigas.

### Eras
- Sempre pelo menos 1 era deve existir.
- Ao deletar uma era com eventos atrelados: bloquear com aviso, ou oferecer reatribuição.

### Tipos Customizados
- Formato livre, mas recomendado: "emoji + texto".
- Tipos padrão do sistema nunca são deletados; apenas customTypes são gerenciados.

### Mapa (Sessão)

**Desde a Fase 11, existe um único sistema de mapa — o antigo Mapa do Mundo (Fase 4, worldbuilding
offline) foi removido.** O mestre só cria/edita mapa dentro de uma sessão ativa; mestre e jogador
veem a mesma coisa, rotulada simplesmente "🗺️ Mapa" nas duas UIs.

- **Persistência**: `SessionState.battleMaps[]` (RAM) + tabela SQLite `sessions` para retomar entre noites de jogo (Fase 9.5). Imagem-base em binário no IndexedDB `grimorio-maps`.
- **Owner**: mestre, durante sessão ativa. Componente: `src/components/Session/BattleMap/` (`BattleMapView` mestre, `GuestBattleView` jogador, `BattleCanvas` compartilhado). Canvas: Konva.
- **Trava de movimento de token** (`MapToken.locked`): desde 03/12/2026 todo token de jogador nasce **liberado** (antes nascia travado) — o mestre pode travar com o botão 🔒/🔓 no painel de tokens; travado, o jogador não arrasta o próprio token. O host valida a trava tanto na UI quanto na recepção de `TOKEN_MOVE` (autoritativo).
- **Retrato do personagem no token** (`MapToken.avatarDataUrl`): token de jogador exibe o avatar da ficha vinculada (círculo recortado via Konva `clipFunc`), com fallback para círculo colorido + iniciais quando não há avatar.
- **NPCs**: convivem três conceitos independentes e não sincronizados entre si — `InitiativeEntry` (`isNPC:true`, ad-hoc, só existe durante o combate), `MapToken` (`isNPC:true`, posição/cor no grid, sobrevive ao fim do combate) e o **roster de NPCs** (`SessionNpc`, painel do mestre, ver Fase 11) — cada um pode alimentar os outros via ações manuais, mas nenhum é fonte única da verdade.
- **Hierarquia entre mapas (Fase 13):** um mapa pode ter um mapa-pai (`BattleMap.parentMapId`) e marcadores navegáveis (`MapMarker.linkedMapId`) que abrem um mapa filho, formando uma árvore mundo → local → cena. Navegação entre níveis é sempre disparada pelo mestre via `navigateToMap()`; jogadores só veem marcadores revelados como informação (`GuestBattleView`), nunca trocam o mapa ativo sozinhos. Breadcrumb (`computeBreadcrumb()`) mostra a cadeia de ancestrais; excluir um mapa-pai reatribui `parentMapId: null` aos filhos (viram raiz) em vez de excluí-los ou bloquear a exclusão.
- **Chat no mapa do mestre (03/12/2026):** `MasterDashboard/MapChat` mostra o chat da mesa numa coluna à direita do mapa (ler e enviar); recolhível (preferência em `localStorage`), com contador de mensagens novas quando recolhido.
- **Régua do jogador (02/12/2026):** botão 📏 em `GuestBattleView` ativa medição local por arraste (mouse ou um dedo), em pés, com a mesma distância de células do mestre (quadradas ou hexagonais). Enquanto ativa, desabilita pan de um dedo e arraste de tokens; zoom com dois dedos continua disponível. Desativar a régua ou trocar de mapa limpa a medição. Não envia mensagens P2P nem altera tokens.

### Sessão Ao Vivo (Mesa Digital)

#### Fichas de Personagem D&D 5e
- `Character` é persistido em tabela SQLite `characters` (document-store: `data_json` = JSON completo da ficha). Ops via `dbRun`/`dbQuery` (respeitam `_enqueue()`).
- HP, condições e slots de magia são campos do `Character` e **são persistidos** entre sessões — refletem o estado real da ficha.
- Estado **de combate** (HP turno-a-turno, posição no grid, NPCs ad-hoc) fica no `SessionState` efêmero — **não persiste** no SQLite.

#### Protocolo de Mensagens
- Todas as mensagens são tipadas via discriminated union `SessionMessage` em `src/net/protocol.ts`.
- Fluxo de rolagem: jogador digita `1d20+5` ou monta a rolagem no `DicePanel` (Fase 15.2) → `parseDiceRoll()` (sessão) ou `rollDice()` (ficha) no cliente → exibe localmente → envia `DICE_ROLL` via canal P2P → host faz broadcast → aparece no log do painel do mestre.
- **Mensagens da ficha (Fase 15.3):** `MY_SHEET { sheet, version, avatarOmitted?, reason? }` (host → dono: ao entrar e reenviado após edição do mestre, recusa ou correção — PV e condições não reenviam, chegam por `HP_UPDATE`/`CONDITION_CHANGE`; a imagem do avatar só vai na entrada ou quando o avatar muda), `SHEET_LOCK { unlocked }` (host → dono: ao trocar o cadeado e após `MY_SHEET` na entrada), `SHEET_UPDATE { sheet, baseVersion, rev }` (dono → host) e `SHEET_SAVED { rev, version }` (host → dono). Todas só entre o host e o dono — nunca em broadcast nem no snapshot. `DICE_ROLL.label?` carrega o rótulo da rolagem.
- **Biblioteca de conteúdo (Fase 16):** `CONTENT_LIBRARY { data: ContentData }` (host → dono: ao entrar, **antes** de `MY_SHEET`, e a cada mudança da biblioteca do mundo; o guest valida com `parseContentLibrary` e mantém a anterior se vier inválida). Fora do snapshot e do broadcast; `SessionState.customContent` fica `null` até chegar e o jogador só monta o conteúdo da calculadora depois disso.
- **Combate (Fase 17):** `COMBAT_STATE { combat }` (host → todos; estado inteiro, fase/vez/ordem) e `INITIATIVE_ROLL { total }` (jogador → host, só na fase `rolling`, entrada resolvida pela conexão). Regras em `src/session/combat.ts`.
- Fluxo de dano: mestre digita valor no painel → `applyHp()` → `UPDATE_ENTRY` local + `HP_UPDATE` broadcast → guests aplicam via `onMessage` handler em `sessionContext.tsx`.
- **Dois parsers de dado**: `parseDiceRoll` em `src/session/dice.ts` (sessão/log; reexportado por `sessionContext.tsx`; desde a Fase 15.2 aceita várias parcelas `2d6+1d8-1d4+3` e maior/menor `2d20kh1`/`2d20kl1`, até 100 dados e 20 parcelas; devolve `null` se a notação é recusada) e `rollDice` em `src/utils/dice.ts` (fichas, suporta `4d6kh3` keep-highest e lança exceção em notação inválida). Continuam separados; unificar é refactor futuro.

#### Log de Interações vs. Chat (Fase 14)
- `LogEntry.type` é `'chat' | 'dice' | 'system' | 'action'`. Na visão do jogador (`SessionGuestShell`),
  desde a Fase 15.2 viram **três** painéis separados: **Log de Interações** (`type` diferente de
  `chat` e `dice` — movimentação de token, dano/condição, anúncios de ação, eventos de sistema como
  entrar/sair/combate), **Rolagens** (`type === 'dice'` — `RollsFeed`: quem rolou, hora, total em
  destaque e detalhe; mais recente no topo; reúne rolagens do painel de dados, da ficha, do rolador
  do fim da ficha e do mestre) e **Chat** (`type === 'chat'` — texto livre entre jogadores). No
  celular são os segmentos **Chat | Rolagens | Log | Mesa** da aba Chat; no PC, as seções "Log de
  Interações", "🎲 Rolagens" e "💬 Chat" do painel direito. O mestre continua vendo tudo num único feed no
  `MasterDashboard` (não precisou da mesma separação, já que o painel do mestre tem outros contextos
  visuais para as ações de jogo).
- **Rolagens com nome (Fase 15.3):** `LogEntry.diceLabel` (de `DICE_ROLL.label`, ≤ 80) vira a linha de destaque do `RollsFeed` e entra no feed do mestre ("Brenna rolou Furtividade (1d20+5): 17"). Testes de atributo/perícia/salvaguarda **não anunciam mais no Log** — só rolam com rótulo; ataque, magia e recurso continuam anunciando no Log, sem números. Ataque rola acerto e dano (duas entradas em Rolagens); magia rola ataque/dano/cura com rótulo de círculo (`spellCastRolls`).
- Envio de chat é centralizado em `sendChatMessage()` (`sessionContext.tsx`) — loga localmente
  **antes** de transmitir (mesmo padrão do `rollDice`), para que o próprio remetente veja a própria
  mensagem (o broadcast do host exclui o remetente da retransmissão).
- Anúncio de ação de jogo (usar ataque/magia/recurso) é `sendPlayerAction()` + mensagem
  `PLAYER_ACTION { peerId, playerName, text }` — mesmo transporte do chat, mas cai no Log em vez do
  Chat. Um clique num ataque da ficha rola o bônus de acerto (`rollDice`) **e** anuncia num só clique;
  magias/recursos só anunciam, sem rolagem.

#### Princípio "Host Autoritativo"
- O device do mestre é a **fonte da verdade** do `SessionState`.
- Jogadores enviam **intenções** (`PLAYER_INTENT`): rolar dado, mover token, usar recurso. O host valida (slot disponível, alcance no grid, HP não negativo) e só então faz broadcast do estado resultante.
- Isso evita dessincronia, trapaça acidental e conflitos de estado concorrente.
- O `AppState` do grimório (mundo, eventos, timeline) **permanece single-device no mestre** — guests nunca leem nem escrevem no `AppState`.

#### Política de Áudio
- Áudio de ambiente toca **no device do mestre** por padrão (sempre funciona).
- Áudio nos devices dos jogadores é **EXPERIMENTAL**: autoplay é bloqueado por browsers sem interação prévia. Jogadores devem clicar "Habilitar Áudio" ao entrar na sessão.
- `AUDIO_CUE` broadcast é fire-and-forget — falha silenciosa no guest não interrompe a sessão.
- Faixas bundled ficam em `public/audio/`. Loops de ambiência bundled: **mono, OGG Vorbis ~96 kbps + fallback MP3**. Sem teto rígido de tamanho — manter bundle enxuto (alvo orientativo: ~3–4 loops + ~4–5 SFX). Import do mestre fica no IndexedDB (`grimorio-audio`).

#### Entrada na Sessão — personagem + PIN (Fase 15)
- Depois de abrir o link/QR/código, o jogador **escolhe o personagem** numa lista e digita o **PIN de 4 números** — não digita nome. A identidade na sessão é o personagem (`PeerInfo.characterId`; `playerName` = nome do personagem).
- **Identidade vem da conexão, nunca da mensagem:** o host usa `conn.peer` na entrada e carimba `peerId`/`playerName` de chat, dados e ações (`stampSender`); caderno e "pronto" também são resolvidos pelo remetente real.
- Só fichas com PIN aparecem. O mestre vê e troca os PINs no PC; o PIN nunca vai para nenhum guest.
- 5 erros seguidos bloqueiam aquele personagem por 30 s. Um personagem conectado não pode ser escolhido por outro aparelho; o mesmo aparelho retoma.
- Caderno e ficha completa são mensagens privadas host ↔ dono. O snapshot (broadcast) só leva os campos de `pickSnapshot()`.

#### Entrada na Sessão — três caminhos
1. **QR code** — câmera do jogador faz scan no dispositivo do mestre (caminho principal em presencial).
2. **Link copiável** — URL com `hostPeerId` no query string; mestre compartilha via WhatsApp/chat (caminho principal para sessão online).
3. **Código curto de 6 chars** — fallback quando câmera não tem permissão ou QR não renderiza. Derivado do `peerId`, digitado manualmente.
Os três caminhos convergem para o mesmo `JOIN_REQUEST` no protocolo.

#### Capacidade e Limites
- Sessão projetada para **4 a 6 jogadores simultâneos** + mestre. PeerJS degrada com mais de ~10 conexões; o `SessionHost` deve rejeitar `JOIN_REQUEST` além do limite com `JOIN_REJECTED { reason: 'full' }`.

#### Fichas e Permissões de Guest
- O guest enxerga e edita **apenas a própria ficha** (o personagem que escolheu na entrada). Recebe `MY_SHEET` (`PlayerSheet`: sem notas do mestre, PIN, mundo nem datas) ao entrar e reenviado após edição do mestre, recusa ou correção (PV e condições chegam por `HP_UPDATE`/`CONDITION_CHANGE`); nunca vê fichas de outros jogadores.
- **Cadeado por ficha (Fase 15.3):** o mestre trava/libera a edição com o 🔒/🔓 do `PeersPanel` (padrão travado, salvo com a sessão). **Travada**, o jogador só mexe no que é jogo: espaços de magia gastos, contadores de recursos de classe (até o máximo guardado) e magias preparadas — e conjura (que gasta espaço). **Liberada**, edita a ficha toda pelo `SheetEditor`, **exceto** o que o mestre controla ao vivo e o que é privado: PV atuais/temporários, condições, exaustão, salvaguardas contra a morte, PIN, notas do mestre, avatar, id/mundo da ficha.
- **Ficha interativa (Fase 16):** **travada** também permite equipar/desequipar item (`inventory[].equipped`) e **diminuir** quantidade (gastar poção, flecha) — vale com a ficha inteira travada, porque são jogo. **Liberada** também aceita `build`, `inventory`, `coins` e `overrides` (✎), validados pela política; os campos automáticos (`Attack.source`, `Feature.autoId`, `ClassResource.autoId`) são preservados. Cada gravação gera linhas no registro de alterações do mestre (📋, com desfazer).
- A edição é uma **intenção** (`SHEET_UPDATE`): o host decide pela conexão (`getPeerInfo(from).characterId`, nunca por campo da mensagem), aplica `applyPlayerSheetUpdate` (valida tipos/limites; inválida = recusa e reenvio da ficha guardada), grava com `patchCharacterDB` e responde `SHEET_SAVED`. Em conflito, **o mestre prevalece** (`sheetVersion`): a edição atrasada é descartada e o jogador é avisado.
- PV e condições continuam só do mestre (`applyHp`/`applyConditions`). `PLAYER_INTENT` segue como design futuro (ver "Integração Mundo ↔ Fichas ↔ Sessão").
- O mestre cria fichas livremente; só as com PIN aparecem para os jogadores escolherem.

#### Modos de UI — Mestre vs Jogador
- O app tem **dois modos** ramificados cedo em `App.tsx` (ou no `SessionProvider`): **modo mestre** (UI completa: grimório, fichas, mixer, mapa, bestário) e **modo jogador** (UI enxuta: ficha própria + mapa + iniciativa + log de dados).
- O modo é determinado pelo `SessionState.role` (`'host'` vs `'guest'`). Ao entrar via QR/link/código, o role é `'guest'` automaticamente; ao abrir sessão, é `'host'`.
- **No computador**, offline (sem sessão ativa), o app sempre roda em modo mestre — sem mudança.
- **Celular e tablet são sempre jogador (Fase 15.1):** `isPlayerMode()` (`src/session/playerDevice.ts`) decide pelo tipo de aparelho, uma vez na abertura, em `main.tsx`; o aparelho de jogador abre o `PlayerApp` (tela do código → personagem + PIN → jogo) e nunca vê campanhas, fichas ou o painel do mestre. Nele as credenciais do jogador ficam no `localStorage` até "Sair da sessão"; no PC continuam no `sessionStorage` (só enquanto a aba estiver aberta).

#### Áudio — Política de Assets (revisada na Fase 8)
- Caminho principal: mestre importa arquivos via upload → `ArrayBuffer` em IndexedDB (`grimorio-audio`). Não há dependência de assets externos.
- Bundle (`public/audio/`): **opcional**, apenas arquivos CC0/CC-BY confirmados. Loops bundled: **mono, OGG Vorbis ~96 kbps + fallback MP3**. SFX: OGG + MP3, mono, ~96–128 kbps. **Sem teto rígido de tamanho** — alvo orientativo ~3–4 loops + ~4–5 SFX. Loops longos ou específicos entram por import → IndexedDB, nunca no bundle. Sem licença confirmada, `public/audio/` fica vazio e o app funciona 100% via import.
- Assets importados pelo mestre podem ser distribuídos via **chunking base64** (~64 KB/chunk) pelo botão "📤 Enviar para a mesa" no `AudioMixer`.

#### Signaling e Offline-First
- O handshake inicial do WebRTC usa o broker público do PeerJS (`0.peerjs.com`). Requer internet apenas no momento da conexão (~5s). Após conectados, tráfego é P2P puro.
- Em LAN sem internet: o handshake falhará sem acesso ao broker. Solução futura (Fase 11+): rodar `peer-js/server` local na máquina do mestre.
- O link copiável também depende do broker para o handshake; o código curto idem.

---

## Integração Mundo ↔ Fichas ↔ Sessão

Esta seção é o spec de design para a ponte entre os três pilares do app. A Fase 7.1 implementou o núcleo do fluxo; os itens marcados como `CHARACTER_SYNC`, `HP_SYNC`, `PLAYER_INTENT` e `sessionMode` permanecem como design alvo para refactor futuro.

### Os Três Pilares e Seus Donos

| Pilar | Persistência | Owner | Guest acessa? |
|---|---|---|---|
| Mundo (`AppState`) | SQLite `world_states` | `AppProvider` (mestre) | Nunca |
| Fichas (`Character[]`) | SQLite `characters` | `storageDB` (mestre) | Apenas a própria, recebida via `ASSIGN_CHARACTER` |
| Sessão (`SessionState`) | Efêmero — RAM | `SessionProvider` | O que o host faz broadcast |

**Regra central:** mundo e fichas pertencem ao mestre. A sessão é efêmera. As fichas são a **ponte** — nascem no mundo, vivem na sessão e voltam ao mundo com o HP resultado do combate.

---

### Fluxo 1 — Vínculo Peer ↔ Ficha (`ASSIGN_CHARACTER`)

> **Desde a Fase 15** o vínculo é automático: o jogador escolhe o personagem e digita o PIN, e o host chama `assignCharacter` ao aceitar. O dropdown manual descrito abaixo foi removido.

**Pré-requisito:** mestre tem um mundo ativo com fichas cadastradas.

```
[Guest entra na sessão]
  → PeersPanel mostra card sem ficha: "⚠️ Sem ficha vinculada"
  → Dropdown "Ficha" lista Character[] do mundo ativo
  → Mestre seleciona uma ficha
  → host: atualiza PeerInfo.characterId localmente
  → host: envia ASSIGN_CHARACTER { peerId, characterId, character: AssignedCharacter }
  → guest: armazena character em SessionState.myCharacter; seta myCharacterId
  → guest: SessionGuestShell exibe a aba "Ficha"
  → SessionSnapshot passa a incluir assignedCharacters[peerId] para reconnect/late join
```

**Regras:**
- Implementado: o mestre pode remover o vínculo a qualquer momento usando `ASSIGN_CHARACTER` com `characterId: null`
- Implementado: late joiners recebem `assignedCharacters` via snapshot
- Futuro: filtrar fichas já atribuídas e reatribuir automaticamente por `playerName` em reconexão

---

### Fluxo 2 — Ficha do Guest Durante a Sessão

Implementado na Fase 7.1: o guest vê um resumo read-only da ficha atribuída com HP, CA, iniciativa, velocidade, condições, ataques, recursos e magias preparadas.

Design alvo futuro: reaproveitar `CharacterSheet` em **modo sessão**:

| Sub-aba | Guest vê? | Guest edita? |
|---|---|---|
| Básico (raça, classe, atributos) | ✅ read-only | ❌ |
| Combate (HP, CA, condições, ataques) | ✅ | Condições apenas (via PLAYER_INTENT) |
| Perícias (modificadores + roller) | ✅ | ❌ (mas pode rolar) |
| Magias (slots + lista) | ✅ | Usar/recuperar slots (via PLAYER_INTENT) |
| Recursos de classe | ✅ | Usar/recuperar (via PLAYER_INTENT) |
| Notas (backstory, personalidade) | ✅ read-only | ❌ |

**HP do guest:** controlado exclusivamente pelo mestre via `applyHp()` no `PeersPanel`. Guest vê o HP do `InitiativeEntry` (combate ativo) ou `myCharacter.hpCurrent` (fora de combate).

**Edições via PLAYER_INTENT (guest → host → broadcast) — design futuro:**

| Ação do guest | Subtype | Validação do host | Broadcast |
|---|---|---|---|
| Usar slot de magia | `USE_SPELL_SLOT` | slot disponível (used < total) | `CHARACTER_SYNC { patch: { spellSlots } }` |
| Recuperar slot | `RECOVER_SPELL_SLOT` | slot não cheio | `CHARACTER_SYNC { ... }` |
| Marcar/desmarcar condição em si mesmo | `TOGGLE_CONDITION` | sempre aceito | `CONDITION_CHANGE` (existente) |
| Usar recurso de classe | `USE_RESOURCE` | `current > 0` | `CHARACTER_SYNC { patch: { classResources } }` |
| Recuperar recurso | `RECOVER_RESOURCE` | `current < max` | `CHARACTER_SYNC { ... }` |

Rolagem de dados da ficha (atributos, perícias, ataques): `parseDiceRoll()` local + `DICE_ROLL` broadcast — sem validação do host.

---

### Fluxo 3 — Sincronização HP/Condições (a qualquer momento, desde a Fase 11)

**Antes da Fase 11**, HP e condições só eram editáveis com combate ativo, e a ficha só era
persistida no SQLite ao encerrar o combate. **Desde a Fase 11**, a edição funciona igual dentro
ou fora de combate, e cada edição persiste imediatamente:

```
[Mestre edita HP/condição no PeersPanel — com ou sem combate ativo]
  → applyHp(peer.peerId, novoHp) / applyConditions(peer.peerId, next)
  → dispatch UPDATE_ENTRY → computeEntryOrPeerPatch():
      com combat.entries[id] existente  → edita a InitiativeEntry (como antes)
      sem entry (fora de combate)       → edita assignedCharacters[peerId] direto
  → broadcast HP_UPDATE/CONDITION_CHANGE { targetId: peer.peerId, ... } (sem mudança de protocolo —
    entryId de jogador sempre é peer.peerId)
  → PeersPanel chama persistCharacterPatch(char.id, { hpCurrent | conditions })  ← fire-and-forget no SQLite
```

**Ao encerrar combate:** o fluxo antigo (coletar `combat.entries` com `characterId` e persistir) continua existindo como rede de segurança, mas já é redundante na prática — cada edição durante o combate já persistiu individualmente via o fluxo acima.

Design futuro: modal de confirmação com tabela de diferenças e broadcast dedicado `HP_SYNC`.

---

### Fluxo 4 — Mundo Trancado Durante Sessão Ativa

Enquanto `session.role === 'host'` e `session.myPeerId !== null` (sessão aberta):

- Botão "🌍 Mundos" no Header fica desabilitado (`disabled` + cursor `not-allowed`)
- Tooltip: "Encerre a sessão antes de trocar de mundo"
- Implementado: Header bloqueia a abertura do seletor enquanto há sessão ativa
- Futuro: `WorldSelector` overlay também bloqueia troca internamente (botão "Abrir" desabilitado com aviso)
- **Motivo:** trocar de mundo desmonta `AppProvider(key={worldId})`, o que destrói os characters carregados na sessão e dessincronizaria o `PeersPanel`

---

### Fluxo 5 — Sessão → Evento na Timeline (CombatReport)

Ao encerrar a sessão (Fase 10), mestre pode salvar o que aconteceu como evento histórico:

```
[Botão "Salvar na Timeline" no CombatReport]
  → abre EventModal pré-preenchido:
      name:    "Sessão N — [nome do mundo]"
      summary: "Participantes: Aria, Theron, [NPC Goblin]. Rounds: 5. Resultado: vitória."
      era:     era atual (calculada pela data corrente do calendário do mundo)
      tags:    ["@Aria", "@Theron", "combate", "sessão"]
      type:    "⚔️ Militar, guerra" (padrão — mestre pode mudar)
  → ADD_EVENT no AppProvider
  → evento aparece na Timeline com data do mundo
```

**Personagens participantes** são extraídos de `combat.entries` que tiveram `characterId` — aparecem como `@NomePersonagem` nas tags para facilitar busca futura na GlobalSearch.

---

### Protocolo — Mensagens Novas (`src/net/protocol.ts`)

```typescript
// Implementado:
| { type: 'ASSIGN_CHARACTER';    peerId: string; characterId: string | null; character: AssignedCharacter | null }

// Design futuro:
| { type: 'CHARACTER_SYNC';      characterId: string; patch: Partial<Character> }
| { type: 'HP_SYNC';             updates: Array<{ characterId: string; hp: number; hpTemp: number; conditions: string[] }> }
| { type: 'PLAYER_INTENT';       subtype: 'USE_SPELL_SLOT' | 'RECOVER_SPELL_SLOT' | 'TOGGLE_CONDITION' | 'USE_RESOURCE' | 'RECOVER_RESOURCE';
                                  characterId: string; [key: string]: unknown }
```

---

### Types — Mudanças Necessárias (`src/types/session.ts`)

```typescript
// Adicionado a SessionState:
myCharacter: AssignedCharacter | null;   // ficha do guest (recebida via ASSIGN_CHARACTER)

// Adicionado a SessionSnapshot:
assignedCharacters: Record<string, AssignedCharacter>;  // peerId → resumo de ficha
                                                        // garante que late joiners recebam a ficha via STATE_SYNC
```

---

### Roadmap de Implementação — Fase 7.1

Status: concluída em 21/06/2026. O ciclo Mundo ↔ Fichas ↔ Sessão agora cobre vínculo de peer a ficha, entrega de resumo de ficha ao guest, sincronização de snapshot e persistência de HP/condições ao encerrar combate.

- [x] `protocol.ts`: `ASSIGN_CHARACTER`
- [x] `session.ts`: `myCharacter`, `assignedCharacters` em `SessionState` e `SessionSnapshot`
- [x] `sessionContext.tsx`: action/reducer `ASSIGN_CHARACTER`, context `assignCharacter(peerId, characterId, character)` e aplicação de ficha no guest
- [x] `SessionHost.ts`: `assignCharacter()` atualiza `PeerInfo.characterId`
- [x] `MasterDashboard/PeersPanel`: dropdown "Ficha" por peer card
- [x] `MasterDashboard/InitiativeTracker`: encerramento de combate persiste HP/condições nas fichas vinculadas
- [x] `SessionGuestShell`: aba `Ficha` read-only com resumo da ficha atribuída
- [x] `Header`: botão "Mundos" desabilitado durante sessão ativa

Itens intencionalmente adiados para refactor futuro:
- [ ] `CHARACTER_SYNC`/`HP_SYNC` como mensagens dedicadas para ações finas de ficha
- [ ] `CharacterSheet` em `sessionMode`
- [ ] Guard interno no `WorldSelector`

---

## Arquitetura

```
src/
  types/
    index.ts              — Tipos do grimório (WorldMeta, Checkpoint, GrimoireEvent, AppState, etc.)
    session.ts            — (Fase 5) SessionState (incl. myCharacterId), PeerInfo, CombatState, AudioState, LogEntry, SessionSnapshot, InitiativeEntry; (Fase 9.5) SessionRecord, PersistedSessionData; (Fase 11) SessionNpc; (Fase 13) MapBreadcrumbItem, breadcrumb/mapCategories em SessionState/SessionSnapshot
    character.ts          — (Fase 6) Character, Ability5e, Skill5e, Attack, Spell, Condition5e, etc.
    map.ts                — (Fase 9) BattleMap (incl. parentMapId/category/markers — Fase 13), MapToken (incl. locked/avatarDataUrl — Fase 11), MapMarker (Fase 13), FogCell, GridType, Measurement, TOKEN_COLORS, MARKER_ICONS/MARKER_COLORS, BattleMapRecord
  data/
    prompts.ts            — Os 400 prompts de worldbuilding
    eventIdeas.ts         — As 190 ideias de eventos
    defaultState.ts       — Estado inicial da aplicação (createDefaultState)
    audioManifest.ts      — Manifesto de faixas bundled (CC0/CC-BY) com licença obrigatória (Fase 8)
    demoWorld.ts          — (Fase 12) createDemoWorldState(): AppState do mundo-demo "Vháleth"
    demoCharacters.ts     — (Fase 12) createDemoCharacters(srdSpells, content?): as 8 fichas do mundo-demo; com `content` os 5 PCs saem calculados (Fase 16)
    bestiary.ts           — (Fase 10 — implementado) 35 monstros SRD 5e com stat blocks
    srdSpells.json        — (Fase 15.3) as 319 magias do SRD 5.1 em pt-BR (CC-BY; ver SRD-CREDITS.md)
    srdSpells.ts          — (Fase 15.3) loadSrdSpells (import() dinâmico, chunk à parte), srdToSpell, normalizeSpellName, SRD_ATTRIBUTION
    SRD-CREDITS.md        — (Fase 15.3) atribuição CC-BY do SRD 5.1
  data/srd/               — (Fase 16) Conteúdo do SRD 5.1 em pt-BR: srdCore.json (12 classes, 12 subclasses, 322 habilidades, 9 raças, 4 sub-raças, 38 traços, 1 antecedente, 1 talento), srdItems.json (599 itens, 362 mágicos) e index.ts (loadSrdContent: dois chunks sob demanda + magias)
  data/demoIds.ts         — (Fase 16) DEMO_WORLD_ID/NAME (separado de demoWorld.ts para as fichas do demo serem testáveis)
  rules/                  — (Fase 16) Calculadora de ficha, regras puras (importam com .ts; sem React/DOM, exceto useContent):
    content.ts            — tipos do conteúdo (ContentClass/Subclass/Race/Item/…, ContentData, Content), buildContent, getClass/getItem/…
    engine.ts             — computeDerived, applyBuild, readOverrideField/writeOverrideField
    overrides.ts          — sheetAlerts, setOverride, commitOverride, recalc, keep, overrideLabel, normalizeOverrideText
    migrate.ts / names.ts — migrateToBuild (ficha antiga → escolhas + ajustes), normalizeName/nameMatches (formas femininas)
    progression.ts        — subclassLevel, asiLevels, levelUpSummary
    inventory.ts          — newInventoryItem, setEquipped, decreaseQty, itemSummary, equipmentWarnings, peso, sintonia
    sheetDiff.ts          — diffSheets/revertChange do registro de alterações
    libraryOps.ts         — salvar/excluir subclasse, raça, sub-raça e simples na biblioteca própria
    contentSource.ts / contentCache.ts / masterContent.ts / useContent.ts — qual biblioteca entra (mestre x jogador), identidade estável do Content, loadMasterContent (host) e o hook useContent/useContentStatus
  session/                — (Fase 15) Regras puras da sessão, sem React/PeerJS/DOM, testadas com node --test:
    pin.ts                — isValidPin, generatePin, createPinGuard (5 erros → 30 s)
    join.ts               — buildRoster, decideJoin, createSerialQueue
    guestCredentials.ts   — credenciais, código da sessão (saveSessionCode), deviceId, rascunho do caderno e decidePlayerStart; storage vem de guestStorage()
    playerDevice.ts       — (Fase 15.1) isPlayerDevice (regra de aparelho), isPlayerMode (decide uma vez), guestStorage (localStorage no jogador, sessionStorage no PC)
    dice.ts               — (Fase 15.2) parseDiceRoll da sessão (várias parcelas, kh/kl, limites), buildNotation, formatNotation, DIE_SIDES, D20Mode
    diceRoll.ts           — (Fase 15.2) isValidDiceRoll: valida a mensagem DICE_ROLL na borda (host descarta, guest ignora)
    reconnect.ts          — nextReconnectAction (incl. 'refused' para mesa cheia), pulso de vida (isConnectionStale)
    notebook.ts           — acceptNotebookSave, resolveNotebookOnJoin; estado do caderno no store (NotebookLocal, notebookOnJoin/OnEdit/OnAck, isNotebookPending)
    sender.ts             — stampSender (host carimba o remetente real de chat/dados/ações)
    playerSheet.ts        — toPlayerSheet (ficha sem notas do mestre/PIN)
    snapshot.ts           — pickSnapshot (só campos públicos vão no broadcast)
    normalizeCharacter.ts — (Fase 15.3) normalizeCharacter/normalizePlayerSheet: completam fichas antigas (features, campos novos de magia, descrição de recurso)
    sheetPolicy.ts        — (Fase 15.3) applyPlayerSheetUpdate (cadeado travado/liberado, validação e limites; SHEET_RANGES), playerSheetDiffers
    sheetSync.ts          — (Fase 15.3) estado da edição no celular (base/version/local/inFlight), avisos de conflito e de travamento
    sheetAdapter.ts       — (Fase 15.3) toEditableCharacter/applyEditorChange: ponte PlayerSheet ↔ Character do editor (campos do mestre voltam da base)
    spellCast.ts          — (Fase 15.3) spellCastRolls (ataque/dano/cura com escala por círculo e de truque, anúncio), freeSlotLevels, scaleNotation
    sameJson.ts           — (Fase 15.3) comparação estrutural por JSON
    sheetVersion.ts       — (Fase 15.3) newSheetEpoch/sheetVersionOf (versão da ficha começa da época da abertura), shouldSendAvatar (avatar no MY_SHEET só na entrada ou quando muda)
  net/                    — Camada de transporte P2P — separada de src/store/
    protocol.ts           — SessionMessage discriminated union (todas as mensagens); PLAYER_ACTION (Fase 14) — anúncio de ataque/magia/recurso, vai para o log de interações
    SessionHost.ts        — Classe host: aceita peers (≤6), valida intenções, broadcast
    SessionGuest.ts       — Classe guest: conecta ao host, envia intenções, aplica sync
    qr.ts                 — generateShortCode, buildSessionUrl, parseJoinCode, generateQRDataUrl
  store/
    worldContext.tsx       — WorldProvider + useWorldStore (multi-mundo, checkpoints)
    context.tsx           — AppProvider(worldId) + useAppStore (estado da campanha ativa)
    reducer.ts            — Reducer com todos os actions
    sessionContext.tsx    — SessionProvider + useSessionStore (SessionState efêmero, PeerJS refs); reexporta parseDiceRoll de session/dice.ts (Fase 15.2)
  utils/
    dateUtils.ts          — dateToAbsoluteDays, formatDuration, etc.
    storage.ts            — localStorage multi-mundo (legado, apenas leitura)
    db.ts                 — wa-sqlite singleton + _enqueue() FIFO
    storageDB.ts          — CRUD async por entidade (worlds, states, checkpoints, characters, sessions, notebooks, sheet_changes); `patchCharacterDB(id, fn)` (ler-mesclar-gravar numa fila — Fase 15.3)
    customContentDB.ts / customContentStore.ts / customContentEvents.ts — (Fase 16) tabela custom_content, cache por mundo + fila serial (getCustomLibrary/updateCustomLibrary) e evento de mudança
    sheetChangeEvents.ts  — (Fase 16) emitSheetChange: o painel 📋 mostra as linhas ao vivo
    characterEvents.ts    — (Fase 15.3) emitCharacterSaved/onCharacterSaved (master|player|live): telas do mestre e a sessão trocam a ficha gravada
    dice.ts               — Parser de notação de dados: rollDice(), rollModifier() (Fase 6)
    gridMath.ts           — Matemática de grade quadrada/hexagonal: cellCenter, pointToCell, cellDistance, gridDims (Fase 9)
    avatarStorage.ts      — CRUD de avatares em IndexedDB grimorio-avatars (Fase 6)
    mapStorage.ts         — CRUD de imagens de mapa em IndexedDB grimorio-maps (meta + data stores) (Fase 9)
    audio.ts              — AudioManager singleton sobre Howler: play, stop, crossfade, unlock, refreshMeta (Fase 8)
    audioStorage.ts       — CRUD de áudio em IndexedDB grimorio-audio (meta + data stores) (Fase 8)
  components/
    Header/               — Cabeçalho com nome do mundo, botões de I/O, busca, mundos, histórico
    TabBar/               — Navegação entre abas
    Timeline/             — Tabela de eventos + vista visual Gantt + modal de edição
    GlobalSearch/         — Overlay de busca unificada (Ctrl+K)
    Setup/                — Configuração do mundo e calendário
    Stats/                — Dashboard de completude
    Prompts/              — Os 400 prompts com checkboxes
    EventIdeas/           — As 190 ideias categorizadas
    TypesData/            — Gestão de eras, tipos e significâncias
    WorldSelector/        — Tela de seleção/gestão de campanhas (landing + overlay); botão "✨ Carregar mundo de exemplo" (Fase 12)
    WorldHistory/         — Painel lateral de checkpoints (histórico de versões)
    Characters/           — Fichas D&D 5e (Fase 6 — implementado)
      AvatarGallery/      — Upload/gestão de avatares (IDB grimorio-avatars)
      CharacterList/      — Grid de cards + navegação para CharacterSheet
      CharacterSheet/     — Editor full-page: 6 sub-abas (Básico/Combate/Perícias/Magias/Habilidades/Notas) + rolador de dados; `mode="player"` (Fase 15.3) esconde/trava campos do mestre e troca o rodapé por "✓ Concluir"
      CharacterSheet/ (Fase 16) — Dialog (modal em portal), Picker (busca sem acento + descrição), OverrideField (✎/❗), AlertsBanner (faixa + "Revisar todos"), BuildPanel (escolhas, nível, atributos), TabHabilidades (substitui TabRecursos), TabEquipamento (🎒), AttackList (ataques automáticos), pickerItems.ts, sheetShared.ts
      ContentLibrary/     — (Fase 16) "📚 Biblioteca" do mestre: sub-abas Subclasses/Raças/Sub-raças/Antecedentes/Talentos/Itens/Magias (ContentLibrary.tsx + ContentForms.tsx)
      SpellCard/          — (Fase 15.3) SpellCardView (cartão de leitura) e formulário de magia em grupos
      SpellCompendium/    — (Fase 15.3) modal do compêndio SRD: busca, filtros, adicionar, atribuição CC-BY
    Session/              — Todos os componentes de sessão ao vivo:
      SessionLobby/       — Host: delega a MasterDashboard. Offline: botão abrir sessão + form entrada (guest). Não renderiza mais nada para role==='guest' (Fase 14 — GuestConnectedView/DiceRoller removidos, código morto após o layout unificado do SessionGuestShell)
      PlayerApp/          — (Fase 15.1) App do jogador em celular/tablet (montado sem WorldProvider): tela do código ou entrada direta por ?join=/sessão salva → SessionGuestShell
      SessionGuestShell/  — Tela do jogador. PC (Fase 14): grid 3 colunas — PlayerSheetView, GuestBattleView, GuestSidePanel. Celular ≤767px (Fase 15): MobileShell com abas Mapa/Chat/Ficha/Caderno. Fase 15 também: CharacterPicker (personagem + PIN), PlayerSheetView (ficha completa), NotebookPanel + useNotebookDraft (caderno), useWakeLock, useIsMobile, tablePanels (PeersList/InitiativeList/LogFeed/RollsFeed/ChatPanel) e parts (peças comuns). Fase 15.2: DicePanel (painel de dados em portal, aberto pelo 🎲 da barra do mapa do jogador). Fase 15.3: SheetEditor (edição da própria ficha, `CharacterSheet` em `mode="player"`: inline no celular, overlay no PC) e PlayerSheetView com habilidades, magias com ▶ Conjurar e cadeado
      MasterDashboard/    — (Fase 16: + ChangesPanel, registro de alterações com desfazer) (Fase 15: + PinsSection, NotebooksPanel) (Fase 7) Painel do mestre: Peers (+ edição de HP/condição a qualquer momento — Fase 11), NpcSection (roster de NPCs — Fase 11), Iniciativa, Log
      AudioMixer/         — Mixer: Ambiência (crossfade) + SFX + import IDB + distribuição P2P chunked (Fase 8)
      BattleMap/          — (Fase 9) Canvas Konva: grid quadrado/hex, tokens, fog of war, régua — único sistema de mapa do app desde a Fase 11 (Mapa do Mundo removido)
        BattleCanvas.tsx    — Shared host/guest: useBattleStage (pan/zoom/pinch), GridShape, FogShapes, BattleTokenNode (retrato do personagem + badge de trava — Fase 11), MarkerNode + FrozenBattlePreview (marcadores clicáveis + cross-fade — Fase 13)
        BattleMapView.tsx   — Vista do mestre: criar/trocar mapas, ferramentas, névoa, tokens, trava de movimento por jogador (Fase 11); breadcrumb clicável, categoria, ferramenta de marcador, cross-fade (Fase 13)
        GuestBattleView.tsx — Vista do jogador: read-only + próprio token draggable somente quando destravado pelo mestre (Fase 11); marcadores revelados como pins informativos, breadcrumb read-only, cross-fade (Fase 13)
        MarkerModal.tsx     — (Fase 13) Editor de marcador: label/descrição/ícone/cor/visibilidade, vincular mapa existente ou criar mapa filho
      Bestiary/           — (Fase 10 — implementado) Bestiário 5e pesquisável: + Roster / ⚔️ Iniciativa / 🗺️ Mapa por monstro
      CombatReport/       — (Fase 10 — implementado) Modal de fim de combate → salvar como evento na Timeline
  styles/
    globals.css           — Reset, variáveis CSS, estilos base
  App.tsx                 — Root: roteia WorldSelector ou AppShell conforme mundo ativo
  main.tsx                — Entry point com WorldProvider
```

### Padrão de Actions do Reducer

| Action | Payload | Descrição |
|---|---|---|
| SET_ACTIVE_TAB | string | Muda aba ativa |
| UPDATE_SETUP | Partial\<Setup\> | Atualiza configurações do mundo |
| ADD_EVENT | Event (sem id) | Adiciona evento, auto-incrementa ID |
| UPDATE_EVENT | Event | Substitui evento pelo ID |
| DELETE_EVENT | number (id) | Remove evento |
| ADD_ERA | string | Adiciona era |
| DELETE_ERA | string | Remove era (se sem eventos) |
| ADD_CUSTOM_TYPE | string | Adiciona tipo customizado |
| DELETE_CUSTOM_TYPE | string | Remove tipo customizado |
| TOGGLE_PROMPT | string (id) | Toggle done do prompt |
| UPDATE_PROMPT_NOTE | {id, note} | Atualiza nota do prompt |
| TOGGLE_PROMPT_COLLAPSE | string (category) | Expande/colapsa categoria |
| UPDATE_FILTERS | Partial\<UIFilters\> | Atualiza filtros da timeline |
| IMPORT_STATE | AppState | Substitui state completo (usado também pelo undo) |
| MARK_IDEA_USED | number (index) | Marca ideia como usada |

**Undo:** Implementado no `AppProvider` via `historyRef` (não no reducer). Actions rastreadas para undo: ADD_EVENT, UPDATE_EVENT, DELETE_EVENT, ADD/DELETE_ERA, ADD/DELETE_CUSTOM_TYPE, ADD/DELETE_SIGNIFICANCE. Ctrl+Z global + botão na toolbar. Máximo 20 estados.

### Storage (SQLite via wa-sqlite + IDB)

**Tabelas SQLite** (MemoryVFS, persiste binário em IndexedDB `grimorio-sqlite`):

| Tabela | Conteúdo |
|---|---|
| `worlds` | `id, name, created_at, updated_at, event_count` |
| `active_world` | `singleton=1, world_id` (sempre 1 linha) |
| `world_states` | `world_id (PK), state_json` — AppState serializado |
| `checkpoints` | `id, world_id, label, timestamp, event_count, state_json` |
| `characters` | `id, world_id, player_name, data_json` — fichas D&D 5e (Fase 6) |
| `sessions` | `id, world_id, name, code, created_at, updated_at, data_json` — sessões retomáveis (Fase 9.5) |
| `notebooks` | `world_id, character_id, text, updated_at` — caderno de cada personagem (Fase 15) |
| `custom_content` | `id, world_id, kind, data_json` — uma linha por entrada da biblioteca própria do mundo (Fase 16) |
| `sheet_changes` | `id, world_id, character_id, ts, data_json` — registro de alterações dos jogadores (últimas 200 por personagem; Fase 16) |

**localStorage (legado, apenas leitura)** — migrado automaticamente para SQLite na primeira abertura:

| Key | Conteúdo |
|---|---|
| `grimorio_worlds_v1` | `WorldMeta[]` |
| `grimorio_active_world_v1` | `string` (world ID) |
| `grimorio_world_{id}_v1` | `AppState` |
| `grimorio_history_{id}_v1` | `Checkpoint[]` |
| `grimorio_state_v1` | *(legado v1)* migrado para multi-mundo antes de ir para SQLite |

### WorldProvider vs AppProvider vs SessionProvider

- **SessionProvider** (mais externo, em `main.tsx`): mantém `SessionState` em `useReducer` **separado e não persistido no SQLite**. Gerencia conexão PeerJS (host ou guest), peers conectados, log de sessão. Colocado acima de `WorldProvider` para que guests possam entrar na sessão sem ter um mundo selecionado.
- **WorldProvider** (em `main.tsx`, dentro de `SessionProvider`): chama `initDB()` + `migrateLegacyIfNeededDB()` antes de render. Gerencia lista de mundos, mundo ativo, checkpoints via funções de `storageDB.ts`. Exibe "Inicializando banco de dados..." até `dbReady=true`.
- **AppProvider** (em `App.tsx`, `key={worldId}`): shell que aguarda `loadWorldStateDB(worldId)` antes de montar `AppProviderReady`. Exibe "Carregando campanha..." durante load. Remonta ao trocar de mundo. Todas as escritas são fire-and-forget via `saveWorldStateDB`.

**Árvore de providers (Fase 5+, implementada):**

```
StrictMode
  [isPlayerMode() — celular/tablet, Fase 15.1]
  SessionProvider
    PlayerApp            ← tela do código / ?join= / sessão salva (sem WorldProvider, sem SQLite)
      SessionGuestShell

  [computador]
  SessionProvider        ← WebRTC, SessionState, role (efêmero, não persiste)
    WorldProvider        ← lista de mundos, SQLite init, checkpoints
      App.tsx
        [guest sem mundo] → SessionGuestShell standalone
        [sem mundo ativo] → WorldSelector
        AppProvider(key={worldId})   ← shell async aguarda loadWorldStateDB
          AppProviderReady           ← useReducer(appReducer), undo, save
            AppShell
              role === 'guest'           → SessionGuestShell (UI enxuta)
              role === 'host'|'offline'  → UI completa do mestre
                                              ⏳ Timeline
                                              🏰 Configuração
                                              📊 Estatísticas
                                              💡 Prompts
                                              🎲 Ideias
                                              🔗 Tipos & Dados
                                              ⚔️ Sessão (nova — SessionLobby)
                                              🧙 Fichas (Fase 6)
```

---

## Variáveis CSS (Dark Fantasy)

```css
--bg: #0d0d12
--bg-panel: #13131a
--bg-card: #1a1a24
--bg-hover: #202030
--gold: #c9a84c
--gold-light: #e8c66e
--gold-dark: #8a6d2a
--text: #e0d5c5
--text-muted: #8a7f6f
--text-dim: #5a5048
--accent: #6b3a8a
--accent-light: #8b5aaa
--border: #2a2a3a
--border-gold: #4a3a1a
--red: #8b2a2a
--red-light: #c04040
--green: #2a6b3a
--green-light: #40a050
--blue: #2a4a8b
--shadow: rgba(0,0,0,0.6)
```

---

## Redirecionamentos Importantes

### Ao migrar para Node (Fase 3)
- Substituir `localStorage` calls em `src/utils/storage.ts` por chamadas à API REST.
- O `AppProvider` em `context.tsx` precisará de loading states para fetch assíncrono.
- `migrateState` continua necessária para arquivos importados de versões antigas.

### SQLite (implementado na Fase 3 — 19/06/2026)
- Persistência via wa-sqlite com MemoryVFS. `AppState` é armazenado inteiro como JSON em `world_states.state_json` (abordagem document-store, não relacional). Isso mantém compatibilidade com `migrateState` e export/import existentes.
- Para migrar para modelo relacional: extrair `events`, `prompts`, `eras` para tabelas separadas; usar `counters.nextEventId` via AUTOINCREMENT.
- `migrateState` continua necessária para arquivos importados via JSON (importação manual de backups).
- **CRÍTICO:** Todas as ops de DB devem passar pela fila `_enqueue()` em `db.ts` — wa-sqlite usa `tmpPtr` compartilhado em `prepare_v2`, que corrompe em chamadas concorrentes.

### Multi-Mundo (implementado na Fase 3)
- Multi-mundo está implementado via `WorldProvider` + `AppProvider(key={worldId})`.
- Troca de mundo remonta o `AppProvider`, sem necessidade de actions no reducer.
- Para adicionar `worldId` a entidades (ex: Fase 4 - busca cross-mundo), bastaria ler o `worldId` prop no `AppProvider`.

---

## Convenções de Código

- **Sem comentários óbvios**: apenas WHY não-óbvio.
- **Sem dependências externas além de React/Vite**: offline-first. **EXCEÇÕES CONSCIENTES documentadas abaixo** (apenas para a camada de sessão ao vivo, Fases 5–10):
  - `peerjs` — WebRTC P2P (Fase 5): implementar ICE negotiation + signaling do zero seria inviável em manutenção. PeerJS encapsula isso com broker público; após handshake, é P2P puro.
  - `qrcode` — Geração de QR (Fase 5): UX em mesa presencial depende de scan rápido; URL de texto seria fallback, não opção principal.
  - `html5-qrcode` — Leitura de QR via câmera (Fase 5): `BarcodeDetector` API tem suporte inconsistente em mobile browsers.
  - `howler` — Áudio (Fase 8 — IMPLEMENTADO): Web Audio nativa é suficiente para POC, mas Howler gerencia loops, crossfade e formatos MP3/OGG com muito menos código e bugs.
  - `konva` + `react-konva` — Canvas (Fase 9, introduzido na extinta Fase 4): Canvas2D nativo não tem hit-testing de layers, pinch-zoom nem arraste fácil. Usado pelo `BattleMap` (grid tático): zoom/pan, tokens arrastáveis, fog of war por clipping layer, retrato do personagem recortado em círculo (Fase 11).
  - `vite-plugin-pwa` — PWA (Fase 10, dev dependency): gerar e manter `manifest.webmanifest` + service worker (Workbox) à mão seria um SW customizado inteiro para reinventar precache/cache-first — o plugin faz isso na build sem tocar em `main.tsx`. Configurado em `vite.config.ts`.
- **CSS Modules**: cada componente tem seu `.module.css`.
- **Tipos estritos**: sem `any`. Validar na borda (import, input do usuário).
- **Reducer puro**: sem side effects. Side effects ficam no `useEffect`/providers.
- **Componentes de apresentação**: não alteram state, apenas leem e disparam actions.
- **`SessionState` é efêmero**: nunca persista estado de combate/iniciativa/peers no `AppState` do mundo. **Exceções conscientes:** (1) sessões retomáveis (Fase 9.5) — o host salva grids (tokens + névoa), vínculos de ficha por nome de jogador e log na tabela SQLite `sessions` (nunca no `AppState`); peers conectados e combate ativo continuam 100% efêmeros; (2) o snapshot de fim de sessão (Fase 10) que converte dados de combate em `GrimoireEvent` via `ADD_EVENT` — aí sim entra no `AppState`.
- **Todas as ops SQLite via `_enqueue()`**: usar exclusivamente `dbRun`, `dbQuery`, `dbExec` de `db.ts`. Nunca chamar `_sqlite3.exec()` ou `prepare_v2()` diretamente — corrompe o `tmpPtr` compartilhado do wa-sqlite em chamadas concorrentes.
