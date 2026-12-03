import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidePlayerCreation, parsePlayerCreation, newPlayerCreationId, loadPlayerCreation, savePlayerCreation, clearPlayerCreation } from '../../../src/session/playerCreation.ts';
import { createReservedCharacter } from '../../../src/domain/character-builder/reserve.ts';
import { decideJoin, createSerialQueue } from '../../../src/session/join.ts';
import { decideBuilderSubmit } from '../../../src/session/builderSubmit.ts';
import { catalogVersion, createPolicy } from '../../../src/domain/character-builder/catalog.ts';
import { fighterDraft } from '../fixtures.ts';
import { srdContent } from '../srdContent.ts';

const request = { requestId: '12345678-1234-1234-1234-123456789abc', pin: '1234' };

test('jogador inicia sem reserva manual, com PIN próprio e ID definido pelo mundo do host', () => {
  const result = decidePlayerCreation({ ...request, characterId: 'ficha-de-outro', worldId: 'outro' }, 'mundo', [], 0);
  assert.equal(result.kind, 'new');
  if (result.kind === 'rejected') return;
  assert.equal(result.characterId, `player-mundo-${request.requestId}`);
  const char = { ...createReservedCharacter('mundo', 'standard_array'), id: result.characterId, pin: result.request.pin };
  const joined = decideJoin({ character: char, pin: request.pin, deviceId: 'aparelho', locked: false, bound: null, connectedCount: 0 });
  assert.equal(joined.kind, 'accept');
  assert.equal(decideJoin({ character: char, pin: '9999', deviceId: 'outro', locked: false, bound: null, connectedCount: 0 }).kind, 'reject');
  assert.equal(char.creation?.status, 'reserved');
  const content = srdContent();
  const policy = createPolicy();
  const completed = decideBuilderSubmit(char, { schemaVersion: 1, submissionId: 'envio-jogador', draft: fighterDraft(), policyVersion: policy.policyVersion, catalogVersion: catalogVersion(content) }, content);
  assert.equal(completed.kind, 'saved');
  if (completed.kind === 'saved') {
    assert.equal(completed.character.id, char.id);
    assert.equal(completed.character.pin, request.pin);
    assert.equal(completed.character.creation?.status, 'complete');
  }
});

test('entrada rejeita pedido malformado, PIN inválido, mesa cheia e excesso de fichas em criação', () => {
  for (const raw of [null, [], {}, { ...request, requestId: '../../main' }, { ...request, pin: 1234 }, { ...request, pin: '12' }, { ...request, pin: 'abcd' }]) {
    assert.equal(parsePlayerCreation(raw), null);
    assert.equal(decidePlayerCreation(raw, 'mundo', [], 0).kind, 'rejected');
  }
  assert.equal(decidePlayerCreation(request, 'mundo', [], 6).kind, 'rejected');
  const pending = Array.from({ length: 6 }, () => createReservedCharacter('mundo', 'standard_array'));
  assert.equal(decidePlayerCreation(request, 'mundo', pending, 0).kind, 'rejected');
});

test('ACK perdido ou pedido repetido retorna a mesma ficha, preservando PIN e ficha concluída', async () => {
  const queue = createSerialQueue();
  const chars: ReturnType<typeof createReservedCharacter>[] = [];
  const start = () => queue(async () => {
    const result = decidePlayerCreation(request, 'mundo', chars, 0);
    assert.notEqual(result.kind, 'rejected');
    if (result.kind === 'new') chars.push({ ...createReservedCharacter('mundo', 'standard_array'), id: result.characterId, pin: request.pin });
    return result;
  });
  const results = await Promise.all([start(), start(), start()]);
  assert.deepEqual(results.map(r => r.kind), ['new', 'existing', 'existing']);
  assert.equal(chars.length, 1);
  const repeated = decidePlayerCreation({ ...request, pin: '9999' }, 'mundo', chars, 6);
  assert.equal(repeated.kind, 'existing');
  assert.equal(chars[0].pin, '1234');
  const otherWorld = decidePlayerCreation(request, 'outro-mundo', [], 0);
  assert.notEqual(otherWorld.kind === 'rejected' ? '' : otherWorld.characterId, chars[0].id);
});

test('pedido local sobrevive à recarga, é separado por sessão e pode ser limpo após a entrada', () => {
  const data = new Map<string, string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
  savePlayerCreation(store, 'ABC', request);
  assert.deepEqual(loadPlayerCreation(store, 'abc'), request);
  assert.equal(loadPlayerCreation(store, 'outra'), null);
  clearPlayerCreation(store, 'abc');
  assert.equal(loadPlayerCreation(store, 'ABC'), null);
  const id = newPlayerCreationId();
  assert.ok(parsePlayerCreation({ requestId: id, pin: '0000' }));
  assert.notEqual(newPlayerCreationId(), id);
});
