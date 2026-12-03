import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildContent, emptyContent, type Content, type ContentBackground } from '../../../src/rules/content.ts';
import { importLibrary } from '../../../src/rules/libraryImport.ts';
import { backgroundProblems } from '../../../src/rules/backgroundCreation.ts';
import { parseContentLibrary, rowsToLibrary, libraryToRows } from '../../../src/session/contentLibrary.ts';
import { changeBuilderChoice, createPolicy, evaluateBuilder, finalizeBuilder, newDraft, suggestedAbilities, catalogVersion } from '../../../src/domain/character-builder/engine.ts';
import type { BuilderDraft, TablePolicy } from '../../../src/domain/character-builder/contract.ts';
import { srdContent } from '../srdContent.ts';
import { fighterDraft } from '../fixtures.ts';
import { decideBuilderSubmit } from '../../../src/session/builderSubmit.ts';
import { createNewCharacter } from '../../../src/types/character.ts';

const policy = createPolicy();
const fictional = (): ContentBackground => ({
  kind: 'custom', id: 'custom:zelador-farol', name: 'Zelador do Farol Azul',
  description: 'Exemplo fictício para testar a Biblioteca.', skillProfs: ['survival'],
  toolProfs: [], languages: 1, featureName: 'Sinais do cais',
  featureDescription: 'Reconhece as marcas de manutenção do farol fictício.',
  creation: {
    ruleset: 'dnd5e-2014', skillChoices: { choose: 1, from: ['insight', 'investigation'] },
    toolChoices: { choose: 1, from: ['carpenters-tools', 'masons-tools'] },
    equipment: { fixed: [{ itemId: 'rope-hempen-50-feet', qty: 1 }], fixedPicks: [], coinsGp: 7,
      choices: [{ id: 'kit', label: 'Objeto do farol', options: [
        { id: 'book', label: 'Caderno', items: [{ itemId: 'book', qty: 1 }], picks: [] },
        { id: 'pouch', label: 'Bolsa', items: [{ itemId: 'pouch', qty: 1 }], picks: [] },
      ] }] },
  },
});
const catalog = (bg = fictional()) => buildContent(srdContent(), importLibrary(emptyContent(), { backgrounds: [bg] }));

function complete(draft: BuilderDraft, content: Content, pol: TablePolicy = policy) {
  let r = evaluateBuilder({ requestId: 'test', draft, policy: pol }, content);
  for (let n = 0; n < 50; n++) {
    const req = r.requirements.find(x => x.status === 'missing');
    if (!req) break;
    const ids = [...req.selectedIds, ...req.options.filter(o => o.available && !req.selectedIds.includes(o.ref.id)).map(o => o.ref.id)].slice(0, req.min);
    r = changeBuilderChoice(r.draft, req.id === 'class:subclass' ? { kind: 'subclass', id: ids[0] }
      : req.id === 'race:subrace' ? { kind: 'subrace', id: ids[0] }
      : { kind: 'select', requirementId: req.id, ids }, pol, content);
  }
  return r;
}

test('antecedente fictício: importação, persistência, escolha e ficha completa nas 12 classes', () => {
  const c = catalog();
  const lib = importLibrary(emptyContent(), { backgrounds: [fictional()] });
  const restored = rowsToLibrary(libraryToRows(lib).map(r => ({ kind: r.kind, data_json: JSON.stringify(r.entry) })));
  assert.deepEqual(restored.backgrounds, lib.backgrounds);
  assert.deepEqual(backgroundProblems(c, fictional()), []);
  for (const cls of c.classes) {
    const r = complete({ ...newDraft(policy, c, cls.id), classId: cls.id, raceId: 'human',
      backgroundId: fictional().id, name: 'Teste', baseAbilities: suggestedAbilities(cls.id) }, c);
    assert.equal(r.canSubmit, true, JSON.stringify({ cls: cls.id, issues: r.issues }));
    const result = finalizeBuilder(r.draft, policy, c);
    assert.equal(result.ok, true);
    if (!result.ok) continue;
    const char = result.character;
    assert.equal(char.background, fictional().name);
    assert.equal(char.skills.survival.proficient, true);
    assert.equal(char.skills[r.draft.selections['background:skills'][0] as 'insight'].proficient, true);
    assert.equal(char.coins.po, 7);
    assert.ok(char.inventory.some(i => i.itemId === 'rope-hempen-50-feet' && i.qty === 1));
    assert.ok(char.inventory.some(i => i.itemId === 'book'));
    assert.ok(char.features.some(f => f.name === 'Sinais do cais'));
    assert.ok(char.features.some(f => f.id === 'builder:tools' && f.description.includes('Carpinteiro')));
    assert.ok(char.features.some(f => f.id === 'builder:languages'));
  }
});

test('fonte da mesa, registro legado, edição 2024 e característica incompleta bloqueiam com motivo', () => {
  const c = catalog();
  const d = { ...fighterDraft(), backgroundId: fictional().id };
  const denied = evaluateBuilder({ requestId: 'x', draft: d, policy: { ...policy, allowedSources: ['srd-5.1'] } }, c);
  assert.equal(denied.canSubmit, false);
  assert.match(denied.backgroundOptions.find(o => o.ref.id === d.backgroundId)!.reasons.join(), /mesa/);
  for (const bg of [ { ...fictional(), creation: undefined }, { ...fictional(), creation: { ...fictional().creation!, ruleset: 'dnd5e-2024' as const } }, { ...fictional(), featureName: '' } ]) {
    const r = evaluateBuilder({ requestId: 'x', draft: d, policy }, catalog(bg));
    assert.equal(r.canSubmit, false);
    assert.ok(r.issues.find(i => i.code === 'background:unavailable')!.message.length > 30);
  }
});

test('duplicatas de perícia/ferramenta e dados de equipamento ausentes não passam despercebidos', () => {
  const bg = fictional();
  const c = catalog();
  assert.ok(backgroundProblems(c, { ...bg, skillProfs: ['survival', 'survival'] }).length);
  assert.ok(backgroundProblems(c, { ...bg, toolProfs: ['Kit', 'kit'] }).length);
  assert.ok(backgroundProblems(c, { ...bg, creation: { ...bg.creation!, equipment: { ...bg.creation!.equipment, fixed: [{ itemId: 'nao-existe', qty: 1 }] } } }).some(s => s.includes('nao-existe')));
  assert.equal(parseContentLibrary({ backgrounds: [{ ...bg, creation: { ...bg.creation, equipment: { fixed: [] } } }] }), null);
  assert.equal(parseContentLibrary({ backgrounds: [{ ...bg, creation: { ...bg.creation, feat: 'nao-suportado' } }] }), null);
});

test('escolhas obrigatórias bloqueiam e não repetem perícias/idiomas/ferramentas existentes', () => {
  const c = catalog();
  const r = evaluateBuilder({ requestId: 'x', draft: { ...fighterDraft(), backgroundId: fictional().id }, policy }, c);
  assert.equal(r.canSubmit, false);
  assert.ok(r.requirements.some(x => x.id === 'background:skills' && x.status === 'missing'));
  assert.ok(r.requirements.some(x => x.id === 'background:tools' && x.status === 'missing'));
  assert.equal(r.requirements.find(x => x.id === 'languages')!.options.find(o => o.ref.id === 'common')!.available, false);
  const chosen = complete(r.draft, c);
  const forged = changeBuilderChoice(chosen.draft, { kind: 'select', requirementId: 'background:tools', ids: ['thieves-tools', 'thieves-tools'] }, policy, c);
  assert.equal(forged.canSubmit, false);
});

test('perícia fixa repetida com raça gera escolha de substituição; ferramentas com classe também', () => {
  const bg = { ...fictional(), skillProfs: ['perception', 'survival'] as ContentBackground['skillProfs'], toolProfs: ['thieves-tools'], languages: 1,
    creation: { ...fictional().creation!, skillChoices: undefined, toolChoices: undefined } };
  const c = catalog(bg);
  const r = complete({ ...fighterDraft(), classId: 'rogue', raceId: 'elf', backgroundId: bg.id }, c);
  assert.equal(r.canSubmit, true, JSON.stringify(r.issues));
  assert.equal(r.requirements.find(x => x.id === 'background:replacement-skills')!.min, 1);
  assert.equal(r.requirements.find(x => x.id === 'background:replacement-tools')!.min, 1);
});

test('importação recusa colisões sem alterar a biblioteca e não aceita classes/IDs oficiais', () => {
  const raw = { backgrounds: [fictional()] };
  const prev = importLibrary(emptyContent(), raw);
  const before = structuredClone(prev);
  assert.throws(() => importLibrary(prev, raw), /Já existe/);
  assert.deepEqual(prev, before);
  assert.throws(() => importLibrary(emptyContent(), { classes: [] }), /classes/);
  assert.throws(() => importLibrary(emptyContent(), { backgrounds: [{ ...fictional(), id: 'acolyte' }] }), /custom:/);
  assert.throws(() => importLibrary(emptyContent(), { backgrounds: [fictional(), fictional()] }), /inválido/);
});

test('editar dados do mesmo antecedente altera a versão de catálogo', () => {
  assert.notEqual(catalogVersion(catalog()), catalogVersion(catalog({ ...fictional(), languages: 2 })));
});

test('arquivo fictício documentado é importável e conclui uma ficha', () => {
  const raw: unknown = JSON.parse(readFileSync(new URL('../../../docs/examples/biblioteca-antecedente-ficticio.json', import.meta.url), 'utf8'));
  const lib = importLibrary(emptyContent(), raw);
  const c = buildContent(srdContent(), lib);
  const initial = fighterDraft();
  initial.selections.languages = ['dwarvish', 'elvish'];
  const r = complete({ ...initial, backgroundId: lib.backgrounds[0].id }, c);
  assert.equal(r.canSubmit, true, JSON.stringify(r.issues));
});

test('substituições não ampliam as listas restritas de escolhas do antecedente', () => {
  const bg = { ...fictional(), skillProfs: ['perception'] as ContentBackground['skillProfs'], toolProfs: ['thieves-tools'], languages: 0 };
  const c = catalog(bg);
  const r = complete({ ...fighterDraft(), classId: 'rogue', raceId: 'elf', backgroundId: bg.id }, c);
  assert.equal(r.canSubmit, true, JSON.stringify(r.issues));
  assert.deepEqual(r.requirements.find(x => x.id === 'background:skills')!.options.map(o => o.ref.id), ['insight', 'investigation']);
  assert.deepEqual(r.requirements.find(x => x.id === 'background:tools')!.options.map(o => o.ref.id), ['carpenters-tools', 'masons-tools']);
  assert.notEqual(r.draft.selections['background:skills'][0], r.draft.selections['background:replacement-skills'][0]);
  assert.notEqual(r.draft.selections['background:tools'][0], r.draft.selections['background:replacement-tools'][0]);
  const dup = changeBuilderChoice(r.draft, { kind: 'select', requirementId: 'background:replacement-skills', ids: r.draft.selections['background:skills'] }, policy, c);
  assert.equal(dup.canSubmit, false);
});

test('host conclui com Biblioteca própria, preserva reserva e recusa fonte forjada pelo jogador', () => {
  const c = catalog();
  const initial = fighterDraft();
  initial.selections.languages = ['dwarvish', 'elvish'];
  const r = complete({ ...initial, backgroundId: fictional().id }, c);
  assert.equal(r.canSubmit, true, JSON.stringify(r.issues));
  const stored = { ...createNewCharacter('mundo'), pin: '1234', notes: 'Privado do mestre',
    creation: { status: 'reserved' as const, policy } };
  const msg = { schemaVersion: 1, submissionId: 'teste-biblioteca', draft: r.draft, policyVersion: policy.policyVersion, catalogVersion: catalogVersion(c) };
  const decision = decideBuilderSubmit(stored, msg, c);
  assert.equal(decision.kind, 'saved');
  if (decision.kind === 'saved') {
    assert.equal(decision.character.id, stored.id);
    assert.equal(decision.character.notes, stored.notes);
    assert.equal(decision.character.pin, stored.pin);
    assert.equal(decision.character.coins.po, 7);
  }
  const closed = { ...stored, creation: { status: 'reserved' as const, policy: { ...policy, allowedSources: ['srd-5.1'] } } };
  assert.equal(decideBuilderSubmit(closed, msg, c).kind, 'rejected');
});
