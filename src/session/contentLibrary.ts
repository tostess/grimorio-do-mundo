import { validBackgroundCreation } from '../rules/backgroundCreation.ts';
// Biblioteca de conteúdo próprio do mestre: validação na borda (CONTENT_LIBRARY), linhas do banco e diff.
// Sem React nem banco — testável com node --test.
import { emptyContent, type ContentData } from '../rules/content.ts';
import { ABILITIES, SKILL_LIST, createBlankSpell, type Spell } from '../types/character.ts';

// Tipos que a biblioteca guarda. Classes nunca são próprias; traços e habilidades acompanham
// raças e subclasses (cada um é uma linha própria no banco).
export const CUSTOM_KINDS = [
  'subclasses', 'features', 'races', 'subraces', 'traits', 'backgrounds', 'feats', 'items', 'spells',
] as const;
export type CustomKind = typeof CUSTOM_KINDS[number];

const MAX_ENTRIES_PER_KIND = 500;
const MAX_ID_LEN = 120;
export const MAX_NAME_LEN = 200;
export const MAX_TEXT_LEN = 20000;
const MAX_LIST_LEN = 200;
const MAX_TOTAL_JSON = 3_000_000;

type Rec = Record<string, unknown>;

const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = MAX_TEXT_LEN): v is string => typeof v === 'string' && v.length <= max;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isStrList = (v: unknown, max = MAX_NAME_LEN): v is string[] =>
  Array.isArray(v) && v.length <= MAX_LIST_LEN && v.every(x => isStr(x, max));
const isNameStr = (v: unknown): v is string => isStr(v, MAX_NAME_LEN);
const orNull = (check: (v: unknown) => boolean) => (v: unknown) => v === null || check(v);

const SKILL_IDS = new Set<string>(SKILL_LIST.map(s => s.id));
const ABILITY_IDS = new Set<string>(ABILITIES);
const isSkillList = (v: unknown): boolean => isStrList(v) && v.every(s => SKILL_IDS.has(s));
const isAbilityBonuses = (v: unknown): boolean =>
  isRec(v) && Object.entries(v).every(([k, n]) => ABILITY_IDS.has(k) && isNum(n));

const ITEM_CATEGORIES = new Set(['weapon', 'armor', 'gear', 'tool', 'mount', 'magic']);
const COIN_UNITS = new Set(['pc', 'pp', 'pe', 'po', 'pl']);

type Check = (v: unknown) => boolean;

function shape(raw: Rec, checks: Record<string, Check>): boolean {
  return Object.entries(checks).every(([key, check]) => check(raw[key]));
}

const textIn = (v: unknown) => isStr(v);
const hasId = (raw: Rec) => isStr(raw.id, MAX_ID_LEN) && raw.id !== '' && isNameStr(raw.name) && raw.name !== '';

const VALIDATORS: Record<CustomKind, (raw: Rec) => boolean> = {
  subclasses: raw => hasId(raw) && shape(raw, { classId: isNameStr, description: textIn }) && Array.isArray(raw.levels)
    && raw.levels.length <= 20
    && raw.levels.every(l => isRec(l) && isNum(l.level) && isStrList(l.featureIds, MAX_ID_LEN)),
  features: raw => hasId(raw) && shape(raw, {
    description: textIn, level: isNum, classId: orNull(isNameStr), subclassId: orNull(isNameStr),
    options: orNull(o => isRec(o) && isNum(o.choose) && Array.isArray(o.items) && o.items.length <= MAX_LIST_LEN
      && o.items.every(i => isRec(i) && isStr(i.id, MAX_ID_LEN) && isNameStr(i.name) && textIn(i.description))),
  }),
  races: raw => hasId(raw) && shape(raw, {
    speed: isNum, size: isNameStr, abilityBonuses: isAbilityBonuses, traitIds: v => isStrList(v, MAX_ID_LEN),
    languages: isStrList, description: textIn, subraceIds: v => isStrList(v, MAX_ID_LEN),
    skillProfs: isSkillList, weaponProf: isStrList,
  }),
  subraces: raw => hasId(raw) && shape(raw, {
    raceId: isNameStr, description: textIn, abilityBonuses: isAbilityBonuses, traitIds: v => isStrList(v, MAX_ID_LEN),
  }),
  traits: raw => hasId(raw) && shape(raw, { description: textIn }),
  backgrounds: raw => hasId(raw) && shape(raw, {
    description: textIn, skillProfs: isSkillList, toolProfs: isStrList, languages: isNum,
    featureName: isNameStr, featureDescription: textIn,
    creation: v => v === undefined || validBackgroundCreation(v),
  }),
  feats: raw => hasId(raw) && shape(raw, { prerequisite: isNameStr, description: textIn }),
  items: raw => hasId(raw) && shape(raw, {
    category: v => typeof v === 'string' && ITEM_CATEGORIES.has(v),
    subcategory: isNameStr, weightKg: isNum, description: textIn,
    cost: orNull(c => isRec(c) && isNum(c.qty) && typeof c.unit === 'string' && COIN_UNITS.has(c.unit)),
    weapon: w => w === undefined || (isRec(w)
      && (w.group === 'simple' || w.group === 'martial') && (w.range === 'melee' || w.range === 'ranged')
      && isStr(w.damage, MAX_NAME_LEN) && isStr(w.damageType, MAX_NAME_LEN)
      && orNull(isNameStr)(w.versatileDamage) && orNull(isNum)(w.rangeNormal) && orNull(isNum)(w.rangeLong)
      && isStrList(w.properties)),
    armor: a => a === undefined || (isRec(a)
      && (a.group === 'light' || a.group === 'medium' || a.group === 'heavy' || a.group === 'shield')
      && isNum(a.baseAc) && isBool(a.dexBonus) && orNull(isNum)(a.maxDex) && isNum(a.strMin)
      && isBool(a.stealthDisadvantage)),
    magic: m => m === undefined || (isRec(m) && isNameStr(m.rarity) && isBool(m.attunement) && isNameStr(m.type)),
  }),
  spells: raw => hasId(raw) && isNum(raw.level) && Number.isInteger(raw.level) && raw.level >= 0 && raw.level <= 9
    && spellFieldsOk(raw),
};

// Os campos que a ficha de magia tem devem ter o mesmo tipo do modelo em branco; o resto é só texto/lista
function spellFieldsOk(raw: Rec): boolean {
  const blank = createBlankSpell() as unknown as Rec;
  const merged: Rec = { ...blank, ...raw };
  for (const key of Object.keys(blank)) {
    const want = blank[key];
    const got = merged[key];
    if (Array.isArray(want)) {
      if (!isStrList(got, MAX_NAME_LEN)) return false;
    } else if (typeof want === 'string') {
      if (!isStr(got, key === 'description' || key === 'higherLevels' ? MAX_TEXT_LEN : MAX_NAME_LEN)) return false;
    } else if (typeof want !== typeof got) {
      return false;
    }
  }
  return merged.srdIndex === undefined || isStr(merged.srdIndex, MAX_ID_LEN);
}

// Valida a biblioteca recebida (ou lida do banco). Qualquer defeito rejeita tudo: quem recebe mantém a anterior.
// Devolve uma cópia com `kind: 'custom'` em tudo e sem classes.
export function parseContentLibrary(raw: unknown): ContentData | null {
  if (!isRec(raw)) return null;
  try {
    if (JSON.stringify(raw).length > MAX_TOTAL_JSON) return null;
  } catch {
    return null;
  }
  const out = emptyContent();
  for (const kind of CUSTOM_KINDS) {
    const list = raw[kind];
    if (list === undefined) continue;
    if (!Array.isArray(list) || list.length > MAX_ENTRIES_PER_KIND) return null;
    const seen = new Set<string>();
    const entries: Rec[] = [];
    for (const item of list) {
      if (!isRec(item) || !VALIDATORS[kind](item)) return null;
      const id = item.id as string;
      if (seen.has(id)) return null;
      seen.add(id);
      const entry: Rec = { ...item, kind: 'custom' };
      if (kind === 'spells') {
        const spell: Rec = { ...(createBlankSpell() as unknown as Rec), ...entry };
        entries.push(spell);
      } else {
        entries.push(entry);
      }
    }
    (out as unknown as Record<string, unknown>)[kind] = entries as unknown as Spell[];
  }
  return out;
}

export function isEmptyLibrary(data: ContentData): boolean {
  return CUSTOM_KINDS.every(k => data[k].length === 0);
}

export interface LibraryRow { kind: CustomKind; id: string; entry: { id: string } }

export function libraryToRows(data: ContentData): LibraryRow[] {
  const rows: LibraryRow[] = [];
  for (const kind of CUSTOM_KINDS) {
    for (const entry of data[kind] as { id: string }[]) rows.push({ kind, id: entry.id, entry });
  }
  return rows;
}

// Linhas do banco → biblioteca. Cada linha é validada sozinha: uma ilegível, inválida ou de tipo
// desconhecido é ignorada sem derrubar as outras.
export function rowsToLibrary(rows: { kind: string; data_json: string }[]): ContentData {
  const out = emptyContent();
  const known = new Set<string>(CUSTOM_KINDS);
  for (const row of rows) {
    if (!known.has(row.kind)) continue;
    let entry: unknown;
    try {
      entry = JSON.parse(row.data_json);
    } catch {
      console.warn('[conteúdo próprio] linha ilegível ignorada');
      continue;
    }
    const one = parseContentLibrary({ [row.kind]: [entry] });
    if (!one) {
      console.warn('[conteúdo próprio] linha inválida ignorada');
      continue;
    }
    (out[row.kind as CustomKind] as unknown[]).push(...(one[row.kind as CustomKind] as unknown[]));
  }
  return out;
}

export interface LibraryDiff {
  upserts: LibraryRow[];
  deletes: { kind: CustomKind; id: string }[];
}

export function diffLibrary(prev: ContentData, next: ContentData): LibraryDiff {
  const before = new Map(libraryToRows(prev).map(r => [`${r.kind}:${r.id}`, JSON.stringify(r.entry)]));
  const upserts: LibraryRow[] = [];
  const kept = new Set<string>();
  for (const row of libraryToRows(next)) {
    const key = `${row.kind}:${row.id}`;
    kept.add(key);
    if (before.get(key) !== JSON.stringify(row.entry)) upserts.push(row);
  }
  const deletes: LibraryDiff['deletes'] = [];
  for (const row of libraryToRows(prev)) {
    if (!kept.has(`${row.kind}:${row.id}`)) deletes.push({ kind: row.kind, id: row.id });
  }
  return { upserts, deletes };
}

export class InvalidLibraryError extends Error {
  constructor() {
    super('Biblioteca inválida ou grande demais');
    this.name = 'InvalidLibraryError';
  }
}

// Resultado de uma edição: passa pela mesma validação do CONTENT_LIBRARY, senão o mestre gravaria
// algo que os jogadores iriam recusar (e que o banco depois descartaria linha a linha).
export function validateLibraryChange(prev: ContentData, change: (lib: ContentData) => ContentData): ContentData {
  const next = parseContentLibrary(change(prev));
  if (!next) throw new InvalidLibraryError();
  return next;
}
