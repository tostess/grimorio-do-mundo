import type { Content, ContentBackground } from './content.ts';
import { BACKGROUND_EQUIPMENT, type StartingEquipment } from '../data/character-builder/startingEquipment.ts';
import { SKILL_LIST } from '../types/character.ts';

type Rec = Record<string, unknown>;
const rec = (x: unknown): x is Rec => !!x && typeof x === 'object' && !Array.isArray(x);
const text = (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0 && x.length <= 120;
const count = (x: unknown, max = 100): x is number => Number.isInteger(x) && typeof x === 'number' && x >= 0 && x <= max;
const list = (x: unknown, check: (v: unknown) => boolean): x is unknown[] => Array.isArray(x) && x.length <= 40 && x.every(check);
const unique = (xs: unknown[]) => new Set(xs).size === xs.length;
const keys = (x: Rec, allowed: string[]) => Object.keys(x).every(k => allowed.includes(k));
const localId = (x: unknown) => text(x) && /^[a-zA-Z0-9_-]{1,30}$/.test(x);
const filters = new Set(['martial', 'martial-melee', 'simple', 'simple-melee', 'instrument', 'arcane-focus', 'holy-symbol', 'druidic-focus']);
const skills = new Set(SKILL_LIST.map(s => s.id as string));
const grant = (x: unknown) => rec(x) && keys(x, ['itemId', 'qty']) && text(x.itemId) && x.itemId.length <= 100 && count(x.qty) && x.qty > 0;
const pick = (x: unknown) => rec(x) && keys(x, ['id', 'label', 'filter']) && localId(x.id) && text(x.label) && typeof x.filter === 'string' && filters.has(x.filter);
const idsUnique = (xs: unknown[]) => unique(xs.map(x => (x as Rec).id));
const choice = (x: unknown): boolean => rec(x) && keys(x, ['id', 'label', 'options']) && localId(x.id) && text(x.label)
  && list(x.options, o => rec(o) && keys(o, ['id', 'label', 'items', 'picks']) && localId(o.id) && text(o.label) && list(o.items, grant)
    && list(o.picks, pick) && idsUnique(o.picks)
    && o.requires === undefined) && x.options.length > 0 && idsUnique(x.options);

export function validBackgroundCreation(x: unknown): boolean {
  if (!rec(x) || !['dnd5e-2014', 'dnd5e-2024'].includes(String(x.ruleset))) return false;
  if (Object.keys(x).some(k => !['ruleset', 'equipment', 'skillChoices', 'toolChoices'].includes(k))) return false;
  const e = x.equipment;
  if (!rec(e) || !keys(e, ['fixed', 'fixedPicks', 'choices', 'coinsGp']) || !list(e.fixed, grant) || !list(e.fixedPicks, pick) || !idsUnique(e.fixedPicks)
    || !list(e.choices, choice) || !idsUnique(e.choices) || !count(e.coinsGp, 10000)) return false;
  if (!idsUnique([...e.fixedPicks, ...e.choices])) return false;
  for (const [key, check] of [['skillChoices', (v: unknown) => typeof v === 'string' && skills.has(v)], ['toolChoices', text]] as const) {
    const c = x[key];
    if (c !== undefined && (!rec(c) || !keys(c, ['choose', 'from']) || !count(c.choose, 2) || !list(c.from, check) || !unique(c.from) || c.from.length < c.choose)) return false;
  }
  return true;
}

export function backgroundEquipment(b: ContentBackground | undefined): StartingEquipment | undefined {
  return b?.kind === 'srd' ? BACKGROUND_EQUIPMENT[b.id] : b?.creation?.equipment;
}

export function backgroundProblems(content: Content, b: ContentBackground): string[] {
  if (b.kind === 'srd' && BACKGROUND_EQUIPMENT[b.id]) return [];
  if (!b.creation) return ['Faltam edição e equipamento/ouro estruturados para criar pelo guia. Edite ou importe este antecedente na Biblioteca.'];
  if (!validBackgroundCreation(b.creation)) return ['Os dados estruturados de criação são inválidos ou contêm campos não suportados.'];
  if (b.creation.ruleset !== 'dnd5e-2014') return ['Este guia usa D&D 5e (2014); antecedentes de 2024 ficam só como referência.'];
  const issues: string[] = [];
  if (b.skillProfs.length + (b.creation.skillChoices?.choose ?? 0) !== 2 || new Set(b.skillProfs).size !== b.skillProfs.length) issues.push('Informe duas perícias distintas, fixas ou à escolha (2014).');
  if (!count(b.languages, 2) || b.toolProfs.length + b.languages + (b.creation.toolChoices?.choose ?? 0) !== 2) issues.push('Informe duas proficiências entre ferramentas e idiomas (2014).');
  if (!b.featureName.trim() || !b.featureDescription.trim()) issues.push('Faltam nome e descrição da característica do antecedente.');
  const toolKey = (id: string) => content.items.find(i => i.id === id || i.name.toLocaleLowerCase('pt-BR') === id.toLocaleLowerCase('pt-BR'))?.id ?? id.toLocaleLowerCase('pt-BR');
  if (new Set(b.toolProfs.map(toolKey)).size !== b.toolProfs.length) issues.push('Há ferramentas fixas repetidas.');
  const e = b.creation.equipment;
  const grants = [...e.fixed, ...e.choices.flatMap(c => c.options.flatMap(o => o.items))];
  for (const g of grants) {
    const item = content.items.find(i => i.id === g.itemId);
    if (!item || item.category === 'magic' || item.magic) issues.push(`Item inicial ausente ou não permitido: ${g.itemId}.`);
  }
  for (const id of b.creation.toolChoices?.from ?? []) if (!content.items.some(i => i.id === id && i.category === 'tool')) issues.push(`Ferramenta à escolha não cadastrada: ${id}.`);
  return [...new Set(issues)];
}
