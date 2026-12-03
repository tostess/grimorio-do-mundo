import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffSheets, revertChange } from '../../src/rules/sheetDiff.ts';
import { applyBuild } from '../../src/rules/engine.ts';
import { setOverride, recalc } from '../../src/rules/overrides.ts';
import { createBlankSpell, createDefaultCharacter, type Character } from '../../src/types/character.ts';
import { abilities, fixtureContent, inv, makeChar } from './fixtures.ts';

test('desfazer a ativação detecta uma edição posterior de PV máximo', () => {
  const content = fixtureContent();
  const before = createDefaultCharacter('test');
  const after = applyBuild({ ...before, build: makeChar({ classId: 'fighter' }).build }, content);
  const activation = diffSheets(before, after, content).find(change => change.path === 'build:activate')!;
  assert.equal(revertChange(after, activation).conflict, false);
  assert.equal(revertChange({ ...after, hpMax: after.hpMax + 5 }, activation).conflict, true);
});

const content = fixtureContent();

function free(extra: Partial<Character> = {}): Character {
  return { ...createDefaultCharacter('w1'), id: 'c1', ...extra };
}

function one(before: Character, after: Character) {
  const changes = diffSheets(before, after, content);
  assert.equal(changes.length, 1, JSON.stringify(changes.map(c => c.label)));
  return changes[0];
}

test('sem mudança: nenhuma linha', () => {
  const c = free();
  assert.deepEqual(diffSheets(c, structuredClone(c), content), []);
  assert.deepEqual(diffSheets(c, { ...c, updatedAt: 'outro dia' }, null), []);
});

test('campo editado: rótulo antes → depois e desfazer', () => {
  const before = free({ hpMax: 38 });
  const after = { ...before, hpMax: 44 };
  const ch = one(before, after);
  assert.equal(ch.label, 'PV máximo: 38 → 44');
  assert.equal(ch.kind, 'edit');
  assert.equal(ch.path, 'hpMax');
  assert.equal(ch.before, 38);
  assert.equal(ch.after, 44);
  const undone = revertChange(after, ch);
  assert.equal(undone.conflict, false);
  assert.equal(undone.result.hpMax, 38);
});

test('desfazer com o campo mudado depois: conflito, mas aplica', () => {
  const before = free({ hpMax: 38 });
  const ch = one(before, { ...before, hpMax: 44 });
  const later = { ...before, hpMax: 50 };
  const undone = revertChange(later, ch);
  assert.equal(undone.conflict, true);
  assert.equal(undone.result.hpMax, 38);
});

test('moedas, atributo e texto livre', () => {
  const before = free();
  assert.equal(one(before, { ...before, coins: { ...before.coins, po: 15 } }).label, 'Peças de ouro: 0 → 15');
  assert.equal(one(before, { ...before, abilities: { ...before.abilities, str: 14 } }).label, 'Força: 10 → 14');
  const text = one(before, { ...before, backstory: 'Era uma vez' });
  assert.equal(text.label, 'História alterada');
  assert.equal(revertChange({ ...before, backstory: 'Era uma vez' }, text).result.backstory, '');
});

test('inventário: adicionado, removido, editado, quantidade e equipado', () => {
  const sword = inv('i1', 'longsword', { name: 'Espada Longa', equipped: false });
  const arrows = inv('i2', 'arrow', { name: 'Flecha', qty: 20, equipped: false });
  const before = free({ inventory: [arrows] });

  const added = one(before, { ...before, inventory: [arrows, sword] });
  assert.equal(added.label, 'Item adicionado: Espada Longa');
  assert.equal(added.kind, 'edit');
  assert.equal(added.path, 'inventory:i1');
  assert.deepEqual(revertChange({ ...before, inventory: [arrows, sword] }, added).result.inventory, [arrows]);

  const removed = one({ ...before, inventory: [arrows, sword] }, before);
  assert.equal(removed.label, 'Item removido: Espada Longa');
  assert.deepEqual(revertChange(before, removed).result.inventory.map(i => i.id), ['i2', 'i1']);

  const qty = one(before, { ...before, inventory: [{ ...arrows, qty: 17 }] });
  assert.equal(qty.label, 'Flecha: quantidade 20 → 17');
  assert.equal(qty.kind, 'counter');
  assert.equal(revertChange({ ...before, inventory: [{ ...arrows, qty: 17 }] }, qty).result.inventory[0].qty, 20);

  const eq = one(before, { ...before, inventory: [{ ...arrows, equipped: true }] });
  assert.equal(eq.label, 'Equipado: Flecha');
  assert.equal(eq.kind, 'counter');

  const notes = one(before, { ...before, inventory: [{ ...arrows, notes: 'do rei' }] });
  assert.equal(notes.kind, 'edit');
  assert.equal(notes.label, 'Item editado: Flecha');
});

test('magias: removida, adicionada, preparada (contador) e espaço gasto (contador)', () => {
  const fireball = { ...createBlankSpell(), id: 's1', name: 'Bola de Fogo', level: 3 };
  const before = free({ spells: [fireball] });

  const removed = one(before, { ...before, spells: [] });
  assert.equal(removed.label, 'Magia removida: Bola de Fogo');
  assert.deepEqual(revertChange({ ...before, spells: [] }, removed).result.spells, [fireball]);

  const added = one({ ...before, spells: [] }, before);
  assert.equal(added.label, 'Magia adicionada: Bola de Fogo');

  const unprepared = one(before, { ...before, spells: [{ ...fireball, prepared: false }] });
  assert.equal(unprepared.kind, 'counter');
  assert.equal(unprepared.label, 'Magia despreparada: Bola de Fogo');
  const fixed = revertChange({ ...before, spells: [{ ...fireball, prepared: false }] }, unprepared);
  assert.equal(fixed.result.spells[0].prepared, true);

  const slots = free();
  slots.spellSlots[1] = { max: 3, used: 1 };
  const after = structuredClone(slots);
  after.spellSlots[1].used = 2;
  const used = one(slots, after);
  assert.equal(used.kind, 'counter');
  assert.equal(used.label, 'Espaços de 1º círculo gastos: 1 → 2');
  assert.equal(revertChange(after, used).result.spellSlots[1].used, 1);
});

test('recurso: gasto é contador', () => {
  const res = { id: 'r1', name: 'Fúria', current: 3, max: 3, rechargeOn: 'long' as const, description: '' };
  const before = free({ classResources: [res] });
  const after = { ...before, classResources: [{ ...res, current: 2 }] };
  const ch = one(before, after);
  assert.equal(ch.kind, 'counter');
  assert.equal(ch.label, 'Fúria: 3 → 2');
  assert.equal(revertChange(after, ch).result.classResources[0].current, 3);
});

test('classe: nome vem do conteúdo', () => {
  const before = makeChar({ classId: 'fighter' }, { level: 3 });
  const after = { ...before, build: { ...before.build!, classId: 'wizard' } };
  const changes = diffSheets(before, after, content);
  const cls = changes.find(c => c.path === 'build.classId');
  assert.ok(cls);
  assert.equal(cls.label, 'Classe: Guerreiro → Mago');
  assert.equal(cls.kind, 'edit');
  const undone = revertChange(after, cls);
  assert.equal(undone.conflict, false);
  assert.equal(undone.result.build?.classId, 'fighter');
  // sem conteúdo, cai no id
  assert.equal(diffSheets(before, after, null).find(c => c.path === 'build.classId')?.label, 'Classe: fighter → wizard');
});

test('com escolhas ligadas, números calculados não viram linha própria', () => {
  const before = applyBuild(makeChar({ classId: 'fighter', baseAbilities: abilities({ con: 14 }) }, { level: 3 }), content);
  const after = applyBuild({ ...before, level: 4 }, content);
  const changes = diffSheets(before, after, content);
  assert.deepEqual(changes.map(c => c.path), ['level']);
  assert.equal(changes[0].label, 'Nível: 3 → 4');
});

test('talento e aumento de atributo nas escolhas', () => {
  const before = makeChar({ classId: 'fighter' }, { level: 4 });
  const withFeat = { ...before, build: { ...before.build!, featIds: ['grappler'] } };
  const feat = one(before, withFeat);
  assert.equal(feat.label, 'Talento adicionado: Agarrador');
  assert.deepEqual(revertChange(withFeat, feat).result.build?.featIds, []);

  const withAsi = { ...before, build: { ...before.build!, asi: { '4': { kind: 'asi' as const, bonuses: { str: 2 } } } } };
  const asi = one(before, withAsi);
  assert.equal(asi.path, 'build.asi:4');
  assert.ok(asi.label.includes('Força'));
  assert.deepEqual(revertChange(withAsi, asi).result.build?.asi, {});
});

test('ajuste manual: rótulos de ajustado, voltou ao automático e desfazer', () => {
  const base = applyBuild(makeChar({ classId: 'fighter', baseAbilities: abilities({ con: 14, str: 16 }) },
    { level: 5, inventory: [inv('inv1', 'longsword')] }), content);
  const adjusted = setOverride(base, 'hpMax', 38, content);
  const ch = one(base, adjusted);
  assert.equal(ch.kind, 'override');
  assert.equal(ch.path, 'override:hpMax');
  assert.equal(ch.label, 'PV máximo: ajustado 38 (auto 44)');
  const undone = revertChange(adjusted, ch);
  assert.equal(undone.conflict, false);
  assert.equal(undone.result.hpMax, 44);
  assert.equal('hpMax' in undone.result.overrides, false);

  const back = recalc(adjusted, 'hpMax', content);
  const reset = one(adjusted, back);
  assert.equal(reset.kind, 'override');
  assert.equal(reset.label, 'PV máximo: voltou ao automático (44)');
  const redo = revertChange(back, reset);
  assert.equal(redo.conflict, false);
  assert.equal(redo.result.hpMax, 38);
  assert.deepEqual(redo.result.overrides.hpMax, { autoAck: 44 });
});

test('Manter: autoAck muda sem mudar o valor', () => {
  const base = applyBuild(makeChar({ classId: 'fighter', baseAbilities: abilities({ con: 14 }) }, { level: 5 }), content);
  const adjusted = setOverride(base, 'armorClass', 18, content);
  const kept = { ...adjusted, overrides: { ...adjusted.overrides, armorClass: { autoAck: 17 } } };
  const ch = one(adjusted, kept);
  assert.equal(ch.kind, 'override');
  assert.ok(ch.label.startsWith('CA: mantido 18'));
});

test('rótulo de ajuste de CA', () => {
  const before = applyBuild(makeChar({ classId: 'fighter' }, { level: 1 }), content);
  const auto = before.armorClass;
  const adjusted = setOverride(before, 'armorClass', 18, content);
  assert.equal(one(before, adjusted).label, `CA: ajustado 18 (auto ${auto})`);
});

test('revert de caminho desconhecido não mexe na ficha', () => {
  const c = free();
  const out = revertChange(c, { id: 'x', path: 'nada:aqui', label: '', before: 1, after: 2, kind: 'edit' });
  assert.deepEqual(out.result, c);
});

test('ligar as escolhas: uma linha só, e desfazer devolve tudo o que a calculadora escreveu', () => {
  const manual = { id: 'm1', name: 'Soco', bonus: '+3', damage: '1', damageType: '', range: '', notes: '' };
  const before = free({
    level: 3, hpMax: 10, hpCurrent: 7, armorClass: 10, attacks: [manual],
    inventory: [inv('i1', 'longsword', { name: 'Espada Longa' })],
  });
  const applied = applyBuild(
    { ...before, build: makeChar({ classId: 'fighter', baseAbilities: abilities({ con: 14 }) }).build },
    content,
  );
  assert.ok(applied.attacks.some(a => a.source === 'item:i1'), 'a calculadora criou o ataque automático');
  assert.notEqual(applied.hpMax, 10);
  const after = { ...applied, hpCurrent: 5 };

  const changes = diffSheets(before, after, content);
  assert.equal(changes[0].path, 'build:activate');
  assert.equal(changes.filter(c => c.path === 'build:activate').length, 1);
  assert.equal(changes.some(c => c.path === 'hpMax'), false, 'sem linha por número calculado');
  const line = changes[0];
  assert.equal(line.label, 'Escolhas da ficha ativadas (calculadora)');

  const undone = revertChange(after, line);
  assert.equal(undone.conflict, false);
  assert.equal(undone.result.build, null);
  assert.equal(undone.result.hpMax, 10);
  assert.equal(undone.result.armorClass, 10);
  assert.deepEqual(undone.result.attacks, [manual]);
  assert.equal(undone.result.hpCurrent, 5, 'PV atuais não são tocados');

  const changedLater = { ...after, build: { ...after.build!, classId: 'wizard' } };
  assert.equal(revertChange(changedLater, line).conflict, true);
});

test('equipar armadura ou escudo é edit; arma é contador', () => {
  const chain = inv('i1', 'chain-mail', { name: 'Cota de Malha', equipped: false });
  const shield = inv('i2', 'shield', { name: 'Escudo', equipped: false });
  const sword = inv('i3', 'longsword', { name: 'Espada Longa', equipped: false });
  const before = free({ inventory: [chain, shield, sword] });
  const equip = (i: number) => {
    const inventory = before.inventory.map((it, k) => (k === i ? { ...it, equipped: true } : it));
    return diffSheets(before, { ...before, inventory }, content)[0];
  };
  assert.equal(equip(0).kind, 'edit');
  assert.equal(equip(1).kind, 'edit');
  assert.equal(equip(2).kind, 'counter');
  // sem conteúdo não dá para saber: contador
  const noContent = diffSheets(before, { ...before, inventory: [{ ...chain, equipped: true }, shield, sword] }, null)[0];
  assert.equal(noContent.kind, 'counter');
});
