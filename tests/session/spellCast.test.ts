import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scaleNotation, spellCastRolls, freeSlotLevels, type CastContext } from '../../src/session/spellCast.ts';
import { parseDiceRoll } from '../../src/session/dice.ts';
import { createBlankSpell, defaultSpellSlots, type Spell } from '../../src/types/character.ts';

const ctx: CastContext = { level: 5, spellAttackBonus: 7, spellSaveDC: 15, spellMod: 3 };

function spell(patch: Partial<Spell>): Spell {
  return { ...createBlankSpell(), ...patch };
}

function diceCount(notation: string): number {
  const r = parseDiceRoll(notation, () => 1);
  assert.ok(r, `notação inválida: ${notation}`);
  return r.rolls.length;
}

test('scaleNotation multiplica dados e constantes', () => {
  assert.equal(scaleNotation('1d6', 3), '3d6');
  assert.equal(scaleNotation('5', 2), '10');
  assert.equal(scaleNotation('1d8+1d6', 2), '2d8+2d6');
  assert.equal(scaleNotation('d10', 2), '2d10');
});

test('scaleNotation devolve null para notação inválida', () => {
  assert.equal(scaleNotation('abc', 2), null);
  assert.equal(scaleNotation('', 2), null);
  assert.equal(scaleNotation('1d6', 0), null);
});

test('Bola de Fogo a 5º círculo soma 2d6 e anuncia a resistência', () => {
  const bola = spell({
    name: 'Bola de Fogo', level: 3, damage: '8d6', damageType: 'fogo',
    higherLevelDice: '1d6', save: 'dex', saveEffect: 'metade do dano',
  });
  const plan = spellCastRolls(bola, 5, ctx);
  assert.equal(plan.rolls.length, 1);
  assert.equal(plan.rolls[0].label, 'Bola de Fogo — dano de fogo (5º círculo)');
  assert.equal(diceCount(plan.rolls[0].notation), 10);
  assert.equal(plan.announce, 'conjurou Bola de Fogo (5º círculo) — CD 15 de Destreza, metade do dano se passar');
});

test('Bola de Fogo no círculo base não soma dados', () => {
  const bola = spell({ name: 'Bola de Fogo', level: 3, damage: '8d6', damageType: 'fogo', higherLevelDice: '1d6' });
  const plan = spellCastRolls(bola, 3, ctx);
  assert.equal(plan.rolls[0].notation, '8d6');
});

test('Raio de Fogo (truque) de nível 11 rola ataque e 3d10', () => {
  const raio = spell({
    name: 'Raio de Fogo', level: 0, attack: 'ranged', damage: '1d10', damageType: 'fogo', cantripScaling: true,
  });
  const plan = spellCastRolls(raio, 0, { ...ctx, level: 11 });
  assert.equal(plan.rolls.length, 2);
  assert.deepEqual(plan.rolls[0], { label: 'Raio de Fogo — ataque mágico', notation: '1d20+7' });
  assert.equal(plan.rolls[1].notation, '3d10');
  assert.equal(plan.rolls[1].label, 'Raio de Fogo — dano de fogo');
  assert.equal(plan.announce, 'conjurou Raio de Fogo');
});

test('truque escala nos níveis 1, 5, 11 e 17', () => {
  const raio = spell({ level: 0, damage: '1d10', cantripScaling: true });
  const at = (level: number) => spellCastRolls(raio, 0, { ...ctx, level }).rolls[0].notation;
  assert.equal(at(1), '1d10');
  assert.equal(at(5), '2d10');
  assert.equal(at(11), '3d10');
  assert.equal(at(17), '4d10');
});

test('Curar Ferimentos a 2º círculo soma o dado e o modificador', () => {
  const cura = spell({
    name: 'Curar Ferimentos', level: 1, healing: '1d8', addModifier: true, higherLevelDice: '1d8',
  });
  const plan = spellCastRolls(cura, 2, { ...ctx, spellMod: 3 });
  assert.equal(plan.rolls.length, 1);
  assert.equal(plan.rolls[0].notation, '1d8+1d8+3');
  assert.equal(plan.rolls[0].label, 'Curar Ferimentos — cura (2º círculo)');
  assert.equal(diceCount(plan.rolls[0].notation), 2);
  assert.equal(parseDiceRoll(plan.rolls[0].notation, () => 1)?.modifier, 3);
});

test('modificador negativo é subtraído e zero não aparece', () => {
  const cura = spell({ level: 1, healing: '1d8', addModifier: true });
  assert.equal(spellCastRolls(cura, 1, { ...ctx, spellMod: -1 }).rolls[0].notation, '1d8-1');
  assert.equal(spellCastRolls(cura, 1, { ...ctx, spellMod: 0 }).rolls[0].notation, '1d8');
});

test('addModifier soma ao dano quando não há cura', () => {
  const m = spell({ name: 'Mísseis', level: 1, damage: '3d4', addModifier: true });
  assert.equal(spellCastRolls(m, 1, ctx).rolls[0].notation, '3d4+3');
});

test('magia sem dano, cura ou ataque não gera rolagem', () => {
  const plan = spellCastRolls(spell({ name: 'Luz', level: 0 }), 0, ctx);
  assert.deepEqual(plan.rolls, []);
  assert.equal(plan.announce, 'conjurou Luz');
});

test('dano em texto livre não gera rolagem', () => {
  const plan = spellCastRolls(spell({ level: 2, damage: 'veja descrição' }), 2, ctx);
  assert.deepEqual(plan.rolls, []);
});

test('ritual aparece no anúncio', () => {
  const plan = spellCastRolls(spell({ name: 'Detectar Magia', level: 1 }), 1, ctx, { asRitual: true });
  assert.equal(plan.announce, 'conjurou Detectar Magia (1º círculo) como ritual');
});

test('freeSlotLevels ignora círculos cheios e abaixo do nível da magia', () => {
  const slots = defaultSpellSlots();
  slots[1] = { max: 4, used: 0 };
  slots[2] = { max: 3, used: 1 };
  slots[3] = { max: 2, used: 2 };
  slots[4] = { max: 1, used: 0 };
  slots[5] = { max: 0, used: 0 };
  assert.deepEqual(freeSlotLevels(3, slots), [4]);
  assert.deepEqual(freeSlotLevels(1, slots), [1, 2, 4]);
  assert.deepEqual(freeSlotLevels(0, slots), [1, 2, 4]);
});
