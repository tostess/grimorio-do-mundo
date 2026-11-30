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

// ── Estado do caderno no store (correção: texto e rev não podem viver no componente) ──
import { notebookOnJoin, notebookOnEdit, notebookOnAck, isNotebookPending } from '../../src/session/notebook.ts';

test('edições confirmadas continuam valendo quando o caderno chega de novo do mestre', () => {
  let { local } = notebookOnJoin(null, 'A', null, 'c1');
  local = notebookOnEdit(local, 'A B C');
  assert.equal(isNotebookPending(local), true);
  ({ local } = notebookOnAck(local, local.rev));
  assert.equal(isNotebookPending(local), false);
  // reconexão: o mestre manda o texto salvo; rev nunca volta atrás
  const again = notebookOnJoin(local, 'A B C', null, 'c1');
  assert.equal(again.local.text, 'A B C');
  assert.ok(again.local.rev >= local.rev);
  const edited = notebookOnEdit(again.local, 'A B C D');
  assert.equal(isNotebookPending(edited), true);
  const acked = notebookOnAck(edited, edited.rev);
  assert.equal(acked.clearDraft, true);
  assert.equal(isNotebookPending(acked.local), false);
});

test('confirmação antiga não marca como salvo uma edição mais nova', () => {
  let { local } = notebookOnJoin(null, '', null, 'c1');
  local = notebookOnEdit(local, 'x');
  const firstRev = local.rev;
  local = notebookOnEdit(local, 'xy');
  const r = notebookOnAck(local, firstRev);
  assert.equal(r.clearDraft, false);
  assert.equal(isNotebookPending(r.local), true);
});

test('rascunho pendente vence o texto do mestre na entrada e é reenviado', () => {
  const r = notebookOnJoin(null, 'velho', { characterId: 'c1', text: 'novo offline', rev: 7 }, 'c1');
  assert.equal(r.local.text, 'novo offline');
  assert.equal(r.local.rev, 7);
  assert.equal(r.resend, true);
});
