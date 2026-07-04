import type { BattleMapRecord } from './map';

export type SessionRole = 'host' | 'guest' | 'offline';

export interface PeerInfo {
  peerId: string;
  playerName: string;
  characterId: string | null;
  connected: boolean;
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

export interface InitiativeEntry {
  id: string;
  name: string;
  initiative: number;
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
  type: 'chat' | 'dice' | 'system';
  text: string;
  diceNotation?: string;
  diceTotal?: number;
  diceBreakdown?: string;
}

export interface SessionSnapshot {
  peers: PeerInfo[];
  assignedCharacters: Record<string, AssignedCharacter>;
  combat: CombatState;
  audioState: AudioState;
  // Grid de batalha ativo (Fase 9) — apenas o mapa ativo vai no snapshot
  battle: BattleMapRecord | null;
}

export interface SessionState {
  role: SessionRole;
  hostPeerId: string | null;
  myPeerId: string | null;
  myCharacterId: string | null;
  myCharacter: AssignedCharacter | null;
  myPlayerName: string;
  peers: PeerInfo[];
  assignedCharacters: Record<string, AssignedCharacter>;
  combat: CombatState;
  audioState: AudioState;
  // Grid de batalha (Fase 9): host mantém todos os mapas; guest só o ativo
  battleMaps: BattleMapRecord[];
  activeBattleMapId: string | null;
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
  peers: [],
  assignedCharacters: {},
  combat: { active: false, round: 0, currentTurnIndex: 0, entries: [] },
  audioState: { active: {} },
  battleMaps: [],
  activeBattleMapId: null,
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
  // key: playerName em lowercase — permite reatribuição automática na reconexão
  assignmentsByPlayer: Record<string, AssignedCharacter>;
  log: LogEntry[];
  npcs: SessionNpc[];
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
