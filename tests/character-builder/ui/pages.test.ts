import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeBuilderChoice, createPolicy, evaluateBuilder, newDraft } from '../../../src/domain/character-builder/engine.ts';
import { buildPages, isStale, resolvePageIndex, stepProgress } from '../../../src/components/Characters/CharacterBuilder/pages.ts';
import { srdContent } from '../srdContent.ts';
import { fighterDraft, wizardDraft } from '../fixtures.ts';

const content = srdContent();
const policy = createPolicy('standard_array');

test('rascunho novo: começa pelo objetivo e segue a ordem da jornada', () => {
  const r = evaluateBuilder({ requestId: '1', draft: newDraft(policy, content, 'ui-1'), policy }, content);
  const pages = buildPages(r);
  assert.equal(pages[0].kind, 'goal');
  assert.equal(pages[1].kind, 'name');
  assert.equal(pages[2].kind, 'class');
  assert.equal(pages.at(-2)!.kind, 'review');
  assert.equal(pages.at(-1)!.kind, 'first_turn');
  const kinds = pages.map(p => p.kind);
  assert.ok(kinds.indexOf('race') < kinds.indexOf('background'));
  assert.ok(kinds.indexOf('background') < kinds.indexOf('abilities'));
  assert.equal(pages.find(p => p.kind === 'review')!.state, 'pending');
});

test('mago completo: uma tela por requisito, todas feitas, magias depois de equipamento', () => {
  const r = evaluateBuilder({ requestId: '1', draft: wizardDraft(), policy }, content);
  const pages = buildPages(r);
  for (const req of r.requirements) assert.ok(pages.some(p => p.requirementId === req.id), req.id);
  const steps = pages.map(p => p.step);
  assert.ok(steps.lastIndexOf('equipment') < steps.indexOf('spells'));
  assert.ok(pages.filter(p => p.kind === 'requirement').every(p => p.state === 'done'));
  assert.ok(stepProgress(pages).filter(s => s.step !== 'idea' && s.step !== 'first_turn').every(s => s.done));
  // Ensaio do turno é opcional: não aparece como feito sem ter sido visitado
  assert.equal(stepProgress(pages).find(s => s.step === 'first_turn')!.done, false);
});

test('trocar mago por guerreiro: a tela de magia some e a navegação cai na etapa mais próxima', () => {
  const wiz = evaluateBuilder({ requestId: '1', draft: wizardDraft(), policy }, content);
  const fighter = changeBuilderChoice(wiz.draft, { kind: 'class', id: 'fighter' }, policy, content);
  const pages = buildPages(fighter);
  assert.equal(pages.some(p => p.step === 'spells'), false);
  const i = resolvePageIndex(pages, 'req:spells:spellbook', 'spells');
  assert.equal(pages[i].step, 'details');
  assert.equal(pages[i].requirementId, 'details:alignment');
  // Pendências novas do guerreiro aparecem como telas pendentes
  assert.ok(pages.some(p => p.requirementId === 'feature:fighter-fighting-style' && p.state === 'pending'));
});

test('guerreiro completo pode enviar; avaliação velha é descartada', () => {
  const a = evaluateBuilder({ requestId: '1', draft: fighterDraft(), policy }, content);
  assert.equal(buildPages(a).find(p => p.kind === 'review')!.state, 'done');
  const b = changeBuilderChoice(a.draft, { kind: 'name', value: 'Outro' }, policy, content);
  assert.equal(isStale(b, a), true);
  assert.equal(isStale(a, b), false);
  assert.equal(isStale(null, a), false);
});

test('etapa Detalhes: alinhamento (obrigatório) e personalidade (opcional) antes da revisão', () => {
  const r = evaluateBuilder({ requestId: '1', draft: fighterDraft(), policy }, content);
  const pages = buildPages(r);
  const steps = pages.map(p => p.step);
  assert.ok(steps.lastIndexOf('details') < steps.indexOf('review'));
  assert.equal(pages.find(p => p.requirementId === 'details:alignment')!.state, 'done');
  assert.equal(pages.find(p => p.kind === 'story')!.state, 'optional');
});
