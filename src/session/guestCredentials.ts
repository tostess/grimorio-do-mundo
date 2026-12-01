import type { NotebookDraft } from './notebook.ts';

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface GuestCredentials {
  hostId: string;
  characterId: string;
  pin: string;
}

const HOST_KEY = 'grimorio_join_host';
const CHARACTER_KEY = 'grimorio_join_character';
const PIN_KEY = 'grimorio_join_pin';
const DEVICE_KEY = 'grimorio_device_id';
const draftKey = (characterId: string) => `grimorio_notebook_draft_${characterId}`;

export function loadCredentials(s: KV): GuestCredentials | null {
  const hostId = s.getItem(HOST_KEY);
  const characterId = s.getItem(CHARACTER_KEY);
  const pin = s.getItem(PIN_KEY);
  if (!hostId || !characterId || !pin) return null;
  return { hostId, characterId, pin };
}

export function saveCredentials(s: KV, c: GuestCredentials): void {
  s.setItem(HOST_KEY, c.hostId);
  s.setItem(CHARACTER_KEY, c.characterId);
  s.setItem(PIN_KEY, c.pin);
}

export function clearCredentials(s: KV): void {
  s.removeItem(HOST_KEY);
  s.removeItem(CHARACTER_KEY);
  s.removeItem(PIN_KEY);
}

// Sessão nova: o personagem salvo era de outra mesa e não pode virar credencial desta
export function saveSessionCode(s: KV, hostId: string): void {
  const previous = s.getItem(HOST_KEY);
  if (previous && previous.toLowerCase() !== hostId.toLowerCase()) forgetCharacter(s);
  s.setItem(HOST_KEY, hostId);
}

export function loadSessionCode(s: KV): string | null {
  return s.getItem(HOST_KEY) || null;
}

// Troca de personagem: o código da sessão fica, para voltar direto à lista
export function forgetCharacter(s: KV): void {
  s.removeItem(CHARACTER_KEY);
  s.removeItem(PIN_KEY);
}

export interface PlayerStart {
  hostId: string;
  auto?: { characterId: string; pin: string };
}

export function decidePlayerStart(s: KV, urlCode: string | null): PlayerStart | null {
  const link = urlCode ? urlCode.toLowerCase() : null;
  const saved = loadCredentials(s);
  const savedCode = loadSessionCode(s);
  if (link && savedCode && link !== savedCode.toLowerCase()) {
    // link de outra sessão: o personagem salvo não vale nela
    clearCredentials(s);
    return { hostId: link };
  }
  const hostId = link ?? savedCode;
  if (!hostId) return null;
  if (saved) return { hostId, auto: { characterId: saved.characterId, pin: saved.pin } };
  return { hostId };
}

// crypto.randomUUID só existe em contexto seguro (HTTPS/localhost); pela rede local em HTTP não
function newDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  }
  return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join('');
}

export function getDeviceId(s: KV, makeId: () => string = newDeviceId): string {
  const existing = s.getItem(DEVICE_KEY);
  if (existing) return existing;
  const id = makeId();
  s.setItem(DEVICE_KEY, id);
  return id;
}

export function loadNotebookDraft(s: KV, characterId: string): NotebookDraft | null {
  const raw = s.getItem(draftKey(characterId));
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<NotebookDraft>;
    if (typeof d.text !== 'string' || typeof d.rev !== 'number') return null;
    return { characterId, text: d.text, rev: d.rev };
  } catch {
    return null;
  }
}

export function saveNotebookDraft(s: KV, d: NotebookDraft): void {
  s.setItem(draftKey(d.characterId), JSON.stringify({ text: d.text, rev: d.rev }));
}

export function clearNotebookDraft(s: KV, characterId: string): void {
  s.removeItem(draftKey(characterId));
}
