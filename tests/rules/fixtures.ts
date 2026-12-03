// Conteúdo de teste montado à mão com números reais do SRD 5.1.
import { buildContent, emptyContent } from '../../src/rules/content.ts';
import type {
  ClassLevel, Content, ContentClass, ContentData, ContentFeature, ContentItem,
} from '../../src/rules/content.ts';
import { createDefaultCharacter } from '../../src/types/character.ts';
import type { Character, CharacterAbilities, CharacterBuild, InventoryItem } from '../../src/types/character.ts';

const ASI_LEVELS = [4, 8, 12, 16, 19];

function levels(
  extra: (level: number) => Partial<ClassLevel>,
  asiLevels: number[] = ASI_LEVELS,
): ClassLevel[] {
  const out: ClassLevel[] = [];
  for (let level = 1; level <= 20; level++) {
    out.push({
      level, profBonus: Math.ceil(level / 4) + 1, featureIds: [],
      spellSlots: [0, 0, 0, 0, 0, 0, 0, 0, 0], cantripsKnown: null, spellsKnown: null,
      asi: asiLevels.includes(level), specific: {}, ...extra(level),
    });
  }
  return out;
}

function slots(...n: number[]): number[] {
  return [...n, 0, 0, 0, 0, 0, 0, 0, 0, 0].slice(0, 9);
}

const srd = { kind: 'srd' } as const;

const RAGE = [2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 9999];

const classes: ContentClass[] = [
  {
    ...srd, id: 'fighter', name: 'Guerreiro', hitDie: 10, savingThrows: ['str', 'con'],
    armorProf: ['light', 'medium', 'heavy', 'shield'], weaponProf: ['simple', 'martial'], toolProf: [],
    skillChoices: { choose: 2, from: ['acrobatics', 'animalHandling', 'athletics', 'history', 'insight', 'intimidation', 'perception', 'survival'] },
    spellcastingAbility: null, subclassIds: ['champion'],
    levels: levels(l => ({
      featureIds: l === 1 ? ['fighting-style', 'second-wind'] : l === 2 ? ['action-surge-1-use'] : l === 5 ? ['extra-attack'] : [],
      specific: {
        action_surges: l >= 17 ? 2 : l >= 2 ? 1 : 0,
        indomitable_uses: l >= 17 ? 3 : l >= 13 ? 2 : l >= 9 ? 1 : 0,
        extra_attacks: l >= 20 ? 3 : l >= 11 ? 2 : l >= 5 ? 1 : 0,
      },
    }), [4, 6, 8, 12, 14, 16, 19]),
  },
  {
    ...srd, id: 'wizard', name: 'Mago', hitDie: 6, savingThrows: ['int', 'wis'],
    armorProf: [], weaponProf: ['dagger', 'dart', 'sling', 'quarterstaff', 'light-crossbow'], toolProf: [],
    skillChoices: { choose: 2, from: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion'] },
    spellcastingAbility: 'int', subclassIds: ['evocation'],
    levels: levels(l => ({
      featureIds: l === 1 ? ['arcane-recovery'] : [],
      spellSlots: l === 1 ? slots(2) : l === 2 ? slots(3) : l === 3 ? slots(4, 2) : l === 4 ? slots(4, 3) : slots(4, 3, 2),
      specific: { arcane_recovery_levels: Math.ceil(l / 2) },
    })),
  },
  {
    ...srd, id: 'barbarian', name: 'Bárbaro', hitDie: 12, savingThrows: ['str', 'con'],
    armorProf: ['light', 'medium', 'shield'], weaponProf: ['simple', 'martial'], toolProf: [],
    skillChoices: { choose: 2, from: ['animalHandling', 'athletics', 'intimidation', 'nature', 'perception', 'survival'] },
    spellcastingAbility: null, subclassIds: [],
    levels: levels(l => ({
      featureIds: l === 1 ? ['rage', 'barbarian-unarmored-defense'] : l === 5 ? ['fast-movement'] : [],
      specific: { rage_count: RAGE[l - 1], rage_damage_bonus: l >= 16 ? 4 : l >= 9 ? 3 : 2 },
    })),
  },
  {
    ...srd, id: 'monk', name: 'Monge', hitDie: 8, savingThrows: ['str', 'dex'],
    armorProf: [], weaponProf: ['simple', 'shortsword'], toolProf: [],
    skillChoices: { choose: 2, from: ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth'] },
    spellcastingAbility: null, subclassIds: [],
    levels: levels(l => ({
      featureIds: l === 1 ? ['monk-unarmored-defense', 'martial-arts'] : l === 2 ? ['ki', 'unarmored-movement-1'] : [],
      specific: {
        martial_arts: l >= 17 ? '1d10' : l >= 11 ? '1d8' : l >= 5 ? '1d6' : '1d4',
        ki_points: l >= 2 ? l : 0,
        unarmored_movement: l >= 18 ? 30 : l >= 14 ? 25 : l >= 10 ? 20 : l >= 6 ? 15 : l >= 2 ? 10 : 0,
      },
    })),
  },
  {
    ...srd, id: 'paladin', name: 'Paladino', hitDie: 10, savingThrows: ['wis', 'cha'],
    armorProf: ['light', 'medium', 'heavy', 'shield'], weaponProf: ['simple', 'martial'], toolProf: [],
    skillChoices: { choose: 2, from: ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion'] },
    spellcastingAbility: 'cha', subclassIds: ['devotion'],
    levels: levels(l => ({
      featureIds: l === 1 ? ['divine-sense', 'lay-on-hands'] : l === 3 ? ['channel-divinity'] : [],
      spellSlots: l === 1 ? slots() : l === 2 ? slots(2) : l <= 4 ? slots(3) : slots(4, 2),
    })),
  },
  {
    ...srd, id: 'rogue', name: 'Ladino', hitDie: 8, savingThrows: ['dex', 'int'],
    armorProf: ['light'], weaponProf: ['simple', 'longsword', 'rapier', 'shortsword', 'hand-crossbow'], toolProf: [],
    skillChoices: { choose: 4, from: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleightOfHand', 'stealth'] },
    spellcastingAbility: null, subclassIds: [],
    levels: levels(l => ({
      featureIds: l === 1 ? ['rogue-expertise-1', 'sneak-attack'] : [],
      specific: { sneak_attack: `${Math.ceil(l / 2)}d6` },
    }), [4, 8, 10, 12, 16, 19]),
  },
  {
    ...srd, id: 'sorcerer', name: 'Feiticeiro', hitDie: 6, savingThrows: ['con', 'cha'],
    armorProf: [], weaponProf: ['dagger', 'dart', 'sling', 'quarterstaff', 'light-crossbow'], toolProf: [],
    skillChoices: { choose: 2, from: ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'] },
    spellcastingAbility: 'cha', subclassIds: ['draconic'],
    levels: levels(l => ({
      featureIds: l === 2 ? ['font-of-magic'] : [],
      spellSlots: l === 1 ? slots(2) : l === 2 ? slots(3) : slots(4, 2),
      specific: { sorcery_points: l >= 2 ? l : 0 },
    })),
  },
  {
    ...srd, id: 'bard', name: 'Bardo', hitDie: 8, savingThrows: ['dex', 'cha'],
    armorProf: ['light'], weaponProf: ['simple', 'hand-crossbow', 'longsword', 'rapier', 'shortsword'], toolProf: [],
    skillChoices: { choose: 3, from: ['acrobatics', 'arcana', 'athletics', 'history', 'insight', 'performance', 'persuasion', 'stealth'] },
    spellcastingAbility: 'cha', subclassIds: [],
    levels: levels(l => ({
      featureIds: l === 1 ? ['bardic-inspiration-d6'] : [],
      spellSlots: l === 1 ? slots(2) : slots(4, 3, 2),
    })),
  },
  {
    ...srd, id: 'druid', name: 'Druida', hitDie: 8, savingThrows: ['int', 'wis'],
    armorProf: ['light', 'medium', 'shield'], weaponProf: ['quarterstaff', 'scimitar'], toolProf: [],
    skillChoices: { choose: 2, from: ['arcana', 'animalHandling', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival'] },
    spellcastingAbility: 'wis', subclassIds: [],
    levels: levels(l => ({ featureIds: l === 2 ? ['wild-shape'] : [], spellSlots: l === 1 ? slots(2) : slots(3) })),
  },
  {
    ...srd, id: 'cleric', name: 'Clérigo', hitDie: 8, savingThrows: ['wis', 'cha'],
    armorProf: ['light', 'medium', 'shield'], weaponProf: ['simple'], toolProf: [],
    skillChoices: { choose: 2, from: ['history', 'insight', 'medicine', 'persuasion', 'religion'] },
    spellcastingAbility: 'wis', subclassIds: [],
    levels: levels(l => ({
      featureIds: l === 2 ? ['channel-divinity-1-rest'] : [],
      spellSlots: l === 1 ? slots(2) : slots(3),
      specific: { channel_divinity_charges: l >= 18 ? 3 : l >= 6 ? 2 : l >= 2 ? 1 : 0 },
    })),
  },
];

function feature(
  id: string, name: string, level: number, classId: string | null, subclassId: string | null = null,
  options: ContentFeature['options'] = null,
): ContentFeature {
  return { ...srd, id, name, description: `Descrição de ${name}.`, level, classId, subclassId, options };
}

const features: ContentFeature[] = [
  feature('fighting-style', 'Estilo de Luta', 1, 'fighter', null, {
    choose: 1,
    items: [
      { id: 'fighting-style-defense', name: 'Defesa', description: '+1 na CA usando armadura.' },
      { id: 'fighting-style-dueling', name: 'Duelismo', description: '+2 de dano com uma mão.' },
      { id: 'fighting-style-archery', name: 'Arquearia', description: '+2 no ataque à distância.' },
    ],
  }),
  feature('second-wind', 'Retomar o Fôlego', 1, 'fighter'),
  feature('action-surge-1-use', 'Surto de Ação (1 uso)', 2, 'fighter'),
  feature('extra-attack', 'Ataque Extra', 5, 'fighter'),
  feature('improved-critical', 'Crítico Aprimorado', 3, 'fighter', 'champion'),
  feature('arcane-recovery', 'Recuperação Arcana', 1, 'wizard'),
  feature('rage', 'Fúria', 1, 'barbarian'),
  feature('barbarian-unarmored-defense', 'Defesa sem Armadura', 1, 'barbarian'),
  feature('fast-movement', 'Movimento Rápido', 5, 'barbarian'),
  feature('monk-unarmored-defense', 'Defesa sem Armadura', 1, 'monk'),
  feature('martial-arts', 'Artes Marciais', 1, 'monk'),
  feature('ki', 'Ki', 2, 'monk'),
  feature('unarmored-movement-1', 'Movimento sem Armadura', 2, 'monk'),
  feature('divine-sense', 'Sentido Divino', 1, 'paladin'),
  feature('lay-on-hands', 'Impor as Mãos', 1, 'paladin'),
  feature('channel-divinity', 'Canalizar Divindade', 3, 'paladin'),
  feature('sacred-oath', 'Juramento Sagrado', 3, 'paladin', 'devotion'),
  feature('sneak-attack', 'Ataque Furtivo', 1, 'rogue'),
  feature('rogue-expertise-1', 'Especialização', 1, 'rogue', null, {
    choose: 2,
    items: [
      { id: 'stealth', name: 'Furtividade', description: '' },
      { id: 'acrobatics', name: 'Acrobacia', description: '' },
      { id: 'perception', name: 'Percepção', description: '' },
      { id: 'thieves-tools', name: 'Ferramentas de Ladrão', description: '' },
    ],
  }),
  feature('font-of-magic', 'Fonte de Magia', 2, 'sorcerer'),
  feature('draconic-resilience', 'Resistência Dracônica', 1, 'sorcerer', 'draconic'),
  feature('bardic-inspiration-d6', 'Inspiração de Bardo (d6)', 1, 'bard'),
  feature('wild-shape', 'Forma Selvagem', 2, 'druid'),
  feature('channel-divinity-1-rest', 'Canalizar Divindade (1/descanso)', 2, 'cleric'),
];

function weapon(
  id: string, name: string, group: 'simple' | 'martial', range: 'melee' | 'ranged', damage: string,
  damageType: string, properties: string[], extra: { versatile?: string; normal?: number; long?: number } = {},
): ContentItem {
  return {
    ...srd, id, name, category: 'weapon', subcategory: `${group} ${range}`, weightKg: 1, cost: { qty: 10, unit: 'po' },
    description: '',
    weapon: {
      group, range, damage, damageType, versatileDamage: extra.versatile ?? null,
      rangeNormal: extra.normal ?? null, rangeLong: extra.long ?? null, properties,
    },
  };
}

function armor(
  id: string, name: string, group: 'light' | 'medium' | 'heavy' | 'shield', baseAc: number,
  dexBonus: boolean, maxDex: number | null, strMin = 0, stealthDisadvantage = false, weightKg = 5,
): ContentItem {
  return {
    ...srd, id, name, category: 'armor', subcategory: group, weightKg, cost: { qty: 10, unit: 'po' }, description: '',
    armor: { group, baseAc, dexBonus, maxDex, strMin, stealthDisadvantage },
  };
}

const items: ContentItem[] = [
  weapon('longsword', 'Espada Longa', 'martial', 'melee', '1d8', 'cortante', ['versatile'], { versatile: '1d10' }),
  weapon('dagger', 'Adaga', 'simple', 'melee', '1d4', 'perfurante', ['finesse', 'light', 'thrown'], { normal: 20, long: 60 }),
  weapon('longbow', 'Arco Longo', 'martial', 'ranged', '1d8', 'perfurante', ['ammunition', 'heavy', 'two-handed'], { normal: 150, long: 600 }),
  weapon('shortsword', 'Espada Curta', 'martial', 'melee', '1d6', 'perfurante', ['finesse', 'light']),
  weapon('quarterstaff', 'Bordão', 'simple', 'melee', '1d6', 'concussão', ['versatile', 'monk'], { versatile: '1d8' }),
  armor('chain-mail', 'Cota de Malha', 'heavy', 16, false, null, 13, true, 24.75),
  armor('leather-armor', 'Armadura de Couro', 'light', 11, true, null, 0, false, 4.5),
  armor('scale-mail', 'Brunea', 'medium', 14, true, 2, 0, true, 20.25),
  armor('shield', 'Escudo', 'shield', 2, false, null, 0, false, 2.7),
  { ...srd, id: 'backpack', name: 'Mochila', category: 'gear', subcategory: 'equipamento', weightKg: 2.25, cost: { qty: 2, unit: 'po' }, description: '' },
  { ...srd, id: 'ring-of-protection', name: 'Anel de Proteção', category: 'magic', subcategory: 'anel', weightKg: 0, cost: null, description: '', magic: { rarity: 'Raro', attunement: true, type: 'Anel' } },
];

export const fixtureData: ContentData = {
  ...emptyContent(),
  classes,
  subclasses: [
    { ...srd, id: 'champion', classId: 'fighter', name: 'Campeão', description: '', levels: [{ level: 3, featureIds: ['improved-critical'] }] },
    { ...srd, id: 'devotion', classId: 'paladin', name: 'Juramento de Devoção', description: '', levels: [{ level: 3, featureIds: ['sacred-oath'] }] },
    { ...srd, id: 'draconic', classId: 'sorcerer', name: 'Linhagem Dracônica', description: '', levels: [{ level: 1, featureIds: ['draconic-resilience'] }] },
    { ...srd, id: 'evocation', classId: 'wizard', name: 'Escola de Evocação', description: '', levels: [] },
  ],
  features,
  races: [
    { ...srd, id: 'human', name: 'Humano', speed: 30, size: 'Médio', abilityBonuses: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, traitIds: [], languages: ['Comum'], description: '', subraceIds: [], skillProfs: [], weaponProf: [] },
    { ...srd, id: 'dwarf', name: 'Anão', speed: 25, size: 'Médio', abilityBonuses: { con: 2 }, traitIds: ['darkvision', 'dwarven-resilience'], languages: ['Comum', 'Anão'], description: '', subraceIds: ['hill-dwarf'], skillProfs: [], weaponProf: ['battleaxe', 'handaxe', 'light-hammer', 'warhammer'] },
    { ...srd, id: 'elf', name: 'Elfo', speed: 30, size: 'Médio', abilityBonuses: { dex: 2 }, traitIds: ['darkvision', 'keen-senses'], languages: ['Comum', 'Élfico'], description: '', subraceIds: ['high-elf'], skillProfs: ['perception'], weaponProf: [] },
    { ...srd, id: 'half-elf', name: 'Meio-Elfo', speed: 30, size: 'Médio', abilityBonuses: { cha: 2 }, traitIds: ['darkvision'], languages: ['Comum', 'Élfico'], description: '', subraceIds: [], skillProfs: [], weaponProf: [] },
  ],
  subraces: [
    { ...srd, id: 'hill-dwarf', raceId: 'dwarf', name: 'Anão da Colina', description: '', abilityBonuses: { wis: 1 }, traitIds: ['dwarven-toughness'] },
    { ...srd, id: 'high-elf', raceId: 'elf', name: 'Alto Elfo', description: '', abilityBonuses: { int: 1 }, traitIds: [] },
  ],
  traits: [
    { ...srd, id: 'darkvision', name: 'Visão no Escuro', description: 'Enxerga no escuro até 18 metros.' },
    { ...srd, id: 'dwarven-resilience', name: 'Resiliência Anã', description: 'Vantagem contra veneno.' },
    { ...srd, id: 'dwarven-toughness', name: 'Robustez Anã', description: '+1 PV por nível.' },
    { ...srd, id: 'keen-senses', name: 'Sentidos Aguçados', description: 'Proficiência em Percepção.' },
  ],
  backgrounds: [
    { ...srd, id: 'acolyte', name: 'Acólito', description: '', skillProfs: ['insight', 'religion'], toolProfs: [], languages: 2, featureName: 'Abrigo dos Fiéis', featureDescription: 'Os fiéis te acolhem.' },
  ],
  feats: [{ ...srd, id: 'grappler', name: 'Agarrador', prerequisite: 'Força 13', description: 'Vantagem ao agarrar.' }],
  items,
};

export function fixtureContent(): Content {
  return buildContent(fixtureData, emptyContent());
}

export function abilities(a: Partial<CharacterAbilities> = {}): CharacterAbilities {
  return { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...a };
}

export function emptyBuild(b: Partial<CharacterBuild> = {}): CharacterBuild {
  return {
    classId: null, subclassId: null, raceId: null, subraceId: null, backgroundId: null,
    baseAbilities: abilities(), asi: {}, featIds: [], featureChoices: {}, classSkills: [],
    raceAbilityChoices: [], autoProfs: { saves: [], skills: [], expertise: [] }, ...b,
  };
}

export function inv(id: string, itemId: string, extra: Partial<InventoryItem> = {}): InventoryItem {
  return { id, itemId, name: itemId, qty: 1, equipped: true, attuned: false, notes: '', ...extra };
}

export function makeChar(build: Partial<CharacterBuild>, extra: Partial<Character> = {}): Character {
  return { ...createDefaultCharacter('w1'), id: 'c1', build: emptyBuild(build), ...extra };
}
