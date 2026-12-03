import type { BattleMapRecord } from './map';
import type { PlayerSheet } from '../session/playerSheet';
import type { NotebookLocal } from '../session/notebook';
import type { ContentData } from '../rules/content';

export type SessionRole = 'host' | 'guest' | 'offline';

// Cadeia de ancestrais do mapa ativo (Fase 13) — só id+nome, nunca o BattleMapRecord completo
export interface MapBreadcrumbItem {
  id: string;
  name: string;
}

export interface PeerInfo {
  peerId: string;
  playerName: string;
  characterId: string | null;
  connected: boolean;
  // Sala de espera: jogador sinaliza que está pronto antes do mestre iniciar o combate
  ready: boolean;
}

export type JoinRejectReason = 'full' | 'banned' | 'wrong_pin' | 'locked' | 'in_use' | 'unknown_character';

// Personagem selecionável na tela de entrada — nunca carrega o PIN
export interface RosterEntry {
  id: string;
  name: string;
  race: string;
  class: string;
  level: number;
  avatarThumb?: string;
  status: 'free' | 'in_use' | 'locked';
  // Ficha vazia reservada pelo mestre: o jogador monta o personagem pelo guia
  pending?: boolean;
}

export interface AssignedCharacter {
  id: string;
  playerName: string;
  avatarId?: string;
  avatarDataUrl?: string;
  name: string;
  race: string;
  class: string;
  subclass: string;
  level: number;
  hpCurrent: number;
  hpMax: number;
  hpTemp: number;
  armorClass: number;
  initiative: number;
  speed: number;
  conditions: string[];
  attacks: Array<{ id: string; name: string; bonus: string; damage: string; damageType: string; range: string; notes: string }>;
  spells: Array<{ id: string; name: string; level: number; school: string; prepared: boolean; description: string }>;
  classResources: Array<{ id: string; name: string; current: number; max: number; rechargeOn: string }>;
}

export type CombatPhase = 'idle' | 'advantage' | 'rolling' | 'running';
export type AdvantageSide = 'players' | 'enemies';

export interface InitiativeEntry {
  id: string;
  name: string;
  // null = ainda não rolou (fase rolling) ou entrou atrasado
  initiative: number | null;
  initBonus: number;
  // NPC: cor do retrato de iniciais
  color?: string;
  hp: number;
  hpMax: number;
  ac: number;
  isNPC: boolean;
  conditions: string[];
  peerId?: string;
  characterId?: string;
}

export interface CombatState {
  active: boolean;
  phase: CombatPhase;
  advantageSide: AdvantageSide | null;
  round: number;
  currentTurnIndex: number;
  entries: InitiativeEntry[];
}

// Roster de NPCs do mestre — só local, nunca sincronizado com guests (não entra em SessionSnapshot)
export interface SessionNpc {
  id: string;
  name: string;
  hp: number;
  hpMax: number;
  ac: number;
  color: string;
  conditions: string[];
}

export interface AudioState {
  active: Record<string, { playing: boolean; volume: number; loop: boolean }>;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  peerId: string;
  playerName: string;
  type: 'chat' | 'dice' | 'system' | 'action';
  text: string;
  diceNotation?: string;
  diceTotal?: number;
  diceBreakdown?: string;
  diceLabel?: string;
}

export interface SessionSnapshot {
  peers: PeerInfo[];
  assignedCharacters: Record<string, AssignedCharacter>;
  combat: CombatState;
  audioState: AudioState;
  // Grid de batalha ativo (Fase 9) — apenas o mapa ativo vai no snapshot
  battle: BattleMapRecord | null;
  // Cadeia de ancestrais do mapa ativo (Fase 13) — vazio quando battle é raiz ou null
  breadcrumb: MapBreadcrumbItem[];
}

// Guest: 'connecting' (peer registrado no broker, aguardando handshake P2P com o host),
// 'connected' (JOIN_ACCEPTED recebido), 'failed' (handshake não completou a tempo — ver
// SessionGuest.onConnectTimeout). Host/offline sempre 'connected' (irrelevante nesses papéis).
export type ConnectionStatus = 'connecting' | 'choosing' | 'connected' | 'reconnecting' | 'failed';

// Erro da última tentativa de entrar com um personagem (mostrado na tela de escolha)
export interface JoinError {
  reason: JoinRejectReason;
  attemptsLeft?: number;
  retryInSec?: number;
}

export interface SessionState {
  role: SessionRole;
  hostPeerId: string | null;
  myPeerId: string | null;
  myCharacterId: string | null;
  myCharacter: AssignedCharacter | null;
  myPlayerName: string;
  connectionStatus: ConnectionStatus;
  // Guest: personagens disponíveis para escolher e o erro da última tentativa (Fase 15)
  roster: RosterEntry[];
  joinError: JoinError | null;
  // Caderno (Fase 15) — guest: o próprio, recebido do host; host: todos do mundo, por characterId
  notebook: NotebookLocal | null;
  notebooks: Record<string, NotebookEntry>;
  // Guest: ficha completa recebida só por ele (o resumo público continua em assignedCharacters).
  // Com edição pendente, é a versão local (ver session/sheetSync)
  mySheet: PlayerSheet | null;
  // Guest: cadeado da própria ficha e aviso de edição descartada
  mySheetUnlocked: boolean;
  // Guest: biblioteca de conteúdo próprio do mestre (CONTENT_LIBRARY). Fora do snapshot — vai à parte, validada.
  customContent: ContentData | null;
  sheetNotice: string | null;
  // Host: cadeado por characterId (ausente = travada)
  sheetUnlocked: Record<string, boolean>;
  peers: PeerInfo[];
  assignedCharacters: Record<string, AssignedCharacter>;
  combat: CombatState;
  audioState: AudioState;
  // Grid de batalha (Fase 9): host mantém todos os mapas; guest só o ativo
  battleMaps: BattleMapRecord[];
  activeBattleMapId: string | null;
  // Cadeia de ancestrais do mapa ativo (Fase 13) — replicado do snapshot no guest
  breadcrumb: MapBreadcrumbItem[];
  // Categorias de mapa customizadas pelo mestre, além de DEFAULT_MAP_CATEGORIES (Fase 13)
  mapCategories: string[];
  log: LogEntry[];
  // Roster de NPCs do mestre (local, ver comentário no tipo SessionNpc)
  npcs: SessionNpc[];
}

export const INITIAL_SESSION_STATE: SessionState = {
  role: 'offline',
  hostPeerId: null,
  myPeerId: null,
  myCharacterId: null,
  myCharacter: null,
  myPlayerName: '',
  connectionStatus: 'connected',
  roster: [],
  joinError: null,
  notebook: null,
  notebooks: {},
  mySheet: null,
  mySheetUnlocked: false,
  customContent: null,
  sheetNotice: null,
  sheetUnlocked: {},
  peers: [],
  assignedCharacters: {},
  combat: { active: false, phase: 'idle', advantageSide: null, round: 0, currentTurnIndex: 0, entries: [] },
  audioState: { active: {} },
  battleMaps: [],
  activeBattleMapId: null,
  breadcrumb: [],
  mapCategories: [],
  log: [],
  npcs: [],
};

// ── Sessões retomáveis (Fase 9.5) ─────────────────────────────────────────────
// Exceção consciente ao princípio "SessionState é efêmero": o host persiste em
// SQLite o que permite CONTINUAR uma sessão em outra noite — grids (tokens +
// névoa), vínculos de ficha (por nome de jogador, já que peerIds mudam) e log.
// Peers conectados e combate ativo continuam 100% efêmeros.

export interface PersistedSessionData {
  battleMaps: BattleMapRecord[];
  activeBattleMapId: string | null;
  // Categorias de mapa customizadas pelo mestre (Fase 13)
  mapCategories?: string[];
  // Legado (até a Fase 14): vínculo por nome de jogador. Não é mais escrito; a identidade agora é o personagem
  assignmentsByPlayer?: Record<string, AssignedCharacter>;
  log: LogEntry[];
  npcs: SessionNpc[];
  // Cadeado das fichas (characterId → liberada); vale até o mestre trocar
  sheetUnlocked?: Record<string, boolean>;
}

// Caderno de um personagem, persistido no PC do mestre (tabela notebooks)
export interface NotebookEntry {
  worldId: string;
  characterId: string;
  text: string;
  updatedAt: string;
}

export interface SessionRecord {
  id: string;
  worldId: string;
  name: string;
  // código curto do host — reutilizado ao retomar, então link/QR antigos continuam válidos
  code: string;
  createdAt: string;
  updatedAt: string;
  data: PersistedSessionData;
}
