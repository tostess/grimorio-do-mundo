import {
  createContext, useContext, useReducer, useRef, useCallback, useEffect, useState,
  type ReactNode,
} from 'react';
import type {
  SessionState, SessionRole, PeerInfo, SessionSnapshot, LogEntry,
  CombatState, InitiativeEntry, AssignedCharacter, SessionRecord, SessionNpc,
} from '../types/session';
import type { SessionMessage } from '../net/protocol';
import type { BattleMap, BattleMapRecord, MapToken, FogCell } from '../types/map';
import { SessionHost } from '../net/SessionHost';
import { SessionGuest } from '../net/SessionGuest';
import { generateShortCode } from '../net/qr';
import { INITIAL_SESSION_STATE } from '../types/session';
import { audioManager, type PlayOptions } from '../utils/audio';
import { addAudioDB, type AudioMeta } from '../utils/audioStorage';
import { addMapImageDB } from '../utils/mapStorage';
import { upsertSessionDB } from '../utils/storageDB';

// ── Dice parser ───────────────────────────────────────────────────────────────

export interface DiceResult {
  notation: string;
  rolls: number[];
  modifier: number;
  total: number;
  breakdown: string;
}

export function parseDiceRoll(notation: string): DiceResult | null {
  const m = notation.trim().toLowerCase().match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!m) return null;

  const count = Math.min(parseInt(m[1] || '1', 10), 100);
  const sides = parseInt(m[2], 10);
  const modifier = parseInt(m[3] ?? '0', 10);

  if (count < 1 || sides < 2 || sides > 10000) return null;

  const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
  const sum = rolls.reduce((a, b) => a + b, 0);
  const total = sum + modifier;
  const modStr = modifier > 0 ? ` + ${modifier}` : modifier < 0 ? ` - ${Math.abs(modifier)}` : '';
  const rollsStr = count > 1 ? `[${rolls.join(', ')}]` : `${rolls[0]}`;
  const breakdown = count > 1 || modifier !== 0 ? `${rollsStr}${modStr} = ${total}` : `${rolls[0]}`;

  return { notation: notation.trim().toLowerCase(), rolls, modifier, total, breakdown };
}

// ── Base64 helper (guest-side: reconstruct ArrayBuffer from chunks) ──────────

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// ── Reducer ───────────────────────────────────────────────────────────────────

type SessionAction =
  | { type: 'OPEN'; code: string }
  | { type: 'JOIN'; hostPeerId: string; myPeerId: string; playerName: string }
  | { type: 'SET_MY_PEER_ID'; peerId: string }
  | { type: 'SET_PEERS'; peers: PeerInfo[] }
  | { type: 'APPLY_SNAPSHOT'; snapshot: SessionSnapshot }
  | { type: 'ASSIGN_CHARACTER'; peerId: string; characterId: string | null; character: AssignedCharacter | null }
  | { type: 'ADD_LOG'; entry: LogEntry }
  | { type: 'SET_ROLE'; role: SessionRole }
  | { type: 'SET_COMBAT'; combat: CombatState }
  | { type: 'UPDATE_ENTRY'; entryId: string; patch: Partial<InitiativeEntry> }
  | { type: 'ADVANCE_TURN'; currentTurnIndex: number; round: number }
  | { type: 'SET_AUDIO_TRACK'; trackId: string; state: { playing: boolean; volume: number; loop: boolean } }
  | { type: 'CLEAR_AUDIO_TRACK'; trackId: string }
  | { type: 'RESTORE_SESSION'; battleMaps: BattleMapRecord[]; activeBattleMapId: string | null; log: LogEntry[]; npcs: SessionNpc[] }
  | { type: 'ADD_BATTLE_MAP'; record: BattleMapRecord }
  | { type: 'DELETE_BATTLE_MAP'; mapId: string }
  | { type: 'SET_ACTIVE_BATTLE_MAP'; mapId: string | null }
  | { type: 'UPDATE_BATTLE_MAP'; mapId: string; patch: Partial<BattleMap> }
  | { type: 'SET_BATTLE_TOKENS'; mapId: string; tokens: MapToken[] }
  | { type: 'MOVE_BATTLE_TOKEN'; tokenId: string; x: number; y: number }
  | { type: 'SET_FOG'; mapId: string; revealed: FogCell[] }
  | { type: 'APPLY_BATTLE'; battle: BattleMapRecord | null }
  | { type: 'ADD_NPC'; npc: SessionNpc }
  | { type: 'UPDATE_NPC'; id: string; patch: Partial<SessionNpc> }
  | { type: 'DELETE_NPC'; id: string }
  | { type: 'RESET' };

// Reaproveitada pelo reducer (UPDATE_ENTRY) e por applyHp/applyConditions, que precisam
// do resultado fresco (não o sessionRef.current, ainda não re-renderizado) para o snapshot
function computeEntryOrPeerPatch(
  state: Pick<SessionState, 'combat' | 'assignedCharacters' | 'myPeerId' | 'myCharacter'>,
  id: string,
  patch: Partial<InitiativeEntry>,
): { combat: CombatState; assignedCharacters: Record<string, AssignedCharacter>; myCharacter: AssignedCharacter | null } {
  const hasEntry = state.combat.entries.some(e => e.id === id);
  if (!hasEntry) {
    // Fora de combate: entryId é o peerId (ver InitiativeTracker.openSetup) — edita a ficha atribuída direto
    const assigned = state.assignedCharacters[id];
    if (!assigned) {
      return { combat: state.combat, assignedCharacters: state.assignedCharacters, myCharacter: state.myCharacter };
    }
    const updated: AssignedCharacter = {
      ...assigned,
      ...(patch.hp !== undefined ? { hpCurrent: patch.hp } : {}),
      ...(patch.hpMax !== undefined ? { hpMax: patch.hpMax } : {}),
      ...(patch.ac !== undefined ? { armorClass: patch.ac } : {}),
      ...(patch.conditions !== undefined ? { conditions: patch.conditions } : {}),
    };
    const assignedCharacters = { ...state.assignedCharacters, [id]: updated };
    return { combat: state.combat, assignedCharacters, myCharacter: state.myPeerId === id ? updated : state.myCharacter };
  }
  const entries = state.combat.entries.map(e => e.id === id ? { ...e, ...patch } : e);
  const combat: CombatState = { ...state.combat, entries };
  const updatedEntry = entries.find(e => e.id === id);
  if (!updatedEntry?.characterId) {
    return { combat, assignedCharacters: state.assignedCharacters, myCharacter: state.myCharacter };
  }
  const assignedCharacters = { ...state.assignedCharacters };
  for (const [peerId, char] of Object.entries(assignedCharacters)) {
    if (char.id === updatedEntry.characterId) {
      assignedCharacters[peerId] = {
        ...char,
        hpCurrent: updatedEntry.hp,
        hpMax: updatedEntry.hpMax,
        armorClass: updatedEntry.ac,
        conditions: updatedEntry.conditions,
      };
    }
  }
  const myCharacter = state.myCharacter?.id === updatedEntry.characterId
    ? {
        ...state.myCharacter,
        hpCurrent: updatedEntry.hp,
        hpMax: updatedEntry.hpMax,
        armorClass: updatedEntry.ac,
        conditions: updatedEntry.conditions,
      }
    : state.myCharacter;
  return { combat, assignedCharacters, myCharacter };
}

// Sessões retomadas de antes de MapToken.locked/avatarDataUrl existirem: aplica defaults
function normalizeBattleMaps(records: BattleMapRecord[]): BattleMapRecord[] {
  return records.map(r => ({
    ...r,
    tokens: r.tokens.map(t => ({
      ...t,
      locked: t.locked ?? Boolean(t.peerId),
      avatarDataUrl: t.avatarDataUrl ?? null,
    })),
  }));
}

function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'OPEN':
      return { ...INITIAL_SESSION_STATE, role: 'host', myPeerId: action.code, hostPeerId: action.code };
    case 'JOIN':
      return {
        ...INITIAL_SESSION_STATE,
        role: 'guest',
        hostPeerId: action.hostPeerId,
        myPeerId: action.myPeerId,
        myPlayerName: action.playerName,
      };
    case 'SET_MY_PEER_ID':
      return { ...state, myPeerId: action.peerId };
    case 'SET_PEERS':
      return { ...state, peers: action.peers };
    case 'APPLY_SNAPSHOT': {
      const { battle, ...rest } = action.snapshot;
      const myPeerId = state.myPeerId;
      const myPeer = myPeerId ? action.snapshot.peers.find(p => p.peerId === myPeerId) : undefined;
      return {
        ...state,
        ...rest,
        battleMaps: battle ? [battle] : [],
        activeBattleMapId: battle?.map.id ?? null,
        myCharacterId: myPeer?.characterId ?? state.myCharacterId,
        myCharacter: myPeerId ? action.snapshot.assignedCharacters[myPeerId] ?? null : state.myCharacter,
      };
    }
    case 'ASSIGN_CHARACTER': {
      const assignedCharacters = { ...state.assignedCharacters };
      if (action.character) assignedCharacters[action.peerId] = action.character;
      else delete assignedCharacters[action.peerId];
      const peers = state.peers.map(p =>
        p.peerId === action.peerId ? { ...p, characterId: action.characterId } : p,
      );
      return {
        ...state,
        peers,
        assignedCharacters,
        myCharacterId: action.peerId === state.myPeerId ? action.characterId : state.myCharacterId,
        myCharacter: action.peerId === state.myPeerId ? action.character : state.myCharacter,
      };
    }
    case 'ADD_LOG':
      return { ...state, log: [action.entry, ...state.log].slice(0, 200) };
    case 'SET_ROLE':
      return { ...state, role: action.role };
    case 'SET_COMBAT':
      return { ...state, combat: action.combat };
    case 'UPDATE_ENTRY': {
      const { combat, assignedCharacters, myCharacter } = computeEntryOrPeerPatch(state, action.entryId, action.patch);
      return { ...state, combat, assignedCharacters, myCharacter };
    }
    case 'ADVANCE_TURN':
      return { ...state, combat: { ...state.combat, currentTurnIndex: action.currentTurnIndex, round: action.round } };
    case 'SET_AUDIO_TRACK':
      return {
        ...state,
        audioState: { active: { ...state.audioState.active, [action.trackId]: action.state } },
      };
    case 'CLEAR_AUDIO_TRACK': {
      const active = { ...state.audioState.active };
      delete active[action.trackId];
      return { ...state, audioState: { active } };
    }
    case 'RESTORE_SESSION':
      return {
        ...state,
        battleMaps: action.battleMaps,
        activeBattleMapId: action.activeBattleMapId,
        log: [...action.log].slice(0, 200),
        npcs: action.npcs,
      };
    case 'ADD_BATTLE_MAP':
      return {
        ...state,
        battleMaps: [...state.battleMaps, action.record],
        activeBattleMapId: action.record.map.id,
      };
    case 'DELETE_BATTLE_MAP':
      return {
        ...state,
        battleMaps: state.battleMaps.filter(b => b.map.id !== action.mapId),
        activeBattleMapId: state.activeBattleMapId === action.mapId ? null : state.activeBattleMapId,
      };
    case 'SET_ACTIVE_BATTLE_MAP':
      return { ...state, activeBattleMapId: action.mapId };
    case 'UPDATE_BATTLE_MAP':
      return {
        ...state,
        battleMaps: state.battleMaps.map(b =>
          b.map.id === action.mapId ? { ...b, map: { ...b.map, ...action.patch } } : b,
        ),
      };
    case 'SET_BATTLE_TOKENS':
      return {
        ...state,
        battleMaps: state.battleMaps.map(b =>
          b.map.id === action.mapId ? { ...b, tokens: action.tokens } : b,
        ),
      };
    case 'MOVE_BATTLE_TOKEN': {
      const mapId = state.activeBattleMapId;
      if (!mapId) return state;
      return {
        ...state,
        battleMaps: state.battleMaps.map(b =>
          b.map.id === mapId
            ? { ...b, tokens: b.tokens.map(t => t.id === action.tokenId ? { ...t, x: action.x, y: action.y } : t) }
            : b,
        ),
      };
    }
    case 'SET_FOG':
      return {
        ...state,
        battleMaps: state.battleMaps.map(b =>
          b.map.id === action.mapId ? { ...b, revealed: action.revealed } : b,
        ),
      };
    case 'APPLY_BATTLE':
      return {
        ...state,
        battleMaps: action.battle ? [action.battle] : [],
        activeBattleMapId: action.battle?.map.id ?? null,
      };
    case 'ADD_NPC':
      return { ...state, npcs: [...state.npcs, action.npc] };
    case 'UPDATE_NPC':
      return { ...state, npcs: state.npcs.map(n => n.id === action.id ? { ...n, ...action.patch } : n) };
    case 'DELETE_NPC':
      return { ...state, npcs: state.npcs.filter(n => n.id !== action.id) };
    case 'RESET':
      return INITIAL_SESSION_STATE;
    default:
      return state;
  }
}

// ── Context ───────────────────────────────────────────────────────────────────

interface OpenSessionOptions {
  // Mundo dono da sessão — habilita a persistência retomável (Fase 9.5)
  worldId?: string | null;
  // Retomar uma sessão anterior: reutiliza o código e restaura grids/vínculos/log
  resume?: SessionRecord;
}

interface SessionContextType {
  session: SessionState;
  audioAssetsVersion: number;
  audioTransferProgress: Record<string, Record<string, number>>;
  mapTransferProgress: Record<string, number>;
  activeSessionName: string | null;
  openSession: (options?: OpenSessionOptions) => string;
  joinSession: (hostId: string, playerName: string) => void;
  closeSession: () => void;
  sendMessage: (msg: SessionMessage) => void;
  broadcastFromHost: (msg: SessionMessage, excludePeer?: string) => void;
  rollDice: (notation: string) => DiceResult | null;
  // Combat (host only)
  startCombat: (entries: InitiativeEntry[]) => void;
  endCombat: () => void;
  advanceTurn: () => void;
  applyHp: (entryId: string, hp: number) => void;
  applyConditions: (entryId: string, conditions: string[]) => void;
  assignCharacter: (peerId: string, characterId: string | null, character: AssignedCharacter | null) => void;
  // Grid de batalha (Fase 9)
  createBattleMap: (map: BattleMap, tokens?: MapToken[]) => void;
  activateBattleMap: (mapId: string | null) => void;
  deleteBattleMap: (mapId: string) => void;
  updateBattleMap: (mapId: string, patch: Partial<BattleMap>) => void;
  setBattleTokens: (mapId: string, tokens: MapToken[]) => void;
  moveBattleToken: (tokenId: string, x: number, y: number) => void;
  setFogCells: (mapId: string, revealed: FogCell[]) => void;
  pushBattleMapImage: (imageRefId: string, mime: string, buffer: ArrayBuffer) => Promise<void>;
  // Roster de NPCs (só do mestre, local — nunca sincronizado com guests)
  addNpc: (npc: Omit<SessionNpc, 'id'>) => void;
  updateNpc: (id: string, patch: Partial<SessionNpc>) => void;
  deleteNpc: (id: string) => void;
  // Audio
  playAudioTrack: (trackId: string, options?: PlayOptions) => Promise<void>;
  stopAudioTrack: (trackId: string) => void;
  setAudioVolume: (trackId: string, volume: number) => void;
  crossfadeAudio: (fromId: string, toId: string, durationMs: number, toOptions?: PlayOptions) => Promise<void>;
  pushAudioAsset: (assetId: string, meta: { label: string; kind: 'ambient' | 'sfx'; mime: string }, buffer: ArrayBuffer, peerIds?: string[]) => Promise<void>;
  unlockAudio: () => void;
}

const SessionContext = createContext<SessionContextType | null>(null);

// Pending transfer state para guest reconstruir chunks antes de gravar no IDB
interface PendingTransfer {
  label: string;
  kind: 'ambient' | 'sfx';
  mime: string;
  chunks: Map<number, string>;
  totalChunks: number;
  totalBytes: number;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, dispatch] = useReducer(sessionReducer, INITIAL_SESSION_STATE);
  const [audioAssetsVersion, setAudioAssetsVersion] = useState(0);
  const [audioTransferProgress, setAudioTransferProgress] = useState<Record<string, Record<string, number>>>({});
  const [mapTransferProgress, setMapTransferProgress] = useState<Record<string, number>>({});
  const hostRef = useRef<SessionHost | null>(null);
  const guestRef = useRef<SessionGuest | null>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const pendingTransfersRef = useRef<Map<string, PendingTransfer>>(new Map());
  const pendingMapChunksRef = useRef<Map<string, { chunks: Map<number, string>; totalChunks: number; mime: string }>>(new Map());

  // ── Sessão retomável (Fase 9.5) — só existe quando o host abriu com worldId ──
  const sessionMetaRef = useRef<{ id: string; worldId: string; name: string; code: string; createdAt: string } | null>(null);
  // playerName lowercase → ficha; fonte da verdade dos vínculos persistidos
  const assignmentsRef = useRef<Record<string, AssignedCharacter>>({});
  // peers já processados pela auto-reatribuição (evita loop de re-assign)
  const autoAssignAttemptedRef = useRef<Set<string>>(new Set());
  // assignCharacter é definido depois de openSession — ref para uso no onPeersChange
  const assignCharacterRef = useRef<((peerId: string, characterId: string | null, character: AssignedCharacter | null) => void) | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeSessionName, setActiveSessionName] = useState<string | null>(null);

  const _persistSessionNow = useCallback(() => {
    const meta = sessionMetaRef.current;
    if (!meta) return;
    const cur = sessionRef.current;
    const record: SessionRecord = {
      id: meta.id,
      worldId: meta.worldId,
      name: meta.name,
      code: meta.code,
      createdAt: meta.createdAt,
      updatedAt: new Date().toISOString(),
      data: {
        battleMaps: cur.battleMaps,
        activeBattleMapId: cur.activeBattleMapId,
        assignmentsByPlayer: assignmentsRef.current,
        log: cur.log.slice(0, 100),
        npcs: cur.npcs,
      },
    };
    upsertSessionDB(record).catch(console.warn);
  }, []);

  const _addLog = useCallback((
    peerId: string,
    playerName: string,
    type: LogEntry['type'],
    text: string,
    extra?: Partial<LogEntry>,
  ) => {
    dispatch({
      type: 'ADD_LOG',
      entry: {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2),
        timestamp: new Date().toISOString(),
        peerId,
        playerName,
        type,
        text,
        ...extra,
      },
    });
  }, []);

  const openSession = useCallback((options: OpenSessionOptions = {}): string => {
    hostRef.current?.destroy();
    guestRef.current?.destroy();
    hostRef.current = null;
    guestRef.current = null;

    const resume = options.resume ?? null;
    const code = resume?.code ?? generateShortCode();

    // Metadados da sessão retomável — só quando há mundo dono
    const worldId = resume?.worldId ?? options.worldId ?? null;
    if (worldId) {
      const now = new Date().toISOString();
      sessionMetaRef.current = resume
        ? { id: resume.id, worldId: resume.worldId, name: resume.name, code, createdAt: resume.createdAt }
        : {
            id: 'sess_' + Date.now().toString(36),
            worldId,
            name: `Sessão de ${new Date().toLocaleDateString('pt-BR')}`,
            code,
            createdAt: now,
          };
      setActiveSessionName(sessionMetaRef.current.name);
    } else {
      sessionMetaRef.current = null;
      setActiveSessionName(null);
    }
    assignmentsRef.current = resume ? { ...resume.data.assignmentsByPlayer } : {};
    autoAssignAttemptedRef.current = new Set();

    const normalizedBattleMaps = resume ? normalizeBattleMaps(resume.data.battleMaps) : [];
    const resumedBattle = resume?.data.activeBattleMapId
      ? normalizedBattleMaps.find(b => b.map.id === resume.data.activeBattleMapId) ?? null
      : null;

    const initialSnapshot: SessionSnapshot = {
      peers: [],
      assignedCharacters: {},
      combat: { active: false, round: 0, currentTurnIndex: 0, entries: [] },
      audioState: { active: {} },
      battle: resumedBattle,
    };

    hostRef.current = new SessionHost(
      code,
      initialSnapshot,
      peers => {
        dispatch({ type: 'SET_PEERS', peers });
        // Auto-reatribuição por nome de jogador (sessão retomada / reconexão)
        for (const peer of peers) {
          if (!peer.connected || peer.characterId) continue;
          if (autoAssignAttemptedRef.current.has(peer.peerId)) continue;
          const char = assignmentsRef.current[peer.playerName.trim().toLowerCase()];
          if (!char) continue;
          autoAssignAttemptedRef.current.add(peer.peerId);
          setTimeout(() => assignCharacterRef.current?.(peer.peerId, char.id, char), 0);
        }
      },
      (from, msg) => {
        if (msg.type === 'DICE_ROLL' || msg.type === 'CHAT_MESSAGE') {
          hostRef.current?.broadcast(msg, from);
          _addLog(
            msg.peerId,
            msg.playerName,
            msg.type === 'DICE_ROLL' ? 'dice' : 'chat',
            msg.type === 'DICE_ROLL'
              ? `${msg.playerName} rolou ${msg.notation}: ${msg.total} (${msg.breakdown})`
              : `${msg.playerName}: ${msg.text}`,
          );
        }
        if (msg.type === 'AUDIO_ASSET_ACK') {
          setAudioTransferProgress(prev => {
            const assetProgress = prev[msg.assetId];
            if (!assetProgress) return prev;
            return { ...prev, [msg.assetId]: { ...assetProgress, [from]: 1 } };
          });
        }
        if (msg.type === 'MAP_IMAGE_ACK') {
          setMapTransferProgress(prev => {
            const next = { ...prev };
            delete next[msg.imageRefId];
            return next;
          });
        }
        // Host autoritativo: guest só move o próprio token (peerId do dono), e só se destravado
        if (msg.type === 'TOKEN_MOVE') {
          const cur = sessionRef.current;
          const rec = cur.activeBattleMapId ? cur.battleMaps.find(b => b.map.id === cur.activeBattleMapId) : null;
          const token = rec?.tokens.find(t => t.id === msg.tokenId);
          if (rec && token && token.peerId === from && !token.locked) {
            dispatch({ type: 'MOVE_BATTLE_TOKEN', tokenId: msg.tokenId, x: msg.x, y: msg.y });
            hostRef.current?.broadcast(msg, from);
            const movedTokens = rec.tokens.map(t => t.id === msg.tokenId ? { ...t, x: msg.x, y: msg.y } : t);
            hostRef.current?.updateSnapshot({
              ...sessionRef.current,
              battle: { ...rec, tokens: movedTokens },
            } as SessionSnapshot);
          }
        }
      },
    );

    dispatch({ type: 'OPEN', code });
    if (resume) {
      dispatch({
        type: 'RESTORE_SESSION',
        battleMaps: normalizedBattleMaps,
        activeBattleMapId: resume.data.activeBattleMapId,
        log: resume.data.log,
        npcs: resume.data.npcs ?? [],
      });
      _addLog('host', 'Sistema', 'system', `Sessão "${resume.name}" retomada com código: ${code}`);
    } else {
      _addLog('host', 'Sistema', 'system', `Sessão aberta com código: ${code}`);
    }
    return code;
  }, [_addLog]);

  const joinSession = useCallback((hostId: string, playerName: string) => {
    hostRef.current?.destroy();
    guestRef.current?.destroy();
    hostRef.current = null;
    guestRef.current = null;

    // Persist host+name so the page refresh can auto-reconnect
    sessionStorage.setItem('grimorio_join_host', hostId);
    sessionStorage.setItem('grimorio_join_name', playerName);

    const guest = new SessionGuest(hostId, playerName, null, {
      onPeerIdReady: peerId => {
        dispatch({ type: 'JOIN', hostPeerId: hostId, myPeerId: peerId, playerName });
      },
      onAccepted: snapshot => {
        dispatch({ type: 'APPLY_SNAPSHOT', snapshot });
        _addLog('system', 'Sistema', 'system', `Conectado à sessão do mestre.`);
        // Carrega cache de metadados do IDB para o AudioManager
        audioManager.refreshMeta().catch(() => { /* non-fatal */ });
      },
      onRejected: reason => {
        const msg = reason === 'full' ? 'Sessão lotada (máx. 6 jogadores).' : `Rejeitado: ${reason}`;
        _addLog('system', 'Sistema', 'system', msg);
        guestRef.current?.destroy();
        guestRef.current = null;
        dispatch({ type: 'RESET' });
      },
      onSync: snapshot => dispatch({ type: 'APPLY_SNAPSHOT', snapshot }),
      onMessage: msg => {
        if (msg.type === 'PEER_JOINED') {
          _addLog('system', 'Sistema', 'system', `${msg.peer.playerName} entrou na sessão.`);
        } else if (msg.type === 'PEER_LEFT') {
          _addLog('system', 'Sistema', 'system', `Um jogador saiu da sessão.`);
        } else if (msg.type === 'DICE_ROLL') {
          _addLog(
            msg.peerId, msg.playerName, 'dice',
            `${msg.playerName} rolou ${msg.notation}: ${msg.total} (${msg.breakdown})`,
          );
        } else if (msg.type === 'CHAT_MESSAGE') {
          _addLog(msg.peerId, msg.playerName, 'chat', `${msg.playerName}: ${msg.text}`);
        } else if (msg.type === 'ASSIGN_CHARACTER') {
          dispatch({
            type: 'ASSIGN_CHARACTER',
            peerId: msg.peerId,
            characterId: msg.characterId,
            character: msg.character,
          });
          if (msg.peerId === sessionRef.current.myPeerId) {
            _addLog(
              'system',
              'Sistema',
              'system',
              msg.character ? `Ficha atribuida: ${msg.character.name}.` : 'Sua ficha foi desvinculada.',
            );
          }
        } else if (msg.type === 'COMBAT_START') {
          dispatch({ type: 'SET_COMBAT', combat: { active: true, round: 1, currentTurnIndex: 0, entries: msg.entries } });
          _addLog('system', 'Sistema', 'system', 'Combate iniciado!');
        } else if (msg.type === 'COMBAT_END') {
          dispatch({ type: 'SET_COMBAT', combat: INITIAL_SESSION_STATE.combat });
          _addLog('system', 'Sistema', 'system', 'Combate encerrado.');
        } else if (msg.type === 'TURN_ADVANCE') {
          dispatch({ type: 'ADVANCE_TURN', currentTurnIndex: msg.currentTurnIndex, round: msg.round });
        } else if (msg.type === 'HP_UPDATE') {
          dispatch({ type: 'UPDATE_ENTRY', entryId: msg.targetId, patch: { hp: msg.hp } });
        } else if (msg.type === 'CONDITION_CHANGE') {
          dispatch({ type: 'UPDATE_ENTRY', entryId: msg.targetId, patch: { conditions: msg.conditions } });
        } else if (msg.type === 'AUDIO_CUE') {
          // EXPERIMENTAL: áudio nos guests pode falhar silenciosamente
          void (async () => {
            try {
              if (msg.action === 'play') {
                await audioManager.play(msg.trackId, {
                  sources: msg.sources,
                  loop: msg.loop ?? true,
                  volume: msg.volume ?? 0.8,
                });
                dispatch({
                  type: 'SET_AUDIO_TRACK',
                  trackId: msg.trackId,
                  state: { playing: true, volume: msg.volume ?? 0.8, loop: msg.loop ?? true },
                });
              } else if (msg.action === 'stop') {
                audioManager.stop(msg.trackId);
                dispatch({ type: 'CLEAR_AUDIO_TRACK', trackId: msg.trackId });
              } else if (msg.action === 'volume') {
                audioManager.setVolume(msg.trackId, msg.volume ?? 0.8);
              }
            } catch {
              // falha silenciosa — não interrompe a sessão do guest
            }
          })();
        } else if (msg.type === 'AUDIO_ASSET_BEGIN') {
          pendingTransfersRef.current.set(msg.assetId, {
            label: msg.label,
            kind: msg.kind,
            mime: msg.mime,
            chunks: new Map(),
            totalChunks: msg.totalChunks,
            totalBytes: msg.totalBytes,
          });
        } else if (msg.type === 'AUDIO_ASSET_CHUNK') {
          const transfer = pendingTransfersRef.current.get(msg.assetId);
          if (transfer) transfer.chunks.set(msg.index, msg.data);
        } else if (msg.type === 'AUDIO_ASSET_END') {
          void (async () => {
            const transfer = pendingTransfersRef.current.get(msg.assetId);
            if (!transfer) return;

            // Monta ArrayBuffer a partir dos chunks base64
            const parts: ArrayBuffer[] = [];
            for (let i = 0; i < transfer.totalChunks; i++) {
              const chunk = transfer.chunks.get(i);
              if (chunk) parts.push(base64ToArrayBuffer(chunk));
            }
            const totalLen = parts.reduce((acc, p) => acc + p.byteLength, 0);
            const result = new Uint8Array(totalLen);
            let offset = 0;
            for (const part of parts) {
              result.set(new Uint8Array(part), offset);
              offset += part.byteLength;
            }

            const meta: AudioMeta = {
              id: msg.assetId,
              label: transfer.label,
              kind: transfer.kind,
              mime: transfer.mime,
              origin: 'received',
              createdAt: new Date().toISOString(),
            };

            try {
              await addAudioDB(meta, result.buffer);
              await audioManager.refreshMeta();
              setAudioAssetsVersion(v => v + 1);
              _addLog('system', 'Sistema', 'system', `Faixa de áudio recebida: ${transfer.label}`);
            } catch (err) {
              console.warn('[Audio] failed to store received asset:', err);
            }

            pendingTransfersRef.current.delete(msg.assetId);
            guestRef.current?.send({ type: 'AUDIO_ASSET_ACK', assetId: msg.assetId, received: transfer.totalChunks });
          })();
        } else if (msg.type === 'MAP_IMAGE_BEGIN') {
          pendingMapChunksRef.current.set(msg.imageRefId, {
            chunks: new Map(),
            totalChunks: msg.totalChunks,
            mime: msg.mime,
          });
        } else if (msg.type === 'MAP_IMAGE_CHUNK') {
          const transfer = pendingMapChunksRef.current.get(msg.imageRefId);
          if (transfer) transfer.chunks.set(msg.index, msg.data);
        } else if (msg.type === 'MAP_IMAGE_END') {
          void (async () => {
            const transfer = pendingMapChunksRef.current.get(msg.imageRefId);
            if (!transfer) return;
            const parts: ArrayBuffer[] = [];
            for (let i = 0; i < transfer.totalChunks; i++) {
              const chunk = transfer.chunks.get(i);
              if (chunk) parts.push(base64ToArrayBuffer(chunk));
            }
            const totalLen = parts.reduce((acc, p) => acc + p.byteLength, 0);
            const result = new Uint8Array(totalLen);
            let offset = 0;
            for (const part of parts) { result.set(new Uint8Array(part), offset); offset += part.byteLength; }
            const battleMap = sessionRef.current.battleMaps.find(b => b.map.imageRefId === msg.imageRefId)?.map;
            try {
              await addMapImageDB(
                { id: msg.imageRefId, name: 'mapa-sessao', mime: transfer.mime, width: battleMap?.width ?? 0, height: battleMap?.height ?? 0, createdAt: new Date().toISOString() },
                result.buffer,
              );
              _addLog('system', 'Sistema', 'system', 'Imagem do mapa recebida e pronta para visualização.');
            } catch (err) { console.warn('[Map] falha ao salvar imagem recebida:', err); }
            pendingMapChunksRef.current.delete(msg.imageRefId);
            guestRef.current?.send({ type: 'MAP_IMAGE_ACK', imageRefId: msg.imageRefId });
          })();
        } else if (msg.type === 'BATTLE_MAP_SHARE') {
          const prevId = sessionRef.current.activeBattleMapId;
          dispatch({ type: 'APPLY_BATTLE', battle: msg.battle });
          if (msg.battle && msg.battle.map.id !== prevId) {
            _addLog('system', 'Sistema', 'system', `Mestre ativou o grid de batalha: ${msg.battle.map.name}`);
          } else if (!msg.battle && prevId) {
            _addLog('system', 'Sistema', 'system', 'Grid de batalha desativado.');
          }
        } else if (msg.type === 'TOKEN_MOVE') {
          dispatch({ type: 'MOVE_BATTLE_TOKEN', tokenId: msg.tokenId, x: msg.x, y: msg.y });
        } else if (msg.type === 'FOG_UPDATE') {
          const amid = sessionRef.current.activeBattleMapId;
          if (amid) dispatch({ type: 'SET_FOG', mapId: amid, revealed: msg.revealed });
        }
      },
      onDisconnect: () => {
        sessionStorage.removeItem('grimorio_join_host');
        sessionStorage.removeItem('grimorio_join_name');
        _addLog('system', 'Sistema', 'system', 'Desconectado do mestre.');
        audioManager.stopAll();
        dispatch({ type: 'RESET' });
      },
    });

    guestRef.current = guest;
  }, [_addLog]);

  const closeSession = useCallback(() => {
    sessionStorage.removeItem('grimorio_join_host');
    sessionStorage.removeItem('grimorio_join_name');
    // Flush final da sessão retomável antes de derrubar o host
    if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }
    _persistSessionNow();
    sessionMetaRef.current = null;
    setActiveSessionName(null);
    audioManager.stopAll();
    hostRef.current?.destroy();
    guestRef.current?.destroy();
    hostRef.current = null;
    guestRef.current = null;
    dispatch({ type: 'RESET' });
  }, [_persistSessionNow]);

  const sendMessage = useCallback((msg: SessionMessage) => {
    guestRef.current?.send(msg);
  }, []);

  const broadcastFromHost = useCallback((msg: SessionMessage, excludePeer?: string) => {
    hostRef.current?.broadcast(msg, excludePeer);
  }, []);

  const rollDice = useCallback((notation: string): DiceResult | null => {
    const result = parseDiceRoll(notation);
    if (!result) return null;

    const cur = sessionRef.current;
    const peerId = cur.myPeerId ?? 'host';
    const playerName = cur.role === 'host' ? 'Mestre' : cur.myPlayerName;

    const msg: SessionMessage = {
      type: 'DICE_ROLL',
      peerId,
      playerName,
      notation: result.notation,
      total: result.total,
      rolls: result.rolls,
      breakdown: result.breakdown,
    };

    const logText = `${playerName} rolou ${result.notation}: **${result.total}** (${result.breakdown})`;

    if (cur.role === 'host') {
      _addLog(peerId, playerName, 'dice', logText);
      hostRef.current?.broadcast(msg);
    } else if (cur.role === 'guest') {
      _addLog(peerId, playerName, 'dice', logText);
      guestRef.current?.send(msg);
    }

    return result;
  }, [_addLog]);

  // ── Combat helpers (host only) ──────────────────────────────────────────────

  const _getSnapshot = useCallback((): SessionSnapshot => {
    const { peers, assignedCharacters, combat, audioState, battleMaps, activeBattleMapId } = sessionRef.current;
    const battle = activeBattleMapId ? battleMaps.find(b => b.map.id === activeBattleMapId) ?? null : null;
    return { peers, assignedCharacters, combat, audioState, battle };
  }, []);

  const startCombat = useCallback((entries: InitiativeEntry[]) => {
    const sorted = [...entries].sort((a, b) => b.initiative - a.initiative);
    const combat: CombatState = { active: true, round: 1, currentTurnIndex: 0, entries: sorted };
    dispatch({ type: 'SET_COMBAT', combat });
    const msg: SessionMessage = { type: 'COMBAT_START', entries: sorted };
    hostRef.current?.broadcast(msg);
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), combat });
    _addLog('system', 'Sistema', 'system', `Combate iniciado! ${sorted.length} participantes.`);
  }, [_addLog, _getSnapshot]);

  const endCombat = useCallback(() => {
    const combat = INITIAL_SESSION_STATE.combat;
    dispatch({ type: 'SET_COMBAT', combat });
    hostRef.current?.broadcast({ type: 'COMBAT_END' });
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), combat });
    _addLog('system', 'Sistema', 'system', 'Combate encerrado.');
  }, [_addLog, _getSnapshot]);

  const advanceTurn = useCallback(() => {
    const { entries, currentTurnIndex, round } = sessionRef.current.combat;
    if (!entries.length) return;
    const nextIndex = (currentTurnIndex + 1) % entries.length;
    const nextRound = nextIndex === 0 ? round + 1 : round;
    dispatch({ type: 'ADVANCE_TURN', currentTurnIndex: nextIndex, round: nextRound });
    const msg: SessionMessage = { type: 'TURN_ADVANCE', currentTurnIndex: nextIndex, round: nextRound };
    hostRef.current?.broadcast(msg);
    hostRef.current?.updateSnapshot({
      ..._getSnapshot(),
      combat: { ...sessionRef.current.combat, currentTurnIndex: nextIndex, round: nextRound },
    });
    const nextName = entries[nextIndex]?.name ?? '';
    _addLog('system', 'Sistema', 'system',
      nextIndex === 0
        ? `Round ${nextRound} — turno de ${nextName}`
        : `Turno de ${nextName}`,
    );
  }, [_addLog, _getSnapshot]);

  const applyHp = useCallback((entryId: string, hp: number) => {
    dispatch({ type: 'UPDATE_ENTRY', entryId, patch: { hp } });
    hostRef.current?.broadcast({ type: 'HP_UPDATE', targetId: entryId, hp });
    const { combat, assignedCharacters } = computeEntryOrPeerPatch(sessionRef.current, entryId, { hp });
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), combat, assignedCharacters });
  }, [_getSnapshot]);

  const applyConditions = useCallback((entryId: string, conditions: string[]) => {
    dispatch({ type: 'UPDATE_ENTRY', entryId, patch: { conditions } });
    hostRef.current?.broadcast({ type: 'CONDITION_CHANGE', targetId: entryId, conditions });
    const { combat, assignedCharacters } = computeEntryOrPeerPatch(sessionRef.current, entryId, { conditions });
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), combat, assignedCharacters });
  }, [_getSnapshot]);

  const assignCharacter = useCallback((
    peerId: string,
    characterId: string | null,
    character: AssignedCharacter | null,
  ) => {
    hostRef.current?.assignCharacter(peerId, characterId);
    dispatch({ type: 'ASSIGN_CHARACTER', peerId, characterId, character });
    // Registra o vínculo por nome de jogador para a sessão retomável (Fase 9.5)
    const peer = sessionRef.current.peers.find(p => p.peerId === peerId);
    if (peer) {
      const key = peer.playerName.trim().toLowerCase();
      if (character) assignmentsRef.current[key] = character;
      else delete assignmentsRef.current[key];
    }
    const nextSnapshot = _getSnapshot();
    nextSnapshot.peers = nextSnapshot.peers.map(p =>
      p.peerId === peerId ? { ...p, characterId } : p,
    );
    nextSnapshot.assignedCharacters = { ...nextSnapshot.assignedCharacters };
    if (character) nextSnapshot.assignedCharacters[peerId] = character;
    else delete nextSnapshot.assignedCharacters[peerId];
    hostRef.current?.updateSnapshot(nextSnapshot);
    hostRef.current?.broadcast({ type: 'ASSIGN_CHARACTER', peerId, characterId, character });
    _addLog(
      'system',
      'Sistema',
      'system',
      character ? `${character.name} vinculada a um jogador.` : 'Ficha desvinculada de um jogador.',
    );
  }, [_addLog, _getSnapshot]);

  // ── Battle map helpers (Fase 9) ─────────────────────────────────────────────

  const _broadcastBattle = useCallback((battle: BattleMapRecord | null): void => {
    hostRef.current?.broadcast({ type: 'BATTLE_MAP_SHARE', battle } satisfies SessionMessage);
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), battle });
  }, [_getSnapshot]);

  const createBattleMap = useCallback((map: BattleMap, tokens: MapToken[] = []): void => {
    const record: BattleMapRecord = { map, tokens, revealed: [] };
    dispatch({ type: 'ADD_BATTLE_MAP', record });
    _broadcastBattle(record);
    _addLog('system', 'Sistema', 'system', `Grid de batalha criado: ${map.name}`);
  }, [_addLog, _broadcastBattle]);

  const activateBattleMap = useCallback((mapId: string | null): void => {
    dispatch({ type: 'SET_ACTIVE_BATTLE_MAP', mapId });
    const record = mapId ? sessionRef.current.battleMaps.find(b => b.map.id === mapId) ?? null : null;
    _broadcastBattle(record);
  }, [_broadcastBattle]);

  const deleteBattleMap = useCallback((mapId: string): void => {
    const wasActive = sessionRef.current.activeBattleMapId === mapId;
    dispatch({ type: 'DELETE_BATTLE_MAP', mapId });
    if (wasActive) _broadcastBattle(null);
  }, [_broadcastBattle]);

  const updateBattleMap = useCallback((mapId: string, patch: Partial<BattleMap>): void => {
    dispatch({ type: 'UPDATE_BATTLE_MAP', mapId, patch });
    const cur = sessionRef.current;
    if (cur.activeBattleMapId !== mapId) return;
    const rec = cur.battleMaps.find(b => b.map.id === mapId);
    if (rec) _broadcastBattle({ ...rec, map: { ...rec.map, ...patch } });
  }, [_broadcastBattle]);

  const setBattleTokens = useCallback((mapId: string, tokens: MapToken[]): void => {
    dispatch({ type: 'SET_BATTLE_TOKENS', mapId, tokens });
    const cur = sessionRef.current;
    if (cur.activeBattleMapId !== mapId) return;
    const rec = cur.battleMaps.find(b => b.map.id === mapId);
    if (rec) _broadcastBattle({ ...rec, tokens });
  }, [_broadcastBattle]);

  const moveBattleToken = useCallback((tokenId: string, x: number, y: number): void => {
    const cur = sessionRef.current;
    dispatch({ type: 'MOVE_BATTLE_TOKEN', tokenId, x, y });
    if (cur.role === 'host') {
      hostRef.current?.broadcast({ type: 'TOKEN_MOVE', tokenId, x, y } satisfies SessionMessage);
      const rec = cur.activeBattleMapId ? cur.battleMaps.find(b => b.map.id === cur.activeBattleMapId) : null;
      if (rec) {
        const tokens = rec.tokens.map(t => t.id === tokenId ? { ...t, x, y } : t);
        hostRef.current?.updateSnapshot({ ..._getSnapshot(), battle: { ...rec, tokens } });
      }
    } else {
      // Movimento otimista local; o host valida a posse e retransmite aos demais
      guestRef.current?.send({ type: 'TOKEN_MOVE', tokenId, x, y });
    }
  }, [_getSnapshot]);

  const setFogCells = useCallback((mapId: string, revealed: FogCell[]): void => {
    dispatch({ type: 'SET_FOG', mapId, revealed });
    const cur = sessionRef.current;
    if (cur.activeBattleMapId !== mapId) return;
    const rec = cur.battleMaps.find(b => b.map.id === mapId);
    if (!rec) return;
    hostRef.current?.broadcast({ type: 'FOG_UPDATE', revealed } satisfies SessionMessage);
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), battle: { ...rec, revealed } });
  }, [_getSnapshot]);

  const pushBattleMapImage = useCallback(async (imageRefId: string, mime: string, buffer: ArrayBuffer): Promise<void> => {
    if (!hostRef.current) return;
    const targets = sessionRef.current.peers.filter(p => p.connected).map(p => p.peerId);
    if (targets.length === 0) return;
    const initial: Record<string, number> = {};
    for (const pid of targets) initial[pid] = 0;
    setMapTransferProgress(initial);
    await hostRef.current.pushMapImage(
      imageRefId,
      mime,
      buffer,
      (peerId, sent, total) => {
        setMapTransferProgress(prev => ({ ...prev, [peerId]: sent / total }));
      },
      targets,
    );
    setTimeout(() => setMapTransferProgress({}), 3000);
  }, []);

  // ── Roster de NPCs (local ao mestre, nunca sincronizado) ────────────────────

  const addNpc = useCallback((npc: Omit<SessionNpc, 'id'>): void => {
    dispatch({
      type: 'ADD_NPC',
      npc: { ...npc, id: 'npc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) },
    });
  }, []);

  const updateNpc = useCallback((id: string, patch: Partial<SessionNpc>): void => {
    dispatch({ type: 'UPDATE_NPC', id, patch });
  }, []);

  const deleteNpc = useCallback((id: string): void => {
    dispatch({ type: 'DELETE_NPC', id });
  }, []);

  // ── Audio helpers ───────────────────────────────────────────────────────────

  const playAudioTrack = useCallback(async (trackId: string, options: PlayOptions = {}): Promise<void> => {
    try {
      await audioManager.play(trackId, options);
    } catch (err) {
      console.warn('[Audio] play failed:', err);
      return;
    }
    const vol = options.volume ?? 0.8;
    const loop = options.loop ?? true;
    dispatch({ type: 'SET_AUDIO_TRACK', trackId, state: { playing: true, volume: vol, loop } });
    const cue: SessionMessage = {
      type: 'AUDIO_CUE', trackId, action: 'play', volume: vol, loop, sources: options.sources,
    };
    hostRef.current?.broadcast(cue);
    const snapshot = _getSnapshot();
    snapshot.audioState.active[trackId] = { playing: true, volume: vol, loop };
    hostRef.current?.updateSnapshot(snapshot);
  }, [_getSnapshot]);

  const stopAudioTrack = useCallback((trackId: string): void => {
    audioManager.stop(trackId);
    dispatch({ type: 'CLEAR_AUDIO_TRACK', trackId });
    hostRef.current?.broadcast({ type: 'AUDIO_CUE', trackId, action: 'stop' });
    const snapshot = _getSnapshot();
    delete snapshot.audioState.active[trackId];
    hostRef.current?.updateSnapshot(snapshot);
  }, [_getSnapshot]);

  const setAudioVolume = useCallback((trackId: string, volume: number): void => {
    audioManager.setVolume(trackId, volume);
    dispatch({ type: 'SET_AUDIO_TRACK', trackId, state: { playing: true, volume, loop: true } });
    hostRef.current?.broadcast({ type: 'AUDIO_CUE', trackId, action: 'volume', volume });
  }, []);

  const crossfadeAudio = useCallback(async (
    fromId: string,
    toId: string,
    durationMs: number,
    toOptions: PlayOptions = {},
  ): Promise<void> => {
    try {
      await audioManager.crossfade(fromId, toId, durationMs, toOptions);
    } catch (err) {
      console.warn('[Audio] crossfade failed:', err);
      return;
    }
    const vol = toOptions.volume ?? 0.8;
    const loop = toOptions.loop ?? true;
    dispatch({ type: 'CLEAR_AUDIO_TRACK', trackId: fromId });
    dispatch({ type: 'SET_AUDIO_TRACK', trackId: toId, state: { playing: true, volume: vol, loop } });
    hostRef.current?.broadcast({ type: 'AUDIO_CUE', trackId: fromId, action: 'stop' });
    hostRef.current?.broadcast({ type: 'AUDIO_CUE', trackId: toId, action: 'play', volume: vol, loop, sources: toOptions.sources });
    const snapshot = _getSnapshot();
    delete snapshot.audioState.active[fromId];
    snapshot.audioState.active[toId] = { playing: true, volume: vol, loop };
    hostRef.current?.updateSnapshot(snapshot);
  }, [_getSnapshot]);

  const pushAudioAsset = useCallback(async (
    assetId: string,
    meta: { label: string; kind: 'ambient' | 'sfx'; mime: string },
    buffer: ArrayBuffer,
    peerIds?: string[],
  ): Promise<void> => {
    if (!hostRef.current) return;
    const targets = peerIds ?? sessionRef.current.peers.filter(p => p.connected).map(p => p.peerId);
    if (targets.length === 0) return;

    // Inicializa progresso
    const initial: Record<string, number> = {};
    for (const pid of targets) initial[pid] = 0;
    setAudioTransferProgress(prev => ({ ...prev, [assetId]: initial }));

    await hostRef.current.pushAudioAsset(
      assetId,
      meta,
      buffer,
      (peerId, sent, total) => {
        setAudioTransferProgress(prev => ({
          ...prev,
          [assetId]: { ...(prev[assetId] ?? {}), [peerId]: sent / total },
        }));
      },
      targets,
    );

    // Limpa progresso após 3 s
    setTimeout(() => {
      setAudioTransferProgress(prev => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
    }, 3000);
  }, []);

  const unlockAudio = useCallback((): void => {
    audioManager.unlock();
  }, []);

  // onPeersChange (definido dentro de openSession) precisa de assignCharacter,
  // que só existe depois — a ref fecha o ciclo sem reordenar as declarações
  assignCharacterRef.current = assignCharacter;

  // Auto-save da sessão retomável: debounce após qualquer mudança relevante do host
  useEffect(() => {
    if (session.role !== 'host' || !sessionMetaRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      _persistSessionNow();
    }, 1500);
    return () => {
      if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }
    };
  }, [session.role, session.battleMaps, session.activeBattleMapId, session.assignedCharacters, session.log, session.npcs, _persistSessionNow]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      audioManager.stopAll();
      hostRef.current?.destroy();
      guestRef.current?.destroy();
    };
  }, []);

  return (
    <SessionContext.Provider value={{
      session,
      audioAssetsVersion,
      audioTransferProgress,
      mapTransferProgress,
      activeSessionName,
      openSession,
      joinSession,
      closeSession,
      sendMessage,
      broadcastFromHost,
      rollDice,
      startCombat,
      endCombat,
      advanceTurn,
      applyHp,
      applyConditions,
      assignCharacter,
      createBattleMap,
      activateBattleMap,
      deleteBattleMap,
      updateBattleMap,
      setBattleTokens,
      moveBattleToken,
      setFogCells,
      pushBattleMapImage,
      addNpc,
      updateNpc,
      deleteNpc,
      playAudioTrack,
      stopAudioTrack,
      setAudioVolume,
      crossfadeAudio,
      pushAudioAsset,
      unlockAudio,
    }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSessionStore(): SessionContextType {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSessionStore must be used within SessionProvider');
  return ctx;
}
