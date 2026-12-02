import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBuild, computeDerived } from '../../src/rules/engine.ts';
import { buildContent, emptyContent, getClass, getItem } from '../../src/rules/content.ts';
import { createDefaultCharacter } from '../../src/types/character.ts';
import { abilities, fixtureContent, fixtureData, inv, makeChar } from './fixtures.ts';

const content = fixtureContent();

function hp(classId: string, level: number, base: Parameters<typeof abilities>[0], extra: Parameters<typeof makeChar>[0] = {}) {
  return computeDerived(makeChar({ classId, baseAbilities: abilities(base), ...extra }, { level }), content).values.hpMax;
}

test('PV: Guerreiro 1 e 5 com CON 14', () => {
  assert.equal(hp('fighter', 1, { con: 14 }), 12);
  assert.equal(hp('fighter', 5, { con: 14 }), 44);
});

test('PV: Anão da Colina ganha +1 por nível', () => {
  const extra = { raceId: 'dwarf', subraceId: 'hill-dwarf' };
  assert.equal(hp('fighter', 1, { con: 12 }, extra), 13);
  assert.equal(hp('fighter', 5, { con: 12 }, extra), 49);
});

test('PV: Resistência Dracônica ganha +1 por nível', () => {
  assert.equal(hp('sorcerer', 1, { con: 14 }, { subclassId: 'draconic' }), 9);
  assert.equal(hp('sorcerer', 3, { con: 14 }, { subclassId: 'draconic' }), 9 + 2 * (4 + 2 + 1));
});

function ac(classId: string | null, base: Parameters<typeof abilities>[0], items: string[]) {
  const char = makeChar(
    { classId, baseAbilities: abilities(base) },
    { inventory: items.map((itemId, i) => inv(`i${i}`, itemId)) },
  );
  return computeDerived(char, content).values.armorClass;
}

test('CA: armaduras, escudo e defesas sem armadura', () => {
  assert.equal(ac('fighter', { dex: 14 }, ['chain-mail', 'shield']), 18);
  assert.equal(ac('fighter', { dex: 16 }, ['leather-armor']), 14);
  assert.equal(ac('fighter', { dex: 18 }, ['scale-mail']), 16);
  assert.equal(ac('fighter', { dex: 14 }, []), 12);
  assert.equal(ac('barbarian', { dex: 14, con: 16 }, []), 15);
  assert.equal(ac('barbarian', { dex: 14, con: 16 }, ['shield']), 17);
  assert.equal(ac('monk', { dex: 16, wis: 14 }, []), 15);
  assert.equal(ac('monk', { dex: 16, wis: 16 }, ['shield']), 15);
  assert.equal(ac('sorcerer', { dex: 14 }, []), 12);
});

test('CA: Resistência Dracônica sem armadura = 13 + DES', () => {
  const char = makeChar({ classId: 'sorcerer', subclassId: 'draconic', baseAbilities: abilities({ dex: 14 }) });
  assert.equal(computeDerived(char, content).values.armorClass, 15);
});

test('CA: armadura desequipada não conta', () => {
  const char = makeChar({ classId: 'fighter', baseAbilities: abilities({ dex: 12 }) },
    { inventory: [inv('a', 'chain-mail', { equipped: false })] });
  assert.equal(computeDerived(char, content).values.armorClass, 11);
});

test('Mago 3: espaços [4,2], CD e ataque mágico', () => {
  const d = computeDerived(makeChar({ classId: 'wizard', baseAbilities: abilities({ int: 16 }) }, { level: 3 }), content);
  assert.equal(d.values['slot:1'], 4);
  assert.equal(d.values['slot:2'], 2);
  assert.equal(d.values['slot:3'], 0);
  assert.deepEqual(d.spellSlots, { 1: 4, 2: 2, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 });
  assert.equal(d.values.spellSaveDC, 8 + 2 + 3);
  assert.equal(d.values.spellAttackBonus, 2 + 3);
  assert.equal(d.values.proficiencyBonus, 2);
});

test('classe sem conjuração: CD e ataque mágico zerados', () => {
  const d = computeDerived(makeChar({ classId: 'fighter' }), content);
  assert.equal(d.values.spellSaveDC, 0);
  assert.equal(d.values.spellAttackBonus, 0);
});

test('Espada Longa equipada: +5, 1d8+3, versátil 1d10+3', () => {
  const char = makeChar({ classId: 'fighter', baseAbilities: abilities({ str: 16 }) },
    { inventory: [inv('inv1', 'longsword')] });
  const d = computeDerived(char, content);
  assert.equal(d.attacks.length, 1);
  const a = d.attacks[0];
  assert.equal(a.name, 'Espada Longa');
  assert.equal(a.source, 'item:inv1');
  assert.equal(a.bonus, '+5');
  assert.equal(a.damage, '1d8+3');
  assert.equal(a.versatileDamage, '1d10+3');
  assert.match(a.notes, /1d10\+3/);
  assert.equal(a.damageType, 'cortante');
  assert.equal(d.values['attack:inv1:bonus'], '+5');
  assert.equal(d.values['attack:inv1:damage'], '1d8+3');
});

test('Adaga (acuidade) usa DES quando maior; arma sem proficiência não soma bônus', () => {
  const char = makeChar({ classId: 'fighter', baseAbilities: abilities({ str: 10, dex: 18 }) },
    { inventory: [inv('d', 'dagger')] });
  const a = computeDerived(char, content).attacks[0];
  assert.equal(a.bonus, '+6');
  assert.equal(a.damage, '1d4+4');
  assert.match(a.range, /6\/18 m/);

  const wiz = makeChar({ classId: 'wizard', baseAbilities: abilities({ str: 16 }) },
    { inventory: [inv('l', 'longsword')] });
  assert.equal(computeDerived(wiz, content).attacks[0].bonus, '+3');
});

test('arma à distância usa DES; modificador negativo aparece no dano', () => {
  const char = makeChar({ classId: 'fighter', baseAbilities: abilities({ str: 8, dex: 14 }) },
    { inventory: [inv('b', 'longbow'), inv('s', 'longsword')] });
  const [bow, sword] = computeDerived(char, content).attacks;
  assert.equal(bow.bonus, '+4');
  assert.equal(bow.damage, '1d8+2');
  assert.equal(sword.bonus, '+1');
  assert.equal(sword.damage, '1d8-1');
});

test('proficiência de arma pela raça; arma desequipada não vira ataque', () => {
  const content2 = buildContent({
    ...fixtureData,
    items: [...fixtureData.items, { ...getItem(content, 'longsword')!, id: 'warhammer', name: 'Martelo de Guerra' }],
  }, emptyContent());
  const char = makeChar({ classId: 'wizard', raceId: 'dwarf', baseAbilities: abilities({ str: 14 }) },
    { inventory: [inv('w', 'warhammer'), inv('x', 'longsword', { equipped: false })] });
  const d = computeDerived(char, content2);
  assert.equal(d.attacks.length, 1);
  assert.equal(d.attacks[0].bonus, '+4');
});

test('Monge usa DES em arma de monge', () => {
  const char = makeChar({ classId: 'monk', baseAbilities: abilities({ str: 10, dex: 16 }) },
    { inventory: [inv('q', 'quarterstaff')] });
  assert.equal(computeDerived(char, content).attacks[0].bonus, '+5');
});

test('Ataque Furtivo e Artes Marciais levam o valor do nível no nome', () => {
  const rogue = computeDerived(makeChar({ classId: 'rogue' }, { level: 5 }), content);
  assert.ok(rogue.features.some(f => f.name === 'Ataque Furtivo (3d6)'));
  const monk = computeDerived(makeChar({ classId: 'monk' }, { level: 1 }), content);
  assert.ok(monk.features.some(f => f.name === 'Artes Marciais (1d4)'));
});

function resources(classId: string, level: number, base: Parameters<typeof abilities>[0] = {}) {
  const d = computeDerived(makeChar({ classId, baseAbilities: abilities(base) }, { level }), content);
  return Object.fromEntries(d.resources.map(r => [r.autoId, r]));
}

test('recursos automáticos da classe', () => {
  const barb = resources('barbarian', 3);
  assert.equal(barb.rage.max, 3);
  assert.equal(barb.rage.rechargeOn, 'long');
  assert.equal(barb.rage.name, 'Fúria');

  const f1 = resources('fighter', 1);
  assert.equal(f1['second-wind'].max, 1);
  assert.equal(f1['second-wind'].rechargeOn, 'short');
  assert.equal(f1['action-surge'], undefined);
  const f9 = resources('fighter', 9);
  assert.equal(f9['action-surge'].max, 1);
  assert.equal(f9.indomitable.max, 1);
  assert.equal(f9.indomitable.rechargeOn, 'long');

  assert.equal(resources('monk', 3).ki.max, 3);
  assert.equal(resources('monk', 3).ki.rechargeOn, 'short');
  assert.equal(resources('monk', 1).ki, undefined);
  assert.equal(resources('sorcerer', 4).sorcery.max, 4);

  assert.equal(resources('bard', 1, { cha: 8 }).bardic.max, 1);
  assert.equal(resources('bard', 1, { cha: 16 }).bardic.max, 3);
  assert.equal(resources('bard', 1, { cha: 16 }).bardic.rechargeOn, 'long');
  assert.equal(resources('bard', 5, { cha: 16 }).bardic.rechargeOn, 'short');

  const pal = resources('paladin', 3);
  assert.equal(pal['lay-on-hands'].max, 15);
  assert.equal(pal.channel.max, 1);
  assert.equal(pal.channel.rechargeOn, 'short');
  assert.equal(resources('cleric', 6).channel.max, 2);
  assert.equal(resources('druid', 2)['wild-shape'].max, 2);
  assert.equal(resources('wizard', 1)['arcane-recovery'].max, 1);
});

test('deslocamento: raça, Monge sem armadura e Bárbaro 5', () => {
  const sp = (classId: string, level: number, raceId: string, items: string[] = []) =>
    computeDerived(makeChar({ classId, raceId }, { level, inventory: items.map((it, i) => inv(`i${i}`, it)) }), content).values.speed;
  assert.equal(sp('fighter', 1, 'dwarf'), 25);
  assert.equal(sp('monk', 2, 'human'), 40);
  assert.equal(sp('monk', 2, 'human', ['shield']), 30);
  assert.equal(sp('barbarian', 5, 'human'), 40);
  assert.equal(sp('barbarian', 5, 'human', ['chain-mail']), 30);
});

test('atributos: base + raça + sub-raça + aumento (teto 20) e iniciativa', () => {
  const char = makeChar({
    classId: 'fighter', raceId: 'dwarf', subraceId: 'hill-dwarf',
    baseAbilities: abilities({ str: 15, con: 19, dex: 13 }),
    asi: { 4: { kind: 'asi', bonuses: { str: 2 } }, 8: { kind: 'asi', bonuses: { con: 1, dex: 1 } } },
  }, { level: 6 });
  const d = computeDerived(char, content);
  assert.equal(d.abilities.str, 17);
  assert.equal(d.abilities.con, 21);
  assert.equal(d.abilities.wis, 11);
  assert.equal(d.abilities.dex, 13);
  assert.equal(d.values['ability:str'], 17);
  assert.equal(d.values.initiative, 1);
  const d8 = computeDerived({ ...char, level: 8 }, content);
  assert.equal(d8.abilities.dex, 14);
  assert.equal(d8.abilities.con, 21);
});

test('habilidades automáticas com origem, opções escolhidas e dedupe por nome manual', () => {
  const char = makeChar({
    classId: 'fighter', subclassId: 'champion', raceId: 'dwarf', subraceId: 'hill-dwarf',
    backgroundId: 'acolyte', featIds: ['grappler'],
    featureChoices: { 'fighting-style': ['fighting-style-defense'] },
  }, { level: 3 });
  const d = computeDerived(char, content);
  const by = (name: string) => d.features.find(f => f.name === name);
  assert.equal(by('Retomar o Fôlego')?.source, 'Classe');
  assert.equal(by('Crítico Aprimorado')?.source, 'Subclasse');
  assert.equal(by('Robustez Anã')?.source, 'Raça');
  assert.equal(by('Visão no Escuro')?.source, 'Raça');
  assert.equal(by('Abrigo dos Fiéis')?.source, 'Antecedente');
  assert.equal(by('Agarrador')?.source, 'Talento');
  assert.equal(by('Ataque Extra'), undefined);
  const style = by('Estilo de Luta: Defesa');
  assert.ok(style);
  assert.match(style.description, /\+1 na CA/);
  assert.ok(d.features.every(f => typeof f.autoId === 'string' && f.id.startsWith('auto:')));
});

test('talento escolhido no aumento entra como habilidade', () => {
  const char = makeChar({ classId: 'fighter', asi: { 4: { kind: 'feat', featId: 'grappler' } } }, { level: 4 });
  assert.ok(computeDerived(char, content).features.some(f => f.name === 'Agarrador' && f.source === 'Talento'));
});

test('peso carregado e itens sintonizados', () => {
  const char = makeChar({}, {
    inventory: [
      inv('a', 'backpack', { qty: 2, equipped: false }),
      inv('b', 'ring-of-protection', { attuned: true }),
      { id: 'c', itemId: null, name: 'Corda', qty: 1, equipped: false, attuned: true, notes: '' },
    ],
  });
  const d = computeDerived(char, content);
  assert.equal(d.carriedKg, 4.5);
  assert.equal(d.attunedCount, 2);
});

test('applyBuild grava os números e marca proficiências sem desmarcar as manuais', () => {
  const base = makeChar({ classId: 'fighter', backgroundId: 'acolyte', raceId: 'elf', baseAbilities: abilities({ con: 14, str: 16 }) },
    { level: 5, inventory: [inv('inv1', 'longsword')] });
  base.savingThrows = { ...base.savingThrows, wis: true };
  base.skills = { ...base.skills, stealth: { proficient: true, expertise: false } };
  const out = applyBuild(base, content);
  assert.equal(out.hpMax, 44);
  assert.equal(out.armorClass, 11);
  assert.equal(out.proficiencyBonus, 3);
  assert.equal(out.speed, 30);
  assert.equal(out.class, 'Guerreiro');
  assert.equal(out.race, 'Elfo');
  assert.equal(out.background, 'Acólito');
  assert.equal(out.savingThrows.str, true);
  assert.equal(out.savingThrows.con, true);
  assert.equal(out.savingThrows.wis, true);
  assert.equal(out.skills.insight.proficient, true);
  assert.equal(out.skills.perception.proficient, true);
  assert.equal(out.skills.stealth.proficient, true);
  assert.equal(out.attacks.length, 1);
  assert.equal(out.attacks[0].bonus, '+6');
});

test('applyBuild preserva usados, atuais e itens manuais; é idempotente', () => {
  const char = makeChar({ classId: 'barbarian', baseAbilities: abilities({ str: 16 }) },
    { level: 3, inventory: [inv('inv1', 'longsword')] });
  const first = applyBuild(char, content);
  const rage = first.classResources.find(r => r.autoId === 'rage');
  assert.equal(rage?.current, 3);
  const played = {
    ...first,
    classResources: [
      ...first.classResources.map(r => r.autoId === 'rage' ? { ...r, current: 1 } : r),
      { id: 'm1', name: 'Manual', current: 2, max: 4, rechargeOn: 'other' as const, description: '' },
    ],
    attacks: [...first.attacks, { id: 'a1', name: 'Mordida', bonus: '+2', damage: '1d4', damageType: '', range: '', notes: '' }],
    features: [...first.features, { id: 'f1', name: 'Coisa minha', source: 'Outro' as const, description: '' }],
  };
  const again = applyBuild({ ...played, level: 4 }, content);
  assert.equal(again.classResources.find(r => r.autoId === 'rage')?.current, 1);
  assert.equal(again.classResources.find(r => r.autoId === 'rage')?.id, rage?.id);
  assert.ok(again.classResources.some(r => r.id === 'm1' && r.current === 2));
  assert.equal(again.attacks.filter(a => a.source === 'item:inv1').length, 1);
  assert.ok(again.attacks.some(a => a.id === 'a1'));
  assert.ok(again.features.some(f => f.id === 'f1'));
  assert.deepEqual(applyBuild(again, content), again);
});

test('applyBuild preserva espaços usados', () => {
  const char = makeChar({ classId: 'wizard', baseAbilities: abilities({ int: 16 }) }, { level: 3 });
  const first = applyBuild(char, content);
  first.spellSlots = { ...first.spellSlots, 1: { max: 4, used: 3 }, 2: { max: 2, used: 1 } };
  const out = applyBuild({ ...first, level: 5 }, content);
  assert.deepEqual(out.spellSlots[1], { max: 4, used: 3 });
  assert.deepEqual(out.spellSlots[2], { max: 3, used: 1 });
  assert.deepEqual(out.spellSlots[3], { max: 2, used: 0 });
  assert.equal(out.spellcastingAbility, 'int');
});

test('ficha sem build passa por applyBuild sem mudança', () => {
  const char = createDefaultCharacter('w1');
  assert.equal(applyBuild(char, content), char);
  assert.deepEqual(computeDerived(char, content).values, {});
});

test('conteúdo ausente (id que não existe mais) não quebra nem mexe nos campos', () => {
  const char = makeChar({ classId: 'sumiu', raceId: 'sumiu', backgroundId: 'sumiu', featIds: ['sumiu'] },
    { hpMax: 33, speed: 35, class: 'Artífice', inventory: [inv('x', 'sumiu')] });
  const out = applyBuild(char, content);
  assert.equal(out.hpMax, 33);
  assert.equal(out.speed, 35);
  assert.equal(out.class, 'Artífice');
  assert.equal(out.attacks.length, 0);
  assert.equal(getClass(content, 'sumiu'), undefined);
});

test('buildContent junta SRD e próprio; id próprio repetido não substitui o SRD', () => {
  const custom = {
    ...emptyContent(),
    races: [{ ...fixtureData.races[0], kind: 'custom' as const, id: 'custom:tritao', name: 'Tritão' }],
    items: [{ ...fixtureData.items[0], kind: 'custom' as const, name: 'Falsa' }],
  };
  const c = buildContent(fixtureData, custom);
  assert.equal(c.races.length, fixtureData.races.length + 1);
  assert.equal(getItem(c, 'longsword')?.name, 'Espada Longa');
  assert.equal(c.items.length, fixtureData.items.length);
});

test('build com entradas malformadas não quebra o cálculo', () => {
  const char = makeChar({ classId: 'fighter', baseAbilities: abilities({ con: 14 }) }, { level: 4 });
  const bad = char.build as unknown as Record<string, unknown>;
  bad.asi = { 4: null, 2: 'x' };
  bad.featureChoices = { 'fighting-style': 'fighting-style-defense' };
  bad.featIds = 'grappler';
  const d = computeDerived(char, content);
  assert.equal(d.values.hpMax, 12 + 3 * 8);
  assert.ok(d.features.some(f => f.name === 'Estilo de Luta'));
});
