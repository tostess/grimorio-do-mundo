// Tipos do conteúdo do livro (SRD + biblioteca própria do mestre) e consultas por id.
import type { Ability5e, Skill5e, Spell } from '../types/character.ts';

export interface ContentSource { kind: 'srd' | 'custom' }

export interface ClassLevel {
  level: number;
  profBonus: number;
  featureIds: string[];
  // 9 posições: espaços do 1º ao 9º círculo
  spellSlots: number[];
  cantripsKnown: number | null;
  spellsKnown: number | null;
  asi: boolean;
  // class_specific do SRD achatado. Dados viram texto ("3d6"): sneak_attack, martial_arts.
  // Números: rage_count, ki_points, sorcery_points, channel_divinity_charges, action_surges,
  // indomitable_uses, unarmored_movement (pés)…
  specific: Record<string, number | string>;
}

export interface ContentClass extends ContentSource {
  id: string;
  name: string;
  hitDie: number;
  savingThrows: Ability5e[];
  armorProf: string[];
  // 'simple' | 'martial' | id de item
  weaponProf: string[];
  toolProf: string[];
  skillChoices: { choose: number; from: Skill5e[] };
  spellcastingAbility: Ability5e | null;
  subclassIds: string[];
  levels: ClassLevel[];
}

export interface ContentSubclass extends ContentSource {
  id: string;
  classId: string;
  name: string;
  description: string;
  levels: { level: number; featureIds: string[] }[];
}

export interface FeatureOption { id: string; name: string; description: string }

export interface ContentFeature extends ContentSource {
  id: string;
  name: string;
  description: string;
  level: number;
  classId: string | null;
  subclassId: string | null;
  options: { choose: number; items: FeatureOption[] } | null;
}

export interface ContentRace extends ContentSource {
  id: string;
  name: string;
  // pés
  speed: number;
  size: string;
  abilityBonuses: Partial<Record<Ability5e, number>>;
  traitIds: string[];
  languages: string[];
  description: string;
  subraceIds: string[];
  skillProfs: Skill5e[];
  // 'simple' | 'martial' | id de item
  weaponProf: string[];
}

export interface ContentSubrace extends ContentSource {
  id: string;
  raceId: string;
  name: string;
  description: string;
  abilityBonuses: Partial<Record<Ability5e, number>>;
  traitIds: string[];
}

export interface ContentTrait extends ContentSource { id: string; name: string; description: string }

export interface ContentBackground extends ContentSource {
  id: string;
  name: string;
  description: string;
  skillProfs: Skill5e[];
  toolProfs: string[];
  languages: number;
  featureName: string;
  featureDescription: string;
  // Ausente em registros antigos, que continuam disponíveis como referência.
  creation?: {
    ruleset: 'dnd5e-2014' | 'dnd5e-2024';
    equipment: import('../data/character-builder/startingEquipment.ts').StartingEquipment;
    skillChoices?: { choose: number; from: Skill5e[] };
    toolChoices?: { choose: number; from: string[] };
  };
}

export interface ContentFeat extends ContentSource { id: string; name: string; prerequisite: string; description: string }

export type ItemCategory = 'weapon' | 'armor' | 'gear' | 'tool' | 'mount' | 'magic';

export interface ContentItem extends ContentSource {
  id: string;
  name: string;
  category: ItemCategory;
  subcategory: string;
  weightKg: number;
  cost: { qty: number; unit: 'pc' | 'pp' | 'pe' | 'po' | 'pl' } | null;
  description: string;
  weapon?: {
    group: 'simple' | 'martial';
    range: 'melee' | 'ranged';
    damage: string;
    damageType: string;
    versatileDamage: string | null;
    // pés (como no SRD); a ficha mostra em metros
    rangeNormal: number | null;
    rangeLong: number | null;
    // ids: finesse, versatile, thrown, two-handed, light, heavy, reach, loading, ammunition, special, monk
    properties: string[];
  };
  armor?: {
    group: 'light' | 'medium' | 'heavy' | 'shield';
    baseAc: number;
    dexBonus: boolean;
    maxDex: number | null;
    strMin: number;
    stealthDisadvantage: boolean;
  };
  magic?: { rarity: string; attunement: boolean; type: string };
}

export interface ContentData {
  classes: ContentClass[];
  subclasses: ContentSubclass[];
  features: ContentFeature[];
  races: ContentRace[];
  subraces: ContentSubrace[];
  traits: ContentTrait[];
  backgrounds: ContentBackground[];
  feats: ContentFeat[];
  items: ContentItem[];
  spells: Spell[];
}

// byId: chave `${tipo}:${id}` (ex. 'items:shield'), porque o SRD repete ids entre tipos
// (a magia "shield" e o item "shield"). Use os helpers get*.
export interface Content extends ContentData { byId: Map<string, unknown> }

type Kind = keyof ContentData;

const KINDS: Kind[] = [
  'classes', 'subclasses', 'features', 'races', 'subraces', 'traits', 'backgrounds', 'feats', 'items', 'spells',
];

export function emptyContent(): ContentData {
  return {
    classes: [], subclasses: [], features: [], races: [], subraces: [],
    traits: [], backgrounds: [], feats: [], items: [], spells: [],
  };
}

function mergeList<T extends { id: string }>(kind: Kind, srd: T[], custom: T[], byId: Map<string, unknown>): T[] {
  const out: T[] = [];
  // O SRD vem primeiro e ganha: um id próprio repetido não substitui o oficial
  for (const entry of [...srd, ...custom]) {
    const key = `${kind}:${entry.id}`;
    if (byId.has(key)) continue;
    byId.set(key, entry);
    out.push(entry);
  }
  return out;
}

export function buildContent(srd: ContentData, custom: ContentData): Content {
  const byId = new Map<string, unknown>();
  const merged = emptyContent();
  for (const kind of KINDS) {
    (merged as unknown as Record<Kind, { id: string }[]>)[kind] = mergeList(
      kind,
      (srd[kind] ?? []) as { id: string }[],
      (custom[kind] ?? []) as { id: string }[],
      byId,
    );
  }
  linkChildren(merged, byId);
  return { ...merged, byId };
}

// Subclasse/sub-raça própria de uma classe/raça do SRD: o SRD não a conhece, então a lista de filhos
// da classe/raça ganha o id numa cópia (o objeto do SRD fica intacto) e as telas listam sem filtro extra.
function linkChildren(merged: ContentData, byId: Map<string, unknown>): void {
  const link = <P extends { id: string }>(
    parentKind: 'classes' | 'races', parents: P[], children: { id: string; parent: string }[], field: 'subclassIds' | 'subraceIds',
  ): P[] => parents.map(parent => {
    const ids = (parent as unknown as Record<string, string[]>)[field];
    const missing = children.filter(c => c.parent === parent.id && !ids.includes(c.id)).map(c => c.id);
    if (missing.length === 0) return parent;
    const copy = { ...parent, [field]: [...ids, ...missing] } as P;
    byId.set(`${parentKind}:${parent.id}`, copy);
    return copy;
  });
  merged.classes = link('classes', merged.classes,
    merged.subclasses.map(s => ({ id: s.id, parent: s.classId })), 'subclassIds');
  merged.races = link('races', merged.races,
    merged.subraces.map(s => ({ id: s.id, parent: s.raceId })), 'subraceIds');
}

function lookup<T>(content: Content, kind: Kind, id: string | null | undefined): T | undefined {
  if (!id) return undefined;
  return content.byId.get(`${kind}:${id}`) as T | undefined;
}

export const getClass = (c: Content, id: string | null | undefined) => lookup<ContentClass>(c, 'classes', id);
export const getSubclass = (c: Content, id: string | null | undefined) => lookup<ContentSubclass>(c, 'subclasses', id);
export const getFeature = (c: Content, id: string | null | undefined) => lookup<ContentFeature>(c, 'features', id);
export const getRace = (c: Content, id: string | null | undefined) => lookup<ContentRace>(c, 'races', id);
export const getSubrace = (c: Content, id: string | null | undefined) => lookup<ContentSubrace>(c, 'subraces', id);
export const getTrait = (c: Content, id: string | null | undefined) => lookup<ContentTrait>(c, 'traits', id);
export const getBackground = (c: Content, id: string | null | undefined) => lookup<ContentBackground>(c, 'backgrounds', id);
export const getFeat = (c: Content, id: string | null | undefined) => lookup<ContentFeat>(c, 'feats', id);
export const getItem = (c: Content, id: string | null | undefined) => lookup<ContentItem>(c, 'items', id);
export const getSpell = (c: Content, id: string | null | undefined) => lookup<Spell>(c, 'spells', id);
