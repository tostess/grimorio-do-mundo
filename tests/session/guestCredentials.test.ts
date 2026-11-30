import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadCredentials, saveCredentials, clearCredentials, getDeviceId,
  loadNotebookDraft, saveNotebookDraft, clearNotebookDraft,
} from '../../src/session/guestCredentials.ts';

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    map: m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
  };
}

const creds = { hostId: 'abc123', characterId: 'c1', pin: '1234' };

test('credenciais salvas voltam iguais', () => {
  const s = fakeStorage();
  saveCredentials(s, creds);
  assert.deepEqual(loadCredentials(s), creds);
});

test('credencial incompleta é tratada como ausente', () => {
  const s = fakeStorage();
  saveCredentials(s, creds);
  s.removeItem('grimorio_join_pin');
  assert.equal(loadCredentials(s), null);
  assert.equal(loadCredentials(fakeStorage()), null);
});

test('limpar credenciais preserva o deviceId', () => {
  const s = fakeStorage();
  const id = getDeviceId(s, () => 'dev-1');
  saveCredentials(s, creds);
  clearCredentials(s);
  assert.equal(loadCredentials(s), null);
  assert.equal(s.map.has('grimorio_join_host'), false);
  assert.equal(s.map.has('grimorio_join_character'), false);
  assert.equal(s.map.has('grimorio_join_pin'), false);
  assert.equal(getDeviceId(s, () => 'dev-2'), id);
});

test('deviceId é gerado uma vez e reaproveitado', () => {
  const s = fakeStorage();
  assert.equal(getDeviceId(s, () => 'dev-1'), 'dev-1');
  assert.equal(getDeviceId(s, () => 'dev-2'), 'dev-1');
});

test('rascunho do caderno é guardado por personagem', () => {
  const s = fakeStorage();
  saveNotebookDraft(s, { characterId: 'c1', text: 'olá', rev: 3 });
  assert.deepEqual(loadNotebookDraft(s, 'c1'), { characterId: 'c1', text: 'olá', rev: 3 });
  assert.equal(loadNotebookDraft(s, 'c2'), null);
  clearNotebookDraft(s, 'c1');
  assert.equal(loadNotebookDraft(s, 'c1'), null);
});

test('rascunho corrompido é ignorado', () => {
  const s = fakeStorage();
  s.setItem('grimorio_notebook_draft_c1', '{nao-json');
  assert.equal(loadNotebookDraft(s, 'c1'), null);
  s.setItem('grimorio_notebook_draft_c1', JSON.stringify({ text: 1 }));
  assert.equal(loadNotebookDraft(s, 'c1'), null);
});

test('deviceId funciona sem crypto.randomUUID (HTTP comum na rede local)', () => {
  const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(globalThis.crypto), 'randomUUID');
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true });
  try {
    const id = getDeviceId(fakeStorage());
    assert.equal(typeof id, 'string');
    assert.ok(id.length >= 16, id);
  } finally {
    delete (globalThis.crypto as unknown as Record<string, unknown>).randomUUID;
    if (desc && !('randomUUID' in globalThis.crypto)) Object.defineProperty(Object.getPrototypeOf(globalThis.crypto), 'randomUUID', desc);
  }
});
