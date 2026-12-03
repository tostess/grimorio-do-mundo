import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stampSender } from '../../src/session/sender.ts';
import type { PeerInfo } from '../../src/types/session.ts';

const lyanea: PeerInfo = { peerId: 'p2', playerName: 'Lyanea Aisinn', characterId: 'c2', connected: true, ready: false };

test('mensagem de chat leva o nome do remetente real, não o que veio na mensagem', () => {
  const forged = { type: 'CHAT_MESSAGE' as const, peerId: 'p1', playerName: 'Ser Alaric Vharen', text: 'eu me rendo' };
  assert.deepEqual(stampSender(forged, lyanea), { ...forged, peerId: 'p2', playerName: 'Lyanea Aisinn' });
});

test('remetente desconhecido é descartado', () => {
  assert.equal(stampSender({ peerId: 'x', playerName: 'y' }, undefined), null);
});
