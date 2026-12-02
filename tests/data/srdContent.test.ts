import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ContentData, ContentItem } from '../../src/rules/content.ts';
import { buildContent, emptyContent, getClass, getFeature, getItem, getRace, getSubrace, getTrait } from '../../src/rules/content.ts';
import { applyBuild, computeDerived } from '../../src/rules/engine.ts';
import { subclassLevel } from '../../src/rules/progression.ts';
import { SKILL_LIST } from '../../src/types/character.ts';
import { abilities, inv, makeChar } from '../rules/fixtures.ts';

type Core = Omit<ContentData, 'items' | 'spells'>;
const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../../src/data/srd/${name}`, import.meta.url), 'utf8')) as T;
const core = read<Core>('srdCore.json');
const itemsFile = read<{ items: ContentItem[] }>('srdItems.json');
const items = itemsFile.items;

// Mesmo formato que loadSrdContent devolve (kind: 'srd' em cada entrada), sem as magias
const withKind = <T extends object>(list: T[]) => list.map(x => ({ ...x, kind: 'srd' as const }));
const content = buildContent({
  ...emptyContent(),
  classes: withKind(core.classes), subclasses: withKind(core.subclasses), features: withKind(core.features),
  races: withKind(core.races), subraces: withKind(core.subraces), traits: withKind(core.traits),
  backgrounds: withKind(core.backgrounds), feats: withKind(core.feats), items: withKind(items),
}, emptyContent());

const mundane = items.filter(i => i.category !== 'magic');
const magic = items.filter(i => i.category === 'magic');

test('contagens do SRD', () => {
  assert.equal(core.classes.length, 12);
  assert.equal(core.subclasses.length, 12);
  assert.equal(core.races.length, 9);
  assert.equal(core.subraces.length, 4);
  assert.equal(core.backgrounds.length, 1);
  assert.equal(core.feats.length, 1);
  assert.ok(mundane.length >= 230, `${mundane.length} itens não mágicos`);
  assert.ok(magic.length >= 350, `${magic.length} itens mágicos`);
});

test('ids únicos em cada tipo e referências cruzadas existem', () => {
  for (const [kind, list] of Object.entries({ ...core, items })) {
    const ids = (list as { id: string }[]).map(x => x.id);
    assert.equal(new Set(ids).size, ids.length, `ids repetidos em ${kind}`);
  }
  for (const c of core.classes) {
    for (const lv of c.levels) for (const id of lv.featureIds) assert.ok(getFeature(content, id), `${c.id} ${lv.level}: habilidade ${id}`);
    for (const id of c.subclassIds) assert.ok(core.subclasses.some(s => s.id === id), `subclasse ${id}`);
    assert.equal(c.levels.length, 20, `${c.id} tem 20 níveis`);
  }
  for (const s of core.subclasses) for (const lv of s.levels) for (const id of lv.featureIds) assert.ok(getFeature(content, id), `${s.id}: ${id}`);
  for (const r of core.races) {
    for (const id of r.traitIds) assert.ok(getTrait(content, id), `${r.id}: traço ${id}`);
    for (const id of r.subraceIds) assert.ok(getSubrace(content, id), `${r.id}: sub-raça ${id}`);
  }
  for (const s of core.subraces) for (const id of s.traitIds) assert.ok(getTrait(content, id), `${s.id}: traço ${id}`);
});

test('classes: dado de vida, espaços e níveis', () => {
  assert.equal(getClass(content, 'fighter')?.hitDie, 10);
  const wizard = getClass(content, 'wizard')!;
  assert.deepEqual(wizard.levels[2].spellSlots.slice(0, 2), [4, 2]);
  assert.equal(wizard.levels[2].spellSlots.length, 9);
  assert.equal(wizard.spellcastingAbility, 'int');
  assert.deepEqual(wizard.savingThrows, ['int', 'wis']);
  assert.equal(wizard.levels[0].profBonus, 2);
  assert.equal(wizard.levels[16].profBonus, 6);
  assert.equal(getClass(content, 'barbarian')?.spellcastingAbility, null);
  assert.equal(getClass(content, 'barbarian')?.levels[0].cantripsKnown, null);
  assert.equal(wizard.levels[0].cantripsKnown, 3);
});

test('classes: aumento de atributo só nos níveis em que o SRD concede', () => {
  const fighter = getClass(content, 'fighter')!;
  const asiLevels = fighter.levels.filter(l => l.asi).map(l => l.level);
  assert.deepEqual(asiLevels, [4, 6, 8, 12, 14, 16, 19]);
  const wizard = getClass(content, 'wizard')!;
  assert.deepEqual(wizard.levels.filter(l => l.asi).map(l => l.level), [4, 8, 12, 16, 19]);
});

test('classes: perícias, proficiências e specific achatado', () => {
  const rogue = getClass(content, 'rogue')!;
  assert.equal(rogue.skillChoices.choose, 4);
  assert.equal(rogue.skillChoices.from.length, 11);
  const valid = new Set(SKILL_LIST.map(s => s.id));
  for (const c of core.classes) for (const s of c.skillChoices.from) assert.ok(valid.has(s), `perícia ${s} em ${c.id}`);
  assert.equal(getClass(content, 'bard')?.skillChoices.from.length, 18);
  assert.equal(rogue.levels[4].specific.sneak_attack, '3d6');
  assert.equal(getClass(content, 'monk')?.levels[0].specific.martial_arts, '1d4');
  assert.equal(getClass(content, 'monk')?.levels[4].specific.ki_points, 5);
  assert.equal(getClass(content, 'barbarian')?.levels[0].specific.rage_count, 2);
  assert.equal(getClass(content, 'fighter')?.levels[1].specific.action_surges, 1);
  for (const c of core.classes) for (const l of c.levels) {
    for (const v of Object.values(l.specific)) assert.ok(typeof v === 'number' || /^\d+d\d+$/.test(v), `${c.id}: ${v}`);
  }
  assert.deepEqual(getClass(content, 'fighter')?.weaponProf, ['simple', 'martial']);
  assert.deepEqual(getClass(content, 'fighter')?.armorProf, ['light', 'medium', 'heavy', 'shield']);
  assert.ok(getClass(content, 'wizard')?.weaponProf.every(id => getItem(content, id)), 'armas do mago são ids de item');
  assert.ok(getClass(content, 'rogue')?.weaponProf.includes('rapier'));
  assert.ok(getClass(content, 'rogue')?.toolProf.includes('thieves-tools'));
});

test('habilidades que a calculadora reconhece existem', () => {
  for (const id of ['sneak-attack', 'martial-arts', 'draconic-resilience', 'barbarian-unarmored-defense',
    'monk-unarmored-defense', 'unarmored-movement-1', 'fast-movement']) {
    assert.ok(getFeature(content, id), id);
  }
  assert.ok(getTrait(content, 'dwarven-toughness'));
  assert.ok(core.subclasses.find(s => s.id === 'draconic')!.levels.some(l => l.featureIds.includes('draconic-resilience')));
});

test('habilidades com escolha: ids do SRD e perícias do app', () => {
  const style = getFeature(content, 'fighter-fighting-style')!;
  assert.equal(style.options?.choose, 1);
  const defense = style.options!.items.find(o => o.id === 'fighter-fighting-style-defense');
  assert.ok(defense, 'Estilo de Luta: Defesa');
  assert.equal(defense.name, 'Defesa');
  assert.match(defense.description, /\+1/);
  assert.equal(getFeature(content, 'fighter-fighting-style-defense'), undefined, 'a opção não vira habilidade solta');
  const valid = new Set<string>(SKILL_LIST.map(s => s.id));
  const bard = getFeature(content, 'bard-expertise-1')!;
  assert.equal(bard.options?.choose, 2);
  assert.ok(bard.options!.items.every(o => valid.has(o.id)));
  assert.equal(bard.options!.items.length, 18);
  const rogue = getFeature(content, 'rogue-expertise-1')!;
  assert.ok(rogue.options!.items.some(o => o.id === 'thieves-tools'));
  assert.equal(getFeature(content, 'metamagic-1')?.options?.choose, 2);
  assert.ok(getFeature(content, 'eldritch-invocations')!.options!.items.length >= 30);
});

test('raças: bônus, deslocamento em pés, idiomas e proficiências', () => {
  const dwarf = getRace(content, 'dwarf')!;
  assert.equal(dwarf.speed, 25);
  assert.deepEqual(dwarf.abilityBonuses, { con: 2 });
  assert.equal(dwarf.size, 'Médio');
  assert.deepEqual(dwarf.languages, ['Comum', 'Anão']);
  assert.deepEqual(dwarf.weaponProf, ['battleaxe', 'handaxe', 'light-hammer', 'warhammer']);
  assert.deepEqual(dwarf.subraceIds, ['hill-dwarf']);
  assert.deepEqual(getRace(content, 'elf')?.skillProfs, ['perception']);
  assert.deepEqual(getRace(content, 'half-orc')?.skillProfs, ['intimidation']);
  assert.equal(getRace(content, 'halfling')?.size, 'Pequeno');
  assert.deepEqual(getRace(content, 'human')?.abilityBonuses, { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 });
  const hill = getSubrace(content, 'hill-dwarf')!;
  assert.equal(hill.raceId, 'dwarf');
  assert.deepEqual(hill.abilityBonuses, { wis: 1 });
  assert.deepEqual(hill.traitIds, ['dwarven-toughness']);
});

test('antecedente e talento', () => {
  const acolyte = core.backgrounds[0];
  assert.equal(acolyte.id, 'acolyte');
  assert.deepEqual(acolyte.skillProfs, ['insight', 'religion']);
  assert.equal(acolyte.languages, 2);
  assert.equal(acolyte.featureName, 'Abrigo dos Fiéis');
  assert.equal(core.feats[0].id, 'grappler');
  assert.equal(core.feats[0].prerequisite, 'Força 13');
});

const item = (id: string): ContentItem => {
  const found = getItem(content, id);
  assert.ok(found, `item ${id}`);
  return found;
};

test('armas: dano, versátil, tipo em português e alcance', () => {
  const sword = item('longsword');
  assert.equal(sword.weapon?.damage, '1d8');
  assert.equal(sword.weapon?.versatileDamage, '1d10');
  assert.equal(sword.weapon?.damageType, 'cortante');
  assert.equal(sword.weapon?.group, 'martial');
  assert.equal(sword.weapon?.range, 'melee');
  assert.equal(sword.weapon?.rangeNormal, null);
  assert.deepEqual(item('dagger').weapon?.properties.includes('finesse'), true);
  assert.equal(item('dagger').weapon?.rangeNormal, 20);
  assert.equal(item('dagger').weapon?.rangeLong, 60);
  assert.equal(item('longbow').weapon?.rangeNormal, 150);
  assert.equal(item('longbow').weapon?.rangeLong, 600);
  assert.equal(item('longbow').weapon?.range, 'ranged');
  assert.equal(item('warhammer').weapon?.damageType, 'concussão');
  assert.equal(item('longsword').name, 'Espada Longa');
  assert.equal(item('longsword').cost?.unit, 'po');
  assert.equal(item('longsword').cost?.qty, 15);
  assert.equal(item('longsword').weightKg, 1.35);
});

test('armaduras: grupo, CA, FOR e furtividade', () => {
  const chain = item('chain-mail');
  assert.deepEqual(chain.armor, { group: 'heavy', baseAc: 16, dexBonus: false, maxDex: null, strMin: 13, stealthDisadvantage: true });
  assert.equal(chain.weightKg, 24.75);
  assert.deepEqual(item('scale-mail').armor?.maxDex, 2);
  assert.equal(item('leather-armor').armor?.group, 'light');
  assert.equal(item('leather-armor').armor?.dexBonus, true);
  assert.equal(item('shield').armor?.group, 'shield');
  assert.equal(item('shield').armor?.baseAc, 2);
  assert.equal(item('shield').category, 'armor');
});

test('itens mágicos: raridade, sintonização e tipo', () => {
  const amulet = item('amulet-of-health');
  assert.equal(amulet.category, 'magic');
  assert.equal(amulet.magic?.attunement, true);
  assert.equal(amulet.magic?.rarity, 'Raro');
  assert.match(amulet.magic?.type ?? '', /sintoniza/i);
  assert.equal(item('adamantine-armor').magic?.attunement, false);
  assert.equal(item('adamantine-armor').magic?.rarity, 'Incomum');
  assert.ok(magic.every(m => m.magic && m.magic.rarity && m.magic.type));
  assert.ok(magic.some(m => m.magic?.attunement));
});

test('moedas e subcategorias', () => {
  for (const i of items) {
    if (i.cost) assert.ok(['pc', 'pp', 'pe', 'po', 'pl'].includes(i.cost.unit), `${i.id}: ${i.cost.unit}`);
    assert.ok(i.subcategory.length > 0, `${i.id} sem subcategoria`);
    assert.ok(Number.isFinite(i.weightKg) && i.weightKg >= 0, `${i.id} peso`);
  }
  assert.equal(item('longsword').subcategory, 'Marcial corpo a corpo');
  assert.equal(item('longbow').subcategory, 'Marcial à distância');
  assert.equal(item('chain-mail').subcategory, 'Armadura pesada');
  assert.ok(items.some(i => i.cost?.unit === 'pp'), 'prata virou pp');
  assert.ok(items.some(i => i.cost?.unit === 'pc'), 'cobre virou pc');
});

test('textos sem unidades em inglês nem pés/libras', () => {
  const bad = /\bfeet\b|\bfoot\b|\bft\.|\blbs?\.|\bpounds?\b|\bmph\b| lb\b/i;
  const walk = (v: unknown, where: string): void => {
    if (typeof v === 'string') assert.ok(!bad.test(v), `${where}: ${v.slice(0, 80)}`);
    else if (Array.isArray(v)) v.forEach(x => walk(x, where));
    else if (v && typeof v === 'object') {
      // ids são os índices do SRD (ex. chain-10-feet); só o texto precisa estar traduzido
      for (const [k, x] of Object.entries(v)) if (k !== 'id') walk(x, `${where}.${k}`);
    }
  };
  for (const [kind, list] of Object.entries(core)) for (const e of list as { id: string }[]) walk(e, `${kind}:${e.id}`);
  for (const i of items) walk(i, `items:${i.id}`);
});

test('a calculadora funciona com o SRD de verdade', () => {
  const fighter = makeChar(
    { classId: 'fighter', raceId: 'dwarf', subraceId: 'hill-dwarf', baseAbilities: abilities({ str: 15, dex: 14, con: 12 }) },
    { level: 5, inventory: [inv('a', 'chain-mail'), inv('b', 'shield'), inv('c', 'longsword')] },
  );
  const d = computeDerived(fighter, content);
  assert.equal(d.values.armorClass, 18);
  // CON 12 + 2 (anão) = 14 → +2: 12 no nível 1, 4 × (6 + 2), e +5 da Robustez Anã
  assert.equal(d.values.hpMax, 12 + 4 * 8 + 5);
  assert.equal(d.values.speed, 25);
  const sword = d.attacks.find(a => a.source === 'item:c')!;
  assert.equal(sword.damage, '1d8+2');
  assert.equal(sword.damageType, 'cortante');
  const rogue = makeChar({ classId: 'rogue' }, { level: 5 });
  assert.ok(computeDerived(rogue, content).features.some(f => /3d6/.test(f.name)));
});

test('SRD: Estilo de Luta (Defesa, Arquearia), Especialização, Meio-elfo e nível da subclasse', () => {
  const armored = { inventory: [inv('a', 'chain-mail')] };
  for (const [classId, featureId, optionId] of [
    ['fighter', 'fighter-fighting-style', 'fighter-fighting-style-defense'],
    ['paladin', 'paladin-fighting-style', 'fighting-style-defense'],
    ['ranger', 'ranger-fighting-style', 'ranger-fighting-style-defense'],
  ]) {
    const char = makeChar({ classId, featureChoices: { [featureId]: [optionId] } }, { level: 2, ...armored });
    assert.equal(computeDerived(char, content).values.armorClass, 17, classId);
  }
  const rogue = applyBuild(makeChar({ classId: 'rogue', classSkills: ['stealth'],
    featureChoices: { 'rogue-expertise-1': ['stealth', 'thieves-tools'] } }), content);
  assert.equal(rogue.skills.stealth.expertise, true);
  const bard = applyBuild(makeChar({ classId: 'bard', classSkills: ['arcana'],
    featureChoices: { 'bard-expertise-1': ['arcana'] } }, { level: 3 }), content);
  assert.equal(bard.skills.arcana.expertise, true);
  const archer = makeChar({ classId: 'fighter', featureChoices: { 'fighter-fighting-style': ['fighter-fighting-style-archery'] } },
    { inventory: [inv('b', 'longbow')] });
  assert.equal(computeDerived(archer, content).attacks[0].bonus, '+4');
  const halfElf = makeChar({ raceId: 'half-elf', raceAbilityChoices: ['str', 'wis'] });
  const d = computeDerived(halfElf, content);
  assert.deepEqual([d.abilities.str, d.abilities.wis, d.abilities.cha], [11, 11, 12]);
  const levels = Object.fromEntries(core.classes.map(c => [c.id, subclassLevel(content, c.id)]));
  assert.deepEqual(levels, {
    barbarian: 3, bard: 3, cleric: 1, druid: 2, fighter: 3, monk: 3,
    paladin: 3, ranger: 3, rogue: 3, sorcerer: 1, warlock: 1, wizard: 2,
  });
});

test('correções do SRD: idioma Dracônico, Círculo da Terra, Magia Gêmea e níveis vazios', () => {
  // "Draconic" no mapa de tradução é o nome da subclasse; para o idioma tem que ser "Dracônico"
  assert.deepEqual(getRace(content, 'dragonborn')?.languages, ['Comum', 'Dracônico']);
  // O idioma extra do humano é escolha do jogador: só o fixo
  assert.deepEqual(getRace(content, 'human')?.languages, ['Comum']);

  const land = core.subclasses.find(s => s.id === 'land')!;
  const at = (n: number) => land.levels.find(l => l.level === n)?.featureIds;
  assert.ok(at(2)?.includes('circle-of-the-land'));
  assert.deepEqual(at(3), ['circle-spells-1']);
  assert.deepEqual(at(5), ['circle-spells-2']);
  assert.deepEqual(at(7), ['circle-spells-3']);
  assert.deepEqual(at(9), ['circle-spells-4']);
  assert.ok(getFeature(content, 'circle-of-the-land')?.options?.items.length === 7);

  // A Magia Gêmea é só opção de Metamagia, não habilidade solta
  assert.equal(getFeature(content, 'metamagic-twinned-spell'), undefined);
  for (const id of ['metamagic-1', 'metamagic-2', 'metamagic-3']) {
    assert.ok(getFeature(content, id)?.options?.items.some(o => o.id === 'metamagic-twinned-spell'), id);
  }

  for (const s of core.subclasses) {
    assert.ok(s.levels.every(l => l.featureIds.length > 0), `${s.id} tem nível sem habilidades`);
  }
});
