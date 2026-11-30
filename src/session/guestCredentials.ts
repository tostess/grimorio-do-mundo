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

export function getDeviceId(s: KV, makeId: () => string = () => crypto.randomUUID()): string {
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
