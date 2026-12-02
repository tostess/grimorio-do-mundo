import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBuild } from '../../src/rules/engine.ts';
import { keep, overrideLabel, recalc, setOverride, sheetAlerts } from '../../src/rules/overrides.ts';
import { createDefaultCharacter } from '../../src/types/character.ts';
import { abilities, fixtureContent, inv, makeChar } from './fixtures.ts';

const content = fixtureContent();

function fighter5() {
  return applyBuild(makeChar({ classId: 'fighter', baseAbilities: abilities({ con: 14, str: 16 }) },
    { level: 5, inventory: [inv('inv1', 'longsword')] }), content);
}

test('ajuste de PV: valor fica, sem alerta; subir de nível gera alerta; manter e recalcular', () => {
  const adjusted = setOverride(fighter5(), 'hpMax', 38, content);
  assert.equal(adjusted.hpMax, 38);
  assert.deepEqual(adjusted.overrides.hpMax, { autoAck: 44 });
  assert.deepEqual(sheetAlerts(adjusted, content), []);

  const leveled = applyBuild({ ...adjusted, level: 6 }, content);
  assert.equal(leveled.hpMax, 38);
  assert.deepEqual(sheetAlerts(leveled, content), [{ key: 'hpMax', label: 'PV máximo', auto: 52, current: 38 }]);

  const kept = keep(leveled, 'hpMax', content);
  assert.equal(kept.hpMax, 38);
  assert.deepEqual(kept.overrides.hpMax, { autoAck: 52 });
  assert.deepEqual(sheetAlerts(kept, content), []);

  const back = recalc(leveled, 'hpMax', content);
  assert.equal(back.hpMax, 52);
  assert.equal('hpMax' in back.overrides, false);
  assert.deepEqual(sheetAlerts(back, content), []);
});

test('atributo ajustado entra no cálculo do resto', () => {
  const char = setOverride(fighter5(), 'ability:str', 18, content);
  assert.equal(char.abilities.str, 18);
  assert.equal(char.attacks.find(a => a.source === 'item:inv1')?.bonus, '+7');
  assert.deepEqual(sheetAlerts(char, content), []);
});

test('ajuste de ataque, espaço e recurso sobrevivem ao recálculo', () => {
  let char = setOverride(fighter5(), 'attack:inv1:bonus', '+9', content);
  char = setOverride(char, 'attack:inv1:damage', '1d8+5', content);
  char = setOverride(char, 'resource:second-wind', 2, content);
  const out = applyBuild({ ...char, abilities: char.abilities }, content);
  const atk = out.attacks.find(a => a.source === 'item:inv1');
  assert.equal(atk?.bonus, '+9');
  assert.equal(atk?.damage, '1d8+5');
  assert.equal(out.classResources.find(r => r.autoId === 'second-wind')?.max, 2);
  assert.deepEqual(sheetAlerts(out, content), []);

  const stronger = applyBuild({ ...out, build: { ...out.build!, baseAbilities: abilities({ con: 14, str: 18 }) } }, content);
  assert.deepEqual(sheetAlerts(stronger, content).map(a => [a.key, a.auto, a.current]), [
    ['attack:inv1:bonus', '+7', '+9'],
    ['attack:inv1:damage', '1d8+4', '1d8+5'],
  ]);

  const wizard = makeChar({ classId: 'wizard' }, { level: 3 });
  const slot = setOverride(applyBuild(wizard, content), 'slot:2', 3, content);
  assert.equal(slot.spellSlots[2].max, 3);
  assert.equal(applyBuild(slot, content).spellSlots[2].max, 3);
});

test('sem build: sem alertas; ajuste grava o valor', () => {
  const char = createDefaultCharacter('w1');
  assert.deepEqual(sheetAlerts(char, content), []);
  const out = setOverride(char, 'armorClass', 17, content);
  assert.equal(out.armorClass, 17);
  assert.deepEqual(out.overrides.armorClass, { autoAck: 17 });
});

test('rótulos dos ajustes', () => {
  const char = fighter5();
  assert.equal(overrideLabel('hpMax', char), 'PV máximo');
  assert.equal(overrideLabel('armorClass', char), 'CA');
  assert.equal(overrideLabel('initiative', char), 'Iniciativa');
  assert.equal(overrideLabel('speed', char), 'Deslocamento');
  assert.equal(overrideLabel('proficiencyBonus', char), 'Bônus de proficiência');
  assert.equal(overrideLabel('spellSaveDC', char), 'CD de magia');
  assert.equal(overrideLabel('spellAttackBonus', char), 'Ataque mágico');
  assert.equal(overrideLabel('slot:3', char), 'Espaços de 3º círculo');
  assert.equal(overrideLabel('ability:str', char), 'Força');
  assert.equal(overrideLabel('attack:inv1:bonus', char), 'Bônus de ataque (Espada Longa)');
  assert.equal(overrideLabel('attack:inv1:damage', char), 'Dano (Espada Longa)');
  assert.equal(overrideLabel('resource:second-wind', char), 'Máximo de Retomar o Fôlego');
  assert.equal(overrideLabel('resource:sumiu', char), 'Máximo de recurso');
  assert.equal(overrideLabel('outra', char), 'outra');
});
