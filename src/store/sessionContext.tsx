import {
  createContext, useContext, useReducer, useRef, useCallback, useEffect, useState,
  type ReactNode,
} from 'react';
import type {
  SessionState, SessionRole, PeerInfo, SessionSnapshot, LogEntry,
  CombatState, InitiativeEntry, AdvantageSide, AssignedCharacter, SessionRecord, SessionNpc, MapBreadcrumbItem,
  RosterEntry, JoinError, NotebookEntry,
} from '../types/session';
import type { SessionMessage } from '../net/protocol';
import { CONDITION_LABELS, type Character } from '../types/character';
import type { BattleMap, BattleMapRecord, MapToken, FogCell } from '../types/map';
import { DEFAULT_MAP_CATEGORIES } from '../types/map';
import { SessionHost } from '../net/SessionHost';
import { SessionGuest } from '../net/SessionGuest';
import { generateShortCode } from '../net/qr';
import { INITIAL_SESSION_STATE } from '../types/session';
import { audioManager, type PlayOptions } from '../utils/audio';
import { addAudioDB, type AudioMeta } from '../utils/audioStorage';
import { addMapImageDB, getMapImageDB } from '../utils/mapStorage';
import {
  upsertSessionDB, loadCharactersDB, loadNotebooksDB, upsertNotebookDB, loadCharacterDB, patchCharacterDB,
  addSheetChangeEntryDB,
  insertCharacterIfAbsentDB,
} from '../utils/storageDB';
import { emitSheetChange } from '../utils/sheetChangeEvents';
import { persistDB } from '../utils/db';
import { diffSheets, type SheetChangeEntry } from '../rules/sheetDiff';
import { emitCharacterSaved, onCharacterSaved } from '../utils/characterEvents';
import { onCustomContentChanged } from '../utils/customContentEvents';
import { getCustomLibrary } from '../utils/customContentStore';
import { parseContentLibrary } from '../session/contentLibrary';
import { emptyContent, type Content, type ContentData } from '../rules/content';
import { loadAvatars, makeAvatarThumb, type AvatarEntry } from '../utils/avatarStorage';
import { toAssignedCharacter } from '../utils/assignedCharacter';
import { createPinGuard } from '../session/pin';
import { buildRoster, decideJoin, createSerialQueue } from '../session/join';
import { applyPlayerSheetUpdate, playerSheetDiffers } from '../session/sheetPolicy';
import { applyBuild } from '../rules/engine';
import { decideBuilderSubmit } from '../session/builderSubmit';
import { createReservedCharacter } from '../domain/character-builder/reserve';
import { decidePlayerCreation, loadPlayerCreation, savePlayerCreation, clearPlayerCreation, newPlayerCreationId } from '../session/playerCreation';
import { loadMasterContent } from '../rules/masterContent';
import { newSheetEpoch, sheetVersionOf, shouldSendAvatar } from '../session/sheetVersion';
import {
  INITIAL_SHEET_SYNC, sheetOnRemote, sheetOnEdit, sheetTakeSend, sheetOnSaved, sheetOnReconnect, sheetOnLock,
  sheetDisplayed, isSheetPending, type SheetSync,
} from '../session/sheetSync';
import { sameJson } from '../session/sameJson';
import { acceptNotebookSave, notebookOnJoin, notebookOnEdit, notebookOnAck, type NotebookLocal } from '../session/notebook';
import { pickSnapshot } from '../session/snapshot';
import { stampSender } from '../session/sender';
import { isValidDiceRoll, diceLogText, diceLogExtra, MAX_ROLL_LABEL_LEN } from '../session/diceRoll';
import { toPlayerSheet, type PlayerSheet } from '../session/playerSheet';
import { normalizePlayerSheet } from '../session/normalizeCharacter';
import {
  loadCredentials, saveCredentials, clearCredentials, getDeviceId,
  loadNotebookDraft, saveNotebookDraft, clearNotebookDraft,
  saveSessionCode, forgetCharacter,
} from '../session/guestCredentials';
import { guestStorage, isPlayerMode } from '../session/playerDevice';
import { parseDiceRoll, type DiceResult } from '../session/dice';
import * as combatRules from '../session/combat';
import { nextReconnectAction, MAX_RECONNECT_ATTEMPTS, RECONNECT_DELAY_MS } from '../session/reconnect';

// Quem importa do store continua funcionando; a regra vive em session/dice (testável sem React)
export { parseDiceRoll, type DiceResult };

// Cadeia de ancestrais (id+nome) do mapId até a raiz, na ordem raiz → atual (Fase 13)
export function computeBreadcrumb(records: BattleMapRecord[], mapId: string | null): MapBreadcrumbItem[] {
  if (!mapId) return [];
  const byId = new Map(records.map(r => [r.map.id, r.map]));
  const chain: MapBreadcrumbItem[] = [];
  const seen = new Set<string>();
  let cur = byId.get(mapId);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift({ id: cur.id, name: cur.name });
    cur = cur.parentMapId ? byId.get(cur.parentMapId) : undefined;
  }
  return chain;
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
  | { type: 'JOIN_STARTED'; hostPeerId: string }
  | { type: 'JOIN'; hostPeerId: string; myPeerId: string; reconnecting: boolean }
  | { type: 'CONNECT_TIMEOUT' }
  | { type: 'SET_ROSTER'; roster: RosterEntry[] }
  | { type: 'JOIN_REJECTED'; error: JoinError }
  | { type: 'CLEAR_JOIN_ERROR' }
  | { type: 'SET_CONNECTION_STATUS'; status: SessionState['connectionStatus'] }
  | { type: 'SET_NOTEBOOKS'; entries: NotebookEntry[] }
  | { type: 'UPSERT_NOTEBOOK'; entry: NotebookEntry }
  | { type: 'SET_NOTEBOOK_LOCAL'; local: NotebookLocal | null }
  | { type: 'SET_SHEET_SYNC'; mySheet: PlayerSheet | null; notice: string | null }
  | { type: 'SET_MY_SHEET_UNLOCKED'; unlocked: boolean }
  | { type: 'SET_CUSTOM_CONTENT'; data: ContentData | null }
  | { type: 'SET_SHEET_UNLOCKED'; characterId: string; unlocked: boolean }
  | { type: 'SET_MY_PEER_ID'; peerId: string }
  | { type: 'SET_PEERS'; peers: PeerInfo[] }
  | { type: 'APPLY_SNAPSHOT'; snapshot: SessionSnapshot }
  | { type: 'ASSIGN_CHARACTER'; peerId: string; characterId: string | null; character: AssignedCharacter | null }
  | { type: 'ADD_LOG'; entry: LogEntry }
  | { type: 'SET_ROLE'; role: SessionRole }
  | { type: 'SET_COMBAT'; combat: CombatState }
  | { type: 'UPDATE_ENTRY'; entryId: string; patch: Partial<InitiativeEntry> }
  | { type: 'SET_AUDIO_TRACK'; trackId: string; state: { playing: boolean; volume: number; loop: boolean } }
  | { type: 'CLEAR_AUDIO_TRACK'; trackId: string }
  | { type: 'RESTORE_SESSION'; battleMaps: BattleMapRecord[]; activeBattleMapId: string | null; log: LogEntry[]; npcs: SessionNpc[]; mapCategories: string[]; sheetUnlocked: Record<string, boolean> }
  | { type: 'ADD_BATTLE_MAP'; record: BattleMapRecord }
  | { type: 'DELETE_BATTLE_MAP'; mapId: string }
  | { type: 'SET_ACTIVE_BATTLE_MAP'; mapId: string | null }
  | { type: 'UPDATE_BATTLE_MAP'; mapId: string; patch: Partial<BattleMap> }
  | { type: 'SET_BATTLE_TOKENS'; mapId: string; tokens: MapToken[] }
  | { type: 'MOVE_BATTLE_TOKEN'; tokenId: string; x: number; y: number }
  | { type: 'SET_FOG'; mapId: string; revealed: FogCell[] }
  | { type: 'APPLY_BATTLE'; battle: BattleMapRecord | null; breadcrumb: MapBreadcrumbItem[] }
  | { type: 'ADD_MAP_CATEGORY'; category: string }
  | { type: 'ADD_NPC'; npc: SessionNpc }
  | { type: 'UPDATE_NPC'; id: string; patch: Partial<SessionNpc> }
  | { type: 'DELETE_NPC'; id: string }
  | { type: 'MIGRATE_PEER'; oldPeerId: string; newPeerId: string }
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

// Nome legível para logar HP/condição — entryId é peerId (jogador) ou id de InitiativeEntry (NPC ad-hoc)
function resolveEntryName(
  state: Pick<SessionState, 'combat' | 'assignedCharacters'>,
  entryId: string,
): string {
  return state.combat.entries.find(e => e.id === entryId)?.name
    ?? state.assignedCharacters[entryId]?.name
    ?? 'Personagem';
}

// Sessões retomadas de antes de MapToken.locked/avatarDataUrl (Fase 11) ou
// BattleMap.parentMapId/category/markers (Fase 13) existirem: aplica defaults
function normalizeBattleMaps(records: BattleMapRecord[]): BattleMapRecord[] {
  return records.map(r => ({
    ...r,
    map: {
      ...r.map,
      parentMapId: r.map.parentMapId ?? null,
      category: r.map.category ?? DEFAULT_MAP_CATEGORIES[0],
      markers: r.map.markers ?? [],
    },
    tokens: r.tokens.map(t => ({
      ...t,
      locked: t.locked ?? false,
      avatarDataUrl: t.avatarDataUrl ?? null,
    })),
  }));
}

// Reconexão graciosa: PeerJS atribui um peerId novo a cada conexão, então quando o
// SessionHost reconhece "o mesmo jogador voltou" (por nome), tudo que referenciava o
// peerId antigo precisa apontar para o novo — ficha atribuída, entrada de iniciativa
// (id === peerId para jogadores, ver InitiativeTracker.openSetup) e o dono do token no mapa
function migratePeerId(
  state: Pick<SessionState, 'assignedCharacters' | 'combat' | 'battleMaps'>,
  oldPeerId: string,
  newPeerId: string,
): { assignedCharacters: Record<string, AssignedCharacter>; combat: CombatState; battleMaps: BattleMapRecord[] } {
  const assignedCharacters = { ...state.assignedCharacters };
  const char = assignedCharacters[oldPeerId];
  if (char) {
    delete assignedCharacters[oldPeerId];
    assignedCharacters[newPeerId] = char;
  }

  const entries = state.combat.entries.map(e =>
    e.peerId === oldPeerId ? { ...e, id: newPeerId, peerId: newPeerId } : e,
  );
  const combat: CombatState = { ...state.combat, entries };

  const battleMaps = state.battleMaps.map(b => ({
    ...b,
    tokens: b.tokens.map(t => t.peerId === oldPeerId ? { ...t, peerId: newPeerId } : t),
  }));

  return { assignedCharacters, combat, battleMaps };
}

function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'OPEN':
      return { ...INITIAL_SESSION_STATE, role: 'host', myPeerId: action.code, hostPeerId: action.code };
    case 'JOIN_STARTED':
      // Antes do peer abrir no broker: já mostra "Conectando…" e dá ao CONNECT_TIMEOUT onde cair
      return { ...INITIAL_SESSION_STATE, role: 'guest', hostPeerId: action.hostPeerId, connectionStatus: 'connecting' };
    case 'JOIN':
      // Reconexão mantém mapa/ficha/log na tela; só troca o peerId e sinaliza o estado
      if (action.reconnecting && state.role === 'guest') {
        return { ...state, hostPeerId: action.hostPeerId, myPeerId: action.myPeerId, connectionStatus: 'reconnecting' };
      }
      return {
        ...INITIAL_SESSION_STATE,
        role: 'guest',
        hostPeerId: action.hostPeerId,
        myPeerId: action.myPeerId,
        connectionStatus: 'connecting',
      };
    case 'SET_ROSTER':
      return { ...state, roster: action.roster, connectionStatus: 'choosing' };
    case 'JOIN_REJECTED':
      return {
        ...state,
        joinError: action.error,
        connectionStatus: action.error.reason === 'full' ? 'failed' : 'choosing',
      };
    case 'CLEAR_JOIN_ERROR':
      return { ...state, joinError: null };
    case 'SET_NOTEBOOKS':
      return { ...state, notebooks: Object.fromEntries(action.entries.map(e => [e.characterId, e])) };
    case 'UPSERT_NOTEBOOK':
      return { ...state, notebooks: { ...state.notebooks, [action.entry.characterId]: action.entry } };
    case 'SET_NOTEBOOK_LOCAL':
      return { ...state, notebook: action.local };
    case 'SET_SHEET_SYNC':
      return { ...state, mySheet: action.mySheet, sheetNotice: action.notice };
    case 'SET_CUSTOM_CONTENT':
      return { ...state, customContent: action.data };
    case 'SET_MY_SHEET_UNLOCKED':
      return { ...state, mySheetUnlocked: action.unlocked };
    case 'SET_SHEET_UNLOCKED':
      return { ...state, sheetUnlocked: { ...state.sheetUnlocked, [action.characterId]: action.unlocked } };
    case 'SET_CONNECTION_STATUS':
      return state.role === 'guest' ? { ...state, connectionStatus: action.status } : state;
    case 'CONNECT_TIMEOUT':
      // Só rebaixa para 'failed' se ainda não tiver conectado — evita corrida com um
      // JOIN_ACCEPTED que chegue bem na hora em que o timeout dispara
      return state.connectionStatus === 'connected' || state.connectionStatus === 'choosing'
        ? state
        : { ...state, connectionStatus: 'failed' };
    case 'SET_MY_PEER_ID':
      return { ...state, myPeerId: action.peerId };
    case 'SET_PEERS':
      return { ...state, peers: action.peers };
    case 'APPLY_SNAPSHOT': {
      // Só os campos públicos — nunca deixar um snapshot sobrescrever papel, peerId ou estado local
      const { battle, breadcrumb, ...rest } = pickSnapshot(action.snapshot);
      const myPeerId = state.myPeerId;
      const myPeer = myPeerId ? action.snapshot.peers.find(p => p.peerId === myPeerId) : undefined;
      return {
        ...state,
        ...rest,
        combat: combatRules.normalizeCombat(rest.combat),
        connectionStatus: 'connected',
        joinError: null,
        myPlayerName: myPeer?.playerName ?? state.myPlayerName,
        battleMaps: battle ? [battle] : [],
        activeBattleMapId: battle?.map.id ?? null,
        breadcrumb: breadcrumb ?? [],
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
        myPlayerName: action.peerId === state.myPeerId && action.character ? action.character.name : state.myPlayerName,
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
        mapCategories: action.mapCategories,
        sheetUnlocked: action.sheetUnlocked,
      };
    case 'ADD_BATTLE_MAP':
      return {
        ...state,
        battleMaps: [...state.battleMaps, action.record],
        activeBattleMapId: action.record.map.id,
      };
    case 'DELETE_BATTLE_MAP': {
      // Filhos do mapa excluído viram raiz (parentMapId: null) — nenhum mapa é perdido
      const battleMaps = state.battleMaps
        .filter(b => b.map.id !== action.mapId)
        .map(b => b.map.parentMapId === action.mapId ? { ...b, map: { ...b.map, parentMapId: null } } : b);
      return {
        ...state,
        battleMaps,
        activeBattleMapId: state.activeBattleMapId === action.mapId ? null : state.activeBattleMapId,
      };
    }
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
        breadcrumb: action.breadcrumb,
      };
    case 'ADD_MAP_CATEGORY':
      return state.mapCategories.includes(action.category)
        ? state
        : { ...state, mapCategories: [...state.mapCategories, action.category] };
    case 'ADD_NPC':
      return { ...state, npcs: [...state.npcs, action.npc] };
    case 'UPDATE_NPC':
      return { ...state, npcs: state.npcs.map(n => n.id === action.id ? { ...n, ...action.patch } : n) };
    case 'DELETE_NPC':
      return { ...state, npcs: state.npcs.filter(n => n.id !== action.id) };
    case 'MIGRATE_PEER': {
      const { assignedCharacters, combat, battleMaps } = migratePeerId(state, action.oldPeerId, action.newPeerId);
      return { ...state, assignedCharacters, combat, battleMaps };
    }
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

export type BuilderReply =
  | { kind: 'saved'; submissionId: string }
  | { kind: 'rejected'; submissionId: string; reason: string; messages: string[] };

interface SessionContextType {
  session: SessionState;
  audioAssetsVersion: number;
  audioTransferProgress: Record<string, Record<string, number>>;
  mapTransferProgress: Record<string, number>;
  activeSessionName: string | null;
  openSession: (options?: OpenSessionOptions) => string;
  // auto: credenciais salvas (reconexão / F5) — entra direto sem mostrar a lista
  joinSession: (hostId: string, auto?: { characterId: string; pin: string }) => void;
  chooseCharacter: (characterId: string, pin: string) => void;
  startPlayerCharacter: (pin: string) => void;
  playerCreationError: string | null;
  closeSession: () => void;
  sendMessage: (msg: SessionMessage) => void;
  broadcastFromHost: (msg: SessionMessage, excludePeer?: string) => void;
  rollDice: (notation: string, label?: string) => DiceResult | null;
  sendChatMessage: (text: string) => void;
  sendPlayerAction: (text: string) => void;
  // Caderno do jogador (guest → host); rev volta no NOTEBOOK_SAVED
  editNotebook: (text: string) => void;
  // Ficha do jogador (guest → host): envio ~800 ms após a última edição, um envio em voo por vez.
  // session.mySheet já mostra a edição local; session.mySheetUnlocked/sheetNotice vêm do host
  editMySheet: (sheet: PlayerSheet) => void;
  dismissSheetNotice: () => void;
  // Criação guiada (guest → host): devolve false sem conexão aberta (o rascunho fica no aparelho)
  submitBuilder: (msg: Omit<Extract<SessionMessage, { type: 'BUILDER_SUBMIT' }>, 'type'>) => boolean;
  // Última resposta do host a um BUILDER_SUBMIT
  builderReply: BuilderReply | null;
  // Edição da ficha ainda não confirmada pelo host
  sheetSaving: boolean;
  // Cadeado da ficha (host): liberada = o jogador edita tudo menos o que o mestre controla
  setSheetUnlocked: (characterId: string, unlocked: boolean) => void;
  // Combat (host only)
  // Combate por turnos (host): toda ação passa por src/session/combat.ts e vai inteira em COMBAT_STATE
  combatSetup: (entries: InitiativeEntry[], side: AdvantageSide | null) => void;
  combatEndAdvantage: () => void;
  combatRollNpcs: () => void;
  combatSetInitiative: (entryId: string, total: number | null) => void;
  combatBegin: () => void;
  combatNext: () => void;
  combatMove: (entryId: string, toIndex: number) => void;
  combatRemove: (entryId: string) => void;
  combatAddLate: (entry: InitiativeEntry) => void;
  endCombat: () => void;
  // Mestre marca/desmarca o pronto de um jogador; com combate em andamento, pronto = entra no fim da fila
  setPeerReadyAsMaster: (peerId: string, ready: boolean) => void;
  // Jogador envia a própria iniciativa (fase rolling)
  sendInitiativeRoll: (total: number) => void;
  applyHp: (entryId: string, hp: number) => void;
  applyConditions: (entryId: string, conditions: string[]) => void;
  assignCharacter: (peerId: string, characterId: string | null, character: AssignedCharacter | null) => void;
  // Sala de espera (guest) / limpeza manual de peer (host)
  setReady: (ready: boolean) => void;
  removePeer: (peerId: string) => void;
  // Grid de batalha (Fase 9)
  createBattleMap: (map: BattleMap, tokens?: MapToken[]) => void;
  activateBattleMap: (mapId: string | null) => void;
  deleteBattleMap: (mapId: string) => void;
  updateBattleMap: (mapId: string, patch: Partial<BattleMap>) => void;
  setBattleTokens: (mapId: string, tokens: MapToken[]) => void;
  moveBattleToken: (tokenId: string, x: number, y: number) => void;
  setFogCells: (mapId: string, revealed: FogCell[]) => void;
  pushBattleMapImage: (imageRefId: string, mime: string, buffer: ArrayBuffer, peerIds?: string[]) => Promise<void>;
  // Mapas hierárquicos (Fase 13): navegação do mestre entre mapa-pai/filho via marcador
  navigateToMap: (mapId: string) => void;
  addMapCategory: (category: string) => void;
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
  // Rastreia quais imageRefId de mapa cada peer já recebeu (Fase 13) — evita reenviar a
  // mesma imagem repetidamente ao navegar entre mapas já vistos; perdido ao recarregar a
  // página do host (aceitável: pior caso é reenviar, nunca falhar em enviar)
  const sentImageRefIdsRef = useRef<Map<string, Set<string>>>(new Map());
  // _commitCombat é definida depois de openSession — ref para o handler de INITIATIVE_ROLL
  const commitCombatRef = useRef<((next: CombatState, logText?: string) => void) | null>(null);
  // _ensureImageSent é definida depois de openSession — ref para uso no onPeersChange
  const ensureImageSentRef = useRef<((imageRefId: string) => Promise<void>) | null>(null);

  // ── Reconexão graciosa (guest) ───────────────────────────────────────────────
  // true só quando o próprio guest pediu para sair (closeSession) — distingue de uma queda de rede
  const intentionalDisconnectRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // joinSession é definida mais abaixo — ref para poder chamá-la de dentro do próprio onDisconnect
  const joinSessionRef = useRef<((hostId: string, auto?: { characterId: string; pin: string }) => void) | null>(null);
  // Personagem+PIN da tentativa em andamento — vira credencial salva quando o host aceita
  const pendingChoiceRef = useRef<{ characterId: string; pin: string; auto: boolean } | null>(null);
  const reconnectNowRef = useRef<((hostId: string) => void) | null>(null);
  // Fonte da verdade do caderno do guest (o estado React pode estar um render atrás entre teclas)
  const notebookRef = useRef<NotebookLocal | null>(null);
  const notebookTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setNotebookLocal = useCallback((local: NotebookLocal | null) => {
    notebookRef.current = local;
    dispatch({ type: 'SET_NOTEBOOK_LOCAL', local });
  }, []);
  // Ficha do guest: mesma ideia do caderno — a ref é a fonte da verdade entre renders
  const sheetSyncRef = useRef<SheetSync>(INITIAL_SHEET_SYNC);
  const sheetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sheetSaving, setSheetSaving] = useState(false);
  const [builderReply, setBuilderReply] = useState<BuilderReply | null>(null);
  const [playerCreationError, setPlayerCreationError] = useState<string | null>(null);
  const setSheetSync = useCallback((next: SheetSync) => {
    sheetSyncRef.current = next;
    dispatch({ type: 'SET_SHEET_SYNC', mySheet: sheetDisplayed(next), notice: next.notice });
    setSheetSaving(isSheetPending(next));
  }, []);
  const resetSheetSync = useCallback(() => {
    if (sheetTimerRef.current) { clearTimeout(sheetTimerRef.current); sheetTimerRef.current = null; }
    setSheetSync(INITIAL_SHEET_SYNC);
  }, [setSheetSync]);
  // Envia a edição pendente se nada estiver em voo; a imagem do avatar não volta ao host
  const sendPendingSheet = useCallback(() => {
    const guest = guestRef.current;
    if (!guest?.isOpen()) return;
    const { state, msg } = sheetTakeSend(sheetSyncRef.current);
    if (!msg) return;
    setSheetSync(state);
    const { avatarDataUrl: _avatar, ...sheet } = msg.sheet;
    guest.send({ type: 'SHEET_UPDATE', sheet, baseVersion: msg.baseVersion, rev: msg.rev });
  }, [setSheetSync]);

  // ── Sessão retomável (Fase 9.5) — só existe quando o host abriu com worldId ──
  const sessionMetaRef = useRef<{ id: string; worldId: string; name: string; code: string; createdAt: string } | null>(null);
  // Entrada por personagem + PIN (Fase 15) — estado só do host, em memória
  const pinGuardRef = useRef(createPinGuard());
  const thumbCacheRef = useRef<Map<string, string>>(new Map());
  // Ficha aceita no JOIN_REQUEST, consumida pelo onJoined logo depois (evita reler o SQLite)
  const acceptedCharsRef = useRef<Map<string, Character>>(new Map());
  // Ficha do jogador (host): versão por characterId (sobe a cada gravação do mestre ou do jogador;
  // começa da época desta abertura — ver sheetVersion.ts), avatarId já mandado a cada ficha,
  // cadeado espelhado em ref (o SHEET_UPDATE não pode ler um estado um render atrás) e fila própria
  const sheetVersionsRef = useRef<Map<string, number>>(new Map());
  const sheetEpochRef = useRef(newSheetEpoch());
  const sentAvatarRef = useRef<Map<string, string | null>>(new Map());
  const sheetUnlockedRef = useRef<Record<string, boolean>>({});
  const sheetQueueRef = useRef(createSerialQueue());
  const masterSheetTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const hostWorldIdRef = useRef<string | null>(null);
  // assignCharacter é definido depois de openSession — ref para uso no onJoined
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
        mapCategories: cur.mapCategories,
        log: cur.log.slice(0, 100),
        npcs: cur.npcs,
        sheetUnlocked: cur.sheetUnlocked,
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

  // Definido antes dos helpers de ficha, que montam o snapshot ao atualizar o resumo
  const _getSnapshot = useCallback((): SessionSnapshot => {
    const { peers, assignedCharacters, combat, audioState, battleMaps, activeBattleMapId } = sessionRef.current;
    const battle = activeBattleMapId ? battleMaps.find(b => b.map.id === activeBattleMapId) ?? null : null;
    const breadcrumb = computeBreadcrumb(battleMaps, activeBattleMapId);
    return { peers, assignedCharacters, combat, audioState, battle, breadcrumb };
  }, []);

  // Host → dono: ficha completa (sem notas do mestre/PIN) na versão atual. A imagem do avatar só
  // vai na entrada (join) ou quando o avatar mudou desde o último envio
  const _sendMySheet = useCallback(async (
    peerId: string,
    char: Character,
    opts: { avatars?: AvatarEntry[]; join?: boolean; reason?: 'refused' } = {},
  ): Promise<void> => {
    const withAvatar = shouldSendAvatar({
      join: opts.join ?? false,
      lastSent: sentAvatarRef.current.get(char.id),
      avatarId: char.avatarId,
    });
    let avatarDataUrl: string | undefined;
    if (withAvatar && char.avatarId) {
      const list = opts.avatars ?? await loadAvatars().catch((): AvatarEntry[] => []);
      avatarDataUrl = list.find(a => a.id === char.avatarId)?.dataUrl;
    }
    const version = sheetVersionOf(sheetVersionsRef.current, char.id, sheetEpochRef.current);
    sheetVersionsRef.current.set(char.id, version);
    if (withAvatar) sentAvatarRef.current.set(char.id, char.avatarId ?? null);
    hostRef.current?.sendTo(peerId, {
      type: 'MY_SHEET',
      sheet: toPlayerSheet(char, avatarDataUrl),
      version,
      ...(withAvatar ? {} : { avatarOmitted: true }),
      ...(opts.reason ? { reason: opts.reason } : {}),
    });
  }, []);

  // Resumo público da ficha (assignedCharacters) atualizado sem a linha "vinculada" no log.
  // Só vai a todos quando o resumo mudou: texto de história, características ou descrição de magia
  // não entram nele, e o resumo carrega o avatar inteiro
  const _refreshAssigned = useCallback((char: Character, avatars: AvatarEntry[]) => {
    const peerId = hostRef.current?.peerForCharacter(char.id);
    if (!peerId) return;
    const character = toAssignedCharacter(char, avatars);
    const current = sessionRef.current.assignedCharacters[peerId];
    if (current && sameJson(current, character)) return;
    dispatch({ type: 'ASSIGN_CHARACTER', peerId, characterId: char.id, character });
    const snapshot = _getSnapshot();
    hostRef.current?.updateSnapshot({ ...snapshot, assignedCharacters: { ...snapshot.assignedCharacters, [peerId]: character } });
    hostRef.current?.broadcast({ type: 'ASSIGN_CHARACTER', peerId, characterId: char.id, character });
  }, [_getSnapshot]);

  // Registro de alterações (só o mestre vê): nunca vai ao snapshot nem a outro aparelho.
  // Falha aqui não pode derrubar o salvamento da ficha, por isso não propaga.
  const _recordSheetChanges = useCallback((worldId: string, before: Character, after: Character, content: Content | null) => {
    try {
      const changes = diffSheets(before, after, content);
      if (changes.length === 0) return;
      const entry: SheetChangeEntry = {
        id: `chg_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
        characterId: after.id,
        characterName: after.name,
        ts: new Date().toISOString(),
        changes,
        undone: [],
      };
      addSheetChangeEntryDB(worldId, entry).catch(console.warn);
      emitSheetChange(worldId, entry);
    } catch (err) {
      console.warn('[Ficha] falha ao registrar a alteração:', err);
    }
  }, []);

  // SHEET_UPDATE (host): o personagem é sempre o do remetente; a política decide o que entra.
  // Toda mensagem tem resposta (SHEET_SAVED ou MY_SHEET), senão o "Salvando…" do celular não sai
  const _handleSheetUpdate = useCallback((
    from: string,
    msg: Extract<SessionMessage, { type: 'SHEET_UPDATE' }>,
    worldId: string | null,
  ): Promise<void> => sheetQueueRef.current(async () => {
    const peer = hostRef.current?.getPeerInfo(from);
    if (!peer || !peer.characterId) {
      console.warn('[Ficha] SHEET_UPDATE de quem não tem personagem:', from);
      return;
    }
    const characterId = peer.characterId;
    const versions = sheetVersionsRef.current;
    const versionNow = () => sheetVersionOf(versions, characterId, sheetEpochRef.current);
    // Depois de um await o jogador pode ter reconectado com outro peerId
    const target = () => hostRef.current?.peerForCharacter(characterId) ?? from;
    const resendStored = async (reason?: 'refused') => {
      const stored = await loadCharacterDB(characterId);
      if (!stored) {
        console.warn('[Ficha] personagem não encontrado para responder ao jogador:', characterId);
        return;
      }
      await _sendMySheet(target(), stored, { reason });
    };
    // Recusa: a versão sobe para o celular descartar a edição (na mesma versão ele a reenviaria).
    // 'refused' = dados inválidos (o celular mostra o aviso próprio, não o de "o mestre atualizou")
    const refuse = async (reason?: 'refused') => {
      versions.set(characterId, versionNow() + 1);
      await resendStored(reason);
    };
    try {
      if (typeof msg.rev !== 'number' || !Number.isFinite(msg.rev)) {
        await refuse('refused');
        return;
      }
      if (!peer.connected || !worldId) {
        await refuse();
        return;
      }
      const current = versionNow();
      // Edição feita sobre uma versão velha: o mestre prevalece, o celular volta à guardada
      if (msg.baseVersion !== current) { await resendStored(); return; }
      // Conteúdo do livro para recalcular (CA e ataques do que foi equipado). Sem ele, a calculadora
      // não roda: com conteúdo parcial ela apagaria os itens automáticos. O celular já recalculou antes de mandar.
      const content = await loadMasterContent(worldId);
      let stale = false;
      let invalid = false;
      // A ficha guardada antes desta gravação: base do registro de alterações
      const captured: { before: Character | null } = { before: null };
      const saved = await patchCharacterDB(characterId, stored => {
        if (stored.worldId !== worldId) return null;
        // O mestre gravou enquanto este pedido esperava a fila (a versão já mudou)
        if (versionNow() !== current) { stale = true; return null; }
        // Lido aqui dentro: o mestre pode ter mexido no cadeado enquanto este pedido esperava
        const next = applyPlayerSheetUpdate(stored, msg.sheet, sheetUnlockedRef.current[characterId] ?? false);
        if (!next) { invalid = true; return null; }
        captured.before = structuredClone(stored);
        return content && next.build ? applyBuild(next, content) : next;
      });
      if (!saved) {
        if (stale) await resendStored();
        else await refuse(invalid ? 'refused' : undefined);
        return;
      }
      const version = versionNow() + 1;
      versions.set(characterId, version);
      hostRef.current?.sendTo(from, { type: 'SHEET_SAVED', rev: msg.rev, version });
      const avatars = await loadAvatars().catch((): AvatarEntry[] => []);
      // A política cortou, limitou ou ignorou algo: o celular recebe a gravada
      if (playerSheetDiffers(saved, msg.sheet)) await _sendMySheet(target(), saved, { avatars });
      _refreshAssigned(saved, avatars);
      emitCharacterSaved(saved, 'player');
      if (captured.before) _recordSheetChanges(worldId, captured.before, saved, content);
    } catch (err) {
      console.warn('[Ficha] falha ao gravar a ficha do jogador:', err);
      await refuse();
    }
  }), [_sendMySheet, _refreshAssigned, _recordSheetChanges]);

  // BUILDER_SUBMIT (host): criação guiada da ficha reservada. O personagem vem da conexão; o rascunho
  // só traz escolhas e a ficha é recalculada aqui. Gravação numa vez só, idempotente pelo submissionId
  const _handleBuilderSubmit = useCallback((
    from: string,
    msg: Extract<SessionMessage, { type: 'BUILDER_SUBMIT' }>,
    worldId: string | null,
  ): Promise<void> => sheetQueueRef.current(async () => {
    const submissionId = typeof msg.submissionId === 'string' ? msg.submissionId.slice(0, 80) : '';
    const reject = (reason: string, messages: string[]) =>
      hostRef.current?.sendTo(from, { type: 'BUILDER_REJECTED', submissionId, reason, messages });
    const peer = hostRef.current?.getPeerInfo(from);
    if (!peer?.characterId || !peer.connected || !worldId) {
      reject('not_reserved', ['Você não está com uma ficha reservada nesta sessão.']);
      return;
    }
    const characterId = peer.characterId;
    try {
      const content = await loadMasterContent(worldId);
      let decision: ReturnType<typeof decideBuilderSubmit> | null = null;
      const saved = await patchCharacterDB(characterId, stored => {
        if (stored.worldId !== worldId) return null;
        decision = decideBuilderSubmit(stored, msg, content);
        return decision.kind === 'saved' && !decision.idempotent ? decision.character : null;
      });
      const d = decision as ReturnType<typeof decideBuilderSubmit> | null;
      if (!d) { reject('not_reserved', ['Ficha não encontrada no computador do mestre.']); return; }
      if (d.kind === 'rejected') { reject(d.reason, d.messages); return; }
      // Inclusive no reenvio idempotente após falha de persistência: só confirma o recibo durável.
      await persistDB(true);
      const char = saved ?? d.character;
      if (saved) {
        const versions = sheetVersionsRef.current;
        versions.set(characterId, sheetVersionOf(versions, characterId, sheetEpochRef.current) + 1);
      }
      const target = hostRef.current?.peerForCharacter(characterId) ?? from;
      hostRef.current?.sendTo(target, { type: 'BUILDER_SAVED', submissionId });
      const avatars = await loadAvatars().catch((): AvatarEntry[] => []);
      await _sendMySheet(target, char, { avatars, join: true });
      if (saved) {
        _refreshAssigned(saved, avatars);
        emitCharacterSaved(saved, 'player');
        _addLog('system', 'Sistema', 'system', `${saved.name} foi criado pelo guia (${[saved.race, saved.class].filter(Boolean).join(' · ')}, nível 1).`);
      }
    } catch (err) {
      console.warn('[Guia] falha ao gravar a criação guiada:', err);
      reject('error', ['O computador do mestre não conseguiu gravar. Seu rascunho continua salvo; tente de novo.']);
    }
  }), [_sendMySheet, _refreshAssigned, _addLog]);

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
    pinGuardRef.current = createPinGuard();
    thumbCacheRef.current = new Map();
    acceptedCharsRef.current = new Map();
    sheetVersionsRef.current = new Map();
    sheetEpochRef.current = newSheetEpoch();
    sentAvatarRef.current = new Map();
    sheetUnlockedRef.current = { ...(resume?.data.sheetUnlocked ?? {}) };
    sheetQueueRef.current = createSerialQueue();
    for (const t of masterSheetTimersRef.current.values()) clearTimeout(t);
    masterSheetTimersRef.current = new Map();
    hostWorldIdRef.current = worldId;

    const normalizedBattleMaps = resume ? normalizeBattleMaps(resume.data.battleMaps) : [];
    const resumedBattle = resume?.data.activeBattleMapId
      ? normalizedBattleMaps.find(b => b.map.id === resume.data.activeBattleMapId) ?? null
      : null;

    const initialSnapshot: SessionSnapshot = {
      peers: [],
      assignedCharacters: {},
      combat: combatRules.IDLE_COMBAT,
      audioState: { active: {} },
      battle: resumedBattle,
      breadcrumb: computeBreadcrumb(normalizedBattleMaps, resumedBattle?.map.id ?? null),
    };

    hostRef.current = new SessionHost(
      code,
      initialSnapshot,
      peers => {
        dispatch({ type: 'SET_PEERS', peers });
        // Sala de espera / reconexão: qualquer mudança na lista de peers (entrar, sair,
        // marcar pronto, reconectar) empurra um snapshot completo para todo mundo —
        // sem isso, guests já conectados nunca veem quem mais entrou (syncAll nunca era chamado)
        hostRef.current?.syncAll();
        // Late joiner / reconexão: garante que quem ainda não recebeu a imagem do mapa
        // ativo a receba, sem exigir o botão manual "Reenviar imagem" (Fase 13)
        const activeId = sessionRef.current.activeBattleMapId;
        const activeImageRefId = activeId
          ? sessionRef.current.battleMaps.find(b => b.map.id === activeId)?.map.imageRefId
          : null;
        if (activeImageRefId) void ensureImageSentRef.current?.(activeImageRefId);
      },
      (from, msg) => {
        if (msg.type === 'INITIATIVE_ROLL') {
          // A entrada é resolvida pela conexão; repetido, fora da fase ou inválido é descartado
          const cur = sessionRef.current.combat;
          const entry = cur.entries.find(e => e.peerId === from);
          if (!entry) return;
          const next = combatRules.recordInitiative(cur, entry.id, msg.total);
          if (next === cur) return;
          commitCombatRef.current?.(next, `${entry.name} rolou iniciativa ${msg.total}.`);
          return;
        }
        if (msg.type === 'DICE_ROLL' || msg.type === 'CHAT_MESSAGE' || msg.type === 'PLAYER_ACTION') {
          // Campos da rolagem vão direto para a tela de todos: descarta sem repassar nem logar
          if (msg.type === 'DICE_ROLL' && !isValidDiceRoll(msg)) return;
          const stamped = stampSender(msg, hostRef.current?.getPeerInfo(from));
          if (!stamped) return;
          msg = stamped;
          hostRef.current?.broadcast(msg, from);
          const logType = msg.type === 'DICE_ROLL' ? 'dice' : msg.type === 'CHAT_MESSAGE' ? 'chat' : 'action';
          const logText = msg.type === 'DICE_ROLL'
            ? diceLogText(msg.playerName, msg.notation, msg.total, msg.breakdown, msg.label)
            : `${msg.playerName}: ${msg.text}`;
          const diceExtra = msg.type === 'DICE_ROLL'
            ? diceLogExtra(msg.notation, msg.total, msg.breakdown, msg.label)
            : undefined;
          _addLog(msg.peerId, msg.playerName, logType, logText, diceExtra);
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
        if (msg.type === 'NOTEBOOK_SAVE' && worldId) {
          const accepted = acceptNotebookSave(hostRef.current?.getPeerInfo(from), msg.text);
          if (accepted) {
            const entry: NotebookEntry = { worldId, ...accepted, updatedAt: new Date().toISOString() };
            void upsertNotebookDB(entry)
              .then(() => {
                dispatch({ type: 'UPSERT_NOTEBOOK', entry });
                hostRef.current?.sendTo(from, { type: 'NOTEBOOK_SAVED', rev: msg.rev, updatedAt: entry.updatedAt });
              })
              .catch(console.warn);
          }
        }
        if (msg.type === 'SHEET_UPDATE') {
          void _handleSheetUpdate(from, msg, worldId).catch(console.warn);
        }
        if (msg.type === 'BUILDER_SUBMIT') {
          void _handleBuilderSubmit(from, msg, worldId).catch(console.warn);
        }
        if (msg.type === 'TOKEN_MOVE') {
          const cur = sessionRef.current;
          const rec = cur.activeBattleMapId ? cur.battleMaps.find(b => b.map.id === cur.activeBattleMapId) : null;
          const token = rec?.tokens.find(t => t.id === msg.tokenId);
          if (rec && token && token.peerId === from && !token.locked) {
            dispatch({ type: 'MOVE_BATTLE_TOKEN', tokenId: msg.tokenId, x: msg.x, y: msg.y });
            hostRef.current?.broadcast(msg, from);
            const movedTokens = rec.tokens.map(t => t.id === msg.tokenId ? { ...t, x: msg.x, y: msg.y } : t);
            hostRef.current?.updateSnapshot({
              ...pickSnapshot({ ...cur, battle: null }),
              battle: { ...rec, tokens: movedTokens },
            });
            _addLog('host', 'Sistema', 'action', `${token.name} moveu para a célula (${msg.x + 1}, ${msg.y + 1})`);
          }
        }
      },
      {
        onBuilderStart: async (request, connectedCount) => {
          if (!worldId) return { message: 'O mestre precisa abrir uma campanha para criar personagens.' };
          const chars = await loadCharactersDB(worldId);
          const decision = decidePlayerCreation(request, worldId, chars, connectedCount);
          if (decision.kind === 'rejected') return { message: decision.message };
          // Reenvio após perda da resposta/persistência: lê a mesma ficha, sem trocar seu PIN.
          const existing = chars.find(c => c.id === decision.characterId);
          const character = await insertCharacterIfAbsentDB(existing ?? {
            ...createReservedCharacter(worldId, 'standard_array'),
            id: decision.characterId, pin: decision.request.pin,
          });
          if (!existing) emitCharacterSaved(character, 'player');
          return { characterId: character.id };
        },
        onRosterRequest: async () => {
          if (!worldId) return [];
          const [chars, avatars] = await Promise.all([loadCharactersDB(worldId), loadAvatars()]);
          const thumbs: Record<string, string | undefined> = {};
          for (const c of chars) {
            const avatar = c.avatarId ? avatars.find(a => a.id === c.avatarId) : undefined;
            if (!avatar) continue;
            let thumb = thumbCacheRef.current.get(avatar.id);
            if (!thumb) {
              thumb = await makeAvatarThumb(avatar.dataUrl).catch(() => undefined);
              if (thumb) thumbCacheRef.current.set(avatar.id, thumb);
            }
            thumbs[c.id] = thumb;
          }
          const now = Date.now();
          return buildRoster(chars, sessionRef.current.peers, id => pinGuardRef.current.status(id, now).locked, thumbs);
        },
        onJoinRequest: async (req, ctx) => {
          if (!worldId) return { kind: 'reject', reason: 'unknown_character' };
          // Lido na hora: PIN trocado pelo mestre durante a sessão vale imediatamente
          const character = (await loadCharactersDB(worldId)).find(c => c.id === req.characterId);
          const now = Date.now();
          const lock = pinGuardRef.current.status(req.characterId, now);
          const decision = decideJoin({
            character, pin: req.pin, deviceId: req.deviceId, locked: lock.locked, bound: ctx.bound, connectedCount: ctx.connectedCount,
          });
          if (decision.kind === 'accept' && character) {
            pinGuardRef.current.succeed(req.characterId);
            acceptedCharsRef.current.set(req.peerId, character);
            return { kind: 'accept', replacePeerId: decision.replacePeerId, playerName: character.name };
          }
          if (decision.kind === 'reject' && decision.reason === 'wrong_pin') {
            const fail = pinGuardRef.current.fail(req.characterId, now);
            return fail.retryInSec !== undefined
              ? { kind: 'reject', reason: 'locked', retryInSec: fail.retryInSec }
              : { kind: 'reject', reason: 'wrong_pin', attemptsLeft: fail.attemptsLeft };
          }
          if (decision.kind === 'reject' && decision.reason === 'locked' && lock.locked) {
            return { kind: 'reject', reason: 'locked', retryInSec: lock.retryInSec };
          }
          return decision.kind === 'reject'
            ? { kind: 'reject', reason: decision.reason }
            : { kind: 'reject', reason: 'unknown_character' };
        },
        onReturningPeer: (oldPeerId, newPeerId) => {
        const cur = sessionRef.current;
        const { assignedCharacters, combat, battleMaps } = migratePeerId(cur, oldPeerId, newPeerId);
        dispatch({ type: 'MIGRATE_PEER', oldPeerId, newPeerId });
        const battle = cur.activeBattleMapId
          ? battleMaps.find(b => b.map.id === cur.activeBattleMapId) ?? null
          : null;
        const breadcrumb = computeBreadcrumb(battleMaps, cur.activeBattleMapId);
        hostRef.current?.updateSnapshot({ peers: cur.peers, assignedCharacters, combat, audioState: cur.audioState, battle, breadcrumb });
        const playerName = cur.peers.find(p => p.peerId === oldPeerId)?.playerName ?? 'Jogador';
        _addLog('system', 'Sistema', 'system', `${playerName} reconectou-se à sessão.`);
        },
        onJoined: (peerId, characterId) => {
          const character = acceptedCharsRef.current.get(peerId);
          acceptedCharsRef.current.delete(peerId);
          if (!character || character.id !== characterId) return;
          if (worldId) {
            void loadNotebooksDB(worldId)
              .then(entries => {
                const nb = entries.find(e => e.characterId === characterId);
                hostRef.current?.sendTo(peerId, { type: 'NOTEBOOK', characterId, text: nb?.text ?? '', updatedAt: nb?.updatedAt ?? null });
              })
              .catch(console.warn);
          }
          // Só uma leitura bem-sucedida libera o cálculo. A ficha ainda pode ser vista se a biblioteca falhar.
          void (worldId ? getCustomLibrary(worldId) : Promise.resolve(emptyContent()))
            .catch((err: unknown) => {
              console.warn('Biblioteca de conteúdo não carregou:', err);
              return null;
            })
            .then(data => {
              hostRef.current?.sendTo(peerId, { type: 'CONTENT_LIBRARY', data });
              return loadAvatars().catch((): AvatarEntry[] => []);
            })
            .then(avatars => {
              assignCharacterRef.current?.(peerId, character.id, toAssignedCharacter(character, avatars));
              return _sendMySheet(peerId, character, { avatars, join: true });
            })
            .then(() => {
              hostRef.current?.sendTo(peerId, { type: 'SHEET_LOCK', unlocked: sheetUnlockedRef.current[character.id] ?? false });
            })
            .catch(console.warn);
        },
      },
    );

    dispatch({ type: 'OPEN', code });
    if (worldId) {
      loadNotebooksDB(worldId).then(entries => dispatch({ type: 'SET_NOTEBOOKS', entries })).catch(console.warn);
    }
    if (resume) {
      dispatch({
        type: 'RESTORE_SESSION',
        battleMaps: normalizedBattleMaps,
        activeBattleMapId: resume.data.activeBattleMapId,
        log: resume.data.log,
        npcs: resume.data.npcs ?? [],
        mapCategories: resume.data.mapCategories ?? [],
        sheetUnlocked: { ...sheetUnlockedRef.current },
      });
      _addLog('host', 'Sistema', 'system', `Sessão "${resume.name}" retomada com código: ${code}`);
    } else {
      _addLog('host', 'Sistema', 'system', `Sessão aberta com código: ${code}`);
    }
    return code;
  }, [_addLog, _sendMySheet, _handleSheetUpdate, _handleBuilderSubmit]);

  const joinSession = useCallback((hostId: string, auto?: { characterId: string; pin: string }) => {
    // Solta as refs ANTES de destruir: o 'close' da conexão antiga não pode ser tratado como queda da nova
    const oldHost = hostRef.current;
    const oldGuest = guestRef.current;
    hostRef.current = null;
    guestRef.current = null;
    oldHost?.destroy();
    oldGuest?.destroy();
    // Entrar nunca é uma saída intencional (a flag pode ter sobrado do cleanup do StrictMode)
    intentionalDisconnectRef.current = false;
    pendingChoiceRef.current = auto ? { ...auto, auto: true } : null;
    const reconnecting = reconnectAttemptsRef.current > 0;
    if (!reconnecting) notebookRef.current = null;
    // Reconexão: a resposta do envio em voo não vem mais — a edição pendente fica e vai de novo
    // (ou é descartada) conforme a versão do MY_SHEET que chegar. "Tentar novamente" depois de
    // esgotar as tentativas também volta ao mesmo personagem — vale a mesma regra
    const sameSheet = sessionRef.current.hostPeerId === hostId
      && auto !== undefined && sheetSyncRef.current.base?.id === auto.characterId;
    if (reconnecting || sameSheet) setSheetSync(sheetOnReconnect(sheetSyncRef.current));
    else resetSheetSync();

    // Guarda de identidade: se este guest for substituído por uma tentativa mais nova
    // (nova chamada a joinSession) antes de seu próprio onDisconnect dispersar, o handler
    // percebe que não é mais o guest ativo e não agenda uma reconexão duplicada
    let thisGuest: SessionGuest | null = null;
    // Queda e timeout da mesma tentativa chegam os dois — só o primeiro conta
    let lostHandled = false;
    // Mesa cheia: o host fecha a conexão junto com a recusa — isso não é queda a reconectar
    let refused = false;

    const handleConnectionLost = () => {
      if (guestRef.current !== thisGuest || lostHandled) return;
      lostHandled = true;
      const intentional = intentionalDisconnectRef.current;
      intentionalDisconnectRef.current = false;
      const action = nextReconnectAction({
        intentional,
        hidden: document.visibilityState === 'hidden',
        attempts: reconnectAttemptsRef.current,
        refused,
      });

      if (action === 'refused') return;

      if (action === 'stop') {
        _addLog('system', 'Sistema', 'system', 'Desconectado do mestre.');
        clearCredentials(guestStorage());
        reconnectAttemptsRef.current = 0;
        audioManager.stopAll();
        dispatch({ type: 'RESET' });
        return;
      }
      if (action === 'give-up') {
        // Mantém as credenciais: "Tentar novamente" volta ao mesmo personagem sem pedir PIN
        _addLog('system', 'Sistema', 'system', 'Não foi possível reconectar ao mestre. Verifique sua rede e tente novamente.');
        reconnectAttemptsRef.current = 0;
        dispatch({ type: 'SET_CONNECTION_STATUS', status: 'failed' });
        return;
      }
      dispatch({ type: 'SET_CONNECTION_STATUS', status: 'reconnecting' });
      if (action === 'wait-visible') {
        // Sem timer: o listener de visibilitychange reconecta quando o jogador voltar
        if (reconnectAttemptsRef.current === 0) reconnectAttemptsRef.current = 1;
        _addLog('system', 'Sistema', 'system', 'Conexão perdida. Reconectando quando você voltar ao app...');
        return;
      }
      // Queda de rede com o app aberto: o host (reconexão graciosa) devolve ficha/combate/token intactos
      reconnectAttemptsRef.current += 1;
      _addLog('system', 'Sistema', 'system', `Conexão perdida. Tentando reconectar (${reconnectAttemptsRef.current}/${MAX_RECONNECT_ATTEMPTS})...`);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = null;
        reconnectNowRef.current?.(hostId);
      }, RECONNECT_DELAY_MS);
    };

    // Código guardado já na entrada: quem fechar o app na lista de personagens volta a ela
    saveSessionCode(guestStorage(), hostId);
    if (!reconnecting) dispatch({ type: 'JOIN_STARTED', hostPeerId: hostId });

    const guest = new SessionGuest(hostId, getDeviceId(guestStorage()), auto ?? null, {
      onPeerIdReady: peerId => {
        dispatch({ type: 'JOIN', hostPeerId: hostId, myPeerId: peerId, reconnecting });
      },
      onConnectTimeout: () => {
        if (guestRef.current !== thisGuest) return; // guest antigo, já substituído — ignora
        if (reconnecting) { handleConnectionLost(); return; }
        lostHandled = true; // o destroy() do timeout também dispara close — não reconectar por ele
        dispatch({ type: 'CONNECT_TIMEOUT' });
      },
      onRoster: roster => {
        if (guestRef.current !== thisGuest) return;
        dispatch({ type: 'SET_ROSTER', roster });
        const pending = loadPlayerCreation(guestStorage(), hostId);
        if (pending) guest.send({ type: 'BUILDER_START', ...pending });
      },
      onAccepted: snapshot => {
        const wasReconnecting = reconnectAttemptsRef.current > 0;
        reconnectAttemptsRef.current = 0;
        const choice = pendingChoiceRef.current;
        if (choice) saveCredentials(guestStorage(), { hostId, characterId: choice.characterId, pin: choice.pin });
        clearPlayerCreation(guestStorage(), hostId);
        setPlayerCreationError(null);
        pendingChoiceRef.current = null;
        dispatch({ type: 'APPLY_SNAPSHOT', snapshot });
        _addLog('system', 'Sistema', 'system', wasReconnecting ? 'Reconectado! Estado restaurado.' : 'Conectado à sessão do mestre.');
        // Carrega cache de metadados do IDB para o AudioManager
        audioManager.refreshMeta().catch(() => { /* non-fatal */ });
      },
      onJoinRejected: (reason, attemptsLeft, retryInSec) => {
        if (guestRef.current !== thisGuest) return;
        const wasAuto = pendingChoiceRef.current?.auto ?? false;
        pendingChoiceRef.current = null;
        reconnectAttemptsRef.current = 0;
        if (reason === 'full') refused = true;
        dispatch({ type: 'JOIN_REJECTED', error: { reason, attemptsLeft, retryInSec } });
        // Credencial salva deixou de valer (ex.: mestre trocou o PIN) — esquece e mostra a lista
        if (wasAuto && reason !== 'full') {
          forgetCharacter(guestStorage());
          guest.requestRoster();
        }
      },
      onSync: snapshot => dispatch({ type: 'APPLY_SNAPSHOT', snapshot }),
      onMessage: msg => {
        if (msg.type === 'BUILDER_STARTED' || msg.type === 'BUILDER_START_REJECTED') {
          const pending = loadPlayerCreation(guestStorage(), hostId);
          if (!pending || pending.requestId !== msg.requestId || guestRef.current !== thisGuest) return;
          if (msg.type === 'BUILDER_START_REJECTED') {
            setPlayerCreationError(msg.message);
          } else {
            pendingChoiceRef.current = { characterId: msg.characterId, pin: pending.pin, auto: false };
            guest.requestJoin(msg.characterId, pending.pin);
          }
          return;
        }
        if (msg.type === 'MY_SHEET') {
          let sheet: PlayerSheet;
          try {
            sheet = normalizePlayerSheet(msg.sheet);
          } catch (err) {
            console.warn('Ficha recebida ilegível:', err);
            return;
          }
          const version = typeof msg.version === 'number' && Number.isFinite(msg.version) ? msg.version : 0;
          // Outro personagem (não deveria acontecer): começa do zero, sem herdar edição pendente
          const prev = sheetSyncRef.current.base && sheetSyncRef.current.base.id !== sheet.id
            ? INITIAL_SHEET_SYNC
            : sheetSyncRef.current;
          const r = sheetOnRemote(prev, sheet, version, {
            refused: msg.reason === 'refused',
            keepAvatar: msg.avatarOmitted === true,
          });
          setSheetSync(r.state);
          if (r.resend) sendPendingSheet();
        } else if (msg.type === 'BUILDER_SAVED') {
          if (typeof msg.submissionId === 'string') setBuilderReply({ kind: 'saved', submissionId: msg.submissionId });
        } else if (msg.type === 'BUILDER_REJECTED') {
          if (typeof msg.submissionId !== 'string') return;
          const messages = Array.isArray(msg.messages)
            ? msg.messages.filter((m): m is string => typeof m === 'string').map(m => m.slice(0, 300)).slice(0, 20)
            : [];
          setBuilderReply({ kind: 'rejected', submissionId: msg.submissionId, reason: String(msg.reason).slice(0, 40), messages });
        } else if (msg.type === 'SHEET_SAVED') {
          setSheetSync(sheetOnSaved(sheetSyncRef.current, msg.rev, msg.version));
          // Com o jogador ainda digitando, o timer do editMySheet manda o resto
          if (!sheetTimerRef.current) sendPendingSheet();
        } else if (msg.type === 'CONTENT_LIBRARY') {
          if (msg.data === null) {
            dispatch({ type: 'SET_CUSTOM_CONTENT', data: null });
            return;
          }
          // Malformada: fica a biblioteca anterior (nada de aplicar pela metade)
          const data = parseContentLibrary(msg.data);
          if (data) dispatch({ type: 'SET_CUSTOM_CONTENT', data });
          else console.warn('Biblioteca de conteúdo recebida é inválida; mantendo a anterior.');
        } else if (msg.type === 'SHEET_LOCK') {
          const unlocked = msg.unlocked === true;
          dispatch({ type: 'SET_MY_SHEET_UNLOCKED', unlocked });
          setSheetSync(sheetOnLock(sheetSyncRef.current, unlocked));
        } else if (msg.type === 'NOTEBOOK') {
          const draft = loadNotebookDraft(guestStorage(), msg.characterId);
          const joined = notebookOnJoin(notebookRef.current, msg.text, draft, msg.characterId);
          setNotebookLocal(joined.local);
          if (joined.resend) guestRef.current?.send({ type: 'NOTEBOOK_SAVE', text: joined.local.text, rev: joined.local.rev });
        } else if (msg.type === 'NOTEBOOK_SAVED') {
          const cur = notebookRef.current;
          if (cur) {
            const acked = notebookOnAck(cur, msg.rev);
            setNotebookLocal(acked.local);
            if (acked.clearDraft) clearNotebookDraft(guestStorage(), cur.characterId);
          }
        } else if (msg.type === 'PEER_JOINED') {
          _addLog('system', 'Sistema', 'system', `${msg.peer.playerName} entrou na sessão.`);
        } else if (msg.type === 'PEER_LEFT') {
          _addLog('system', 'Sistema', 'system', `Um jogador saiu da sessão.`);
        } else if (msg.type === 'DICE_ROLL' && isValidDiceRoll(msg)) {
          _addLog(
            msg.peerId, msg.playerName, 'dice',
            diceLogText(msg.playerName, msg.notation, msg.total, msg.breakdown, msg.label),
            diceLogExtra(msg.notation, msg.total, msg.breakdown, msg.label),
          );
        } else if (msg.type === 'CHAT_MESSAGE') {
          _addLog(msg.peerId, msg.playerName, 'chat', `${msg.playerName}: ${msg.text}`);
        } else if (msg.type === 'PLAYER_ACTION') {
          // O próprio autor já logou otimisticamente em sendPlayerAction — isto é só para os demais
          if (msg.peerId !== sessionRef.current.myPeerId) {
            _addLog(msg.peerId, msg.playerName, 'action', `${msg.playerName}: ${msg.text}`);
          }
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
        } else if (msg.type === 'COMBAT_STATE') {
          dispatch({ type: 'SET_COMBAT', combat: combatRules.normalizeCombat(msg.combat) });
        } else if (msg.type === 'HP_UPDATE') {
          const name = resolveEntryName(sessionRef.current, msg.targetId);
          dispatch({ type: 'UPDATE_ENTRY', entryId: msg.targetId, patch: { hp: msg.hp } });
          _addLog('host', 'Sistema', 'action', `${name}: HP atual ${msg.hp}`);
        } else if (msg.type === 'CONDITION_CHANGE') {
          const name = resolveEntryName(sessionRef.current, msg.targetId);
          dispatch({ type: 'UPDATE_ENTRY', entryId: msg.targetId, patch: { conditions: msg.conditions } });
          _addLog('host', 'Sistema', 'action', msg.conditions.length
            ? `${name}: condições atualizadas (${msg.conditions.map(c => CONDITION_LABELS[c as keyof typeof CONDITION_LABELS] ?? c).join(', ')})`
            : `${name}: condições removidas`);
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
          dispatch({ type: 'APPLY_BATTLE', battle: msg.battle, breadcrumb: msg.breadcrumb });
          if (msg.battle && msg.battle.map.id !== prevId) {
            _addLog('system', 'Sistema', 'system', `Mestre ativou o grid de batalha: ${msg.battle.map.name}`);
          } else if (!msg.battle && prevId) {
            _addLog('system', 'Sistema', 'system', 'Grid de batalha desativado.');
          }
        } else if (msg.type === 'TOKEN_MOVE') {
          const rec = sessionRef.current.battleMaps.find(b => b.map.id === sessionRef.current.activeBattleMapId);
          const tokenName = rec?.tokens.find(t => t.id === msg.tokenId)?.name ?? 'Token';
          dispatch({ type: 'MOVE_BATTLE_TOKEN', tokenId: msg.tokenId, x: msg.x, y: msg.y });
          _addLog('host', 'Sistema', 'action', `${tokenName} moveu para a célula (${msg.x + 1}, ${msg.y + 1})`);
        } else if (msg.type === 'FOG_UPDATE') {
          const amid = sessionRef.current.activeBattleMapId;
          if (amid) dispatch({ type: 'SET_FOG', mapId: amid, revealed: msg.revealed });
        }
      },
      onDisconnect: () => handleConnectionLost(),
    });

    thisGuest = guest;
    guestRef.current = guest;
  }, [_addLog, setSheetSync, resetSheetSync, sendPendingSheet]);
  joinSessionRef.current = joinSession;

  // Reconecta com as credenciais salvas (mesmo personagem, sem pedir PIN); sem elas, volta à lista
  const reconnectNow = useCallback((hostId: string) => {
    const saved = loadCredentials(guestStorage());
    joinSessionRef.current?.(hostId, saved?.hostId === hostId ? saved : undefined);
  }, []);
  reconnectNowRef.current = reconnectNow;

  // Celular volta do bloqueio / de outro app: reconecta na hora, com a contagem zerada
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const cur = sessionRef.current;
      if (cur.role !== 'guest' || !cur.hostPeerId) return;
      const dead = cur.connectionStatus === 'reconnecting'
        || (cur.connectionStatus === 'connected' && !guestRef.current?.isOpen());
      if (!dead) return;
      if (reconnectTimerRef.current) { clearTimeout(reconnectTimerRef.current); reconnectTimerRef.current = null; }
      reconnectAttemptsRef.current = 1;
      reconnectNow(cur.hostPeerId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reconnectNow]);

  // Edição da ficha (guest): aparece na hora (session.mySheet) e vai ao host ~800 ms depois
  const editMySheet = useCallback((sheet: PlayerSheet) => {
    if (sessionRef.current.role !== 'guest' || !sheetSyncRef.current.base) return;
    setSheetSync(sheetOnEdit(sheetSyncRef.current, sheet));
    if (sheetTimerRef.current) clearTimeout(sheetTimerRef.current);
    sheetTimerRef.current = setTimeout(() => {
      sheetTimerRef.current = null;
      sendPendingSheet();
    }, 800);
  }, [setSheetSync, sendPendingSheet]);

  const submitBuilder = useCallback((msg: Omit<Extract<SessionMessage, { type: 'BUILDER_SUBMIT' }>, 'type'>): boolean => {
    const guest = guestRef.current;
    if (sessionRef.current.role !== 'guest' || !guest?.isOpen()) return false;
    guest.send({ type: 'BUILDER_SUBMIT', ...msg });
    return true;
  }, []);

  const dismissSheetNotice = useCallback(() => {
    if (!sheetSyncRef.current.notice) return;
    setSheetSync({ ...sheetSyncRef.current, notice: null });
  }, [setSheetSync]);

  // Edição do caderno (guest): rascunho imediato no aparelho, envio ~1s após parar de digitar
  const editNotebook = useCallback((text: string) => {
    const cur = notebookRef.current;
    if (!cur) return;
    const next = notebookOnEdit(cur, text);
    setNotebookLocal(next);
    saveNotebookDraft(guestStorage(), { characterId: next.characterId, text: next.text, rev: next.rev });
    if (notebookTimerRef.current) clearTimeout(notebookTimerRef.current);
    notebookTimerRef.current = setTimeout(() => {
      notebookTimerRef.current = null;
      const latest = notebookRef.current;
      if (latest) guestRef.current?.send({ type: 'NOTEBOOK_SAVE', text: latest.text, rev: latest.rev });
    }, 1000);
  }, [setNotebookLocal]);

  const chooseCharacter = useCallback((characterId: string, pin: string) => {
    const hostId = sessionRef.current.hostPeerId;
    if (hostId) clearPlayerCreation(guestStorage(), hostId);
    setPlayerCreationError(null);
    pendingChoiceRef.current = { characterId, pin, auto: false };
    dispatch({ type: 'CLEAR_JOIN_ERROR' });
    guestRef.current?.requestJoin(characterId, pin);
  }, []);

  const startPlayerCharacter = useCallback((pin: string) => {
    const cur = sessionRef.current;
    if (cur.role !== 'guest' || !cur.hostPeerId || cur.connectionStatus !== 'choosing' || !guestRef.current) return;
    try {
      // Se o ACK se perdeu, retoma o mesmo pedido e o mesmo PIN, sem criar outra ficha.
      const pending = loadPlayerCreation(guestStorage(), cur.hostPeerId)
        ?? { requestId: newPlayerCreationId(), pin };
      savePlayerCreation(guestStorage(), cur.hostPeerId, pending);
      setPlayerCreationError(null);
      dispatch({ type: 'CLEAR_JOIN_ERROR' });
      guestRef.current.send({ type: 'BUILDER_START', ...pending });
    } catch {
      setPlayerCreationError('Não foi possível guardar a entrada neste aparelho. Confira o armazenamento do navegador e tente novamente.');
    }
  }, []);

  const closeSession = useCallback(() => {
    intentionalDisconnectRef.current = true;
    if (reconnectTimerRef.current) { clearTimeout(reconnectTimerRef.current); reconnectTimerRef.current = null; }
    reconnectAttemptsRef.current = 0;
    clearCredentials(guestStorage());
    // Sem o código no endereço o jogador não reentra sozinho: no PC o JoinForm remonta após o RESET e
    // entraria de novo pelo ?join=; tem que sair antes do RESET porque App.tsx lê o ?join= no render
    if (sessionRef.current.role === 'guest' || isPlayerMode()) {
      const params = new URLSearchParams(location.search);
      params.delete('join');
      const query = params.toString();
      history.replaceState(null, '', location.pathname + (query ? `?${query}` : '') + location.hash);
    }
    // Flush final da sessão retomável antes de derrubar o host
    if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null; }
    _persistSessionNow();
    sessionMetaRef.current = null;
    setActiveSessionName(null);
    resetSheetSync();
    for (const t of masterSheetTimersRef.current.values()) clearTimeout(t);
    masterSheetTimersRef.current = new Map();
    hostWorldIdRef.current = null;
    audioManager.stopAll();
    hostRef.current?.destroy();
    guestRef.current?.destroy();
    hostRef.current = null;
    guestRef.current = null;
    dispatch({ type: 'RESET' });
  }, [_persistSessionNow, resetSheetSync]);

  const sendMessage = useCallback((msg: SessionMessage) => {
    guestRef.current?.send(msg);
  }, []);

  const broadcastFromHost = useCallback((msg: SessionMessage, excludePeer?: string) => {
    hostRef.current?.broadcast(msg, excludePeer);
  }, []);

  const rollDice = useCallback((notation: string, label?: string): DiceResult | null => {
    const result = parseDiceRoll(notation);
    if (!result) return null;

    const cur = sessionRef.current;
    const peerId = cur.myPeerId ?? 'host';
    const playerName = cur.role === 'host' ? 'Mestre' : cur.myPlayerName;

    const cleanLabel = label?.trim().slice(0, MAX_ROLL_LABEL_LEN) || undefined;
    const msg: SessionMessage = {
      type: 'DICE_ROLL',
      peerId,
      playerName,
      notation: result.notation,
      total: result.total,
      rolls: result.rolls,
      breakdown: result.breakdown,
      ...(cleanLabel ? { label: cleanLabel } : {}),
    };

    const logText = diceLogText(playerName, result.notation, result.total, result.breakdown, cleanLabel);
    const diceExtra = diceLogExtra(result.notation, result.total, result.breakdown, cleanLabel);

    if (cur.role === 'host') {
      _addLog(peerId, playerName, 'dice', logText, diceExtra);
      hostRef.current?.broadcast(msg);
    } else if (cur.role === 'guest') {
      _addLog(peerId, playerName, 'dice', logText, diceExtra);
      guestRef.current?.send(msg);
    }

    return result;
  }, [_addLog]);

  // Centraliza envio de chat (peerId/playerName + log local antes de transmitir, igual rollDice) —
  // corrige o remetente nunca ver a própria mensagem (broadcast do host exclui o remetente)
  const sendChatMessage = useCallback((text: string): void => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const cur = sessionRef.current;
    const peerId = cur.myPeerId ?? 'host';
    const playerName = cur.role === 'host' ? 'Mestre' : cur.myPlayerName;
    const msg: SessionMessage = { type: 'CHAT_MESSAGE', peerId, playerName, text: trimmed };
    _addLog(peerId, playerName, 'chat', `${playerName}: ${trimmed}`);
    if (cur.role === 'host') hostRef.current?.broadcast(msg);
    else if (cur.role === 'guest') guestRef.current?.send(msg);
  }, [_addLog]);

  // Anúncio de ação de jogo (ataque/magia/recurso) — vai para o log de interações, não para o chat
  const sendPlayerAction = useCallback((text: string): void => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const cur = sessionRef.current;
    const peerId = cur.myPeerId ?? 'host';
    const playerName = cur.role === 'host' ? 'Mestre' : cur.myPlayerName;
    const msg: SessionMessage = { type: 'PLAYER_ACTION', peerId, playerName, text: trimmed };
    _addLog(peerId, playerName, 'action', `${playerName}: ${trimmed}`);
    if (cur.role === 'host') hostRef.current?.broadcast(msg);
    else if (cur.role === 'guest') guestRef.current?.send(msg);
  }, [_addLog]);

  // ── Combat helpers (host only) ──────────────────────────────────────────────


  const _commitCombat = useCallback((next: CombatState, logText?: string) => {
    if (next === sessionRef.current.combat) return;
    dispatch({ type: 'SET_COMBAT', combat: next });
    sessionRef.current = { ...sessionRef.current, combat: next };
    hostRef.current?.broadcast({ type: 'COMBAT_STATE', combat: next });
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), combat: next });
    if (logText) _addLog('system', 'Sistema', 'system', logText);
  }, [_addLog, _getSnapshot]);
  commitCombatRef.current = _commitCombat;

  const turnLog = (c: CombatState) => {
    const who = c.entries[c.currentTurnIndex]?.name ?? '';
    return `Rodada ${c.round} — vez de ${who}.`;
  };

  const combatSetup = useCallback((entries: InitiativeEntry[], side: AdvantageSide | null) => {
    const next = combatRules.setupCombat(entries, side);
    _commitCombat(next, side
      ? `Combate iniciado! Turno de Vantagem — ${side === 'players' ? 'Jogadores' : 'Inimigos'}.`
      : `Combate iniciado! ${entries.length} participantes — rolem a iniciativa.`);
  }, [_commitCombat]);

  const combatEndAdvantage = useCallback(() => {
    _commitCombat(combatRules.endAdvantage(sessionRef.current.combat), 'Fim do Turno de Vantagem — rolem a iniciativa.');
  }, [_commitCombat]);

  const combatRollNpcs = useCallback(() => {
    _commitCombat(
      combatRules.rollNpcInitiatives(sessionRef.current.combat, () => Math.floor(Math.random() * 20) + 1),
      'Iniciativa dos NPCs rolada.',
    );
  }, [_commitCombat]);

  const combatSetInitiative = useCallback((entryId: string, total: number | null) => {
    _commitCombat(combatRules.setInitiative(sessionRef.current.combat, entryId, total));
  }, [_commitCombat]);

  const combatBegin = useCallback(() => {
    const next = combatRules.beginRounds(sessionRef.current.combat);
    if (next.phase === 'running') _commitCombat(next, turnLog(next));
  }, [_commitCombat]);

  const combatNext = useCallback(() => {
    const next = combatRules.nextTurn(sessionRef.current.combat);
    _commitCombat(next, turnLog(next));
  }, [_commitCombat]);

  const combatMove = useCallback((entryId: string, toIndex: number) => {
    _commitCombat(combatRules.moveEntry(sessionRef.current.combat, entryId, toIndex));
  }, [_commitCombat]);

  const combatRemove = useCallback((entryId: string) => {
    const name = sessionRef.current.combat.entries.find(e => e.id === entryId)?.name;
    _commitCombat(combatRules.removeEntry(sessionRef.current.combat, entryId), name ? `${name} saiu da ordem.` : undefined);
  }, [_commitCombat]);

  const combatAddLate = useCallback((entry: InitiativeEntry) => {
    const cur = sessionRef.current.combat;
    _commitCombat(combatRules.addLateEntry(cur, entry),
      cur.phase === 'running' ? `${entry.name} entrou no combate (fim da fila).` : `${entry.name} entrou no combate.`);
  }, [_commitCombat]);

  const endCombat = useCallback(() => {
    _commitCombat(combatRules.IDLE_COMBAT, 'Combate encerrado.');
    // Pronto vale para um combate só
    hostRef.current?.resetAllReady();
  }, [_commitCombat]);

  const setPeerReadyAsMaster = useCallback((peerId: string, ready: boolean) => {
    hostRef.current?.setPeerReady(peerId, ready);
    const cur = sessionRef.current;
    if (!ready || cur.combat.phase === 'idle') return;
    const peer = cur.peers.find(p => p.peerId === peerId);
    if (!peer) return;
    combatAddLate(combatRules.playerEntry(peerId, peer.playerName, cur.assignedCharacters[peerId]));
  }, [combatAddLate]);

  const sendInitiativeRoll = useCallback((total: number) => {
    if (sessionRef.current.role !== 'guest') return;
    guestRef.current?.send({ type: 'INITIATIVE_ROLL', total } satisfies SessionMessage);
  }, []);

  const applyHp = useCallback((entryId: string, hp: number) => {
    const name = resolveEntryName(sessionRef.current, entryId);
    dispatch({ type: 'UPDATE_ENTRY', entryId, patch: { hp } });
    hostRef.current?.broadcast({ type: 'HP_UPDATE', targetId: entryId, hp });
    const { combat, assignedCharacters } = computeEntryOrPeerPatch(sessionRef.current, entryId, { hp });
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), combat, assignedCharacters });
    _addLog('host', 'Sistema', 'action', `${name}: HP atual ${hp}`);
  }, [_getSnapshot, _addLog]);

  const applyConditions = useCallback((entryId: string, conditions: string[]) => {
    const name = resolveEntryName(sessionRef.current, entryId);
    dispatch({ type: 'UPDATE_ENTRY', entryId, patch: { conditions } });
    hostRef.current?.broadcast({ type: 'CONDITION_CHANGE', targetId: entryId, conditions });
    const { combat, assignedCharacters } = computeEntryOrPeerPatch(sessionRef.current, entryId, { conditions });
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), combat, assignedCharacters });
    _addLog('host', 'Sistema', 'action', conditions.length
      ? `${name}: condições atualizadas (${conditions.map(c => CONDITION_LABELS[c as keyof typeof CONDITION_LABELS] ?? c).join(', ')})`
      : `${name}: condições removidas`);
  }, [_getSnapshot, _addLog]);

  const assignCharacter = useCallback((
    peerId: string,
    characterId: string | null,
    character: AssignedCharacter | null,
  ) => {
    hostRef.current?.assignCharacter(peerId, characterId);
    dispatch({ type: 'ASSIGN_CHARACTER', peerId, characterId, character });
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

  // ── Sala de espera / reconexão ──────────────────────────────────────────────

  // Guest sinaliza prontidão antes do combate; o host retransmite via syncAll()
  // (disparado dentro do onPeersChange do SessionHost) — não precisa de handler dedicado
  const setReady = useCallback((ready: boolean): void => {
    const cur = sessionRef.current;
    if (!cur.myPeerId || cur.role !== 'guest') return;
    guestRef.current?.send({ type: 'PLAYER_READY', peerId: cur.myPeerId, ready } satisfies SessionMessage);
  }, []);

  // Remove definitivamente um peer que não vai voltar (limpeza manual de quem ficou
  // marcado como desconectado pela reconexão graciosa e não retornou)
  const removePeer = useCallback((peerId: string): void => {
    hostRef.current?.forgetPeer(peerId);
  }, []);

  const setSheetUnlocked = useCallback((characterId: string, unlocked: boolean): void => {
    if (sessionRef.current.role !== 'host') return;
    sheetUnlockedRef.current = { ...sheetUnlockedRef.current, [characterId]: unlocked };
    dispatch({ type: 'SET_SHEET_UNLOCKED', characterId, unlocked });
    const cur = sessionRef.current;
    const peer = cur.peers.find(p => p.characterId === characterId && p.connected);
    if (peer) hostRef.current?.sendTo(peer.peerId, { type: 'SHEET_LOCK', unlocked });
    const name = Object.values(cur.assignedCharacters).find(c => c.id === characterId)?.name
      ?? cur.peers.find(p => p.characterId === characterId)?.playerName
      ?? 'personagem';
    _addLog('system', 'Sistema', 'system', unlocked ? `Ficha de ${name} liberada para edição.` : `Ficha de ${name} travada.`);
  }, [_addLog]);

  // Biblioteca de conteúdo editada no PC do mestre: todos os jogadores conectados recebem a nova
  useEffect(() => onCustomContentChanged((worldId, data) => {
    if (sessionRef.current.role !== 'host' || worldId !== hostWorldIdRef.current) return;
    hostRef.current?.broadcast({ type: 'CONTENT_LIBRARY', data });
  }), []);

  // Ficha editada no PC do mestre: a versão sobe na hora (uma edição do jogador baseada na anterior
  // passa a ser recusada) e o dono recebe a ficha nova ~800 ms depois da última alteração
  useEffect(() => onCharacterSaved((char, source) => {
    if (source !== 'master' || sessionRef.current.role !== 'host') return;
    if (!hostWorldIdRef.current || char.worldId !== hostWorldIdRef.current) return;
    const versions = sheetVersionsRef.current;
    if (versions.has(char.id)) versions.set(char.id, sheetVersionOf(versions, char.id, sheetEpochRef.current) + 1);
    const timers = masterSheetTimersRef.current;
    const pending = timers.get(char.id);
    if (pending) clearTimeout(pending);
    timers.set(char.id, setTimeout(() => {
      timers.delete(char.id);
      if (!hostRef.current?.peerForCharacter(char.id)) return;
      void (async () => {
        const stored = await loadCharacterDB(char.id);
        if (!stored) return;
        const avatars = await loadAvatars().catch((): AvatarEntry[] => []);
        // Resolvido depois dos awaits: o jogador pode ter reconectado com outro peerId
        const peerId = hostRef.current?.peerForCharacter(char.id);
        if (!peerId) return;
        await _sendMySheet(peerId, stored, { avatars });
        _refreshAssigned(stored, avatars);
      })().catch(console.warn);
    }, 800));
  }), [_sendMySheet, _refreshAssigned]);

  // ── Battle map helpers (Fase 9) ─────────────────────────────────────────────

  const _broadcastBattle = useCallback((battle: BattleMapRecord | null): void => {
    // O `battle` passado pode ainda não estar refletido em sessionRef.current (dispatch
    // ainda não re-renderizou) — mescla para computar a cadeia de ancestrais corretamente
    const records = battle
      ? (sessionRef.current.battleMaps.some(r => r.map.id === battle.map.id)
          ? sessionRef.current.battleMaps.map(r => r.map.id === battle.map.id ? battle : r)
          : [...sessionRef.current.battleMaps, battle])
      : sessionRef.current.battleMaps;
    const breadcrumb = computeBreadcrumb(records, battle?.map.id ?? null);
    hostRef.current?.broadcast({ type: 'BATTLE_MAP_SHARE', battle, breadcrumb } satisfies SessionMessage);
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), battle, breadcrumb });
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
    const rec = cur.activeBattleMapId ? cur.battleMaps.find(b => b.map.id === cur.activeBattleMapId) : null;
    const tokenName = rec?.tokens.find(t => t.id === tokenId)?.name ?? 'Token';
    dispatch({ type: 'MOVE_BATTLE_TOKEN', tokenId, x, y });
    if (cur.role === 'host') {
      hostRef.current?.broadcast({ type: 'TOKEN_MOVE', tokenId, x, y } satisfies SessionMessage);
      if (rec) {
        const tokens = rec.tokens.map(t => t.id === tokenId ? { ...t, x, y } : t);
        hostRef.current?.updateSnapshot({ ..._getSnapshot(), battle: { ...rec, tokens } });
      }
      _addLog('host', 'Sistema', 'action', `${tokenName} moveu para a célula (${x + 1}, ${y + 1})`);
    } else {
      // Movimento otimista local; o host valida a posse e retransmite aos demais
      guestRef.current?.send({ type: 'TOKEN_MOVE', tokenId, x, y });
      _addLog(cur.myPeerId ?? '', cur.myPlayerName, 'action', `${tokenName} moveu para a célula (${x + 1}, ${y + 1})`);
    }
  }, [_getSnapshot, _addLog]);

  const setFogCells = useCallback((mapId: string, revealed: FogCell[]): void => {
    dispatch({ type: 'SET_FOG', mapId, revealed });
    const cur = sessionRef.current;
    if (cur.activeBattleMapId !== mapId) return;
    const rec = cur.battleMaps.find(b => b.map.id === mapId);
    if (!rec) return;
    hostRef.current?.broadcast({ type: 'FOG_UPDATE', revealed } satisfies SessionMessage);
    hostRef.current?.updateSnapshot({ ..._getSnapshot(), battle: { ...rec, revealed } });
  }, [_getSnapshot]);

  const pushBattleMapImage = useCallback(async (imageRefId: string, mime: string, buffer: ArrayBuffer, peerIds?: string[]): Promise<void> => {
    if (!hostRef.current) return;
    const targets = peerIds ?? sessionRef.current.peers.filter(p => p.connected).map(p => p.peerId);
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
    for (const pid of targets) {
      if (!sentImageRefIdsRef.current.has(pid)) sentImageRefIdsRef.current.set(pid, new Set());
      sentImageRefIdsRef.current.get(pid)!.add(imageRefId);
    }
    setTimeout(() => setMapTransferProgress({}), 3000);
  }, []);

  // Auto-envio de imagem na primeira vez que cada peer conectado vê este imageRefId (Fase 13) —
  // torna a navegação entre mapas fluida sem exigir o botão manual "Reenviar imagem" a cada salto
  const _ensureImageSent = useCallback(async (imageRefId: string): Promise<void> => {
    const targets = sessionRef.current.peers
      .filter(p => p.connected)
      .map(p => p.peerId)
      .filter(pid => !sentImageRefIdsRef.current.get(pid)?.has(imageRefId));
    if (targets.length === 0) return;
    const res = await getMapImageDB(imageRefId);
    if (!res) return;
    await pushBattleMapImage(imageRefId, res.meta.mime, res.buffer, targets);
  }, [pushBattleMapImage]);

  // Navegação entre mapas (Fase 13) — sempre disparada pelo mestre; jogadores só veem
  // marcadores revelados como informação (GuestBattleView), nunca trocam o mapa ativo sozinhos
  const navigateToMap = useCallback((mapId: string): void => {
    const record = sessionRef.current.battleMaps.find(b => b.map.id === mapId);
    if (!record) return;
    activateBattleMap(mapId);
    if (record.map.imageRefId) void _ensureImageSent(record.map.imageRefId);
  }, [activateBattleMap, _ensureImageSent]);

  const addMapCategory = useCallback((category: string): void => {
    const trimmed = category.trim();
    if (!trimmed) return;
    dispatch({ type: 'ADD_MAP_CATEGORY', category: trimmed });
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

  // onPeersChange (definido dentro de openSession) precisa de assignCharacter e
  // _ensureImageSent, que só existem depois — as refs fecham o ciclo sem reordenar as declarações
  assignCharacterRef.current = assignCharacter;
  ensureImageSentRef.current = _ensureImageSent;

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
  }, [session.role, session.battleMaps, session.activeBattleMapId, session.assignedCharacters, session.log, session.npcs, session.sheetUnlocked, _persistSessionNow]);

  // Cleanup on unmount
  useEffect(() => {
    intentionalDisconnectRef.current = false;
    return () => {
      intentionalDisconnectRef.current = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (sheetTimerRef.current) clearTimeout(sheetTimerRef.current);
      for (const t of masterSheetTimersRef.current.values()) clearTimeout(t);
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
      chooseCharacter,
      startPlayerCharacter,
      playerCreationError,
      closeSession,
      sendMessage,
      broadcastFromHost,
      rollDice,
      sendChatMessage,
      sendPlayerAction,
      editNotebook,
      editMySheet,
      dismissSheetNotice,
      submitBuilder,
      builderReply,
      sheetSaving,
      setSheetUnlocked,
      combatSetup,
      combatEndAdvantage,
      combatRollNpcs,
      combatSetInitiative,
      combatBegin,
      combatNext,
      combatMove,
      combatRemove,
      combatAddLate,
      endCombat,
      setPeerReadyAsMaster,
      sendInitiativeRoll,
      applyHp,
      applyConditions,
      assignCharacter,
      setReady,
      removePeer,
      createBattleMap,
      activateBattleMap,
      deleteBattleMap,
      updateBattleMap,
      setBattleTokens,
      moveBattleToken,
      setFogCells,
      pushBattleMapImage,
      navigateToMap,
      addMapCategory,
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
