import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCharacter, normalizePlayerSheet } from '../../src/session/normalizeCharacter.ts';
import { createDefaultCharacter, createBlankSpell } from '../../src/types/character.ts';
import type { Character } from '../../src/types/character.ts';
import { toPlayerSheet } from '../../src/session/playerSheet.ts';

function oldFormatChar(): Record<string, unknown> {
  const base = createDefaultCharacter('w1') as unknown as Record<string, unknown>;
  delete base.features;
  base.spells = [{
    id: 's1', name: 'Bola de Fogo', level: 3, school: 'Evocação', castingTime: '1 ação',
    range: '45m', components: 'V, S, M', duration: 'Instantânea', concentration: false,
    ritual: false, prepared: true, description: 'Explosão de fogo.',
  }];
  base.classResources = [{ id: 'r1', name: 'Fúria', current: 2, max: 3, rechargeOn: 'long' }];
  return base;
}

test('ficha no formato antigo recebe os campos novos com padrões', () => {
  const c = normalizeCharacter(oldFormatChar());
  assert.deepEqual(c.features, []);
  const sp = c.spells[0];
  assert.equal(sp.attack, 'none');
  assert.equal(sp.target, '');
  assert.deepEqual(sp.classes, []);
  assert.equal(sp.save, '');
  assert.equal(sp.cantripScaling, false);
  assert.equal(sp.addModifier, false);
  assert.equal(sp.name, 'Bola de Fogo');
  assert.equal(sp.level, 3);
  assert.equal(c.classResources[0].description, '');
  assert.equal(c.classResources[0].current, 2);
});

test('ficha completa passa intacta', () => {
  const full: Character = {
    ...createDefaultCharacter('w1'),
    pin: '1234',
    features: [{ id: 'f1', name: 'Sentido de Perigo', source: 'Classe', description: 'Vantagem em DES.' }],
    spells: [{ ...createBlankSpell(), id: 's1', attack: 'ranged', damage: '8d6', save: 'dex', classes: ['Mago'], srdIndex: 'fireball' }],
    classResources: [{ id: 'r1', name: 'Fúria', current: 1, max: 3, rechargeOn: 'long', description: 'Bônus de dano.' }],
  };
  assert.deepEqual(normalizeCharacter(structuredClone(full)), full);
});

test('valores presentes não são sobrescritos e objetos aninhados são mesclados', () => {
  const raw = oldFormatChar();
  raw.abilities = { str: 18 };
  raw.name = 'Brann';
  const c = normalizeCharacter(raw);
  assert.equal(c.name, 'Brann');
  assert.equal(c.abilities.str, 18);
  assert.equal(c.abilities.dex, 10);
});

test('itens que não são objetos são descartados', () => {
  const raw = oldFormatChar();
  raw.spells = [null, 3, 'x'];
  raw.features = [null, { id: 'f', name: 'A' }];
  const c = normalizeCharacter(raw);
  assert.deepEqual(c.spells, []);
  assert.equal(c.features.length, 1);
  assert.equal(c.features[0].source, 'Outro');
  assert.equal(c.features[0].description, '');
});

test('lixo lança Error', () => {
  assert.throws(() => normalizeCharacter(null), Error);
  assert.throws(() => normalizeCharacter(42), Error);
  assert.throws(() => normalizeCharacter({ name: 'sem id' }), Error);
  assert.throws(() => normalizeCharacter({ id: 7 }), Error);
});

test('normalizePlayerSheet completa a ficha do jogador sem criar campos privados', () => {
  const sheet = toPlayerSheet(normalizeCharacter(oldFormatChar()));
  const old = { ...sheet } as unknown as Record<string, unknown>;
  delete old.features;
  old.spells = [{ id: 's1', name: 'X', level: 1 }];
  const out = normalizePlayerSheet(old as unknown as typeof sheet);
  assert.deepEqual(out.features, []);
  assert.equal(out.spells[0].attack, 'none');
  for (const key of ['notes', 'pin', 'worldId', 'createdAt', 'updatedAt']) {
    assert.ok(!(key in out), key);
  }
});

test('createBlankSpell tem os padrões do brief', () => {
  const s = createBlankSpell();
  assert.equal(s.name, 'Nova Magia');
  assert.equal(s.level, 1);
  assert.equal(s.school, 'Evocação');
  assert.equal(s.castingTime, '1 ação');
  assert.equal(s.components, 'V, S');
  assert.equal(s.duration, 'Instantânea');
  assert.equal(s.prepared, true);
  assert.equal(s.attack, 'none');
  assert.equal(s.save, '');
});

test('ficha antiga ganha build null, inventário, moedas e ajustes vazios', () => {
  const raw = oldFormatChar();
  delete raw.build;
  delete raw.inventory;
  delete raw.coins;
  delete raw.overrides;
  const c = normalizeCharacter(raw);
  assert.equal(c.build, null);
  assert.deepEqual(c.inventory, []);
  assert.deepEqual(c.coins, { pc: 0, pp: 0, pe: 0, po: 0, pl: 0 });
  assert.deepEqual(c.overrides, {});
});

test('build, inventário, moedas e ajustes malformados são consertados', () => {
  const raw = oldFormatChar();
  raw.build = { classId: 'fighter', baseAbilities: { str: 15 } };
  raw.inventory = [null, { id: 'i1', itemId: 'longsword' }, { name: 'Sem id' }];
  raw.coins = { po: 12 };
  raw.overrides = { hpMax: { autoAck: 44 }, ruim: { autoAck: {} }, lixo: 3 };
  const c = normalizeCharacter(raw);
  assert.equal(c.build?.classId, 'fighter');
  assert.equal(c.build?.raceId, null);
  assert.equal(c.build?.baseAbilities.str, 15);
  assert.equal(c.build?.baseAbilities.dex, 10);
  assert.deepEqual(c.build?.asi, {});
  assert.deepEqual(c.build?.featIds, []);
  assert.equal(c.inventory.length, 2);
  assert.deepEqual(c.inventory[0], { id: 'i1', itemId: 'longsword', name: '', qty: 1, equipped: false, attuned: false, notes: '' });
  assert.equal(typeof c.inventory[1].id, 'string');
  assert.deepEqual(c.coins, { pc: 0, pp: 0, pe: 0, po: 12, pl: 0 });
  assert.deepEqual(c.overrides, { hpMax: { autoAck: 44 } });
  assert.equal(normalizeCharacter({ ...oldFormatChar(), build: 'x' }).build, null);
});
