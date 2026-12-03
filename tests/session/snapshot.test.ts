import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickSnapshot } from '../../src/session/snapshot.ts';
import type { SessionSnapshot } from '../../src/types/session.ts';

const base: SessionSnapshot = {
  peers: [],
  assignedCharacters: {},
  combat: { active: false, round: 0, currentTurnIndex: 0, entries: [] },
  audioState: { active: {} },
  battle: null,
  breadcrumb: [],
};

test('snapshot só leva os campos públicos da mesa, mesmo recebendo o estado inteiro do mestre', () => {
  const hostState = {
    ...base,
    role: 'host', myPeerId: 'abc123', hostPeerId: 'abc123',
    notebooks: { c1: { text: 'segredo do jogador' } }, npcs: [{ name: 'Vilão oculto' }],
    mySheet: { notes: 'x' }, log: [{ text: 'log do mestre' }], battleMaps: [{ id: 'outro mapa' }],
  } as unknown as SessionSnapshot;
  const snap = pickSnapshot(hostState);
  assert.deepEqual(Object.keys(snap).sort(), ['assignedCharacters', 'audioState', 'battle', 'breadcrumb', 'combat', 'peers']);
  assert.ok(!JSON.stringify(snap).includes('segredo'));
  assert.ok(!JSON.stringify(snap).includes('Vilão'));
});

test('snapshot preserva os valores públicos', () => {
  const peers = [{ peerId: 'p1', playerName: 'Aria', characterId: 'c1', connected: true, ready: true }];
  assert.deepEqual(pickSnapshot({ ...base, peers }).peers, peers);
});
