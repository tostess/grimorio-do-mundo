import {
  ABILITIES, SKILL_LIST, type Character,
} from '../types/character.ts';
import { normalizeCharacter, normalizePlayerSheet } from './normalizeCharacter.ts';
import { toPlayerSheet, type PlayerSheet } from './playerSheet.ts';

type Rec = Record<string, unknown>;

export const SHORT_TEXT_MAX = 200;
export const LONG_TEXT_MAX = 10_000;

// Mensagem fora do formato: a ficha inteira é recusada (texto longo demais só é cortado)
class Invalid extends Error {}

function isRecord(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function rec(v: unknown): Rec {
  if (!isRecord(v)) throw new Invalid();
  return v;
}

function text(v: unknown, max: number): string {
  if (typeof v !== 'string') throw new Invalid();
  return v.slice(0, max);
}

function num(v: unknown, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new Invalid();
  return v;
}

function bool(v: unknown): boolean {
  if (typeof v !== 'boolean') throw new Invalid();
  return v;
}

function oneOf<T extends string>(v: unknown, options: readonly T[]): T {
  if (typeof v !== 'string' || !options.includes(v as T)) throw new Invalid();
  return v as T;
}

function list(v: unknown, max: number, item: (r: Rec) => Rec): Rec[] {
  if (!Array.isArray(v) || v.length > max) throw new Invalid();
  return v.map(x => item(rec(x)));
}

// Copia só os campos presentes, validando cada um; o que faltar o normalizeCharacter completa
type FieldRule = (v: unknown) => unknown;

function pick(src: Rec, rules: Record<string, FieldRule>): Rec {
  const out: Rec = {};
  for (const [key, rule] of Object.entries(rules)) {
    if (src[key] !== undefined) out[key] = rule(src[key]);
  }
  return out;
}

const short = (v: unknown) => text(v, SHORT_TEXT_MAX);
const long = (v: unknown) => text(v, LONG_TEXT_MAX);

function textList(v: unknown): string[] {
  if (!Array.isArray(v) || v.length > 10) throw new Invalid();
  return v.map(short);
}
const ABILITY_OR_NONE = [...ABILITIES, ''] as const;

const ATTACK_RULES: Record<string, FieldRule> = {
  id: short, name: short, bonus: short, damage: short, damageType: short, range: short, notes: long,
};

const SPELL_RULES: Record<string, FieldRule> = {
  id: short, name: short, level: v => num(v, 0, 9), school: short, castingTime: short,
  range: short, target: short, components: short, material: long, duration: short,
  concentration: bool, ritual: bool, prepared: bool,
  attack: v => oneOf(v, ['none', 'melee', 'ranged'] as const),
  damage: short, damageType: short, higherLevelDice: short, cantripScaling: bool,
  save: v => oneOf(v, ABILITY_OR_NONE), saveEffect: short, healing: short, addModifier: bool,
  description: long, higherLevels: long, classes: textList, srdIndex: short,
};

const RESOURCE_RULES: Record<string, FieldRule> = {
  id: short, name: short, current: v => num(v, 0, 999), max: v => num(v, 0, 999),
  rechargeOn: v => oneOf(v, ['short', 'long', 'dawn', 'other'] as const), description: long,
};

// source fora da lista o normalizeCharacter troca por 'Outro'
const FEATURE_RULES: Record<string, FieldRule> = {
  id: short, name: short, source: short, description: long,
};

function abilities(v: unknown): Rec {
  const src = rec(v);
  return pick(src, Object.fromEntries(ABILITIES.map(a => [a, (x: unknown) => num(x, 1, 30)])));
}

function savingThrows(v: unknown): Rec {
  return pick(rec(v), Object.fromEntries(ABILITIES.map(a => [a, bool])));
}

function skills(v: unknown): Rec {
  const src = rec(v);
  const entry = (x: unknown) => pick(rec(x), { proficient: bool, expertise: bool });
  return pick(src, Object.fromEntries(SKILL_LIST.map(s => [s.id, entry])));
}

const SLOT_LEVELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function spellSlots(v: unknown): Rec {
  const src = rec(v);
  const slot = (x: unknown) => pick(rec(x), { max: n => num(n, 0, 20), used: n => num(n, 0, 20) });
  return pick(src, Object.fromEntries(SLOT_LEVELS.map(l => [l, slot])));
}

// Tudo que o jogador pode editar com a ficha liberada. Fora daqui (id, worldId, pin, notes,
// avatarId, createdAt, playerName, PV, condições, exaustão, salvaguardas contra a morte) vem
// sempre da ficha guardada.
const SHEET_RULES: Record<string, FieldRule> = {
  name: short, race: short, class: short, subclass: short, background: short, alignment: short,
  level: v => num(v, 1, 20),
  experience: v => num(v, 0, 10_000_000),
  hpMax: v => num(v, 1, 9999),
  armorClass: v => num(v, 0, 50),
  initiative: v => num(v, -20, 30),
  speed: v => num(v, 0, 500),
  proficiencyBonus: v => num(v, 0, 10),
  inspiration: bool,
  abilities, savingThrows, skills,
  attacks: v => list(v, 100, r => pick(r, ATTACK_RULES)),
  spellcastingAbility: v => oneOf(v, ABILITY_OR_NONE),
  spellSaveDC: v => num(v, 0, 50),
  spellAttackBonus: v => num(v, -20, 30),
  spellSlots,
  spells: v => list(v, 300, r => pick(r, SPELL_RULES)),
  classResources: v => list(v, 100, r => pick(r, RESOURCE_RULES)),
  features: v => list(v, 100, r => pick(r, FEATURE_RULES)),
  personality: long, ideals: long, bonds: long, flaws: long, appearance: long, backstory: long,
};

// Objetos (atributos, perícias, espaços) são mesclados campo a campo; listas são trocadas inteiras
function mergeNested(stored: Rec, patch: Rec): Rec {
  const out: Rec = { ...stored };
  for (const [k, v] of Object.entries(patch)) {
    const cur = stored[k];
    out[k] = isRecord(v) && isRecord(cur) ? mergeNested(cur, v) : v;
  }
  return out;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

// Ficha travada: só o que é jogo — gastar espaço, gastar recurso, preparar magia
function applyLocked(stored: Character, valid: Rec): Character {
  const out: Character = structuredClone(stored);
  if (isRecord(valid.spellSlots)) {
    for (const level of SLOT_LEVELS) {
      const inc = valid.spellSlots[level];
      const key = Number(level) as keyof Character['spellSlots'];
      if (isRecord(inc) && typeof inc.used === 'number') {
        out.spellSlots[key].used = clamp(inc.used, 0, out.spellSlots[key].max);
      }
    }
  }
  const byId = (items: unknown): Map<string, Rec> => new Map(
    (Array.isArray(items) ? items : []).filter(isRecord)
      .filter(r => typeof r.id === 'string').map(r => [r.id as string, r]),
  );
  const resources = byId(valid.classResources);
  for (const r of out.classResources) {
    const inc = resources.get(r.id);
    if (inc && typeof inc.current === 'number') r.current = clamp(inc.current, 0, r.max);
  }
  const spells = byId(valid.spells);
  for (const sp of out.spells) {
    const inc = spells.get(sp.id);
    if (inc && typeof inc.prepared === 'boolean') sp.prepared = inc.prepared;
  }
  return out;
}

function applyUnlocked(stored: Character, valid: Rec): Character {
  const merged = mergeNested(stored as unknown as Rec, valid) as unknown as Character;
  // Espaço gasto nunca passa do total (o jogador pode baixar o total abaixo do gasto)
  for (const level of SLOT_LEVELS) {
    const slot = merged.spellSlots[Number(level) as keyof Character['spellSlots']];
    if (slot) slot.used = Math.min(slot.used, slot.max);
  }
  merged.classResources = (merged.classResources ?? []).map(r => {
    const res = r as unknown as Rec;
    if (typeof res.current === 'number' && typeof res.max === 'number') res.current = Math.min(res.current, res.max);
    return r;
  });
  return merged;
}

// Host: aplica a ficha mandada pelo jogador sobre a guardada. null = mensagem recusada.
export function applyPlayerSheetUpdate(
  stored: Character,
  incoming: unknown,
  unlocked: boolean,
  now: Date = new Date(),
): Character | null {
  let valid: Rec;
  try {
    valid = pick(rec(incoming), SHEET_RULES);
  } catch (err) {
    if (err instanceof Invalid) return null;
    throw err;
  }
  const base = unlocked ? applyUnlocked(stored, valid) : applyLocked(stored, valid);
  const out = normalizeCharacter(base);
  // Protegidos: sempre da ficha guardada, mesmo que o merge tenha tocado neles
  out.id = stored.id;
  out.worldId = stored.worldId;
  out.pin = stored.pin;
  out.notes = stored.notes;
  out.avatarId = stored.avatarId;
  out.createdAt = stored.createdAt;
  out.playerName = stored.playerName;
  out.hpCurrent = stored.hpCurrent;
  out.hpTemp = stored.hpTemp;
  out.conditions = stored.conditions;
  out.exhaustionLevel = stored.exhaustionLevel;
  out.deathSaves = stored.deathSaves;
  if (stored.pin === undefined) delete out.pin;
  if (stored.avatarId === undefined) delete out.avatarId;
  out.updatedAt = now.toISOString();
  return out;
}

function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (isRecord(v)) {
    const out: Rec = {};
    for (const k of Object.keys(v).sort()) if (v[k] !== undefined) out[k] = stable(v[k]);
    return out;
  }
  return v;
}

function comparable(sheet: PlayerSheet): string {
  const { avatarDataUrl: _avatar, ...rest } = sheet;
  return JSON.stringify(stable(rest));
}

// Host: a ficha gravada é diferente da que o jogador mandou (a política cortou, limitou ou
// ignorou algo, ou o mestre mudou PV/condições)? Então o celular precisa receber a gravada.
export function playerSheetDiffers(saved: Character, incoming: unknown): boolean {
  let sent: PlayerSheet;
  try {
    sent = normalizePlayerSheet(incoming as PlayerSheet);
  } catch {
    return true;
  }
  return comparable(toPlayerSheet(saved)) !== comparable(sent);
}
