import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPlayerSheetUpdate, playerSheetDiffers } from '../../src/session/sheetPolicy.ts';
import { toPlayerSheet } from '../../src/session/playerSheet.ts';
import { createDefaultCharacter, defaultBuild, type Character } from '../../src/types/character.ts';

const NOW = new Date('2026-12-02T12:00:00.000Z');

function stored(): Character {
  const c = createDefaultCharacter('w1');
  return {
    ...c,
    id: 'c1',
    name: 'Alaric',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    build: { ...defaultBuild(), classId: 'fighter', raceId: 'human', asi: { '4': { kind: 'asi', bonuses: { str: 2 } } } },
    inventory: [
      { id: 'i1', itemId: 'longsword', name: 'Espada Longa', qty: 1, equipped: false, attuned: false, notes: '' },
      { id: 'i2', itemId: 'arrow', name: 'Flecha', qty: 20, equipped: false, attuned: false, notes: '' },
    ],
    coins: { pc: 0, pp: 5, pe: 0, po: 10, pl: 0 },
    overrides: { armorClass: { autoAck: 16 } },
    attacks: [
      { id: 'auto:item:i9', name: 'Adaga', bonus: '+5', damage: '1d4+3', damageType: 'perfurante', range: '', notes: '',
        source: 'item:i9', versatileDamage: '' },
      { id: 'm1', name: 'Soco', bonus: '+3', damage: '1', damageType: '', range: '', notes: '' },
    ],
    features: [{ id: 'auto:class:second-wind', autoId: 'class:second-wind', name: 'Retomar o Fôlego', source: 'Classe', description: '' }],
    classResources: [{ id: 'auto:second-wind', autoId: 'second-wind', name: 'Retomar o Fôlego', current: 1, max: 1, rechargeOn: 'short', description: '' }],
  };
}

function incoming(char: Character, patch: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...structuredClone(toPlayerSheet(char)), ...patch };
}

// ── Travada ──────────────────────────────────────────────────────────────────

test('travada: equipar/desequipar vale, casado por id', () => {
  const s = stored();
  const inv = structuredClone(s.inventory).reverse();
  inv[1].equipped = true; // i1, agora na segunda posição
  const out = applyPlayerSheetUpdate(s, incoming(s, { inventory: inv }), false, NOW);
  assert.ok(out);
  assert.equal(out.inventory[0].id, 'i1');
  assert.equal(out.inventory[0].equipped, true);
  assert.equal(out.inventory[1].equipped, false);
});

test('travada: diminuir a quantidade vale; aumentar é ignorado (fica a guardada)', () => {
  const s = stored();
  const down = applyPlayerSheetUpdate(s, incoming(s, {
    inventory: [s.inventory[0], { ...s.inventory[1], qty: 17 }],
  }), false, NOW);
  assert.ok(down);
  assert.equal(down.inventory[1].qty, 17);
  const up = applyPlayerSheetUpdate(s, incoming(s, {
    inventory: [{ ...s.inventory[0], qty: 5, equipped: true }, s.inventory[1]],
  }), false, NOW);
  assert.ok(up, 'aumentar não recusa a mensagem inteira');
  assert.equal(up.inventory[0].qty, 1);
  assert.equal(up.inventory[0].equipped, true);
});

test('travada: quantidade guardada fora da faixa e inalterada não recusa a troca de equipado', () => {
  const s = stored();
  s.inventory[0].qty = -3;
  const out = applyPlayerSheetUpdate(s, incoming(s, {
    inventory: [{ ...s.inventory[0], equipped: true }, s.inventory[1]],
  }), false, NOW);
  assert.ok(out);
  assert.equal(out.inventory[0].equipped, true);
  assert.equal(out.inventory[0].qty, -3);
});

test('travada: item novo, nome, notas e moedas são ignorados', () => {
  const s = stored();
  const out = applyPlayerSheetUpdate(s, incoming(s, {
    inventory: [{ ...s.inventory[0], name: 'Excalibur', notes: 'x', attuned: true }, s.inventory[1],
      { id: 'i3', itemId: null, name: 'Ouro', qty: 1, equipped: false, attuned: false, notes: '' }],
    coins: { pc: 0, pp: 0, pe: 0, po: 99999, pl: 0 },
    build: { ...s.build, classId: 'wizard' },
    overrides: {},
  }), false, NOW);
  assert.ok(out);
  assert.equal(out.inventory.length, 2);
  assert.equal(out.inventory[0].name, 'Espada Longa');
  assert.equal(out.inventory[0].attuned, false);
  assert.equal(out.coins.po, 10);
  assert.equal(out.build?.classId, 'fighter');
  assert.deepEqual(out.overrides, { armorClass: { autoAck: 16 } });
});

test('travada: quantidade fora do formato é recusada', () => {
  const s = stored();
  for (const qty of [-1, 1.5, '3', null]) {
    const out = applyPlayerSheetUpdate(s, incoming(s, { inventory: [{ ...s.inventory[0], qty }, s.inventory[1]] }), false, NOW);
    assert.equal(out, null, `qty ${String(qty)}`);
  }
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { inventory: 'x' }), false, NOW), null);
});

// ── Liberada ─────────────────────────────────────────────────────────────────

test('liberada: build, inventário, moedas e ajustes são aceitos', () => {
  const s = stored();
  const build = {
    ...s.build!, classId: 'wizard', subclassId: null, raceAbilityChoices: ['int', 'wis'],
    autoProfs: { saves: ['int', 'wis'], skills: ['arcana'], expertise: [] },
    featureChoices: { 'fighter-fighting-style': ['fighter-fighting-style-defense'] },
    featIds: ['grappler'], classSkills: ['history'],
  };
  const out = applyPlayerSheetUpdate(s, incoming(s, {
    build,
    inventory: [...s.inventory, { id: 'i3', itemId: null, name: 'Corda', qty: 1, equipped: false, attuned: false, notes: '15 m' }],
    coins: { pc: 1, pp: 2, pe: 3, po: 4, pl: 5 },
    overrides: { hpMax: { autoAck: 30 }, 'attack:i1:bonus': { autoAck: '+5' } },
  }), true, NOW);
  assert.ok(out);
  assert.equal(out.build?.classId, 'wizard');
  assert.deepEqual(out.build?.raceAbilityChoices, ['int', 'wis']);
  assert.deepEqual(out.build?.autoProfs.skills, ['arcana']);
  assert.equal(out.inventory.length, 3);
  assert.deepEqual(out.coins, { pc: 1, pp: 2, pe: 3, po: 4, pl: 5 });
  assert.deepEqual(out.overrides, { hpMax: { autoAck: 30 }, 'attack:i1:bonus': { autoAck: '+5' } });
});

test('liberada: ajuste e aumento retirados somem (troca inteira, não mescla)', () => {
  const s = stored();
  const out = applyPlayerSheetUpdate(s, incoming(s, {
    build: { ...s.build!, asi: {} },
    overrides: {},
  }), true, NOW);
  assert.ok(out);
  assert.deepEqual(out.build?.asi, {});
  assert.deepEqual(out.overrides, {});
});

test('liberada: build malformado é recusado', () => {
  const s = stored();
  const b = s.build!;
  const bad: unknown[] = [
    { ...b, classId: 42 },
    { ...b, raceId: 'x'.repeat(121) },
    { ...b, raceAbilityChoices: ['forca'] },
    { ...b, autoProfs: { saves: [], skills: ['voar'], expertise: [] } },
    { ...b, autoProfs: { saves: ['xyz'], skills: [], expertise: [] } },
    { ...b, classSkills: ['nadar'] },
    { ...b, featIds: 'grappler' },
    { ...b, featIds: Array.from({ length: 51 }, (_, i) => `f${i}`) },
    { ...b, asi: { '4': { kind: 'outro' } } },
    { ...b, asi: { '4': { kind: 'asi', bonuses: { forca: 2 } } } },
    { ...b, asi: { '4': { kind: 'feat', featId: 3 } } },
    { ...b, asi: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [String(i), { kind: 'feat', featId: 'x' }])) },
    { ...b, featureChoices: { f: 'x' } },
    { ...b, baseAbilities: { ...b.baseAbilities, str: 31 } },
    'build',
  ];
  for (const build of bad) {
    assert.equal(applyPlayerSheetUpdate(s, incoming(s, { build }), true, NOW), null, JSON.stringify(build).slice(0, 80));
  }
});

test('liberada: inventário malformado é recusado', () => {
  const s = stored();
  const item = s.inventory[0];
  const bad: unknown[] = [
    [{ ...item, qty: -1 }],
    [{ ...item, qty: 2.5 }],
    [{ ...item, id: 5 }],
    [{ ...item, id: 'x'.repeat(121) }],
    [{ ...item, itemId: 'x'.repeat(121) }],
    [{ ...item, equipped: 'sim' }],
    Array.from({ length: 301 }, (_, i) => ({ ...item, id: `i${i}` })),
    'mochila',
  ];
  for (const inventory of bad) {
    assert.equal(applyPlayerSheetUpdate(s, incoming(s, { inventory }), true, NOW), null);
  }
  const ok = applyPlayerSheetUpdate(s, incoming(s, {
    inventory: Array.from({ length: 300 }, (_, i) => ({ ...item, id: `i${i}` })),
  }), true, NOW);
  assert.ok(ok);
});

test('liberada: moedas e ajustes malformados são recusados', () => {
  const s = stored();
  const bad: Record<string, unknown>[] = [
    { coins: { ...s.coins, po: -1 } },
    { coins: { ...s.coins, po: 10_000_001 } },
    { coins: { ...s.coins, pp: 1.5 } },
    { overrides: { hpMax: { autoAck: { x: 1 } } } },
    { overrides: { hpMax: { autoAck: 'x'.repeat(51) } } },
    { overrides: { hpMax: 3 } },
    { overrides: Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`k${i}`, { autoAck: 1 }])) },
  ];
  for (const patch of bad) {
    assert.equal(applyPlayerSheetUpdate(s, incoming(s, patch), true, NOW), null, JSON.stringify(patch).slice(0, 80));
  }
  const max = applyPlayerSheetUpdate(s, incoming(s, { coins: { pc: 10_000_000, pp: 0, pe: 0, po: 0, pl: 0 } }), true, NOW);
  assert.ok(max);
});

test('liberada: marcadores automáticos sobrevivem (sem duplicar no recálculo)', () => {
  const s = stored();
  const out = applyPlayerSheetUpdate(s, incoming(s, { name: 'Alaric II' }), true, NOW);
  assert.ok(out);
  assert.equal(out.attacks[0].source, 'item:i9');
  assert.equal(out.attacks[0].versatileDamage, '');
  assert.equal(out.attacks[1].source, undefined);
  assert.equal(out.features[0].autoId, 'class:second-wind');
  assert.equal(out.classResources[0].autoId, 'second-wind');
  assert.equal(playerSheetDiffers(out, incoming(s, { name: 'Alaric II' })), false);
});

test('liberada: marcador fora do formato é recusado', () => {
  const s = stored();
  const bad: Record<string, unknown>[] = [
    { attacks: [{ ...s.attacks[0], source: 7 }] },
    { attacks: [{ ...s.attacks[0], versatileDamage: false }] },
    { features: [{ ...s.features[0], autoId: [] }] },
    { classResources: [{ ...s.classResources[0], autoId: 1 }] },
  ];
  for (const patch of bad) {
    assert.equal(applyPlayerSheetUpdate(s, incoming(s, patch), true, NOW), null);
  }
});

test('liberada: valor guardado fora da faixa que não mudou não recusa a edição', () => {
  const s = stored();
  s.build!.baseAbilities.str = 35;
  s.inventory[0].qty = -3;
  const out = applyPlayerSheetUpdate(s, incoming(s, { name: 'Outro' }), true, NOW);
  assert.ok(out);
  assert.equal(out.build?.baseAbilities.str, 35);
});

test('ficha sem build: build null igual ao guardado passa', () => {
  const s = { ...stored(), build: null };
  const out = applyPlayerSheetUpdate(s, incoming(s, { name: 'X' }), true, NOW);
  assert.ok(out);
  assert.equal(out.build, null);
});
