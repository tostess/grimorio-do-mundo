import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptNotebookSave, resolveNotebookOnJoin, NOTEBOOK_MAX_CHARS } from '../../src/session/notebook.ts';
import type { PeerInfo } from '../../src/types/session.ts';

const peer = (over: Partial<PeerInfo>): PeerInfo =>
  ({ peerId: 'p1', playerName: 'Aria', characterId: 'c1', connected: true, ready: false, ...over });

test('gravação de remetente desconhecido, caído ou sem personagem é descartada', () => {
  assert.equal(acceptNotebookSave(undefined, 'x'), null);
  assert.equal(acceptNotebookSave(peer({ connected: false }), 'x'), null);
  assert.equal(acceptNotebookSave(peer({ characterId: null }), 'x'), null);
});

test('gravação válida vai para o personagem do remetente', () => {
  assert.deepEqual(acceptNotebookSave(peer({}), 'anotação'), { characterId: 'c1', text: 'anotação' });
});

test('texto acima do limite é cortado em 50.000 caracteres', () => {
  assert.equal(NOTEBOOK_MAX_CHARS, 50_000);
  const r = acceptNotebookSave(peer({}), 'a'.repeat(50_001));
  assert.equal(r?.text.length, 50_000);
});

test('sem rascunho, vale o texto do mestre', () => {
  assert.deepEqual(resolveNotebookOnJoin('do mestre', null, 'c1'), { text: 'do mestre', resend: false });
});

test('rascunho não confirmado do mesmo personagem vence e é reenviado', () => {
  const draft = { characterId: 'c1', text: 'escrito offline', rev: 4 };
  assert.deepEqual(resolveNotebookOnJoin('antigo', draft, 'c1'), { text: 'escrito offline', resend: true });
});

test('rascunho de outro personagem é ignorado', () => {
  const draft = { characterId: 'c2', text: 'outro', rev: 1 };
  assert.deepEqual(resolveNotebookOnJoin('do mestre', draft, 'c1'), { text: 'do mestre', resend: false });
});
