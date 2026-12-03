import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canEquip, decreaseQty, equipmentWarnings, inventoryWeightKg, itemCategoryLabel, itemSummary,
  needsAttunement, newInventoryItem, setAttuned, setEquipped, ATTUNEMENT_MAX,
} from '../../src/rules/inventory.ts';
import { getItem } from '../../src/rules/content.ts';
import { applyBuild } from '../../src/rules/engine.ts';
import { abilities, fixtureContent, inv, makeChar } from './fixtures.ts';

test('armas e escudos com quantidade zero não afetam a ficha', () => {
  const content = fixtureContent();
  const char = makeChar({ classId: 'fighter' }, {
    inventory: [inv('s', 'shield', { equipped: true }), inv('w', 'longsword', { equipped: true })],
  });
  const depleted = applyBuild(decreaseQty(decreaseQty(char, 's'), 'w'), content);
  assert.equal(depleted.armorClass, 10);
  assert.equal(depleted.attacks.length, 0);
});

const content = fixtureContent();
const item = (id: string) => getItem(content, id)!;

test('newInventoryItem: do catálogo e livre', () => {
  const a = newInventoryItem(item('longsword'));
  assert.equal(a.itemId, 'longsword');
  assert.equal(a.name, 'Espada Longa');
  assert.equal(a.qty, 1);
  assert.equal(a.equipped, false);
  assert.ok(a.id.length > 0 && a.id.length <= 120);
  const b = newInventoryItem(null);
  assert.equal(b.itemId, null);
  assert.equal(b.name, 'Item');
  assert.notEqual(a.id, b.id);
});

test('canEquip e needsAttunement', () => {
  assert.equal(canEquip(item('longsword')), true);
  assert.equal(canEquip(item('chain-mail')), true);
  assert.equal(canEquip(item('shield')), true);
  assert.equal(canEquip(item('backpack')), false);
  assert.equal(canEquip(undefined), false);
  assert.equal(needsAttunement(item('ring-of-protection')), true);
  assert.equal(needsAttunement(item('longsword')), false);
});

test('itemSummary: dano da arma, CA da armadura e do escudo', () => {
  assert.equal(itemSummary(item('longsword')), '1d8 cortante · versátil 1d10');
  assert.equal(itemSummary(item('dagger')), '1d4 perfurante');
  assert.equal(itemSummary(item('chain-mail')), 'CA 16');
  assert.equal(itemSummary(item('leather-armor')), 'CA 11 + Des');
  assert.equal(itemSummary(item('scale-mail')), 'CA 14 + Des (máx. 2)');
  assert.equal(itemSummary(item('shield')), 'CA +2');
  assert.equal(itemSummary(item('ring-of-protection')), 'Raro · requer sintonização');
  assert.equal(itemSummary(item('backpack')), '');
  assert.equal(itemCategoryLabel('weapon'), 'Arma');
  assert.equal(itemCategoryLabel('magic'), 'Item mágico');
});

test('setEquipped: armadura nova tira a anterior; escudo convive com armadura', () => {
  const char = makeChar({}, {
    inventory: [inv('a', 'chain-mail'), inv('b', 'leather-armor', { equipped: false }), inv('s', 'shield', { equipped: false })],
  });
  const one = setEquipped(char, 'b', true, content);
  assert.deepEqual(one.inventory.map(i => i.equipped), [false, true, false]);
  const two = setEquipped(one, 's', true, content);
  assert.deepEqual(two.inventory.map(i => i.equipped), [false, true, true]);
  const off = setEquipped(two, 'b', false, content);
  assert.deepEqual(off.inventory.map(i => i.equipped), [false, false, true]);
  // Sem conteúdo: só troca o item pedido
  const raw = setEquipped(char, 'b', true, null);
  assert.deepEqual(raw.inventory.map(i => i.equipped), [true, true, false]);
});

test('decreaseQty não passa de zero; setAttuned', () => {
  const char = makeChar({}, { inventory: [inv('a', 'backpack', { qty: 1 })] });
  const once = decreaseQty(char, 'a');
  assert.equal(once.inventory[0].qty, 0);
  assert.equal(decreaseQty(once, 'a').inventory[0].qty, 0);
  assert.equal(setAttuned(char, 'a', true).inventory[0].attuned, true);
});

test('inventoryWeightKg: soma o catálogo pela quantidade; item livre pesa 0', () => {
  const char = makeChar({}, {
    inventory: [inv('a', 'chain-mail'), inv('b', 'backpack', { qty: 2 }), { ...inv('c', 'x'), itemId: null }],
  });
  assert.equal(inventoryWeightKg(char.inventory, content), 29.25);
  assert.equal(inventoryWeightKg(char.inventory, null), 0);
});

test('equipmentWarnings: Força mínima, Furtividade e sintonia', () => {
  const char = makeChar({}, {
    abilities: abilities({ str: 12 }),
    inventory: [inv('a', 'chain-mail'), inv('r', 'ring-of-protection', { attuned: true })],
  });
  assert.deepEqual(equipmentWarnings(char, content), [
    'Cota de Malha exige Força 13 (você tem 12): deslocamento −10 pés.',
    'Cota de Malha: desvantagem em Furtividade.',
  ]);
  const strong = { ...char, abilities: abilities({ str: 13 }) };
  assert.deepEqual(equipmentWarnings(strong, content), ['Cota de Malha: desvantagem em Furtividade.']);
  const unequipped = setEquipped(char, 'a', false, content);
  assert.deepEqual(equipmentWarnings(unequipped, content), []);
  const four = {
    ...unequipped,
    inventory: Array.from({ length: ATTUNEMENT_MAX + 1 }, (_, i) => inv(`r${i}`, 'ring-of-protection', { attuned: true })),
  };
  assert.deepEqual(equipmentWarnings(four, content), ['Sintonizado com 4 itens; o máximo é 3.']);
  assert.deepEqual(equipmentWarnings(char, null), []);
});

test('equipar uma arma pelo inventário gera o ataque automático (com applyBuild)', () => {
  const char = makeChar({ classId: 'fighter', raceId: 'human', baseAbilities: abilities({ str: 15 }) }, {
    inventory: [inv('w', 'longsword', { equipped: false })],
  });
  const before = applyBuild(char, content);
  assert.equal(before.attacks.length, 0);
  const after = applyBuild(setEquipped(before, 'w', true, content), content);
  assert.equal(after.attacks.length, 1);
  assert.equal(after.attacks[0].source, 'item:w');
});
