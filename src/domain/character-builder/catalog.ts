import { backgroundProblems } from '../../rules/backgroundCreation.ts';
// Consultas do guia sobre o catálogo da ficha (SRD + biblioteca do mestre) e dados próprios do guia.
import type { Content, ContentClass, ContentItem } from '../../rules/content.ts';
import { getClass } from '../../rules/content.ts';
import type { Spell } from '../../types/character.ts';
import { CLASS_EQUIPMENT, type PickFilter } from '../../data/character-builder/startingEquipment.ts';
import { CLASS_GUIDE } from '../../data/character-builder/guide.ts';
import type { AbilityMethod, Coverage, TablePolicy } from './contract.ts';

export const SRD_SOURCE = 'srd-5.1';
export const BUILDER_DATA_VERSION = 'guia-2';
export const LIBRARY_SOURCE = 'biblioteca-do-mestre';

type WithKind = { kind?: string };
export const isSrd = (x: unknown): boolean => (x as WithKind | undefined)?.kind === 'srd';

export function createPolicy(abilityMethod: AbilityMethod = 'standard_array', creationAllowed = true): TablePolicy {
  return {
    schemaVersion: 1,
    ruleset: 'dnd5e-2014',
    policyVersion: `dnd5e-2014/nivel-1/${abilityMethod}/pacotes/${SRD_SOURCE}/biblioteca`,
    startingLevel: 1,
    abilityMethod,
    equipmentMethod: 'starting_packages',
    allowedSources: [SRD_SOURCE, LIBRARY_SOURCE],
    creationAllowed,
  };
}

// Política vinda de fora (ficha reservada, mensagem): só aceita o formato conhecido
export function parsePolicy(raw: unknown): TablePolicy | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Record<string, unknown>;
  if (p.schemaVersion !== 1 || p.ruleset !== 'dnd5e-2014' || p.startingLevel !== 1) return null;
  if (p.abilityMethod !== 'standard_array' && p.abilityMethod !== 'point_buy') return null;
  if (p.equipmentMethod !== 'starting_packages') return null;
  if (typeof p.policyVersion !== 'string' || p.policyVersion.length > 200) return null;
  if (!Array.isArray(p.allowedSources) || !p.allowedSources.every(s => typeof s === 'string')) return null;
  if (typeof p.creationAllowed !== 'boolean') return null;
  return {
    schemaVersion: 1, ruleset: 'dnd5e-2014', policyVersion: p.policyVersion, startingLevel: 1,
    abilityMethod: p.abilityMethod, equipmentMethod: 'starting_packages',
    allowedSources: [...(p.allowedSources as string[])].slice(0, 20), creationAllowed: p.creationAllowed,
  };
}

// Versão do catálogo: muda quando a biblioteca própria muda (o SRD do app é fixo por versão)
export function catalogVersion(content: Content): string {
  let h = 5381;
  const custom = [
    ...content.classes, ...content.subclasses, ...content.races, ...content.subraces,
    ...content.backgrounds, ...content.items, ...content.spells,
  ].filter(x => !isSrd(x)).sort((a, b) => a.id.localeCompare(b.id)).map(x => JSON.stringify(x));
  for (const id of custom) for (let i = 0; i < id.length; i++) h = ((h * 33) ^ id.charCodeAt(i)) >>> 0;
  return `${SRD_SOURCE}/${BUILDER_DATA_VERSION}/${custom.length}-${h.toString(36)}`;
}

// Cobertura: SRD com dados estruturados do guia = validado; conteúdo próprio = só referência
export function classCoverage(cls: ContentClass): Coverage {
  if (!isSrd(cls)) return 'reference_only';
  return CLASS_EQUIPMENT[cls.id] && CLASS_GUIDE[cls.id] ? 'validated' : 'reference_only';
}

export function backgroundCoverage(content: Content, id: string): Coverage {
  const bg = content.backgrounds.find(b => b.id === id);
  return bg && backgroundProblems(content, bg).length === 0 ? 'validated' : 'reference_only';
}

export function srdCoverage(entry: unknown): Coverage {
  return isSrd(entry) ? 'validated' : 'reference_only';
}

// Lista de magias da classe no catálogo (a magia guarda as classes pelo nome em português)
export function classSpells(content: Content, classId: string, level: number): Spell[] {
  const cls = getClass(content, classId);
  if (!cls) return [];
  return content.spells
    .filter(s => s.level === level && s.classes.includes(cls.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

const INSTRUMENT = 'Instrumento musical';
const FOCUS_SUB: Record<string, string> = {
  'arcane-focus': 'Foco arcano', 'holy-symbol': 'Símbolo sagrado', 'druidic-focus': 'Foco druídico',
};

export function itemsForPick(content: Content, filter: PickFilter): ContentItem[] {
  const list = content.items.filter(i => isSrd(i) && i.category !== 'magic');
  const out = list.filter(i => {
    const w = i.weapon;
    switch (filter) {
      case 'martial': return w?.group === 'martial';
      case 'martial-melee': return w?.group === 'martial' && w.range === 'melee';
      case 'simple': return w?.group === 'simple';
      case 'simple-melee': return w?.group === 'simple' && w.range === 'melee';
      case 'instrument': return i.subcategory === INSTRUMENT;
      default: return i.subcategory === FOCUS_SUB[filter];
    }
  });
  return out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
