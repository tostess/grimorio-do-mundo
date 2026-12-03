import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogVersion } from '../../../src/domain/character-builder/engine.ts';
import { createReservedCharacter, methodOfDraft, RESERVED_NAME } from '../../../src/domain/character-builder/reserve.ts';
import { decideBuilderSubmit } from '../../../src/session/builderSubmit.ts';
import { buildRoster } from '../../../src/session/join.ts';
import { toPlayerSheet } from '../../../src/session/playerSheet.ts';
import { normalizeCharacter, normalizePlayerSheet } from '../../../src/session/normalizeCharacter.ts';
import { isValidPin } from '../../../src/session/pin.ts';
import { srdContent } from '../srdContent.ts';
import { fighterDraft } from '../fixtures.ts';

const content = srdContent();

test('reserva: ficha vazia com PIN válido e política dentro; aparece na lista como pendente', () => {
  const r = createReservedCharacter('w1', 'point_buy');
  assert.equal(r.name, RESERVED_NAME);
  assert.ok(isValidPin(r.pin));
  assert.equal(r.creation?.status, 'reserved');
  assert.equal(r.creation?.policy?.abilityMethod, 'point_buy');
  const roster = buildRoster([r], [], () => false, {});
  assert.equal(roster.length, 1);
  assert.equal(roster[0].pending, true);
  assert.equal(JSON.stringify(roster).includes(r.pin!), false, 'PIN nunca vai na lista');
  const done = { ...r, creation: { ...r.creation!, status: 'complete' as const } };
  assert.equal(buildRoster([done], [], () => false, {})[0].pending, undefined);
});

test('reserva viaja na ficha do jogador sem PIN e sobrevive à normalização', () => {
  const r = createReservedCharacter('w1', 'standard_array');
  const sheet = normalizePlayerSheet(toPlayerSheet(r));
  assert.equal(sheet.creation?.status, 'reserved');
  assert.equal(sheet.creation?.policy?.policyVersion, r.creation!.policy!.policyVersion);
  assert.equal((sheet as unknown as Record<string, unknown>).pin, undefined);
  assert.equal(normalizeCharacter(JSON.parse(JSON.stringify(r))).creation?.status, 'reserved');
});

test('fluxo do host: reserva → envio → ficha completa; reenvio idempotente; outro envio recusado', () => {
  const r = createReservedCharacter('w1', 'standard_array');
  const policy = r.creation!.policy!;
  const msg = { schemaVersion: 1, submissionId: 'sub_abc123', draft: fighterDraft(), policyVersion: policy.policyVersion, catalogVersion: catalogVersion(content) };
  const d = decideBuilderSubmit(r, msg, content);
  assert.equal(d.kind, 'saved');
  if (d.kind !== 'saved') return;
  assert.equal(d.character.id, r.id);
  assert.equal(d.character.pin, r.pin);
  assert.equal(d.character.name, 'Brann');
  assert.equal(d.character.hpMax, 12);
  const again = decideBuilderSubmit(d.character, msg, content);
  assert.equal(again.kind, 'saved');
  assert.equal(again.kind === 'saved' && again.idempotent, true);
  assert.equal(decideBuilderSubmit(d.character, { ...msg, submissionId: 'sub_other1' }, content).kind, 'rejected');
  const sheet = toPlayerSheet(d.character);
  assert.equal(sheet.creation?.submissionId, 'sub_abc123');
});

test('método de atributos lido da versão da política do rascunho', () => {
  const r = createReservedCharacter('w1', 'point_buy');
  assert.equal(methodOfDraft({ ...fighterDraft(), policyVersion: r.creation!.policy!.policyVersion }), 'point_buy');
  assert.equal(methodOfDraft(fighterDraft()), 'standard_array');
});
