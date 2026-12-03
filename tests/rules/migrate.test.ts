import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBuild } from '../../src/rules/engine.ts';
import { migrateToBuild } from '../../src/rules/migrate.ts';
import { nameMatches, normalizeName } from '../../src/rules/names.ts';
import { sheetAlerts } from '../../src/rules/overrides.ts';
import { createDefaultCharacter } from '../../src/types/character.ts';
import type { Character } from '../../src/types/character.ts';
import { fixtureContent } from './fixtures.ts';

test('conversão e recálculo preservam salvaguardas e perícias declaradas na ficha antiga', () => {
  const content = fixtureContent();
  const legacy = { ...createDefaultCharacter('test'), class: 'Guerreiro', background: 'Acólito' };
  const migrated = migrateToBuild(legacy, content);
  for (const sheet of [migrated, applyBuild(migrated, content)]) {
    assert.deepEqual(sheet.savingThrows, legacy.savingThrows);
    assert.deepEqual(sheet.skills, legacy.skills);
  }
});

const content = fixtureContent();

function oldPaladin(): Character {
  return {
    ...createDefaultCharacter('w1'),
    id: 'p1', name: 'Lyanea', class: 'Paladina', race: 'Humana', subclass: 'Juramento de Devoção',
    background: 'Acólita', level: 5,
    hpMax: 47, hpCurrent: 30, armorClass: 19, initiative: 2, speed: 30, proficiencyBonus: 3,
    abilities: { str: 17, dex: 9, con: 15, int: 11, wis: 13, cha: 17 },
    spellcastingAbility: 'cha', spellSaveDC: 14, spellAttackBonus: 6,
    spellSlots: { ...createDefaultCharacter('w1').spellSlots, 1: { max: 4, used: 1 }, 2: { max: 3, used: 0 } },
    classResources: [
      { id: 'r1', name: 'Impor as Mãos', current: 10, max: 25, rechargeOn: 'long', description: 'Cura.' },
      { id: 'r2', name: 'Outra Coisa', current: 1, max: 1, rechargeOn: 'other', description: '' },
    ],
    features: [{ id: 'f1', name: 'Sentido Divino', source: 'Classe', description: 'Minha descrição.' }],
    attacks: [{ id: 'a1', name: 'Espada longa', bonus: '+6', damage: '1d8+3', damageType: 'cortante', range: '', notes: '' }],
  };
}

const NUMBERS: (keyof Character)[] = [
  'hpMax', 'hpCurrent', 'armorClass', 'initiative', 'speed', 'proficiencyBonus',
  'spellSaveDC', 'spellAttackBonus', 'abilities', 'spellSlots', 'attacks', 'class', 'race', 'subclass', 'level',
];

test('ficha antiga "Paladina"/"Humana": vira build, nada muda nos números, nenhum alerta', () => {
  const before = oldPaladin();
  const out = migrateToBuild(before, content);
  assert.equal(out.build?.classId, 'paladin');
  assert.equal(out.build?.subclassId, 'devotion');
  assert.equal(out.build?.raceId, 'human');
  assert.equal(out.build?.subraceId, null);
  assert.equal(out.build?.backgroundId, 'acolyte');
  assert.deepEqual(out.build?.baseAbilities, { str: 16, dex: 8, con: 14, int: 10, wis: 12, cha: 16 });
  for (const key of NUMBERS) assert.deepEqual(out[key], before[key], String(key));
  const lay = out.classResources.find(r => r.name === 'Impor as Mãos');
  assert.equal(lay?.autoId, 'lay-on-hands');
  assert.equal(lay?.current, 10);
  assert.equal(lay?.max, 25);
  assert.equal(lay?.id, 'r1');
  assert.ok(out.classResources.some(r => r.id === 'r2' && r.autoId === undefined));
  assert.equal(out.classResources.filter(r => r.name === 'Impor as Mãos').length, 1);
  assert.equal(out.features.filter(f => f.name === 'Sentido Divino').length, 1);
  assert.equal(out.features.find(f => f.name === 'Sentido Divino')?.description, 'Minha descrição.');
  assert.deepEqual(sheetAlerts(out, content), []);
  assert.ok(Object.keys(out.overrides).includes('hpMax'));
  assert.deepEqual(out.overrides.hpMax, { autoAck: 44 });
});

test('depois de convertida, recalcular não mexe em nada', () => {
  const out = migrateToBuild(oldPaladin(), content);
  const again = applyBuild(out, content);
  for (const key of NUMBERS) assert.deepEqual(again[key], out[key], String(key));
  assert.deepEqual(again.classResources, out.classResources);
});

test('casamento por nome no feminino e sub-raça', () => {
  const m = (cls: string, race: string) => {
    const b = migrateToBuild({ ...createDefaultCharacter('w1'), class: cls, race }, content).build!;
    return [b.classId, b.raceId, b.subraceId];
  };
  assert.deepEqual(m('Guerreira', 'Anã da Colina'), ['fighter', 'dwarf', 'hill-dwarf']);
  assert.deepEqual(m('Feiticeira', 'Meio-elfa'), ['sorcerer', 'half-elf', null]);
  assert.deepEqual(m('ladina', 'Elfa'), ['rogue', 'elf', null]);
  assert.deepEqual(m('  BÁRBARA ', 'Anão'), ['barbarian', 'dwarf', null]);
  assert.deepEqual(m('Monja', 'Humano'), ['monk', 'human', null]);
  assert.deepEqual(m('Artífice', 'Tritão'), [null, null, null]);
});

test('classe desconhecida: build vazio e números intactos', () => {
  const before = { ...createDefaultCharacter('w1'), class: 'Artífice', hpMax: 31, armorClass: 15, speed: 35 };
  const out = migrateToBuild(before, content);
  assert.equal(out.build?.classId, null);
  assert.equal(out.hpMax, 31);
  assert.equal(out.armorClass, 15);
  assert.equal(out.speed, 35);
  assert.equal(out.class, 'Artífice');
  assert.deepEqual(sheetAlerts(out, content), []);
});

test('ficha que já tem build não é convertida de novo', () => {
  const out = migrateToBuild(oldPaladin(), content);
  assert.equal(migrateToBuild(out, content), out);
});

test('normalizeName e nameMatches', () => {
  assert.equal(normalizeName('  Meio-Elfa  '), 'meio elfa');
  assert.ok(nameMatches('Paladina', 'Paladino'));
  assert.ok(nameMatches('Anã da Colina', 'Anão da Colina'));
  assert.ok(nameMatches('Meio-elfa', 'Meio-Elfo'));
  assert.ok(!nameMatches('Elfa', 'Meio-Elfo'));
});
