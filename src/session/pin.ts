export const PIN_LENGTH = 4;
export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCK_MS = 30_000;

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && /^\d{4}$/.test(pin);
}

export function generatePin(random: () => number = Math.random): string {
  return String(Math.floor(random() * 10_000)).padStart(PIN_LENGTH, '0');
}

export interface PinGuard {
  status(characterId: string, now: number): { locked: false } | { locked: true; retryInSec: number };
  fail(characterId: string, now: number): { attemptsLeft: number; retryInSec?: number };
  succeed(characterId: string): void;
}

export function createPinGuard(): PinGuard {
  const failures = new Map<string, number>();
  const lockedUntil = new Map<string, number>();

  return {
    status(characterId, now) {
      const until = lockedUntil.get(characterId);
      if (until === undefined || now >= until) return { locked: false };
      return { locked: true, retryInSec: Math.ceil((until - now) / 1000) };
    },
    fail(characterId, now) {
      const count = (failures.get(characterId) ?? 0) + 1;
      if (count >= MAX_PIN_ATTEMPTS) {
        failures.delete(characterId);
        lockedUntil.set(characterId, now + PIN_LOCK_MS);
        return { attemptsLeft: 0, retryInSec: PIN_LOCK_MS / 1000 };
      }
      failures.set(characterId, count);
      return { attemptsLeft: MAX_PIN_ATTEMPTS - count };
    },
    succeed(characterId) {
      failures.delete(characterId);
      lockedUntil.delete(characterId);
    },
  };
}
