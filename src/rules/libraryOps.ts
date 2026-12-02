// Edições da biblioteca de conteúdo próprio, puras: cada função devolve uma biblioteca nova.
// Subclasses levam suas habilidades (features) e raças/sub-raças seus traços: salvar ou excluir
// acompanha os filhos, para a biblioteca não juntar entradas órfãs.
import type {
  ContentData, ContentFeature, ContentRace, ContentSubclass, ContentSubrace, ContentTrait,
} from './content.ts';
import type { Ability5e } from '../types/character.ts';

export function newCustomId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return `custom:${c.randomUUID()}`;
  // randomUUID só existe em contexto seguro (https/localhost)
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return `custom:${Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')}`;
}

export interface AbilityDraft { id: string; level: number; name: string; description: string }
export interface TraitDraft { id: string; name: string; description: string }

export interface SubclassDraft { id: string; classId: string; name: string; description: string; abilities: AbilityDraft[] }

export interface RaceDraft {
  id: string; name: string; description: string; size: string; speed: number;
  abilityBonuses: Partial<Record<Ability5e, number>>; languages: string[];
  skillProfs: ContentRace['skillProfs']; weaponProf: string[]; traits: TraitDraft[];
}

export interface SubraceDraft {
  id: string; raceId: string; name: string; description: string;
  abilityBonuses: Partial<Record<Ability5e, number>>; traits: TraitDraft[];
}

const without = <T extends { id: string }>(list: T[], id: string): T[] => list.filter(x => x.id !== id);
const replaceOrAdd = <T extends { id: string }>(list: T[], entry: T): T[] =>
  list.some(x => x.id === entry.id) ? list.map(x => x.id === entry.id ? entry : x) : [...list, entry];

// Habilidades de uma subclasse própria
function subclassFeatures(lib: ContentData, subclassId: string): ContentFeature[] {
  return lib.features.filter(f => f.subclassId === subclassId);
}

export function saveSubclass(lib: ContentData, draft: SubclassDraft): ContentData {
  const abilities = draft.abilities.filter(a => a.name.trim() !== '');
  const features: ContentFeature[] = abilities.map(a => ({
    kind: 'custom', id: a.id, name: a.name.trim(), description: a.description,
    level: a.level, classId: draft.classId, subclassId: draft.id, options: null,
  }));
  const levels = new Map<number, string[]>();
  for (const f of features) levels.set(f.level, [...(levels.get(f.level) ?? []), f.id]);
  const subclass: ContentSubclass = {
    kind: 'custom', id: draft.id, classId: draft.classId, name: draft.name.trim(), description: draft.description,
    levels: [...levels.entries()].sort((a, b) => a[0] - b[0]).map(([level, featureIds]) => ({ level, featureIds })),
  };
  const kept = lib.features.filter(f => f.subclassId !== draft.id);
  return { ...lib, subclasses: replaceOrAdd(lib.subclasses, subclass), features: [...kept, ...features] };
}

export function subclassToDraft(lib: ContentData, sub: ContentSubclass): SubclassDraft {
  return {
    id: sub.id, classId: sub.classId, name: sub.name, description: sub.description,
    abilities: subclassFeatures(lib, sub.id)
      .map(f => ({ id: f.id, level: f.level, name: f.name, description: f.description }))
      .sort((a, b) => a.level - b.level),
  };
}

function traitEntries(traits: TraitDraft[]): ContentTrait[] {
  return traits.filter(t => t.name.trim() !== '').map(t => ({
    kind: 'custom', id: t.id, name: t.name.trim(), description: t.description,
  }));
}

// Traços que só esta raça/sub-raça usa: somem junto com ela
function ownedTraitIds(lib: ContentData, owner: { id: string; traitIds: string[] }): string[] {
  const others = new Set<string>();
  for (const r of lib.races) if (r.id !== owner.id) r.traitIds.forEach(t => others.add(t));
  for (const s of lib.subraces) if (s.id !== owner.id) s.traitIds.forEach(t => others.add(t));
  return owner.traitIds.filter(t => !others.has(t));
}

function replaceTraits(lib: ContentData, oldOwner: { id: string; traitIds: string[] } | undefined, next: ContentTrait[]): ContentTrait[] {
  const drop = new Set(oldOwner ? ownedTraitIds(lib, oldOwner) : []);
  const nextIds = new Set(next.map(t => t.id));
  return [...lib.traits.filter(t => !drop.has(t.id) && !nextIds.has(t.id)), ...next];
}

export function saveRace(lib: ContentData, draft: RaceDraft): ContentData {
  const traits = traitEntries(draft.traits);
  const old = lib.races.find(r => r.id === draft.id);
  const race: ContentRace = {
    kind: 'custom', id: draft.id, name: draft.name.trim(), description: draft.description,
    size: draft.size, speed: draft.speed, abilityBonuses: draft.abilityBonuses,
    traitIds: traits.map(t => t.id), languages: draft.languages,
    subraceIds: old?.subraceIds ?? [], skillProfs: draft.skillProfs, weaponProf: draft.weaponProf,
  };
  return { ...lib, races: replaceOrAdd(lib.races, race), traits: replaceTraits(lib, old, traits) };
}

export function raceToDraft(lib: ContentData, race: ContentRace): RaceDraft {
  return {
    id: race.id, name: race.name, description: race.description, size: race.size, speed: race.speed,
    abilityBonuses: { ...race.abilityBonuses }, languages: [...race.languages],
    skillProfs: [...race.skillProfs], weaponProf: [...race.weaponProf],
    traits: race.traitIds.flatMap(id => lib.traits.filter(t => t.id === id))
      .map(t => ({ id: t.id, name: t.name, description: t.description })),
  };
}

export function saveSubrace(lib: ContentData, draft: SubraceDraft): ContentData {
  const traits = traitEntries(draft.traits);
  const old = lib.subraces.find(s => s.id === draft.id);
  const sub: ContentSubrace = {
    kind: 'custom', id: draft.id, raceId: draft.raceId, name: draft.name.trim(), description: draft.description,
    abilityBonuses: draft.abilityBonuses, traitIds: traits.map(t => t.id),
  };
  return { ...lib, subraces: replaceOrAdd(lib.subraces, sub), traits: replaceTraits(lib, old, traits) };
}

export function subraceToDraft(lib: ContentData, sub: ContentSubrace): SubraceDraft {
  return {
    id: sub.id, raceId: sub.raceId, name: sub.name, description: sub.description,
    abilityBonuses: { ...sub.abilityBonuses },
    traits: sub.traitIds.flatMap(id => lib.traits.filter(t => t.id === id))
      .map(t => ({ id: t.id, name: t.name, description: t.description })),
  };
}

type SimpleKind = 'backgrounds' | 'feats' | 'items' | 'spells';

export function saveSimple<K extends SimpleKind>(lib: ContentData, kind: K, entry: ContentData[K][number]): ContentData {
  return { ...lib, [kind]: replaceOrAdd(lib[kind] as { id: string }[], entry as { id: string }) } as ContentData;
}

export type RemovableKind = 'subclasses' | 'races' | 'subraces' | 'backgrounds' | 'feats' | 'items' | 'spells';

export function removeEntry(lib: ContentData, kind: RemovableKind, id: string): ContentData {
  if (kind === 'subclasses') {
    return { ...lib, subclasses: without(lib.subclasses, id), features: lib.features.filter(f => f.subclassId !== id) };
  }
  if (kind === 'races') {
    const race = lib.races.find(r => r.id === id);
    const subraces = lib.subraces.filter(s => s.raceId === id);
    // Uma raça própria leva as sub-raças dela (e os traços de ambas)
    let next: ContentData = { ...lib };
    for (const s of subraces) next = removeEntry(next, 'subraces', s.id);
    const drop = new Set(race ? ownedTraitIds(lib, race) : []);
    return { ...next, races: without(next.races, id), traits: next.traits.filter(t => !drop.has(t.id)) };
  }
  if (kind === 'subraces') {
    const sub = lib.subraces.find(s => s.id === id);
    const drop = new Set(sub ? ownedTraitIds(lib, sub) : []);
    return { ...lib, subraces: without(lib.subraces, id), traits: lib.traits.filter(t => !drop.has(t.id)) };
  }
  return { ...lib, [kind]: without(lib[kind] as { id: string }[], id) } as ContentData;
}
