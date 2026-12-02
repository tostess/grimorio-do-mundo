import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newSheetEpoch, sheetVersionOf, shouldSendAvatar } from '../../src/session/sheetVersion.ts';

test('versão de ficha ainda não enviada é a época da sessão; depois, a guardada', () => {
  const epoch = newSheetEpoch(1_764_000_000_000);
  const versions = new Map<string, number>([['c2', epoch + 3]]);
  assert.equal(sheetVersionOf(versions, 'c1', epoch), epoch);
  assert.equal(sheetVersionOf(versions, 'c2', epoch), epoch + 3);
});

test('época nova nunca casa com versões de uma sessão anterior', () => {
  const old = newSheetEpoch(1_764_000_000_000);
  const reopened = newSheetEpoch(1_764_000_060_000);
  for (const v of [1, 2, old, old + 1, old + 50]) assert.notEqual(sheetVersionOf(new Map(), 'c1', reopened), v);
});

test('avatar vai na entrada e quando o avatarId mudou desde o último envio', () => {
  assert.equal(shouldSendAvatar({ join: true, lastSent: 'a1', avatarId: 'a1' }), true);
  assert.equal(shouldSendAvatar({ join: false, lastSent: undefined, avatarId: 'a1' }), true, 'nunca enviado');
  assert.equal(shouldSendAvatar({ join: false, lastSent: 'a1', avatarId: 'a1' }), false);
  assert.equal(shouldSendAvatar({ join: false, lastSent: 'a1', avatarId: 'a2' }), true);
  assert.equal(shouldSendAvatar({ join: false, lastSent: 'a1', avatarId: undefined }), true, 'avatar removido');
  assert.equal(shouldSendAvatar({ join: false, lastSent: null, avatarId: undefined }), false);
});
