import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  changeBuilderChoice, createPolicy, evaluateBuilder, finalizeBuilder, newDraft, pointBuyCost, sanitizeDraft, suggestedAbilities,
} from '../../../src/domain/character-builder/engine.ts';
import type { EvaluateResult } from '../../../src/domain/character-builder/contract.ts';
import { srdContent } from '../srdContent.ts';
import { fighterDraft, wizardDraft } from '../fixtures.ts';
import { autoComplete } from '../autoComplete.ts';

const content = srdContent();
const policy = createPolicy('standard_array');
const pointBuy = createPolicy('point_buy');
const errors = (r: EvaluateResult) => r.issues.filter(i => i.severity === 'error').map(i => i.code);

test('regressão: trocar mago por guerreiro remove magias, preserva atributos e antecedente, e voltar restaura', () => {
  const wiz = evaluateBuilder({ requestId: '1', draft: wizardDraft(), policy }, content);
  const r = changeBuilderChoice(wiz.draft, { kind: 'class', id: 'fighter' }, policy, content);
  assert.deepEqual(r.draft.baseAbilities, wizardDraft().baseAbilities);
  assert.equal(r.draft.backgroundId, 'acolyte');
  assert.equal(r.draft.selections['spells:spellbook'], undefined);
  assert.equal(r.draft.selections['spells:prepared'], undefined);
  assert.equal(r.preview!.spells.length, 0);
  assert.equal(r.preview!.spellSlots[1].max, 0);
  assert.equal(r.preview!.spellSaveDC, 0);
  const removed = r.changes.find(c => c.requirementId === 'spells:spellbook')!;
  assert.equal(removed.removedIds.length, 6);
  // Arcanismo e Investigação não estão na lista do guerreiro: viram pendência, não somem em silêncio
  assert.ok(r.changes.some(c => c.requirementId === 'class:skills' && c.removedIds.includes('arcana')));
  assert.ok(r.requirements.some(x => x.id === 'feature:fighter-fighting-style' && x.status === 'missing'));
  assert.ok(r.requirements.some(x => x.id === 'equipment:armor' && x.status === 'missing'));
  assert.ok(r.impacts.some(i => i.field === 'hpMax' && i.before === 8 && i.after === 12));
  // Idiomas e símbolo sagrado (antecedente) continuam
  assert.deepEqual(r.draft.selections.languages, ['dwarvish', 'elvish', 'draconic']);
  assert.deepEqual(r.draft.selections['equipment:bg:holy-symbol'], ['amulet']);
  const back = changeBuilderChoice(r.draft, { kind: 'class', id: 'wizard' }, policy, content);
  assert.deepEqual(back.draft.selections['spells:spellbook'], wizardDraft().selections['spells:spellbook']);
  assert.deepEqual(back.draft.selections['spells:prepared'], wizardDraft().selections['spells:prepared']);
  assert.equal(back.canSubmit, true);
});

test('perícia repetida: o antecedente já dá Intuição, então a escolha da classe vira pendência', () => {
  const d = fighterDraft();
  d.selections['class:skills'] = ['insight', 'athletics'];
  const r = evaluateBuilder({ requestId: '1', draft: d, policy }, content);
  assert.deepEqual(r.draft.selections['class:skills'], ['athletics']);
  assert.ok(r.changes.some(c => c.requirementId === 'class:skills' && c.removedIds.includes('insight')));
  assert.ok(errors(r).includes('requirement:missing'));
  const opt = r.requirements.find(x => x.id === 'class:skills')!.options.find(o => o.ref.id === 'insight')!;
  assert.equal(opt.available, false);
});

test('mudar a raça recalcula atributos e pede as escolhas da nova raça', () => {
  const base = evaluateBuilder({ requestId: '1', draft: fighterDraft(), policy }, content);
  const r = changeBuilderChoice(base.draft, { kind: 'race', id: 'half-elf' }, policy, content);
  assert.ok(r.requirements.some(x => x.id === 'race:abilities' && x.status === 'missing'));
  assert.ok(r.requirements.some(x => x.id === 'race:skills' && x.status === 'missing'));
  // Meio-elfo já fala Élfico: essa escolha sai e o requisito de 3 idiomas fica pendente
  assert.ok(r.changes.some(c => c.requirementId === 'languages' && c.removedIds.includes('elvish')));
  assert.equal(r.requirements.find(x => x.id === 'languages')!.status, 'missing');
  assert.ok(r.impacts.some(i => i.field === 'ability:cha' && i.after === 12));
  const anao = changeBuilderChoice(base.draft, { kind: 'race', id: 'dwarf' }, policy, content);
  // Anão já fala Anão: a escolha de idioma deixa de valer e o número de idiomas cai para 2
  assert.ok(anao.changes.some(c => c.requirementId === 'languages' && c.removedIds.includes('dwarvish')));
  assert.ok(anao.requirements.some(x => x.id === 'race:subrace'));
  assert.ok(anao.requirements.some(x => x.id === 'race:tool'));
  assert.equal(anao.preview!.speed, 25);
});

test('conjunto padrão: valores fora do conjunto são erro', () => {
  const d = fighterDraft();
  d.baseAbilities = { str: 15, dex: 15, con: 14, int: 8, wis: 13, cha: 10 };
  assert.ok(errors(evaluateBuilder({ requestId: '1', draft: d, policy }, content)).includes('abilities:standard-array'));
});

test('compra de pontos: custo não linear, limites 8–15 e sobra como dica', () => {
  assert.equal(pointBuyCost({ str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 }), 27);
  assert.equal(pointBuyCost({ str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 }), 27);
  assert.equal(pointBuyCost({ str: 16, dex: 8, con: 8, int: 8, wis: 8, cha: 8 }), null);
  const d = fighterDraft();
  d.baseAbilities = { str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 9 };
  assert.ok(errors(evaluateBuilder({ requestId: '1', draft: d, policy: pointBuy }, content)).includes('abilities:point-buy-over'));
  d.baseAbilities = { str: 14, dex: 12, con: 14, int: 8, wis: 13, cha: 10 };
  const r = evaluateBuilder({ requestId: '1', draft: d, policy: pointBuy }, content);
  assert.ok(r.issues.some(i => i.code === 'abilities:point-buy-left' && i.severity === 'hint'));
  assert.equal(r.canSubmit, true);
  for (const id of ['fighter', 'wizard', 'rogue', 'cleric']) {
    const s = suggestedAbilities(id)!;
    assert.equal(pointBuyCost(s), 27);
  }
});

test('INT menor reduz as preparadas do mago: excesso vira erro a resolver, nada é cortado sozinho', () => {
  const d = wizardDraft();
  d.baseAbilities = { str: 8, dex: 15, con: 13, int: 12, wis: 14, cha: 10 };
  const r = evaluateBuilder({ requestId: '1', draft: d, policy }, content);
  const prep = r.requirements.find(x => x.id === 'spells:prepared')!;
  assert.equal(prep.max, 2);
  assert.equal(prep.selectedIds.length, 4);
  assert.equal(prep.status, 'invalid');
  assert.equal(r.canSubmit, false);
});

test('ids forjados e números no rascunho são ignorados', () => {
  const forged = { ...wizardDraft(), hpMax: 999, classId: 'wizard', selections: { 'spells:cantrips': ['wish', 'fire-bolt'], hack: ['x'] } } as unknown;
  const r = evaluateBuilder({ requestId: '1', draft: sanitizeDraft(forged), policy }, content);
  assert.deepEqual(r.draft.selections['spells:cantrips'], ['fire-bolt']);
  assert.equal(r.draft.selections.hack, undefined);
  assert.equal((r.draft as unknown as Record<string, unknown>).hpMax, undefined);
  const bad = finalizeBuilder(sanitizeDraft({ ...fighterDraft(), classId: 'necromante' }), policy, content);
  assert.equal(bad.ok, false);
});

test('classe ou antecedente do mestre é só referência: não conclui o guia', () => {
  const custom = { ...content, classes: content.classes, byId: content.byId };
  const r = evaluateBuilder({ requestId: '1', draft: { ...fighterDraft(), backgroundId: 'inexistente' }, policy }, custom);
  assert.ok(errors(r).length > 0);
});

test('política fechada bloqueia a conclusão', () => {
  const r = evaluateBuilder({ requestId: '1', draft: fighterDraft(), policy: createPolicy('standard_array', false) }, content);
  assert.equal(r.status, 'unavailable');
  assert.equal(r.canSubmit, false);
});

test('recomenda 2 ou 3 classes pelo objetivo e pelo texto livre, sem escolher pelo jogador', () => {
  const d = newDraft(policy, content, 'd');
  const r = changeBuilderChoice(d, { kind: 'goal', value: 'magic' }, policy, content);
  assert.ok(r.recommendations.length >= 2 && r.recommendations.length <= 3);
  assert.equal(r.recommendations[0].ref.id, 'wizard');
  assert.equal(r.draft.classId, null);
  const c = changeBuilderChoice(r.draft, { kind: 'concept', value: 'Uma curandeira devota do templo' }, policy, content);
  assert.equal(c.recommendations[0].ref.id, 'cleric');
});

test('arma de duas mãos com escudo vira aviso, não erro', () => {
  const d = fighterDraft();
  d.selections['equipment:weapons:martial-shield:w1'] = ['greatsword'];
  const r = evaluateBuilder({ requestId: '1', draft: d, policy }, content);
  assert.ok(r.issues.some(i => i.code === 'warning:hands' && i.severity === 'warning'));
  assert.equal(r.canSubmit, true);
});

test('Cota de Malha do clérigo só com proficiência em armadura pesada (Domínio da Vida)', () => {
  const r = autoComplete({ ...newDraft(policy, content, 'c'), name: 'Clara', classId: 'cleric', raceId: 'human', backgroundId: 'acolyte', baseAbilities: suggestedAbilities('cleric') });
  const armor = r.requirements.find(x => x.id === 'equipment:armor')!;
  assert.equal(armor.options.find(o => o.ref.id === 'chain')!.available, true);
  const warhammer = r.requirements.find(x => x.id === 'equipment:weapon')!.options.find(o => o.ref.id === 'warhammer')!;
  assert.equal(warhammer.available, false);
  const dwarf = autoComplete({ ...r.draft, raceId: 'dwarf' });
  assert.equal(dwarf.requirements.find(x => x.id === 'equipment:weapon')!.options.find(o => o.ref.id === 'warhammer')!.available, true);
  assert.ok(r.preview!.spells.some(s => s.srdIndex === 'bless' && s.prepared));
});
