import {
  ABILITIES, SKILL_LIST, type Character,
} from '../types/character.ts';
import { normalizeCharacter, normalizePlayerSheet } from './normalizeCharacter.ts';
import { toPlayerSheet, type PlayerSheet } from './playerSheet.ts';
import { sameJson } from './sameJson.ts';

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

function finite(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Invalid();
  return v;
}

// Todo campo numérico da ficha é inteiro
function int(v: unknown): number {
  const n = finite(v);
  if (!Number.isInteger(n)) throw new Invalid();
  return n;
}

function num(v: unknown, min: number, max: number): number {
  const n = int(v);
  if (n < min || n > max) throw new Invalid();
  return n;
}

function bool(v: unknown): boolean {
  if (typeof v !== 'boolean') throw new Invalid();
  return v;
}

function oneOf<T extends string>(v: unknown, options: readonly T[]): T {
  if (typeof v !== 'string' || !options.includes(v as T)) throw new Invalid();
  return v as T;
}

function byId(items: unknown): Map<string, Rec> {
  const out = new Map<string, Rec>();
  if (!Array.isArray(items)) return out;
  for (const r of items) if (isRecord(r) && typeof r.id === 'string') out.set(r.id, r);
  return out;
}

// Teto de itens, salvo se a lista não cresceu em relação à guardada (o mestre pode ter passado do teto)
function checkLength(v: unknown[], max: number, prev: unknown): void {
  if (v.length > max && !(Array.isArray(prev) && v.length <= prev.length)) throw new Invalid();
}

// Regra de um campo: recebe o valor novo e o guardado (para comparar e para descer em objetos)
type FieldRule = (v: unknown, prev: unknown) => unknown;

// Copia só os campos presentes, validando cada um; o que faltar o normalizeCharacter completa.
// Valor igual ao guardado passa sem checar faixa: um número fora da faixa gravado pelo mestre
// não pode recusar toda edição do jogador.
function pick(src: Rec, rules: Record<string, FieldRule>, prev: unknown): Rec {
  const old = isRecord(prev) ? prev : {};
  const out: Rec = {};
  for (const [key, rule] of Object.entries(rules)) {
    const v = src[key];
    if (v === undefined) continue;
    out[key] = old[key] !== undefined && v === old[key] ? v : rule(v, old[key]);
  }
  return out;
}

// Itens casados por id com os guardados
function list(max: number, rules: Record<string, FieldRule>): FieldRule {
  return (v, prev) => {
    if (!Array.isArray(v)) throw new Invalid();
    checkLength(v, max, prev);
    const old = byId(prev);
    return v.map(x => {
      const r = rec(x);
      return pick(r, rules, typeof r.id === 'string' ? old.get(r.id) : undefined);
    });
  };
}

function record(rules: Record<string, FieldRule>): FieldRule {
  return (v, prev) => pick(rec(v), rules, prev);
}

const short: FieldRule = v => text(v, SHORT_TEXT_MAX);
const long: FieldRule = v => text(v, LONG_TEXT_MAX);
const range = (min: number, max: number): FieldRule => v => num(v, min, max);
const boolRule: FieldRule = v => bool(v);
const ABILITY_OR_NONE = [...ABILITIES, ''] as const;

const textList: FieldRule = (v, prev) => {
  if (!Array.isArray(v)) throw new Invalid();
  checkLength(v, 10, prev);
  return v.map(x => text(x, SHORT_TEXT_MAX));
};

// Faixas numéricas aceitas do jogador; o editor da ficha usa as mesmas para nunca mandar valor recusado
export const SHEET_RANGES = {
  level: [1, 20],
  experience: [0, 10_000_000],
  hpMax: [1, 9999],
  armorClass: [0, 50],
  initiative: [-20, 30],
  speed: [0, 500],
  proficiencyBonus: [0, 10],
  ability: [1, 30],
  spellSaveDC: [0, 50],
  spellAttackBonus: [-20, 30],
  slot: [0, 20],
  resource: [0, 999],
} as const satisfies Record<string, readonly [number, number]>;

// Ids de conteúdo e do inventário; chaves compostas (ajustes, marcadores 'item:<id>', 'class:<id>') são maiores
export const ID_MAX = 120;
const KEY_MAX = 200;
export const INVENTORY_MAX = 300;
export const QTY_MAX = 1_000_000;
export const COINS_MAX = 10_000_000;
const BUILD_MAP_MAX = 50;
const OVERRIDES_MAX = 200;
const AUTO_ACK_TEXT_MAX = 50;
const SKILL_IDS = SKILL_LIST.map(s => s.id);

// Texto que não pode ser cortado (um id cortado apontaria para outra coisa): passou do teto, recusa
function strictText(v: unknown, max: number): string {
  if (typeof v !== 'string' || v.length > max) throw new Invalid();
  return v;
}

const contentId: FieldRule = v => strictText(v, ID_MAX);
const contentIdOrNull: FieldRule = v => (v === null ? null : strictText(v, ID_MAX));
// Marcadores dos itens automáticos (Attack.source, Feature.autoId, ClassResource.autoId): sem eles o
// próximo recálculo trataria o item como manual e duplicaria o automático
const marker: FieldRule = v => strictText(v, KEY_MAX);

// Lista ou mapa igual ao guardado passa sem checar (o mestre pode ter gravado algo fora das regras)
function unchangedOr(rule: FieldRule): FieldRule {
  return (v, prev) => (prev !== undefined && sameJson(v, prev) ? v : rule(v, prev));
}

function strictList(max: number, item: (x: unknown) => unknown): FieldRule {
  return unchangedOr(v => {
    if (!Array.isArray(v) || v.length > max) throw new Invalid();
    return v.map(item);
  });
}

function strictMap(max: number, keyMax: number, value: (x: unknown) => unknown): FieldRule {
  return unchangedOr(v => {
    const entries = Object.entries(rec(v));
    if (entries.length > max) throw new Invalid();
    const out: Rec = {};
    for (const [k, x] of entries) {
      if (k.length > keyMax) throw new Invalid();
      out[k] = value(x);
    }
    return out;
  });
}

const abilityId = (v: unknown) => oneOf(v, ABILITIES);
const skillId = (v: unknown) => oneOf(v, SKILL_IDS);

function asiChoice(v: unknown): Rec {
  const r = rec(v);
  if (r.kind === 'feat') return { kind: 'feat', featId: strictText(r.featId, ID_MAX) };
  if (r.kind !== 'asi') throw new Invalid();
  const bonuses: Rec = {};
  for (const [ab, n] of Object.entries(rec(r.bonuses))) bonuses[abilityId(ab)] = num(n, 0, 20);
  return { kind: 'asi', bonuses };
}

const BUILD_RULES: Record<string, FieldRule> = {
  classId: contentIdOrNull, subclassId: contentIdOrNull, raceId: contentIdOrNull,
  subraceId: contentIdOrNull, backgroundId: contentIdOrNull,
  baseAbilities: record(Object.fromEntries(ABILITIES.map(a => [a, range(...SHEET_RANGES.ability)]))),
  asi: strictMap(BUILD_MAP_MAX, ID_MAX, asiChoice),
  featIds: strictList(BUILD_MAP_MAX, x => strictText(x, ID_MAX)),
  featureChoices: strictMap(BUILD_MAP_MAX, ID_MAX, x => {
    if (!Array.isArray(x) || x.length > BUILD_MAP_MAX) throw new Invalid();
    return x.map(o => strictText(o, ID_MAX));
  }),
  classSkills: strictList(BUILD_MAP_MAX, skillId),
  raceAbilityChoices: strictList(ABILITIES.length, abilityId),
  autoProfs: unchangedOr(record({
    saves: strictList(ABILITIES.length, abilityId),
    skills: strictList(SKILL_IDS.length, skillId),
    expertise: strictList(SKILL_IDS.length, skillId),
  })),
  legacyProfs: record({
    saves: strictList(ABILITIES.length, abilityId),
    skills: strictList(SKILL_IDS.length, skillId),
    expertise: strictList(SKILL_IDS.length, skillId),
  }),
};

const INVENTORY_RULES: Record<string, FieldRule> = {
  id: contentId, itemId: contentIdOrNull, name: short,
  qty: range(0, QTY_MAX), equipped: boolRule, attuned: boolRule, notes: long,
};

const COIN_RULES: Record<string, FieldRule> = Object.fromEntries(
  ['pc', 'pp', 'pe', 'po', 'pl'].map(c => [c, range(0, COINS_MAX)]),
);

// Ajuste igual ao guardado passa; novo ou alterado precisa de autoAck número finito ou texto curto
const overridesRule: FieldRule = (v, prev) => {
  const entries = Object.entries(rec(v));
  const old = isRecord(prev) ? prev : {};
  if (entries.length > OVERRIDES_MAX && entries.length > Object.keys(old).length) throw new Invalid();
  const out: Rec = {};
  for (const [key, value] of entries) {
    if (key.length > KEY_MAX) throw new Invalid();
    if (old[key] !== undefined && sameJson(value, old[key])) { out[key] = value; continue; }
    const ack = rec(value).autoAck;
    if (typeof ack === 'number') out[key] = { autoAck: finite(ack) };
    else out[key] = { autoAck: strictText(ack, AUTO_ACK_TEXT_MAX) };
  }
  return out;
};

const ATTACK_RULES: Record<string, FieldRule> = {
  id: short, name: short, bonus: short, damage: short, damageType: short, range: short, notes: long,
  source: marker, versatileDamage: short,
};

const SPELL_RULES: Record<string, FieldRule> = {
  id: short, name: short, level: range(0, 9), school: short, castingTime: short,
  range: short, target: short, components: short, material: long, duration: short,
  concentration: boolRule, ritual: boolRule, prepared: boolRule,
  attack: v => oneOf(v, ['none', 'melee', 'ranged'] as const),
  damage: short, damageType: short, higherLevelDice: short, cantripScaling: boolRule,
  save: v => oneOf(v, ABILITY_OR_NONE), saveEffect: short, healing: short, addModifier: boolRule,
  description: long, higherLevels: long, classes: textList, srdIndex: short,
};

const RESOURCE_RULES: Record<string, FieldRule> = {
  id: short, name: short, current: range(...SHEET_RANGES.resource), max: range(...SHEET_RANGES.resource),
  rechargeOn: v => oneOf(v, ['short', 'long', 'dawn', 'other'] as const), description: long,
  autoId: marker,
};

// source fora da lista o normalizeCharacter troca por 'Outro'
const FEATURE_RULES: Record<string, FieldRule> = {
  id: short, name: short, source: short, description: long, autoId: marker,
};

const SLOT_LEVELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

const SLOT_RULES = Object.fromEntries(
  SLOT_LEVELS.map(l => [l, record({ max: range(...SHEET_RANGES.slot), used: range(...SHEET_RANGES.slot) })]),
);

// Tudo que o jogador pode editar com a ficha liberada. Fora daqui (id, worldId, pin, notes,
// avatarId, createdAt, playerName, PV, condições, exaustão, salvaguardas contra a morte) vem
// sempre da ficha guardada.
const SHEET_RULES: Record<string, FieldRule> = {
  name: short, race: short, class: short, subclass: short, background: short, alignment: short,
  level: range(...SHEET_RANGES.level),
  experience: range(...SHEET_RANGES.experience),
  hpMax: range(...SHEET_RANGES.hpMax),
  armorClass: range(...SHEET_RANGES.armorClass),
  initiative: range(...SHEET_RANGES.initiative),
  speed: range(...SHEET_RANGES.speed),
  proficiencyBonus: range(...SHEET_RANGES.proficiencyBonus),
  inspiration: boolRule,
  abilities: record(Object.fromEntries(ABILITIES.map(a => [a, range(...SHEET_RANGES.ability)]))),
  savingThrows: record(Object.fromEntries(ABILITIES.map(a => [a, boolRule]))),
  skills: record(Object.fromEntries(
    SKILL_LIST.map(s => [s.id, record({ proficient: boolRule, expertise: boolRule })]),
  )),
  attacks: list(100, ATTACK_RULES),
  spellcastingAbility: v => oneOf(v, ABILITY_OR_NONE),
  spellSaveDC: range(...SHEET_RANGES.spellSaveDC),
  spellAttackBonus: range(...SHEET_RANGES.spellAttackBonus),
  spellSlots: record(SLOT_RULES),
  spells: list(300, SPELL_RULES),
  classResources: list(100, RESOURCE_RULES),
  features: list(100, FEATURE_RULES),
  personality: long, ideals: long, bonds: long, flaws: long, appearance: long, backstory: long,
  build: record(BUILD_RULES),
  inventory: list(INVENTORY_MAX, INVENTORY_RULES),
  coins: record(COIN_RULES),
  overrides: overridesRule,
};

// Trocados inteiros, nunca mesclados: uma chave retirada (ajuste desfeito, aumento removido) tem de sumir
const REPLACED_KEYS = ['build', 'overrides'];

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

// Ficha travada: só o que é jogo — gastar espaço, gastar recurso, preparar magia, equipar e gastar
// item (só diminuir: aumentar a quantidade é ignorado). Só esses caminhos são validados; o resto da
// mensagem é ignorado.
function applyLocked(stored: Character, src: Rec): Character {
  const out: Character = structuredClone(stored);
  if (src.spellSlots !== undefined) {
    const slots = rec(src.spellSlots);
    for (const level of SLOT_LEVELS) {
      if (slots[level] === undefined) continue;
      const inc = rec(slots[level]);
      if (inc.used === undefined) continue;
      const slot = out.spellSlots[Number(level) as keyof Character['spellSlots']];
      slot.used = clamp(int(inc.used), 0, slot.max);
    }
  }
  if (src.classResources !== undefined) {
    if (!Array.isArray(src.classResources)) throw new Invalid();
    checkLength(src.classResources, 100, stored.classResources);
    const resources = byId(src.classResources.map(rec));
    for (const r of out.classResources) {
      const inc = resources.get(r.id);
      if (inc && inc.current !== undefined) r.current = clamp(int(inc.current), 0, r.max);
    }
  }
  if (src.spells !== undefined) {
    if (!Array.isArray(src.spells)) throw new Invalid();
    checkLength(src.spells, 300, stored.spells);
    const spells = byId(src.spells.map(rec));
    for (const sp of out.spells) {
      const inc = spells.get(sp.id);
      if (inc && inc.prepared !== undefined) sp.prepared = bool(inc.prepared);
    }
  }
  if (src.inventory !== undefined) {
    if (!Array.isArray(src.inventory)) throw new Invalid();
    checkLength(src.inventory, INVENTORY_MAX, stored.inventory);
    const items = byId(src.inventory.map(rec));
    for (const it of out.inventory ?? []) {
      const inc = items.get(it.id);
      if (!inc) continue;
      if (inc.equipped !== undefined) it.equipped = bool(inc.equipped);
      // Quantidade inalterada não é validada: um valor guardado fora da faixa não trava a troca de equipado
      if (inc.qty !== undefined && inc.qty !== it.qty) {
        const qty = num(inc.qty, 0, QTY_MAX);
        if (qty < it.qty) it.qty = qty;
      }
    }
  }
  return out;
}

function applyUnlocked(stored: Character, src: Rec): Character {
  const valid = pick(src, SHEET_RULES, stored);
  const merged = mergeNested(stored as unknown as Rec, valid) as unknown as Character;
  for (const key of REPLACED_KEYS) if (key in valid) (merged as unknown as Rec)[key] = valid[key];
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
  let base: Character;
  try {
    const src = rec(incoming);
    base = unlocked ? applyUnlocked(stored, src) : applyLocked(stored, src);
  } catch (err) {
    if (err instanceof Invalid) return null;
    throw err;
  }
  const out = normalizeCharacter(base);
  // Protegidos: sempre da ficha guardada, mesmo que o merge tenha tocado neles
  out.id = stored.id;
  out.worldId = stored.worldId;
  out.pin = stored.pin;
  // Reserva/recibo da criação guiada: só o host muda (BUILDER_SUBMIT), nunca pela edição da ficha
  if (stored.creation) out.creation = stored.creation;
  else delete out.creation;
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

// Fora da comparação: o avatar (não volta do celular) e o que o mestre controla ao vivo — PV,
// condições, exaustão e salvaguardas contra a morte chegam por HP_UPDATE/CONDITION_CHANGE e a
// cópia deles no celular fica velha de propósito
function comparable(sheet: PlayerSheet): Partial<PlayerSheet> {
  const {
    avatarDataUrl: _avatar, hpCurrent: _hp, hpTemp: _temp, conditions: _cond,
    exhaustionLevel: _exh, deathSaves: _death, ...rest
  } = sheet;
  return rest;
}

// Host: a ficha gravada é diferente da que o jogador mandou (a política cortou, limitou ou
// ignorou algo)? Então o celular precisa receber a gravada.
export function playerSheetDiffers(saved: Character, incoming: unknown): boolean {
  let sent: PlayerSheet;
  try {
    sent = normalizePlayerSheet(incoming as PlayerSheet);
  } catch {
    return true;
  }
  return !sameJson(comparable(toPlayerSheet(saved)), comparable(sent));
}
