import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoster, decideJoin, createSerialQueue } from '../../src/session/join.ts';
import type { Character } from '../../src/types/character.ts';
import type { PeerInfo } from '../../src/types/session.ts';

// Só os campos que as regras de entrada leem — os testes não passam pelo tsc
function makeChar(over: Partial<Character>): Character {
  return { id: 'c1', name: 'Aria', race: 'Elfa', class: 'Ladina', level: 5, pin: '1234', ...over } as Character;
}

function peer(over: Partial<PeerInfo>): PeerInfo {
  return { peerId: 'p1', playerName: 'x', characterId: null, connected: true, ready: false, ...over };
}

const never = () => false;

test('roster lista só fichas com PIN válido, ordenadas por nome, sem expor o PIN', () => {
  const chars = [
    makeChar({ id: 'z', name: 'Zed' }),
    makeChar({ id: 'nopin', name: 'Sem PIN', pin: undefined }),
    makeChar({ id: 'short', name: 'Curto', pin: '12' }),
    makeChar({ id: 'a', name: 'Ária' }),
  ];
  const roster = buildRoster(chars, [], never, { a: 'data:thumb' });
  assert.deepEqual(roster.map(r => r.id), ['a', 'z']);
  for (const entry of roster) assert.ok(!('pin' in entry));
  assert.equal(roster[0].avatarThumb, 'data:thumb');
  assert.equal(roster[0].status, 'free');
});

test('roster marca em jogo só com peer conectado, e bloqueio prevalece', () => {
  const chars = [makeChar({ id: 'a', name: 'A' }), makeChar({ id: 'b', name: 'B' }), makeChar({ id: 'c', name: 'C' })];
  const peers = [
    peer({ peerId: 'p1', characterId: 'a', connected: true }),
    peer({ peerId: 'p2', characterId: 'b', connected: false }),
    peer({ peerId: 'p3', characterId: 'c', connected: true }),
  ];
  const roster = buildRoster(chars, peers, id => id === 'c', {});
  assert.deepEqual(roster.map(r => r.status), ['in_use', 'free', 'locked']);
});

const base = { pin: '1234', deviceId: 'dev-A', locked: false, bound: null, connectedCount: 0 };

test('decideJoin rejeita personagem inexistente ou sem PIN', () => {
  assert.deepEqual(decideJoin({ ...base, character: undefined }), { kind: 'reject', reason: 'unknown_character' });
  assert.deepEqual(decideJoin({ ...base, character: makeChar({ pin: undefined }) }), { kind: 'reject', reason: 'unknown_character' });
});

test('decideJoin respeita bloqueio antes do PIN', () => {
  assert.deepEqual(decideJoin({ ...base, character: makeChar({}), locked: true }), { kind: 'reject', reason: 'locked' });
});

test('decideJoin rejeita PIN errado', () => {
  assert.deepEqual(decideJoin({ ...base, character: makeChar({}), pin: '9999' }), { kind: 'reject', reason: 'wrong_pin' });
});

test('decideJoin barra personagem em jogo em outro aparelho', () => {
  const r = decideJoin({ ...base, character: makeChar({}), bound: { peerId: 'p1', connected: true, deviceId: 'dev-B' } });
  assert.deepEqual(r, { kind: 'reject', reason: 'in_use' });
});

test('decideJoin deixa o mesmo aparelho retomar mesmo com a conexão antiga viva', () => {
  const r = decideJoin({ ...base, character: makeChar({}), bound: { peerId: 'p1', connected: true, deviceId: 'dev-A' } });
  assert.deepEqual(r, { kind: 'accept', replacePeerId: 'p1' });
});

test('decideJoin deixa retomar personagem cujo aparelho caiu', () => {
  const r = decideJoin({ ...base, character: makeChar({}), bound: { peerId: 'p1', connected: false, deviceId: 'dev-B' } });
  assert.deepEqual(r, { kind: 'accept', replacePeerId: 'p1' });
});

test('decideJoin recusa mesa cheia, exceto quando o dono retoma', () => {
  assert.deepEqual(decideJoin({ ...base, character: makeChar({}), connectedCount: 6 }), { kind: 'reject', reason: 'full' });
  const r = decideJoin({ ...base, character: makeChar({}), connectedCount: 6, bound: { peerId: 'p1', connected: true, deviceId: 'dev-A' } });
  assert.deepEqual(r, { kind: 'accept', replacePeerId: 'p1' });
});

test('decideJoin aceita entrada nova', () => {
  assert.deepEqual(decideJoin({ ...base, character: makeChar({}) }), { kind: 'accept', replacePeerId: null });
});

test('fila serial roda um job por vez, mesmo após falha', async () => {
  const run = createSerialQueue();
  const done: number[] = [];
  const first = run(() => new Promise<void>(r => setTimeout(() => { done.push(1); r(); }, 20)));
  const second = run(async () => { done.push(2); });
  await Promise.all([first, second]);
  assert.deepEqual(done, [1, 2]);

  const failing = run(async () => { throw new Error('x'); });
  await assert.rejects(failing);
  assert.equal(await run(async () => 'ok'), 'ok');
});
