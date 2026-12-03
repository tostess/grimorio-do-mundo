import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogVersion, createPolicy, finalizeBuilder } from '../../../src/domain/character-builder/engine.ts';
import { clearBuilder, loadBuilder, playerScope, saveBuilder } from '../../../src/domain/character-builder/draftStore.ts';
import { decideBuilderSubmit } from '../../../src/session/builderSubmit.ts';
import { applyPlayerSheetUpdate } from '../../../src/session/sheetPolicy.ts';
import { toPlayerSheet } from '../../../src/session/playerSheet.ts';
import { createNewCharacter, type Character } from '../../../src/types/character.ts';
import { srdContent } from '../srdContent.ts';
import { fighterDraft, wizardDraft } from '../fixtures.ts';

const content = srdContent();
const policy = createPolicy('standard_array');

function reserved(): Character {
  return {
    ...createNewCharacter('w1'), id: 'res-1', name: 'Personagem a criar', pin: '1234', notes: 'nota do mestre', avatarId: 'av1',
    creation: { status: 'reserved', guided: true, policy, submissionId: null, completedAt: null },
  };
}

const msg = (draft = wizardDraft(), over: Record<string, unknown> = {}) => ({
  schemaVersion: 1, submissionId: 'sub_abc123', draft,
  policyVersion: policy.policyVersion, catalogVersion: catalogVersion(content), ...over,
});

test('envio válido: host recalcula, preserva campos do mestre e grava o recibo', () => {
  const d = decideBuilderSubmit(reserved(), msg(), content, new Date('2026-12-03T10:00:00Z'));
  assert.equal(d.kind, 'saved');
  if (d.kind !== 'saved') return;
  assert.equal(d.idempotent, false);
  const c = d.character;
  assert.equal(c.id, 'res-1');
  assert.equal(c.pin, '1234');
  assert.equal(c.notes, 'nota do mestre');
  assert.equal(c.avatarId, 'av1');
  assert.equal(c.worldId, 'w1');
  assert.equal(c.name, 'Ilsa');
  assert.equal(c.hpMax, 8);
  assert.deepEqual(c.creation, { status: 'complete', guided: true, policy, submissionId: 'sub_abc123', completedAt: '2026-12-03T10:00:00.000Z' });
});

test('repetir o mesmo envio (ACK perdido) não regrava nem duplica', () => {
  const first = decideBuilderSubmit(reserved(), msg(), content);
  assert.equal(first.kind, 'saved');
  if (first.kind !== 'saved') return;
  const again = decideBuilderSubmit(first.character, msg(), content);
  assert.equal(again.kind, 'saved');
  if (again.kind === 'saved') {
    assert.equal(again.idempotent, true);
    assert.equal(again.character, first.character);
  }
  const other = decideBuilderSubmit(first.character, msg(fighterDraft(), { submissionId: 'sub_outro1' }), content);
  assert.equal(other.kind, 'rejected');
});

test('recusas recuperáveis: sem reserva, política ou catálogo diferentes, rascunho incompleto, formato', () => {
  const plain = createNewCharacter('w1');
  assert.deepEqual(decideBuilderSubmit(plain, msg(), content).kind, 'rejected');
  const r1 = decideBuilderSubmit(reserved(), msg(wizardDraft(), { policyVersion: 'outra' }), content);
  assert.equal(r1.kind === 'rejected' && r1.reason, 'policy_changed');
  const r2 = decideBuilderSubmit(reserved(), msg(wizardDraft(), { catalogVersion: 'x' }), content);
  assert.equal(r2.kind === 'rejected' && r2.reason, 'catalog_changed');
  const incomplete = wizardDraft();
  delete incomplete.selections['spells:cantrips'];
  const r3 = decideBuilderSubmit(reserved(), msg(incomplete), content);
  assert.equal(r3.kind === 'rejected' && r3.reason, 'invalid');
  assert.ok(r3.kind === 'rejected' && r3.messages.some(m => m.includes('Truques')));
  const r4 = decideBuilderSubmit(reserved(), msg(wizardDraft(), { schemaVersion: 2 }), content);
  assert.equal(r4.kind === 'rejected' && r4.reason, 'invalid');
  const r5 = decideBuilderSubmit(reserved(), msg(wizardDraft(), { submissionId: '../x' }), content);
  assert.equal(r5.kind === 'rejected' && r5.reason, 'invalid');
  const r6 = decideBuilderSubmit(reserved(), msg(), null);
  assert.equal(r6.kind === 'rejected' && r6.reason, 'unavailable');
});

test('a reserva/recibo não muda pela edição comum da ficha (SHEET_UPDATE)', () => {
  const stored = reserved();
  const forged = { ...toPlayerSheet(stored), creation: { status: 'complete', guided: true, policy, submissionId: 'x', completedAt: null } };
  const out = applyPlayerSheetUpdate(stored, forged, true)!;
  assert.equal(out.creation?.status, 'reserved');
  const plain = applyPlayerSheetUpdate(createNewCharacter('w1'), forged, true)!;
  assert.equal(plain.creation, undefined);
});

test('rascunho local: salva, retoma e limpa; nunca guarda PIN ou números', () => {
  const mem = new Map<string, string>();
  const kv = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  const scope = playerScope('ABC123', 'res-1');
  saveBuilder(kv, scope, { draft: { ...wizardDraft(), pin: '1234', hpMax: 99 } as never, submission: { status: 'sending', submissionId: 'sub_abc123', sentAt: 't' } });
  const back = loadBuilder(kv, scope)!;
  assert.equal(back.draft.name, 'Ilsa');
  assert.equal((back.draft as unknown as Record<string, unknown>).pin, undefined);
  assert.equal((back.draft as unknown as Record<string, unknown>).hpMax, undefined);
  assert.deepEqual(back.submission, { status: 'sending', submissionId: 'sub_abc123', sentAt: 't' });
  assert.ok(![...mem.values()].some(v => v.includes('1234') && v.includes('"pin"')));
  clearBuilder(kv, scope);
  assert.equal(loadBuilder(kv, scope), null);
  mem.set('grimorio_builder_v1_' + scope, '{lixo');
  assert.equal(loadBuilder(kv, scope), null);
});

test('ficha criada pelo guia no PC também sai com nível 1 completo', () => {
  const fin = finalizeBuilder(fighterDraft(), policy, content, createNewCharacter('w1'));
  assert.equal(fin.ok, true);
});
