// Calculadora da ficha: a partir das escolhas (build) e do inventário, gera os números.
// Os valores calculados continuam gravados nos campos de sempre (hpMax, armorClass, attacks…);
// um campo com ajuste manual (overrides) mantém o valor gravado.
import {
  ABILITIES, SKILL_LIST, abilityMod, formatMod, profBonus,
  type Ability5e, type Attack, type Character, type CharacterAbilities, type ClassResource,
  type CharacterBuild, type Feature, type FeatureSource, type OverrideKey, type Skill5e, type SpellSlotLevel,
} from '../types/character.ts';
import {
  getBackground, getClass, getFeat, getFeature, getItem, getRace, getSubclass, getSubrace, getTrait,
  type ClassLevel, type Content, type ContentClass, type ContentFeature, type ContentItem, type ContentRace,
} from './content.ts';
import { normalizeName, nameMatches } from './names.ts';

export interface Derived {
  // Só as chaves que dá para calcular (classe/raça ausentes ou removidas do catálogo ficam de fora)
  values: Record<OverrideKey, number | string>;
  abilities: CharacterAbilities;
  savingThrows: Ability5e[];
  skillProfs: Skill5e[];
  // Perícias com Especialização escolhida (só as que vêm de opções de habilidade)
  expertise: Skill5e[];
  attacks: Attack[];
  resources: ClassResource[];
  features: Feature[];
  spellSlots: Partial<Record<SpellSlotLevel, number>>;
  carriedKg: number;
  attunedCount: number;
}

export const SCALAR_KEYS = [
  'hpMax', 'armorClass', 'initiative', 'speed', 'proficiencyBonus', 'spellSaveDC', 'spellAttackBonus',
] as const;
type ScalarKey = typeof SCALAR_KEYS[number];

const SLOT_LEVELS: SpellSlotLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const SKILL_IDS = new Set<string>(SKILL_LIST.map(s => s.id));
const RESOURCE_CAP = 999;
const FEET_TO_M = 0.3;

function isScalarKey(key: string): key is ScalarKey {
  return (SCALAR_KEYS as readonly string[]).includes(key);
}

// ── Leitura/escrita do campo de cada chave de ajuste ───────────────────────────

export function readOverrideField(char: Character, key: OverrideKey): number | string | undefined {
  if (isScalarKey(key)) return char[key];
  const [kind, a, b] = key.split(':');
  if (kind === 'slot') return char.spellSlots[Number(a) as SpellSlotLevel]?.max;
  if (kind === 'ability') return char.abilities[a as Ability5e];
  if (kind === 'resource') return char.classResources.find(r => r.autoId === a)?.max;
  if (kind === 'attack') {
    const atk = char.attacks.find(x => x.source === `item:${a}`);
    if (!atk) return undefined;
    return b === 'bonus' ? atk.bonus : b === 'damage' ? atk.damage : undefined;
  }
  return undefined;
}

export function writeOverrideField(char: Character, key: OverrideKey, value: number | string): Character {
  const num = typeof value === 'number' ? value : Number(value);
  if (isScalarKey(key)) return Number.isFinite(num) ? { ...char, [key]: num } : char;
  const [kind, a, b] = key.split(':');
  if (kind === 'slot') {
    const lvl = Number(a) as SpellSlotLevel;
    const slot = char.spellSlots[lvl];
    if (!slot || !Number.isFinite(num)) return char;
    return { ...char, spellSlots: { ...char.spellSlots, [lvl]: { max: num, used: Math.min(slot.used, num) } } };
  }
  if (kind === 'ability') {
    if (!(ABILITIES as string[]).includes(a) || !Number.isFinite(num)) return char;
    return { ...char, abilities: { ...char.abilities, [a]: num } };
  }
  if (kind === 'resource') {
    if (!Number.isFinite(num)) return char;
    return {
      ...char,
      classResources: char.classResources.map(r =>
        r.autoId === a ? { ...r, max: num, current: Math.min(r.current, num) } : r),
    };
  }
  if (kind === 'attack' && (b === 'bonus' || b === 'damage')) {
    return {
      ...char,
      attacks: char.attacks.map(x => (x.source === `item:${a}` ? { ...x, [b]: String(value) } : x)),
    };
  }
  return char;
}

// ── Cálculo ────────────────────────────────────────────────────────────────────

function emptyDerived(char: Character): Derived {
  return {
    values: {}, abilities: { ...char.abilities }, savingThrows: [], skillProfs: [], expertise: [],
    attacks: [], resources: [], features: [], spellSlots: {},
    carriedKg: carried(char, null), attunedCount: char.inventory.filter(i => i.attuned).length,
  };
}

function carried(char: Character, content: Content | null): number {
  let kg = 0;
  for (const entry of char.inventory) {
    const item = content ? getItem(content, entry.itemId) : undefined;
    if (item) kg += item.weightKg * Math.max(0, entry.qty);
  }
  return Math.round(kg * 100) / 100;
}

function specificNumber(level: ClassLevel | undefined, key: string): number | undefined {
  const v = level?.specific[key];
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

function specificDice(level: ClassLevel | undefined, key: string): string | undefined {
  const v = level?.specific[key];
  return typeof v === 'string' && /^\d+d\d+$/.test(v.trim()) ? v.trim() : undefined;
}

function withMod(dice: string, mod: number): string {
  return mod === 0 ? dice : `${dice}${formatMod(mod)}`;
}

function meters(feet: number): string {
  return String(Math.round(feet * FEET_TO_M * 10) / 10).replace('.', ',');
}

interface Ctx {
  char: Character;
  content: Content;
  level: number;
  cls: ContentClass | undefined;
  classLevel: ClassLevel | undefined;
  mod: Record<Ability5e, number>;
  prof: number;
  // ids de habilidades de classe/subclasse ganhas até o nível atual
  featureIds: Set<string>;
  // opções escolhidas nessas habilidades (Estilo de Luta, Especialização…)
  options: string[];
}

// Estilo de Luta: ids do SRD variam por classe ('fighter-fighting-style-archery', 'fighting-style-defense'…)
function hasStyle(ctx: Ctx, style: string): boolean {
  return ctx.options.some(id => id === `fighting-style-${style}` || id.endsWith(`-fighting-style-${style}`));
}

function has(ctx: Ctx, classId: string, featureId: string, minLevel = 1): boolean {
  return ctx.featureIds.has(featureId) || (ctx.cls?.id === classId && ctx.level >= minLevel);
}

interface ResourceRule {
  autoId: string;
  name: string;
  description: string;
  max: (ctx: Ctx) => number;
  rechargeOn: (ctx: Ctx) => ClassResource['rechargeOn'];
}

const RAGE = [2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 9999];

const isClass = (ctx: Ctx, id: string) => ctx.cls?.id === id;
const spec = (ctx: Ctx, key: string, fallback: number) => specificNumber(ctx.classLevel, key) ?? fallback;

const RESOURCE_RULES: ResourceRule[] = [
  {
    autoId: 'rage', name: 'Fúria', rechargeOn: () => 'long',
    description: 'Ação bônus: vantagem em testes e salvaguardas de Força e dano extra corpo a corpo; resistência a dano de concussão, cortante e perfurante.',
    max: ctx => (isClass(ctx, 'barbarian') ? spec(ctx, 'rage_count', RAGE[ctx.level - 1]) : 0),
  },
  {
    autoId: 'ki', name: 'Ki', rechargeOn: () => 'short',
    description: 'Pontos gastos em Rajada de Golpes, Defesa Paciente e Passo do Vento.',
    max: ctx => (isClass(ctx, 'monk') ? spec(ctx, 'ki_points', ctx.level >= 2 ? ctx.level : 0) : 0),
  },
  {
    autoId: 'sorcery', name: 'Pontos de Feitiçaria', rechargeOn: () => 'long',
    description: 'Gastos em metamagia ou convertidos em espaços de magia.',
    max: ctx => (isClass(ctx, 'sorcerer') ? spec(ctx, 'sorcery_points', ctx.level >= 2 ? ctx.level : 0) : 0),
  },
  {
    autoId: 'channel', name: 'Canalizar Divindade', rechargeOn: () => 'short',
    description: 'Usos de Canalizar Divindade entre descansos.',
    max: ctx => {
      if (isClass(ctx, 'cleric')) {
        const fallback = ctx.level >= 18 ? 3 : ctx.level >= 6 ? 2 : ctx.level >= 2 ? 1 : 0;
        return spec(ctx, 'channel_divinity_charges', fallback);
      }
      return isClass(ctx, 'paladin') && ctx.level >= 3 ? 1 : 0;
    },
  },
  {
    autoId: 'action-surge', name: 'Surto de Ação', rechargeOn: () => 'short',
    description: 'Uma ação a mais no seu turno.',
    max: ctx => (isClass(ctx, 'fighter') ? spec(ctx, 'action_surges', ctx.level >= 17 ? 2 : ctx.level >= 2 ? 1 : 0) : 0),
  },
  {
    autoId: 'indomitable', name: 'Indomável', rechargeOn: () => 'long',
    description: 'Rolar de novo uma salvaguarda que falhou.',
    max: ctx => {
      if (!isClass(ctx, 'fighter')) return 0;
      return spec(ctx, 'indomitable_uses', ctx.level >= 17 ? 3 : ctx.level >= 13 ? 2 : ctx.level >= 9 ? 1 : 0);
    },
  },
  {
    autoId: 'bardic', name: 'Inspiração de Bardo',
    rechargeOn: ctx => (ctx.level >= 5 ? 'short' : 'long'),
    description: 'Ação bônus: uma criatura ganha um dado de inspiração para somar a um teste, ataque ou salvaguarda.',
    max: ctx => (isClass(ctx, 'bard') ? Math.max(1, ctx.mod.cha) : 0),
  },
  {
    autoId: 'second-wind', name: 'Retomar o Fôlego', rechargeOn: () => 'short',
    description: 'Ação bônus: recupera 1d10 + nível de guerreiro em PV.',
    max: ctx => (has(ctx, 'fighter', 'second-wind') ? 1 : 0),
  },
  {
    autoId: 'lay-on-hands', name: 'Impor as Mãos', rechargeOn: () => 'long',
    description: 'Reserva de cura: gaste pontos para curar PV ou 5 pontos para curar uma doença ou veneno.',
    max: ctx => (has(ctx, 'paladin', 'lay-on-hands') ? 5 * ctx.level : 0),
  },
  {
    autoId: 'wild-shape', name: 'Forma Selvagem', rechargeOn: () => 'short',
    description: 'Assumir a forma de uma fera que você já viu.',
    max: ctx => (has(ctx, 'druid', 'wild-shape', 2) ? 2 : 0),
  },
  {
    autoId: 'arcane-recovery', name: 'Recuperação Arcana', rechargeOn: () => 'long',
    description: 'Num descanso curto, recupera espaços de magia somando até metade do nível de mago (arredondado para cima).',
    max: ctx => (has(ctx, 'wizard', 'arcane-recovery') ? 1 : 0),
  },
];

function sneakAttackDice(ctx: Ctx): string {
  return specificDice(ctx.classLevel, 'sneak_attack') ?? `${Math.ceil(ctx.level / 2)}d6`;
}

function martialArtsDie(ctx: Ctx): string {
  const fallback = ctx.level >= 17 ? '1d10' : ctx.level >= 11 ? '1d8' : ctx.level >= 5 ? '1d6' : '1d4';
  return specificDice(ctx.classLevel, 'martial_arts') ?? fallback;
}

function autoFeature(autoId: string, name: string, source: FeatureSource, description: string): Feature {
  return { id: `auto:${autoId}`, autoId, name, source, description };
}

function classFeature(ctx: Ctx, f: ContentFeature, source: FeatureSource): Feature {
  let name = f.name;
  let description = f.description;
  if (f.id === 'sneak-attack') name = `${f.name} (${sneakAttackDice(ctx)})`;
  if (f.id === 'martial-arts') name = `${f.name} (${martialArtsDie(ctx)})`;
  const raw = ctx.char.build?.featureChoices[f.id];
  const chosen = Array.isArray(raw) ? raw : [];
  const options = f.options ? f.options.items.filter(o => chosen.includes(o.id)) : [];
  if (options.length > 0) {
    name = `${name}: ${options.map(o => o.name).join(', ')}`;
    description = [description, ...options.map(o => `${o.name}: ${o.description}`)].filter(Boolean).join('\n\n');
  }
  return autoFeature(`class:${f.id}`, name, source, description);
}

function isProficient(ctx: Ctx, item: ContentItem): boolean {
  const weapon = item.weapon;
  if (!weapon) return false;
  const race = getRace(ctx.content, ctx.char.build?.raceId);
  const profs = [...(ctx.cls?.weaponProf ?? []), ...(race?.weaponProf ?? [])];
  return profs.includes(weapon.group) || profs.includes(item.id);
}

function weaponAttack(ctx: Ctx, invId: string, item: ContentItem): Attack {
  const w = item.weapon!;
  const ranged = w.range === 'ranged';
  let mod = ranged ? ctx.mod.dex : ctx.mod.str;
  const monkWeapon = ctx.cls?.id === 'monk' && w.properties.includes('monk');
  if (w.properties.includes('finesse') || monkWeapon) mod = Math.max(ctx.mod.str, ctx.mod.dex);
  // Arquearia: +2 no ataque com arma à distância. Duelismo: +2 no dano corpo a corpo com uma mão
  // (não vale para arma de duas mãos nem para o dano versátil com as duas mãos).
  const archery = ranged && hasStyle(ctx, 'archery') ? 2 : 0;
  const dueling = !ranged && !w.properties.includes('two-handed') && hasStyle(ctx, 'dueling') ? 2 : 0;
  const bonus = formatMod(mod + (isProficient(ctx, item) ? ctx.prof : 0) + archery);
  const damage = withMod(w.damage, mod + dueling);
  const versatile = w.versatileDamage ? withMod(w.versatileDamage, mod) : undefined;
  let range = ranged ? 'Distância' : w.properties.includes('reach') ? 'Corpo a corpo (3 m)' : 'Corpo a corpo (1,5 m)';
  if (w.rangeNormal !== null && w.rangeLong !== null) {
    const span = `${meters(w.rangeNormal)}/${meters(w.rangeLong)} m`;
    range = ranged ? `Distância ${span}` : `${range} · arremesso ${span}`;
  }
  const attack: Attack = {
    id: `auto:item:${invId}`, name: item.name, bonus, damage, damageType: w.damageType, range,
    notes: versatile ? `Versátil (duas mãos): ${versatile}` : '', source: `item:${invId}`,
  };
  if (versatile) attack.versatileDamage = versatile;
  return attack;
}

// Raças com bônus de atributo à escolha (SRD: só o Meio-elfo, +1 em dois atributos fora o Carisma)
export interface RaceAbilityChoiceRule { count: number; amount: number; exclude: Ability5e[] }

export function raceAbilityChoiceRule(race: ContentRace | undefined): RaceAbilityChoiceRule | null {
  if (race?.id !== 'half-elf') return null;
  const exclude = ABILITIES.filter(ab => (race.abilityBonuses[ab] ?? 0) > 0);
  return { count: 2, amount: 1, exclude };
}

function raceChoiceBonuses(race: ContentRace | undefined, raw: unknown): Partial<Record<Ability5e, number>> | undefined {
  const rule = raceAbilityChoiceRule(race);
  if (!rule || !Array.isArray(raw)) return undefined;
  const picked = [...new Set(raw)]
    .filter((ab): ab is Ability5e => (ABILITIES as unknown[]).includes(ab) && !rule.exclude.includes(ab as Ability5e))
    .slice(0, rule.count);
  return Object.fromEntries(picked.map(ab => [ab, rule.amount]));
}

function chosenOptions(build: CharacterBuild, featureId: string): string[] {
  const raw = isRecordLike(build.featureChoices) ? build.featureChoices[featureId] : undefined;
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
}

function isRecordLike(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

// Linha que a calculadora põe nas notas de um ataque automático de arma versátil
const AUTO_NOTE = /^Versátil \(duas mãos\): [^\n]*(\n|$)/;

// Parte das notas de um ataque automático escrita pelo usuário (sem a linha automática)
export function attackUserNotes(notes: string): string {
  return notes.replace(AUTO_NOTE, '');
}

function sumBonuses(...lists: (Partial<Record<Ability5e, number>> | undefined)[]): Record<Ability5e, number> {
  const out = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  for (const list of lists) {
    if (!list) continue;
    for (const ab of ABILITIES) {
      const n = list[ab];
      if (typeof n === 'number' && Number.isFinite(n)) out[ab] += n;
    }
  }
  return out;
}

export function computeDerived(char: Character, content: Content): Derived {
  const build = char.build;
  if (!build) return emptyDerived(char);
  const overridden = (key: OverrideKey) => key in char.overrides;
  const level = Math.min(20, Math.max(1, Math.floor(char.level) || 1));

  const cls = getClass(content, build.classId);
  const subRaw = cls ? getSubclass(content, build.subclassId) : undefined;
  const sub = subRaw && subRaw.classId === cls?.id ? subRaw : undefined;
  const race = getRace(content, build.raceId);
  const subraceRaw = race ? getSubrace(content, build.subraceId) : undefined;
  const subrace = subraceRaw && subraceRaw.raceId === race?.id ? subraceRaw : undefined;
  const background = getBackground(content, build.backgroundId);
  const classLevel = cls?.levels.find(l => l.level === level);
  const values: Record<OverrideKey, number | string> = {};

  // Atributos: base + raça + sub-raça; aumentos até o nível atual, sem passar de 20
  const racial = sumBonuses(race?.abilityBonuses, subrace?.abilityBonuses, raceChoiceBonuses(race, build.raceAbilityChoices));
  // Entradas malformadas (vindas de import ou mensagem) são ignoradas, não quebram o cálculo
  const asiChoices = Object.entries(build.asi)
    .filter(([lvl, choice]) => Number(lvl) <= level && typeof choice === 'object' && choice !== null)
    .map(([, choice]) => choice);
  const asi = sumBonuses(...asiChoices.map(c => (c.kind === 'asi' ? c.bonuses : undefined)));
  const abilities = {} as CharacterAbilities;
  const effective = {} as CharacterAbilities;
  const mod = {} as Record<Ability5e, number>;
  for (const ab of ABILITIES) {
    const raw = build.baseAbilities[ab] + racial[ab];
    abilities[ab] = asi[ab] > 0 ? Math.max(raw, Math.min(20, raw + asi[ab])) : raw + asi[ab];
    values[`ability:${ab}`] = abilities[ab];
    effective[ab] = overridden(`ability:${ab}`) ? char.abilities[ab] : abilities[ab];
    mod[ab] = abilityMod(effective[ab]);
  }

  const autoProf = classLevel?.profBonus ?? profBonus(level);
  values.proficiencyBonus = autoProf;
  const prof = overridden('proficiencyBonus') ? char.proficiencyBonus : autoProf;

  const featureIds = new Set<string>();
  for (const l of cls?.levels ?? []) if (l.level <= level) l.featureIds.forEach(id => featureIds.add(id));
  for (const l of sub?.levels ?? []) if (l.level <= level) l.featureIds.forEach(id => featureIds.add(id));
  const options = [...featureIds].flatMap(id => chosenOptions(build, id));
  const ctx: Ctx = { char, content, level, cls, classLevel, mod, prof, featureIds, options };

  // Inventário equipado
  const equipped = char.inventory
    .filter(entry => entry.equipped && entry.qty > 0)
    .map(entry => ({ entry, item: getItem(content, entry.itemId) }))
    .filter((x): x is { entry: typeof x.entry; item: ContentItem } => x.item !== undefined);
  const armor = equipped.find(x => x.item.armor && x.item.armor.group !== 'shield')?.item.armor;
  const shield = equipped.find(x => x.item.armor?.group === 'shield')?.item.armor;
  const shieldBonus = shield ? shield.baseAc : 0;

  // CA
  let ac: number;
  if (armor) {
    const dex = armor.dexBonus ? (armor.maxDex === null ? mod.dex : Math.min(mod.dex, armor.maxDex)) : 0;
    ac = armor.baseAc + dex;
  } else {
    ac = 10 + mod.dex;
    if (has(ctx, 'barbarian', 'barbarian-unarmored-defense')) ac = Math.max(ac, 10 + mod.dex + mod.con);
    if (has(ctx, 'monk', 'monk-unarmored-defense') && !shield) ac = Math.max(ac, 10 + mod.dex + mod.wis);
    if (featureIds.has('draconic-resilience')) ac = Math.max(ac, 13 + mod.dex);
  }
  // Estilo de Luta Defesa: +1 de CA usando armadura
  if (armor && hasStyle(ctx, 'defense')) ac += 1;
  values.armorClass = ac + shieldBonus;
  values.initiative = mod.dex;

  // Deslocamento
  if (race) {
    let speed = race.speed;
    if (has(ctx, 'monk', 'unarmored-movement-1', 2) && !armor && !shield) {
      const fallback = level >= 18 ? 30 : level >= 14 ? 25 : level >= 10 ? 20 : level >= 6 ? 15 : 10;
      speed += specificNumber(classLevel, 'unarmored_movement') ?? fallback;
    }
    if (has(ctx, 'barbarian', 'fast-movement', 5) && armor?.group !== 'heavy') speed += 10;
    values.speed = speed;
  }

  // PV, magia e espaços dependem da classe
  const spellSlots: Partial<Record<SpellSlotLevel, number>> = {};
  if (cls) {
    const traitIds = [...(race?.traitIds ?? []), ...(subrace?.traitIds ?? [])];
    const perLevel = (traitIds.includes('dwarven-toughness') ? 1 : 0) + (featureIds.has('draconic-resilience') ? 1 : 0);
    const avg = Math.floor(cls.hitDie / 2) + 1;
    values.hpMax = Math.max(1, cls.hitDie + (level - 1) * avg + level * (mod.con + perLevel));
    const spellAbility = cls.spellcastingAbility;
    values.spellSaveDC = spellAbility ? 8 + prof + mod[spellAbility] : 0;
    values.spellAttackBonus = spellAbility ? prof + mod[spellAbility] : 0;
    for (const lvl of SLOT_LEVELS) {
      const n = classLevel?.spellSlots[lvl - 1] ?? 0;
      spellSlots[lvl] = n;
      values[`slot:${lvl}`] = n;
    }
  }

  // Recursos
  const resources: ClassResource[] = [];
  for (const rule of RESOURCE_RULES) {
    const max = Math.min(RESOURCE_CAP, Math.max(0, Math.floor(rule.max(ctx))));
    if (max <= 0) continue;
    resources.push({
      id: `auto:${rule.autoId}`, autoId: rule.autoId, name: rule.name, current: max, max,
      rechargeOn: rule.rechargeOn(ctx), description: rule.description,
    });
    values[`resource:${rule.autoId}`] = max;
  }

  // Ataques das armas equipadas
  const attacks: Attack[] = [];
  for (const { entry, item } of equipped) {
    if (!item.weapon) continue;
    const atk = weaponAttack(ctx, entry.id, item);
    attacks.push(atk);
    values[`attack:${entry.id}:bonus`] = atk.bonus;
    values[`attack:${entry.id}:damage`] = atk.damage;
  }

  // Habilidades e talentos
  const features: Feature[] = [];
  const addClassFeatures = (ids: string[], source: FeatureSource) => {
    for (const id of ids) {
      const f = getFeature(content, id);
      if (f && !features.some(x => x.autoId === `class:${f.id}`)) features.push(classFeature(ctx, f, source));
    }
  };
  for (const l of cls?.levels ?? []) if (l.level <= level) addClassFeatures(l.featureIds, 'Classe');
  for (const l of sub?.levels ?? []) if (l.level <= level) addClassFeatures(l.featureIds, 'Subclasse');
  for (const id of [...(race?.traitIds ?? []), ...(subrace?.traitIds ?? [])]) {
    const t = getTrait(content, id);
    if (t && !features.some(x => x.autoId === `trait:${t.id}`)) features.push(autoFeature(`trait:${t.id}`, t.name, 'Raça', t.description));
  }
  if (background && background.featureName) {
    features.push(autoFeature(`background:${background.id}`, background.featureName, 'Antecedente', background.featureDescription));
  }
  const featIds = [
    ...(Array.isArray(build.featIds) ? build.featIds : []),
    ...asiChoices.flatMap(c => (c.kind === 'feat' ? [c.featId] : [])),
  ];
  for (const id of featIds) {
    const feat = getFeat(content, id);
    if (feat && !features.some(x => x.autoId === `feat:${feat.id}`)) {
      const description = feat.prerequisite ? `Pré-requisito: ${feat.prerequisite}\n\n${feat.description}` : feat.description;
      features.push(autoFeature(`feat:${feat.id}`, feat.name, 'Talento', description));
    }
  }

  const skillProfs = new Set<Skill5e>([...(race?.skillProfs ?? []), ...(background?.skillProfs ?? [])]);
  if (cls) for (const s of classSkillsFor(build, cls)) skillProfs.add(s);

  // Especialização (Ladino, Bardo): opções que são perícias; ferramentas (thieves-tools) ficam no nome
  const expertise = [...new Set([...featureIds]
    .filter(id => id.includes('expertise'))
    .flatMap(id => chosenOptions(build, id))
    .filter((id): id is Skill5e => SKILL_IDS.has(id)))];

  return {
    values, abilities, savingThrows: cls ? [...cls.savingThrows] : [], skillProfs: [...skillProfs], expertise,
    attacks, resources, features, spellSlots,
    carriedKg: carried(char, content), attunedCount: char.inventory.filter(i => i.attuned).length,
  };
}

// Perícias escolhidas da lista da classe: as de fora da lista (de outra classe) e as a mais são ignoradas
export function classSkillsFor(build: CharacterBuild, cls: ContentClass): Skill5e[] {
  const raw = Array.isArray(build.classSkills) ? build.classSkills : [];
  return [...new Set(raw)].filter(s => cls.skillChoices.from.includes(s)).slice(0, cls.skillChoices.choose);
}

// ── Gravação ───────────────────────────────────────────────────────────────────

// Texto livre (classe/raça/…) só é trocado quando não bate com o escolhido: "Paladina" fica.
function displayName(current: string, chosen: string | undefined): string {
  if (!chosen) return current;
  return nameMatches(current, chosen) ? current : chosen;
}

function featureBaseName(f: Feature): string {
  return normalizeName(f.name.replace(/\s*[(:].*$/, ''));
}

export function applyBuild(char: Character, content: Content): Character {
  const build = char.build;
  if (!build) return char;
  const d = computeDerived(char, content);
  const overridden = (key: OverrideKey) => key in char.overrides;
  let out: Character = { ...char };

  // Atributos
  const abilities = { ...char.abilities };
  for (const ab of ABILITIES) if (!overridden(`ability:${ab}`)) abilities[ab] = d.abilities[ab];
  out.abilities = abilities;

  // Números simples
  for (const key of SCALAR_KEYS) {
    const v = d.values[key];
    if (typeof v === 'number' && !overridden(key)) out = { ...out, [key]: v };
  }

  // Espaços: o total vem do cálculo (ou ajuste); os gastos ficam
  if (Object.keys(d.spellSlots).length > 0) {
    const slots = { ...char.spellSlots };
    for (const lvl of SLOT_LEVELS) {
      const cur = slots[lvl] ?? { max: 0, used: 0 };
      const max = overridden(`slot:${lvl}`) ? cur.max : d.spellSlots[lvl] ?? cur.max;
      slots[lvl] = { max, used: Math.min(cur.used, max) };
    }
    out.spellSlots = slots;
  }

  // Recursos automáticos primeiro; os atuais ficam (limitados ao máximo); manuais intactos
  const resources = d.resources.map(auto => {
    const prev = char.classResources.find(r => r.autoId === auto.autoId);
    const max = prev && overridden(`resource:${auto.autoId}`) ? prev.max : auto.max;
    const current = prev ? Math.min(prev.current, max) : max;
    return { ...auto, id: prev?.id ?? auto.id, max, current };
  });
  out.classResources = [...resources, ...char.classResources.filter(r => r.autoId === undefined)];

  // Ataques automáticos (um por arma equipada) primeiro; manuais intactos
  const isAutoAttack = (a: { source?: string }) => typeof a.source === 'string' && a.source.startsWith('item:');
  const attacks = d.attacks.map(auto => {
    const prev = char.attacks.find(a => a.source === auto.source);
    const invId = auto.source!.slice('item:'.length);
    const bonus = prev && overridden(`attack:${invId}:bonus`) ? prev.bonus : auto.bonus;
    const damage = prev && overridden(`attack:${invId}:damage`) ? prev.damage : auto.damage;
    const notes = [auto.notes, prev ? attackUserNotes(prev.notes) : ''].filter(Boolean).join('\n');
    return { ...auto, id: prev?.id ?? auto.id, bonus, damage, notes };
  });
  out.attacks = [...attacks, ...char.attacks.filter(a => !isAutoAttack(a))];

  // Habilidades automáticas primeiro; uma manual com o mesmo nome ganha (não duplica)
  const manual = char.features.filter(f => f.autoId === undefined);
  const manualNames = new Set(manual.map(featureBaseName));
  const autos = d.features.filter(f => !manualNames.has(featureBaseName(f)));
  out.features = [...autos, ...manual];

  // Proficiências: marca as ganhas; desmarca só as que a própria calculadora marcou e deixaram de vir.
  // Uma já marcada à mão antes de o cálculo concedê-la continua sendo manual (nunca é desmarcada).
  const prevAuto: Record<string, unknown> = isRecordLike(build.autoProfs) ? build.autoProfs : {};
  const prevSaves: unknown[] = Array.isArray(prevAuto.saves) ? prevAuto.saves : [];
  const prevSkills: unknown[] = Array.isArray(prevAuto.skills) ? prevAuto.skills : [];
  const prevExpertise: unknown[] = Array.isArray(prevAuto.expertise) ? prevAuto.expertise : [];
  const legacy = build.legacyProfs;
  const skippedSaves = d.savingThrows.filter(ab => legacy?.saves.includes(ab));
  const skippedSkills = d.skillProfs.filter(skill => legacy?.skills.includes(skill));
  const skippedExpertise = d.expertise.filter(skill => legacy?.expertise.includes(skill));
  const grantedSaves = d.savingThrows.filter(ab => !skippedSaves.includes(ab));
  const grantedSkills = d.skillProfs.filter(skill => !skippedSkills.includes(skill));
  const grantedExpertise = d.expertise.filter(skill => !skippedExpertise.includes(skill));
  const saves = { ...char.savingThrows };
  for (const ab of ABILITIES) if (prevSaves.includes(ab) && !grantedSaves.includes(ab)) saves[ab] = false;
  const autoSaves = grantedSaves.filter(ab => prevSaves.includes(ab) || !char.savingThrows[ab]);
  for (const ab of grantedSaves) saves[ab] = true;
  out.savingThrows = saves;
  const skills = { ...char.skills };
  for (const s of Object.keys(skills) as Skill5e[]) {
    if (prevSkills.includes(s) && !grantedSkills.includes(s)) skills[s] = { proficient: false, expertise: false };
  }
  const autoSkills = grantedSkills.filter(s => prevSkills.includes(s) || !char.skills[s]?.proficient);
  for (const s of grantedSkills) skills[s] = { ...skills[s], proficient: true };
  // Especialização: só em perícia proficiente; desfaz apenas a que o cálculo marcou
  for (const s of Object.keys(skills) as Skill5e[]) {
    if (prevExpertise.includes(s) && !grantedExpertise.includes(s)) skills[s] = { ...skills[s], expertise: false };
  }
  const autoExpertise = grantedExpertise.filter(s => skills[s]?.proficient
    && (prevExpertise.includes(s) || !char.skills[s]?.expertise));
  for (const s of grantedExpertise) if (skills[s]?.proficient) skills[s] = { ...skills[s], expertise: true };
  out.skills = skills;

  // Nomes exibidos no resto do app
  const cls = getClass(content, build.classId);
  out.build = {
    ...build,
    classSkills: cls ? classSkillsFor(build, cls) : build.classSkills,
    autoProfs: { saves: autoSaves, skills: autoSkills, expertise: autoExpertise },
  };
  if (legacy) out.build.legacyProfs = { saves: skippedSaves, skills: skippedSkills, expertise: skippedExpertise };
  if (cls) {
    out.class = displayName(char.class, cls.name);
    if (cls.spellcastingAbility) out.spellcastingAbility = cls.spellcastingAbility;
    const sub = getSubclass(content, build.subclassId);
    if (sub && sub.classId === cls.id) out.subclass = displayName(char.subclass, sub.name);
  }
  const race = getRace(content, build.raceId);
  if (race) {
    const subrace = getSubrace(content, build.subraceId);
    const name = subrace && subrace.raceId === race.id ? subrace.name : race.name;
    out.race = displayName(char.race, name);
  }
  const background = getBackground(content, build.backgroundId);
  if (background) out.background = displayName(char.background, background.name);

  return out;
}
