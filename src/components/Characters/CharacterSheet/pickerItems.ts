// Conteúdo do livro → itens dos seletores da ficha (nome, linha curta e descrição completa)
import { ABILITIES, ABILITY_LABELS, SKILL_LIST, type Ability5e, type Skill5e } from '../../../types/character';
import {
  getFeature, getItem, getSubrace, getTrait,
  type Content, type ContentBackground, type ContentClass, type ContentFeat, type ContentRace,
  type ContentItem, type ContentSubclass, type ContentSubrace, type FeatureOption,
} from '../../../rules/content';
import { formatKg, itemCategoryLabel, itemSummary } from '../../../rules/inventory';
import { subclassLevel } from '../../../rules/progression';
import type { PickerItem } from './Picker';

const SKILL_LABEL = new Map(SKILL_LIST.map(s => [s.id, s.label]));
const ARMOR_LABEL: Record<string, string> = { light: 'leves', medium: 'médias', heavy: 'pesadas', shield: 'escudos' };
const WEAPON_GROUP: Record<string, string> = { simple: 'simples', martial: 'marciais' };

export function skillLabel(s: Skill5e): string {
  return SKILL_LABEL.get(s) ?? s;
}

export function formatBonuses(b: Partial<Record<Ability5e, number>>): string {
  return ABILITIES.filter(ab => b[ab]).map(ab => `${ABILITY_LABELS[ab]} +${b[ab]}`).join(', ');
}

function meters(feet: number): string {
  return `${String(Math.round(feet * 0.3 * 10) / 10).replace('.', ',')} m`;
}

function lines(...parts: (string | false | undefined | null)[]): string {
  return parts.filter(Boolean).join('\n\n');
}

function featureNames(content: Content, ids: string[]): string {
  return ids.map(id => getFeature(content, id)?.name).filter(Boolean).join(', ');
}

export function classItem(content: Content, c: ContentClass): PickerItem {
  const weapons = c.weaponProf.map(w => WEAPON_GROUP[w] ? `armas ${WEAPON_GROUP[w]}` : getItem(content, w)?.name ?? w);
  const subLvl = subclassLevel(content, c.id);
  const levelLines = c.levels
    .filter(l => l.featureIds.length > 0 && l.level <= 3)
    .map(l => `Nível ${l.level}: ${featureNames(content, l.featureIds)}`);
  return {
    id: c.id, name: c.name, custom: c.kind === 'custom',
    meta: `Dado de vida d${c.hitDie}${c.spellcastingAbility ? ` · Conjura com ${ABILITY_LABELS[c.spellcastingAbility]}` : ''}`,
    description: lines(
      `Salvaguardas: ${c.savingThrows.map(a => ABILITY_LABELS[a]).join(', ')}`,
      `Perícias: escolha ${c.skillChoices.choose} entre ${c.skillChoices.from.map(skillLabel).join(', ')}`,
      c.armorProf.length > 0 && `Armaduras: ${c.armorProf.map(a => ARMOR_LABEL[a] ?? a).join(', ')}`,
      weapons.length > 0 && `Armas: ${weapons.join(', ')}`,
      levelLines.join('\n'),
      subLvl !== null && `Subclasse no nível ${subLvl}.`,
    ),
  };
}

export function subclassItem(content: Content, s: ContentSubclass): PickerItem {
  return {
    id: s.id, name: s.name, custom: s.kind === 'custom',
    description: lines(
      s.description,
      s.levels.filter(l => l.featureIds.length > 0)
        .map(l => `Nível ${l.level}: ${featureNames(content, l.featureIds)}`).join('\n'),
    ),
  };
}

export function raceItem(content: Content, r: ContentRace): PickerItem {
  const subraces = r.subraceIds.map(id => getSubrace(content, id)?.name).filter(Boolean);
  const bonuses = formatBonuses(r.abilityBonuses);
  return {
    id: r.id, name: r.name, custom: r.kind === 'custom',
    meta: [bonuses, `Deslocamento ${meters(r.speed)}`].filter(Boolean).join(' · '),
    description: lines(
      r.description,
      r.traitIds.length > 0 && `Traços: ${r.traitIds.map(id => getTrait(content, id)?.name ?? id).join(', ')}`,
      r.skillProfs.length > 0 && `Perícias: ${r.skillProfs.map(skillLabel).join(', ')}`,
      r.languages.length > 0 && `Idiomas: ${r.languages.join(', ')}`,
      subraces.length > 0 && `Sub-raças: ${subraces.join(', ')}`,
      r.id === 'half-elf' && 'Escolha dois atributos (fora Carisma) para ganhar +1.',
    ),
  };
}

export function subraceItem(content: Content, s: ContentSubrace): PickerItem {
  return {
    id: s.id, name: s.name, custom: s.kind === 'custom',
    meta: formatBonuses(s.abilityBonuses),
    description: lines(
      s.description,
      s.traitIds.length > 0 && `Traços: ${s.traitIds.map(id => getTrait(content, id)?.name ?? id).join(', ')}`,
    ),
  };
}

export function backgroundItem(b: ContentBackground): PickerItem {
  return {
    id: b.id, name: b.name, custom: b.kind === 'custom',
    meta: b.skillProfs.length > 0 ? `Perícias: ${b.skillProfs.map(skillLabel).join(', ')}` : undefined,
    description: lines(
      b.description,
      b.toolProfs.length > 0 && `Ferramentas: ${b.toolProfs.join(', ')}`,
      b.languages > 0 && `Idiomas: ${b.languages} à escolha`,
      b.featureName && `${b.featureName}: ${b.featureDescription}`,
    ),
  };
}

export function featItem(f: ContentFeat): PickerItem {
  return {
    id: f.id, name: f.name, custom: f.kind === 'custom',
    meta: f.prerequisite ? `Pré-requisito: ${f.prerequisite}` : undefined,
    description: f.description,
  };
}

export function optionItem(o: FeatureOption): PickerItem {
  // Opções de Especialização são ids de perícia
  const skill = SKILL_LABEL.get(o.id as Skill5e);
  return { id: o.id, name: o.name || skill || o.id, description: o.description };
}

const COIN_NAMES: Record<string, string> = { pc: 'pc', pp: 'pp', pe: 'pe', po: 'po', pl: 'pl' };

// Item do catálogo: categoria, resumo (dano/CA), peso e preço; descrição completa ao tocar
export function itemPickerItem(item: ContentItem): PickerItem {
  const w = item.weapon;
  const a = item.armor;
  const range = w && w.rangeNormal ? `Alcance ${meters(w.rangeNormal)}${w.rangeLong ? ` / ${meters(w.rangeLong)}` : ''}` : '';
  return {
    id: item.id,
    name: item.name,
    group: item.category,
    custom: item.kind === 'custom',
    meta: [
      item.subcategory || itemCategoryLabel(item.category),
      itemSummary(item),
      item.weightKg > 0 ? formatKg(item.weightKg) : '',
      item.cost ? `${item.cost.qty} ${COIN_NAMES[item.cost.unit] ?? item.cost.unit}` : '',
    ].filter(Boolean).join(' · '),
    description: lines(
      item.magic?.type,
      range,
      a && a.strMin > 0 && `Exige Força ${a.strMin}.`,
      a?.stealthDisadvantage && 'Desvantagem em Furtividade.',
      item.description,
    ),
  };
}
