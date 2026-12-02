import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContent, emptyContent, getClass, getFeat, getItem, getRace, getSpell, getSubclass,
  type ContentData, type ContentFeat, type ContentItem, type ContentSubclass,
} from '../../src/rules/content.ts';
import { createBlankSpell } from '../../src/types/character.ts';
import { fixtureData } from './fixtures.ts';

const customFeat: ContentFeat = { kind: 'custom', id: 'custom:feat-1', name: 'Sorte do Viajante', prerequisite: '', description: 'x' };
const customItem: ContentItem = {
  kind: 'custom', id: 'custom:item-1', name: 'Lâmina de Vháleth', category: 'weapon', subcategory: 'Espada',
  weightKg: 1.5, cost: null, description: '',
};
const customSub: ContentSubclass = {
  kind: 'custom', id: 'custom:sub-1', classId: 'fighter', name: 'Sentinela', description: '', levels: [{ level: 3, featureIds: [] }],
};

function lib(extra: Partial<ContentData>): ContentData {
  return { ...emptyContent(), ...extra };
}

test('buildContent mescla o conteúdo próprio com o do SRD', () => {
  const srd = fixtureData;
  const c = buildContent(srd, lib({
    feats: [customFeat], items: [customItem], subclasses: [customSub],
    spells: [{ ...createBlankSpell(), id: 'custom:sp-1', name: 'Pulso' }],
  }));
  assert.equal(getFeat(c, 'custom:feat-1')?.name, 'Sorte do Viajante');
  assert.equal(getItem(c, 'custom:item-1')?.name, 'Lâmina de Vháleth');
  assert.equal(getSubclass(c, 'custom:sub-1')?.classId, 'fighter');
  assert.equal(getSpell(c, 'custom:sp-1')?.name, 'Pulso');
  // O SRD continua inteiro
  assert.equal(c.feats.length, srd.feats.length + 1);
  assert.ok(getRace(c, srd.races[0].id));
});

test('id próprio não colide com o do SRD: o oficial ganha', () => {
  const srd = fixtureData;
  const first = srd.feats[0];
  const c = buildContent(srd, lib({ feats: [{ ...customFeat, id: first.id, name: 'Impostor' }] }));
  assert.equal(getFeat(c, first.id)?.name, first.name);
  assert.equal(c.feats.length, srd.feats.length);
});

test('o mesmo id em tipos diferentes convive', () => {
  const c = buildContent(fixtureData, lib({
    feats: [{ ...customFeat, id: 'custom:dup' }],
    items: [{ ...customItem, id: 'custom:dup' }],
  }));
  assert.equal(getFeat(c, 'custom:dup')?.name, 'Sorte do Viajante');
  assert.equal(getItem(c, 'custom:dup')?.name, 'Lâmina de Vháleth');
});

test('id ausente ou de outro tipo devolve undefined', () => {
  const c = buildContent(fixtureData, lib({ feats: [customFeat] }));
  assert.equal(getFeat(c, 'custom:nao-existe'), undefined);
  assert.equal(getItem(c, 'custom:feat-1'), undefined);
  assert.equal(getFeat(c, null), undefined);
});

test('biblioteca vazia deixa só o SRD', () => {
  const srd = fixtureData;
  const c = buildContent(srd, emptyContent());
  assert.equal(c.items.length, srd.items.length);
});

test('subclasse própria de uma classe do SRD aparece em subclassIds da classe', () => {
  const srd = fixtureData;
  const fighter = srd.classes.find(c => c.id === 'fighter')!;
  const c = buildContent(srd, lib({ subclasses: [customSub] }));
  assert.ok(getClass(c, 'fighter')!.subclassIds.includes('custom:sub-1'));
  assert.ok(c.classes.find(x => x.id === 'fighter')!.subclassIds.includes('custom:sub-1'));
  // O objeto do SRD original não é mexido
  assert.ok(!fighter.subclassIds.includes('custom:sub-1'));
});

test('sub-raça própria de uma raça do SRD aparece em subraceIds da raça', () => {
  const srd = fixtureData;
  const c = buildContent(srd, lib({
    subraces: [{ kind: 'custom', id: 'custom:sr', raceId: 'dwarf', name: 'Anão do Gelo', description: '', abilityBonuses: {}, traitIds: [] }],
  }));
  assert.ok(getRace(c, 'dwarf')!.subraceIds.includes('custom:sr'));
  assert.ok(!srd.races.find(r => r.id === 'dwarf')!.subraceIds.includes('custom:sr'));
});

test('subclasse com classe inexistente não quebra', () => {
  const c = buildContent(fixtureData, lib({ subclasses: [{ ...customSub, classId: 'nao-existe' }] }));
  assert.equal(getSubclass(c, 'custom:sub-1')?.classId, 'nao-existe');
});
