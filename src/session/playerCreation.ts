import type { Character } from '../types/character.ts';
import { MAX_PLAYERS } from './join.ts';
import { isValidPin } from './pin.ts';

export interface PlayerCreationRequest { requestId: string; pin: string }
export function newPlayerCreationId(): string {
  // randomUUID não existe em HTTP no celular; usa o mesmo formato com getRandomValues.
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
const requestIdOk = (x: unknown): x is string => typeof x === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);

export function parsePlayerCreation(raw: unknown): PlayerCreationRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return requestIdOk(r.requestId) && typeof r.pin === 'string' && isValidPin(r.pin)
    ? { requestId: r.requestId.toLowerCase(), pin: r.pin } : null;
}

// O ID inclui o mundo do host: um reenvio não cria outra ficha nem atinge outra campanha.
export function decidePlayerCreation(raw: unknown, worldId: string, chars: Character[], connectedCount: number):
  | { kind: 'new' | 'existing'; characterId: string; request: PlayerCreationRequest }
  | { kind: 'rejected'; message: string } {
  const request = parsePlayerCreation(raw);
  if (!request) return { kind: 'rejected', message: 'Escolha um PIN de 4 números e tente novamente.' };
  const characterId = `player-${worldId}-${request.requestId}`;
  if (chars.some(c => c.id === characterId && c.worldId === worldId)) return { kind: 'existing', characterId, request };
  if (connectedCount >= MAX_PLAYERS) return { kind: 'rejected', message: 'Mesa cheia (máximo de 6 jogadores).' };
  if (chars.filter(c => c.creation?.status === 'reserved').length >= MAX_PLAYERS) {
    return { kind: 'rejected', message: 'Há 6 fichas em criação nesta campanha. Retome uma ficha existente ou peça ao mestre para remover as abandonadas.' };
  }
  return { kind: 'new', characterId, request };
}

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const key = (hostId: string) => `grimorio_create_player_${hostId.toLowerCase()}`;

// Só credenciais de entrada; nunca vão no rascunho, roster ou broadcast.
export function loadPlayerCreation(s: KV, hostId: string): PlayerCreationRequest | null {
  try { return parsePlayerCreation(JSON.parse(s.getItem(key(hostId)) ?? 'null')); } catch { return null; }
}
export function savePlayerCreation(s: KV, hostId: string, request: PlayerCreationRequest): void {
  s.setItem(key(hostId), JSON.stringify(request));
}
export function clearPlayerCreation(s: KV, hostId: string): void { s.removeItem(key(hostId)); }
