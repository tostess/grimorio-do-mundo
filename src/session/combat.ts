import type { AdvantageSide, CombatState, InitiativeEntry } from '../types/session.ts';

// Regras puras do combate por turnos. O host aplica e envia o estado inteiro (COMBAT_STATE).

export const IDLE_COMBAT: CombatState = {
  active: false, phase: 'idle', advantageSide: null, round: 0, currentTurnIndex: 0, entries: [],
};

export const INITIATIVE_MIN = -20;
export const INITIATIVE_MAX = 60;

export function isValidInitiative(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= INITIATIVE_MIN && n <= INITIATIVE_MAX;
}

export function isDown(e: InitiativeEntry): boolean {
  return e.hp <= 0;
}

export function sideOf(e: InitiativeEntry): AdvantageSide {
  return e.isNPC ? 'enemies' : 'players';
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function normalizeEntry(raw: unknown): InitiativeEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.name !== 'string') return null;
  const entry: InitiativeEntry = {
    id: r.id,
    name: r.name,
    initiative: isValidInitiative(r.initiative) ? r.initiative : null,
    initBonus: num(r.initBonus, 0),
    hp: num(r.hp, 0),
    hpMax: num(r.hpMax, 0),
    ac: num(r.ac, 10),
    isNPC: r.isNPC === true,
    conditions: Array.isArray(r.conditions) ? r.conditions.filter((c): c is string => typeof c === 'string') : [],
  };
  if (typeof r.peerId === 'string') entry.peerId = r.peerId;
  if (typeof r.characterId === 'string') entry.characterId = r.characterId;
  if (typeof r.color === 'string') entry.color = r.color;
  return entry;
}

/** Aceita estado de versões antigas (sem phase/initBonus) e qualquer lixo vindo da rede. */
export function normalizeCombat(raw: unknown): CombatState {
  if (!raw || typeof raw !== 'object') return IDLE_COMBAT;
  const r = raw as Record<string, unknown>;
  const phase = r.phase === 'advantage' || r.phase === 'rolling' || r.phase === 'running' || r.phase === 'idle'
    ? r.phase
    : (r.active === true ? 'running' : 'idle');
  const entries = Array.isArray(r.entries)
    ? r.entries.map(normalizeEntry).filter((x): x is InitiativeEntry => x !== null)
    : [];
  if (phase === 'idle' || entries.length === 0) return IDLE_COMBAT;
  const idx = num(r.currentTurnIndex, 0);
  return {
    active: true,
    phase,
    advantageSide: phase === 'advantage' && (r.advantageSide === 'players' || r.advantageSide === 'enemies')
      ? r.advantageSide : null,
    round: Math.max(0, Math.floor(num(r.round, phase === 'running' ? 1 : 0))),
    currentTurnIndex: Number.isInteger(idx) && idx >= 0 && idx < entries.length ? idx : 0,
    entries,
  };
}

export function setupCombat(entries: InitiativeEntry[], side: AdvantageSide | null): CombatState {
  if (entries.length === 0) return IDLE_COMBAT;
  return {
    active: true,
    phase: side ? 'advantage' : 'rolling',
    advantageSide: side,
    round: 0,
    currentTurnIndex: 0,
    entries: entries.map(e => ({ ...e, initiative: null })),
  };
}

export function endAdvantage(s: CombatState): CombatState {
  if (s.phase !== 'advantage') return s;
  return { ...s, phase: 'rolling', advantageSide: null };
}

function patchEntry(s: CombatState, entryId: string, patch: Partial<InitiativeEntry>): CombatState {
  return { ...s, entries: s.entries.map(e => e.id === entryId ? { ...e, ...patch } : e) };
}

/** Rolagem enviada pelo jogador: uma vez só, apenas na fase de iniciativa. */
export function recordInitiative(s: CombatState, entryId: string, total: number): CombatState {
  if (s.phase !== 'rolling' || !isValidInitiative(total)) return s;
  const entry = s.entries.find(e => e.id === entryId);
  if (!entry || entry.initiative !== null) return s;
  return patchEntry(s, entryId, { initiative: total });
}

/** Mestre define ou corrige a iniciativa de qualquer um (null apaga). */
export function setInitiative(s: CombatState, entryId: string, total: number | null): CombatState {
  if (s.phase === 'idle' || (total !== null && !isValidInitiative(total))) return s;
  if (!s.entries.some(e => e.id === entryId)) return s;
  return patchEntry(s, entryId, { initiative: total });
}

export function rollNpcInitiatives(s: CombatState, d20: () => number): CombatState {
  if (s.phase === 'idle') return s;
  return {
    ...s,
    entries: s.entries.map(e => {
      if (!e.isNPC || e.initiative !== null) return e;
      const total = Math.max(INITIATIVE_MIN, Math.min(INITIATIVE_MAX, d20() + Math.round(e.initBonus)));
      return { ...e, initiative: total };
    }),
  };
}

export function canBegin(s: CombatState): boolean {
  return s.phase === 'rolling' && s.entries.length > 0 && s.entries.every(e => e.initiative !== null);
}

function compareEntries(a: InitiativeEntry, b: InitiativeEntry): number {
  return (b.initiative ?? INITIATIVE_MIN - 1) - (a.initiative ?? INITIATIVE_MIN - 1)
    || b.initBonus - a.initBonus
    || Number(a.isNPC) - Number(b.isNPC)
    || a.name.localeCompare(b.name, 'pt-BR');
}

export function beginRounds(s: CombatState): CombatState {
  if (!canBegin(s)) return s;
  return { ...s, phase: 'running', advantageSide: null, round: 1, currentTurnIndex: 0, entries: [...s.entries].sort(compareEntries) };
}

/** NPC caído é pulado; jogador caído não (faz teste de morte na vez dele). */
export function nextTurn(s: CombatState): CombatState {
  if (s.phase !== 'running' || s.entries.length === 0) return s;
  const n = s.entries.length;
  let idx = s.currentTurnIndex;
  let round = s.round;
  for (let step = 0; step < n; step++) {
    idx += 1;
    if (idx >= n) { idx = 0; round += 1; }
    const e = s.entries[idx];
    if (!(e.isNPC && isDown(e))) return { ...s, currentTurnIndex: idx, round };
  }
  // Todos pulados: avança uma posição normalmente
  const plain = s.currentTurnIndex + 1;
  return plain >= n
    ? { ...s, currentTurnIndex: 0, round: s.round + 1 }
    : { ...s, currentTurnIndex: plain };
}

export function moveEntry(s: CombatState, entryId: string, toIndex: number): CombatState {
  const from = s.entries.findIndex(e => e.id === entryId);
  if (from < 0) return s;
  const current = s.entries[s.currentTurnIndex]?.id;
  const entries = [...s.entries];
  const [moved] = entries.splice(from, 1);
  const to = Math.max(0, Math.min(entries.length, Math.floor(toIndex)));
  entries.splice(to, 0, moved);
  const currentTurnIndex = Math.max(0, entries.findIndex(e => e.id === current));
  return { ...s, entries, currentTurnIndex };
}

export function removeEntry(s: CombatState, entryId: string): CombatState {
  const idx = s.entries.findIndex(e => e.id === entryId);
  if (idx < 0) return s;
  const entries = s.entries.filter(e => e.id !== entryId);
  if (entries.length === 0) return IDLE_COMBAT;
  let currentTurnIndex = s.currentTurnIndex;
  if (idx < currentTurnIndex) currentTurnIndex -= 1;
  if (currentTurnIndex >= entries.length) currentTurnIndex = 0;
  return { ...s, entries, currentTurnIndex };
}

/** Quem entra depois: em rodadas, vai para o fim sem rolar; antes disso, participa normalmente. */
export function addLateEntry(s: CombatState, entry: InitiativeEntry): CombatState {
  if (s.phase === 'idle' || s.entries.some(e => e.id === entry.id)) return s;
  return { ...s, entries: [...s.entries, { ...entry, initiative: null }] };
}

interface PlayerSource {
  id: string;
  name: string;
  hpCurrent: number;
  hpMax: number;
  armorClass: number;
  initiative: number;
  conditions: string[];
}

/** Entrada de jogador montada do resumo da ficha (id = peerId, convenção de HP_UPDATE). */
export function playerEntry(peerId: string, playerName: string, char: PlayerSource | null | undefined): InitiativeEntry {
  return {
    id: peerId,
    peerId,
    characterId: char?.id,
    name: char?.name ?? playerName,
    initiative: null,
    initBonus: char?.initiative ?? 0,
    hp: char?.hpCurrent ?? 10,
    hpMax: char?.hpMax ?? 10,
    ac: char?.armorClass ?? 10,
    isNPC: false,
    conditions: char ? [...char.conditions] : [],
  };
}
