import type { Character } from '../types/character';
import type { JoinRejectReason, PeerInfo, RosterEntry } from '../types/session';
import { isValidPin } from './pin.ts';

export const MAX_PLAYERS = 6;

// Peer hoje vinculado ao personagem pedido. deviceId é privado do host (nunca vai em PeerInfo)
export interface BoundPeer {
  peerId: string;
  connected: boolean;
  deviceId: string | null;
}

export function buildRoster(
  chars: Character[],
  peers: PeerInfo[],
  isLocked: (characterId: string) => boolean,
  thumbs: Record<string, string | undefined>,
): RosterEntry[] {
  return chars
    .filter(c => isValidPin(c.pin))
    .map((c): RosterEntry => {
      const inUse = peers.some(p => p.connected && p.characterId === c.id);
      return {
        id: c.id,
        name: c.name,
        race: c.race,
        class: c.class,
        level: c.level,
        avatarThumb: thumbs[c.id],
        status: isLocked(c.id) ? 'locked' : inUse ? 'in_use' : 'free',
        ...(c.creation?.status === 'reserved' ? { pending: true } : {}),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export type JoinDecision =
  | { kind: 'accept'; replacePeerId: string | null }
  | { kind: 'reject'; reason: JoinRejectReason };

export function decideJoin(input: {
  character: Character | undefined;
  pin: string;
  deviceId: string;
  locked: boolean;
  bound: BoundPeer | null;
  connectedCount: number;
}): JoinDecision {
  const { character, pin, deviceId, locked, bound, connectedCount } = input;
  if (!character || !isValidPin(character.pin)) return { kind: 'reject', reason: 'unknown_character' };
  if (locked) return { kind: 'reject', reason: 'locked' };
  if (pin !== character.pin) return { kind: 'reject', reason: 'wrong_pin' };
  // Mesmo aparelho voltando de um bloqueio: o host pode ainda não ter notado a queda da conexão antiga
  if (bound?.connected && bound.deviceId !== deviceId) return { kind: 'reject', reason: 'in_use' };
  if (connectedCount - (bound?.connected ? 1 : 0) >= MAX_PLAYERS) return { kind: 'reject', reason: 'full' };
  return { kind: 'accept', replacePeerId: bound?.peerId ?? null };
}

// Pedidos de entrada leem o SQLite (assíncrono): sem fila, dois aparelhos poderiam pegar o mesmo personagem
export function createSerialQueue(): <T>(job: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(job: () => Promise<T>): Promise<T> => {
    const result = tail.then(job);
    tail = result.catch(() => undefined);
    return result;
  };
}
