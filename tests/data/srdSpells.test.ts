import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPELL_SCHOOLS } from '../../src/types/character.ts';
import { parseDiceRoll } from '../../src/session/dice.ts';

interface Row {
  srdIndex: string; name: string; level: number; school: string; castingTime: string; range: string;
  target: string; components: string; material: string; duration: string; concentration: boolean;
  ritual: boolean; attack: string; damage: string; damageType: string; higherLevelDice: string;
  cantripScaling: boolean; save: string; saveEffect: string; healing: string; addModifier: boolean;
  description: string; higherLevels: string; classes: string[];
}

const rows = JSON.parse(readFileSync(new URL('../../src/data/srdSpells.json', import.meta.url), 'utf8')) as Row[];
const byIndex = (i: string): Row => {
  const r = rows.find(x => x.srdIndex === i);
  assert.ok(r, `magia ${i} ausente`);
  return r;
};

test('compêndio tem 319 magias com índices únicos', () => {
  assert.equal(rows.length, 319);
  assert.equal(new Set(rows.map(r => r.srdIndex)).size, 319);
});

test('todo item tem os campos de SrdSpell com os tipos certos', () => {
  const strings = ['srdIndex', 'name', 'school', 'castingTime', 'range', 'target', 'components', 'material',
    'duration', 'attack', 'damage', 'damageType', 'higherLevelDice', 'save', 'saveEffect', 'healing',
    'description', 'higherLevels'] as const;
  const bools = ['concentration', 'ritual', 'cantripScaling', 'addModifier'] as const;
  for (const r of rows) {
    for (const k of strings) assert.equal(typeof r[k], 'string', `${r.srdIndex}.${k}`);
    for (const k of bools) assert.equal(typeof r[k], 'boolean', `${r.srdIndex}.${k}`);
    assert.ok(Number.isInteger(r.level) && r.level >= 0 && r.level <= 9, `${r.srdIndex} círculo`);
    assert.ok((SPELL_SCHOOLS as readonly string[]).includes(r.school), `${r.srdIndex} escola ${r.school}`);
    assert.ok(['none', 'melee', 'ranged'].includes(r.attack));
    assert.ok(['', 'str', 'dex', 'con', 'int', 'wis', 'cha'].includes(r.save));
    assert.ok(r.name.length > 0 && r.description.length > 0 && r.castingTime.length > 0);
    assert.ok(Array.isArray(r.classes) && r.classes.every(c => typeof c === 'string'));
  }
});

test('nenhum texto usa medidas em pés ou milhas', () => {
  for (const r of rows) {
    const text = JSON.stringify(r);
    assert.ok(!/\b(feet|foot|mile)/i.test(text), `${r.srdIndex} tem medida imperial`);
  }
});

test('bola de fogo: dano, escalonamento, resistência e área', () => {
  const r = byIndex('fireball');
  assert.equal(r.damage, '8d6');
  assert.equal(r.damageType, 'fogo');
  assert.equal(r.higherLevelDice, '1d6');
  assert.equal(r.save, 'dex');
  assert.equal(r.saveEffect, 'metade do dano');
  assert.equal(r.target, 'esfera de 6 metros de raio');
});

test('raio de fogo: truque que escala por nível de personagem', () => {
  const r = byIndex('fire-bolt');
  assert.equal(r.cantripScaling, true);
  assert.equal(r.attack, 'ranged');
  assert.equal(r.higherLevelDice, '');
});

test('curar ferimentos: cura com modificador e escalonamento', () => {
  const r = byIndex('cure-wounds');
  assert.equal(r.healing, '1d8');
  assert.equal(r.addModifier, true);
  assert.equal(r.higherLevelDice, '1d8');
  assert.equal(r.damage, '');
});

test('magias com várias entradas de dano juntam bases e tipos', () => {
  const ice = byIndex('ice-storm');
  assert.equal(ice.damage, '2d8+4d6');
  assert.equal(ice.damageType, 'concussão e frio');
  assert.equal(ice.higherLevelDice, '1d8');
  const flame = byIndex('flame-strike');
  assert.equal(flame.damage, '4d6+4d6');
  assert.equal(flame.damageType, 'fogo e radiante');
});

test('rajada mística não escala por nível de personagem (feixes, não dados)', () => {
  assert.equal(byIndex('eldritch-blast').cantripScaling, false);
});

test('cura fixa: valor sem modificador e incremento constante', () => {
  const heal = byIndex('heal');
  assert.equal(heal.healing, '70');
  assert.equal(heal.addModifier, false);
  assert.equal(heal.higherLevelDice, '10');
});

test('ordenado por nome em pt-BR', () => {
  const sorted = [...rows].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  assert.deepEqual(rows.map(r => r.srdIndex), sorted.map(r => r.srdIndex));
});

test('dano, cura e dado por círculo são notações que o parser de dados aceita', () => {
  const shape = /^(\d+d\d+|\d+)(\+(\d+d\d+|\d+))*$/;
  for (const r of rows) {
    for (const k of ['damage', 'healing', 'higherLevelDice'] as const) {
      if (r[k] === '') continue;
      assert.match(r[k], shape, `${r.srdIndex}.${k} = ${r[k]}`);
      assert.ok(parseDiceRoll(r[k]) !== null, `${r.srdIndex}.${k} recusado pelo parseDiceRoll`);
    }
  }
});

test('arma espiritual: MOD sai do dano e vira addModifier', () => {
  const r = byIndex('spiritual-weapon');
  assert.equal(r.damage, '1d8');
  assert.equal(r.addModifier, true);
});

test('sono: a reserva de pontos de vida não é dano', () => {
  const r = byIndex('sleep');
  assert.equal(r.damage, '');
  assert.equal(r.damageType, '');
  assert.equal(r.higherLevelDice, '');
});

test('escalonamento por círculo que o dataset não traz vem de overrides', () => {
  assert.equal(byIndex('flame-strike').higherLevelDice, '1d6');
  assert.equal(byIndex('disintegrate').higherLevelDice, '3d6');
  assert.equal(byIndex('scorching-ray').higherLevelDice, '');
});

test('lâmina de fogo e raio ardente rolam ataque mágico (override)', () => {
  assert.equal(byIndex('flame-blade').attack, 'melee');
  assert.equal(byIndex('scorching-ray').attack, 'ranged');
});
