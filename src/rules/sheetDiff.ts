// Registro de alterações do jogador: compara a ficha guardada com a gravada e monta linhas legíveis
// ("PV máximo: 38 → 44"). Cada linha sabe desfazer-se (revertChange) e avisar se o campo mudou depois.
// Com a calculadora ligada (build), os números calculados não viram linha própria: a causa
// (nível, classe, item, ajuste…) já aparece.
import {
  ABILITIES, ABILITY_LABELS, SKILL_LIST,
  type Ability5e, type Attack, type Character, type CharacterBuild, type ClassResource, type Coins,
  type Feature, type InventoryItem, type Skill5e, type Spell, type SpellSlotLevel,
} from '../types/character.ts';
import {
  getBackground, getClass, getFeat, getFeature, getItem, getRace, getSubclass, getSubrace, type Content,
} from './content.ts';
import { readOverrideField, writeOverrideField } from './engine.ts';
import { overrideLabel } from './overrides.ts';
import { sameJson } from '../session/sameJson.ts';

// edit: mudança de conteúdo da ficha; counter: contador de jogo (espaço gasto, recurso, quantidade,
// equipado, preparada); override: decisão de Recalcular/Manter/ajuste manual
export type SheetChangeKind = 'edit' | 'counter' | 'override';

export interface SheetChange {
  id: string;
  // ex.: 'hpMax', 'inventory:<id>', 'build.classId', 'override:hpMax'
  path: string;
  label: string;
  before: unknown;
  after: unknown;
  kind: SheetChangeKind;
}

export interface SheetChangeEntry {
  id: string;
  characterId: string;
  characterName: string;
  ts: string;
  changes: SheetChange[];
  // ids das linhas já desfeitas
  undone?: string[];
}

type Rec = Record<string, unknown>;

function isRec(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
function isStr(v: unknown): v is string {
  return typeof v === 'string';
}

// ── Campos simples ────────────────────────────────────────────────────────────

interface ScalarDef {
  label: string;
  type: 'num' | 'str' | 'bool' | 'text';
  // Calculado pela ficha com escolhas
  derived?: boolean;
  // type 'text': rótulo fixo (o texto pode ter milhares de caracteres)
  changedLabel?: string;
}

const SCALARS: Record<string, ScalarDef> = {
  name: { label: 'Nome', type: 'str' },
  alignment: { label: 'Alinhamento', type: 'str' },
  level: { label: 'Nível', type: 'num' },
  experience: { label: 'Experiência', type: 'num' },
  inspiration: { label: 'Inspiração', type: 'bool' },
  hpMax: { label: 'PV máximo', type: 'num', derived: true },
  armorClass: { label: 'CA', type: 'num', derived: true },
  initiative: { label: 'Iniciativa', type: 'num', derived: true },
  speed: { label: 'Deslocamento', type: 'num', derived: true },
  proficiencyBonus: { label: 'Bônus de proficiência', type: 'num', derived: true },
  spellSaveDC: { label: 'CD de magia', type: 'num', derived: true },
  spellAttackBonus: { label: 'Ataque mágico', type: 'num', derived: true },
  spellcastingAbility: { label: 'Habilidade de conjuração', type: 'str', derived: true },
  race: { label: 'Raça', type: 'str', derived: true },
  class: { label: 'Classe', type: 'str', derived: true },
  subclass: { label: 'Subclasse', type: 'str', derived: true },
  background: { label: 'Antecedente', type: 'str', derived: true },
  personality: { label: 'Personalidade', type: 'text', changedLabel: 'Personalidade alterada' },
  ideals: { label: 'Ideais', type: 'text', changedLabel: 'Ideais alterados' },
  bonds: { label: 'Laços', type: 'text', changedLabel: 'Laços alterados' },
  flaws: { label: 'Fraquezas', type: 'text', changedLabel: 'Fraquezas alteradas' },
  appearance: { label: 'Aparência', type: 'text', changedLabel: 'Aparência alterada' },
  backstory: { label: 'História', type: 'text', changedLabel: 'História alterada' },
};

const COIN_LABELS: Record<keyof Coins, string> = {
  pc: 'Peças de cobre', pp: 'Peças de prata', pe: 'Peças de electro', po: 'Peças de ouro', pl: 'Peças de platina',
};
const COIN_KEYS = Object.keys(COIN_LABELS) as (keyof Coins)[];

// Campos que a calculadora escreve (o que o desfazer de "escolhas ativadas" devolve de uma vez)
const CALCULATED_FIELDS = [
  'hpMax', 'armorClass', 'initiative', 'speed', 'proficiencyBonus', 'spellSaveDC', 'spellAttackBonus',
  'spellSlots', 'abilities', 'savingThrows', 'skills', 'attacks', 'features', 'classResources', 'build', 'overrides',
  'class', 'subclass', 'race', 'background', 'spellcastingAbility',
] as const;

function calculatedFields(char: Character): Rec {
  return Object.fromEntries(CALCULATED_FIELDS.map(key => [key, char[key]]));
}

const SLOT_LEVELS: SpellSlotLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function slotLevel(arg: string): SpellSlotLevel | null {
  const n = Number(arg);
  return SLOT_LEVELS.includes(n as SpellSlotLevel) ? (n as SpellSlotLevel) : null;
}

function isAbility(a: string): a is Ability5e {
  return (ABILITIES as string[]).includes(a);
}

function isSkill(s: string): s is Skill5e {
  return SKILL_LIST.some(x => x.id === s);
}

// ── Leitura e escrita de cada caminho (usadas pelo desfazer) ──────────────────

interface Accessor {
  get(c: Character): unknown;
  set(c: Character, v: unknown): Character;
  // Aplicada aos dois lados antes de comparar (campos que têm linha própria ficam de fora)
  norm?(v: unknown): unknown;
}

function withBuild(c: Character, fn: (b: CharacterBuild) => CharacterBuild): Character {
  return c.build ? { ...c, build: fn(c.build) } : c;
}

function withoutKeys(v: unknown, keys: string[]): unknown {
  if (!isRec(v)) return v;
  const out = { ...v };
  for (const k of keys) delete out[k];
  return out;
}

function listAccessor<T extends { id: string }>(
  field: 'attacks' | 'features' | 'classResources', id: string,
): Accessor {
  return {
    get: c => (c[field] as unknown as T[]).find(x => x.id === id) ?? null,
    set: (c, v) => {
      const list = c[field] as unknown as T[];
      if (v === null) return { ...c, [field]: list.filter(x => x.id !== id) };
      if (!isRec(v)) return c;
      const next = v as unknown as T;
      return { ...c, [field]: list.some(x => x.id === id) ? list.map(x => (x.id === id ? next : x)) : [...list, next] };
    },
  };
}

function accessorFor(path: string): Accessor | null {
  const def = Object.prototype.hasOwnProperty.call(SCALARS, path) ? SCALARS[path] : undefined;
  if (def) {
    return {
      get: c => (c as unknown as Rec)[path] ?? null,
      set: (c, v) => {
        const ok = def.type === 'num' ? isNum(v) : def.type === 'bool' ? typeof v === 'boolean' : isStr(v);
        return ok ? ({ ...c, [path]: v } as Character) : c;
      },
    };
  }
  if (path === 'build:activate') {
    // before = tudo o que a calculadora escreve, da ficha de antes; PV atuais e condições não entram
    return {
      get: calculatedFields,
      set: (c, v) => {
        if (!isRec(v)) return c;
        const out: Rec = { ...c };
        for (const key of CALCULATED_FIELDS) if (key in v) out[key] = v[key];
        return out as unknown as Character;
      },
    };
  }
  if (path === 'build') {
    return { get: c => c.build, set: (c, v) => ({ ...c, build: isRec(v) ? (v as unknown as CharacterBuild) : null }) };
  }
  const colon = path.indexOf(':');
  const head = colon < 0 ? path : path.slice(0, colon);
  const arg = colon < 0 ? '' : path.slice(colon + 1);

  switch (head) {
    case 'ability': {
      if (!isAbility(arg)) return null;
      return {
        get: c => c.abilities[arg],
        set: (c, v) => (isNum(v) ? { ...c, abilities: { ...c.abilities, [arg]: v } } : c),
      };
    }
    case 'coin': {
      const key = arg as keyof Coins;
      if (!COIN_KEYS.includes(key)) return null;
      return {
        get: c => c.coins[key],
        set: (c, v) => (isNum(v) ? { ...c, coins: { ...c.coins, [key]: v } } : c),
      };
    }
    case 'skill': {
      if (!isSkill(arg)) return null;
      return {
        get: c => c.skills[arg],
        set: (c, v) => (isRec(v)
          ? { ...c, skills: { ...c.skills, [arg]: { proficient: v.proficient === true, expertise: v.expertise === true } } }
          : c),
      };
    }
    case 'save': {
      if (!isAbility(arg)) return null;
      return {
        get: c => c.savingThrows[arg],
        set: (c, v) => (typeof v === 'boolean' ? { ...c, savingThrows: { ...c.savingThrows, [arg]: v } } : c),
      };
    }
    case 'slotMax': {
      const lvl = slotLevel(arg);
      if (!lvl) return null;
      return {
        get: c => c.spellSlots[lvl].max,
        set: (c, v) => {
          if (!isNum(v)) return c;
          const slot = c.spellSlots[lvl];
          return { ...c, spellSlots: { ...c.spellSlots, [lvl]: { max: v, used: Math.min(slot.used, v) } } };
        },
      };
    }
    case 'slotUsed': {
      const lvl = slotLevel(arg);
      if (!lvl) return null;
      return {
        get: c => c.spellSlots[lvl].used,
        set: (c, v) => {
          if (!isNum(v)) return c;
          const slot = c.spellSlots[lvl];
          return { ...c, spellSlots: { ...c.spellSlots, [lvl]: { ...slot, used: Math.max(0, Math.min(v, slot.max)) } } };
        },
      };
    }
    case 'resource':
    case 'resourceMax': {
      const field = head === 'resource' ? 'current' : 'max';
      return {
        get: c => c.classResources.find(r => r.id === arg)?.[field] ?? null,
        set: (c, v) => {
          if (!isNum(v)) return c;
          return {
            ...c,
            classResources: c.classResources.map(r => {
              if (r.id !== arg) return r;
              return field === 'max' ? { ...r, max: v, current: Math.min(r.current, v) } : { ...r, current: Math.max(0, Math.min(v, r.max)) };
            }),
          };
        },
      };
    }
    case 'resourceDef':
      return { ...listAccessor<ClassResource>('classResources', arg), norm: v => withoutKeys(v, ['current', 'max']) };
    case 'attack':
      return listAccessor<Attack>('attacks', arg);
    case 'feature':
      return listAccessor<Feature>('features', arg);
    case 'spell':
      return {
        get: c => c.spells.find(s => s.id === arg) ?? null,
        set: (c, v) => {
          if (v === null) return { ...c, spells: c.spells.filter(s => s.id !== arg) };
          if (!isRec(v)) return c;
          const next = v as unknown as Spell;
          const cur = c.spells.find(s => s.id === arg);
          if (!cur) return { ...c, spells: [...c.spells, next] };
          // "Preparada" tem linha própria: aqui fica a escolha de agora
          return { ...c, spells: c.spells.map(s => (s.id === arg ? { ...next, prepared: cur.prepared } : s)) };
        },
        norm: v => withoutKeys(v, ['prepared']),
      };
    case 'prepared':
      return {
        get: c => c.spells.find(s => s.id === arg)?.prepared ?? null,
        set: (c, v) => (typeof v === 'boolean'
          ? { ...c, spells: c.spells.map(s => (s.id === arg ? { ...s, prepared: v } : s)) }
          : c),
      };
    case 'inventory': {
      if (arg.endsWith(':qty') || arg.endsWith(':equipped')) {
        const field = arg.endsWith(':qty') ? 'qty' : 'equipped';
        const id = arg.slice(0, arg.lastIndexOf(':'));
        return {
          get: c => c.inventory.find(i => i.id === id)?.[field] ?? null,
          set: (c, v) => {
            if (field === 'qty' ? !isNum(v) : typeof v !== 'boolean') return c;
            return { ...c, inventory: c.inventory.map(i => (i.id === id ? { ...i, [field]: v } : i)) };
          },
        };
      }
      return {
        get: c => c.inventory.find(i => i.id === arg) ?? null,
        set: (c, v) => {
          if (v === null) return { ...c, inventory: c.inventory.filter(i => i.id !== arg) };
          if (!isRec(v)) return c;
          const next = v as unknown as InventoryItem;
          const cur = c.inventory.find(i => i.id === arg);
          if (!cur) return { ...c, inventory: [...c.inventory, next] };
          // Quantidade e equipado têm linha própria: ficam como estão agora
          return { ...c, inventory: c.inventory.map(i => (i.id === arg ? { ...next, qty: cur.qty, equipped: cur.equipped } : i)) };
        },
        norm: v => withoutKeys(v, ['qty', 'equipped']),
      };
    }
    case 'override':
      return {
        get: c => ({ value: readOverrideField(c, arg) ?? null, override: c.overrides[arg] ?? null }),
        set: (c, v) => {
          if (!isRec(v)) return c;
          let out = c;
          if (isNum(v.value) || isStr(v.value)) out = writeOverrideField(out, arg, v.value);
          const overrides = { ...out.overrides };
          const ov = v.override;
          if (isRec(ov) && (isNum(ov.autoAck) || isStr(ov.autoAck))) overrides[arg] = { autoAck: ov.autoAck };
          else delete overrides[arg];
          return { ...out, overrides };
        },
      };
    case 'build.classId':
    case 'build.subclassId':
    case 'build.raceId':
    case 'build.subraceId':
    case 'build.backgroundId': {
      const key = head.slice('build.'.length) as 'classId' | 'subclassId' | 'raceId' | 'subraceId' | 'backgroundId';
      return {
        get: c => c.build?.[key] ?? null,
        set: (c, v) => withBuild(c, b => ({ ...b, [key]: isStr(v) ? v : null })),
      };
    }
    case 'build.base': {
      if (!isAbility(arg)) return null;
      return {
        get: c => c.build?.baseAbilities[arg] ?? null,
        set: (c, v) => (isNum(v) ? withBuild(c, b => ({ ...b, baseAbilities: { ...b.baseAbilities, [arg]: v } })) : c),
      };
    }
    case 'build.asi':
      return {
        get: c => c.build?.asi[arg] ?? null,
        set: (c, v) => withBuild(c, b => {
          const asi = { ...b.asi };
          if (isRec(v)) asi[arg] = v as unknown as CharacterBuild['asi'][string];
          else delete asi[arg];
          return { ...b, asi };
        }),
      };
    case 'build.feat':
      return {
        get: c => c.build?.featIds.includes(arg) ?? null,
        set: (c, v) => withBuild(c, b => {
          const has = b.featIds.includes(arg);
          if (v === true && !has) return { ...b, featIds: [...b.featIds, arg] };
          if (v === false && has) return { ...b, featIds: b.featIds.filter(f => f !== arg) };
          return b;
        }),
      };
    case 'build.choice':
      return {
        get: c => c.build?.featureChoices[arg] ?? null,
        set: (c, v) => withBuild(c, b => {
          const choices = { ...b.featureChoices };
          if (Array.isArray(v)) choices[arg] = v.filter(isStr);
          else delete choices[arg];
          return { ...b, featureChoices: choices };
        }),
      };
    case 'build.classSkills':
      return {
        get: c => c.build?.classSkills ?? null,
        set: (c, v) => (Array.isArray(v) ? withBuild(c, b => ({ ...b, classSkills: v.filter(isStr).filter(isSkill) })) : c),
      };
    case 'build.raceAbilityChoices':
      return {
        get: c => c.build?.raceAbilityChoices ?? null,
        set: (c, v) => (Array.isArray(v) ? withBuild(c, b => ({ ...b, raceAbilityChoices: v.filter(isStr).filter(isAbility) })) : c),
      };
    default:
      return null;
  }
}

// Desfaz uma linha: o campo volta ao valor de antes. conflict = o campo já não está como a linha o deixou.
export function revertChange(current: Character, change: SheetChange): { result: Character; conflict: boolean } {
  const acc = accessorFor(change.path);
  if (!acc) return { result: current, conflict: false };
  const norm = acc.norm ?? ((v: unknown) => v);
  const conflict = !sameJson(norm(acc.get(current) ?? null), norm(change.after ?? null));
  return { result: acc.set(current, change.before ?? null), conflict };
}

// ── Diferença ─────────────────────────────────────────────────────────────────

function snapshot(v: unknown): unknown {
  return v === undefined ? null : structuredClone(v);
}

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'sim' : 'não';
  return String(v);
}

function nameOf(content: Content | null, kind: 'class' | 'subclass' | 'race' | 'subrace' | 'background', id: string | null): string {
  if (!id) return '—';
  if (!content) return id;
  const found = kind === 'class' ? getClass(content, id)
    : kind === 'subclass' ? getSubclass(content, id)
      : kind === 'race' ? getRace(content, id)
        : kind === 'subrace' ? getSubrace(content, id)
          : getBackground(content, id);
  return found?.name ?? id;
}

function featName(content: Content | null, id: string): string {
  return (content && getFeat(content, id)?.name) || id;
}

function asiText(content: Content | null, choice: unknown): string {
  if (!isRec(choice)) return '—';
  if (choice.kind === 'feat') return `talento ${isStr(choice.featId) ? featName(content, choice.featId) : '—'}`;
  if (!isRec(choice.bonuses)) return '—';
  const parts = Object.entries(choice.bonuses)
    .filter((e): e is [string, number] => isAbility(e[0]) && isNum(e[1]))
    .map(([a, n]) => `+${n} ${ABILITY_LABELS[a as Ability5e]}`);
  return parts.length ? parts.join(', ') : '—';
}

function optionNames(content: Content | null, featureId: string, ids: unknown): string {
  if (!Array.isArray(ids) || ids.length === 0) return '—';
  const items = content ? getFeature(content, featureId)?.options?.items ?? [] : [];
  return ids.filter(isStr).map(id => items.find(o => o.id === id)?.name ?? id).join(', ');
}

function skillState(entry: { proficient: boolean; expertise: boolean }): string {
  return entry.expertise ? 'especialista' : entry.proficient ? 'proficiente' : 'sem proficiência';
}

function skillName(id: Skill5e): string {
  return SKILL_LIST.find(s => s.id === id)?.label ?? id;
}

export function diffSheets(before: Character, after: Character, content: Content | null): SheetChange[] {
  const out: SheetChange[] = [];
  const calc = after.build !== null;
  const push = (path: string, label: string, b: unknown, a: unknown, kind: SheetChangeKind = 'edit') => {
    out.push({ id: path, path, label, before: snapshot(b), after: snapshot(a), kind });
  };

  // Ajustes manuais (✎) e o que o jogador decidiu no alerta: Recalcular / Manter
  const covered = new Set<string>();
  for (const key of new Set([...Object.keys(before.overrides), ...Object.keys(after.overrides)])) {
    const ob = before.overrides[key];
    const oa = after.overrides[key];
    const vb = readOverrideField(before, key) ?? null;
    const va = readOverrideField(after, key) ?? null;
    const name = overrideLabel(key, after);
    let label: string | null = null;
    if (!ob && oa) label = `${name}: ajustado ${show(va)} (auto ${show(oa.autoAck)})`;
    else if (ob && !oa) label = `${name}: voltou ao automático (${show(va)})`;
    else if (ob && oa) {
      if (!sameJson(vb, va)) label = `${name}: ajustado ${show(va)} (auto ${show(oa.autoAck)})`;
      else if (!sameJson(ob, oa)) label = `${name}: mantido ${show(va)} (auto agora ${show(oa.autoAck)})`;
    }
    if (label === null) continue;
    covered.add(key);
    push(`override:${key}`, label, { value: vb, override: ob ?? null }, { value: va, override: oa ?? null }, 'override');
  }

  for (const [key, def] of Object.entries(SCALARS)) {
    if ((calc && def.derived) || covered.has(key)) continue;
    const b = (before as unknown as Rec)[key];
    const a = (after as unknown as Rec)[key];
    if (sameJson(b, a)) continue;
    push(key, def.type === 'text' ? (def.changedLabel ?? `${def.label} alterado`) : `${def.label}: ${show(b)} → ${show(a)}`, b, a);
  }

  for (const key of COIN_KEYS) {
    if (before.coins[key] !== after.coins[key]) {
      push(`coin:${key}`, `${COIN_LABELS[key]}: ${before.coins[key]} → ${after.coins[key]}`, before.coins[key], after.coins[key]);
    }
  }

  if (!calc) {
    for (const ab of ABILITIES) {
      if (covered.has(`ability:${ab}`) || before.abilities[ab] === after.abilities[ab]) continue;
      push(`ability:${ab}`, `${ABILITY_LABELS[ab]}: ${before.abilities[ab]} → ${after.abilities[ab]}`, before.abilities[ab], after.abilities[ab]);
    }
    for (const sk of SKILL_LIST) {
      if (sameJson(before.skills[sk.id], after.skills[sk.id])) continue;
      push(`skill:${sk.id}`, `${sk.label}: ${skillState(before.skills[sk.id])} → ${skillState(after.skills[sk.id])}`,
        before.skills[sk.id], after.skills[sk.id]);
    }
    for (const ab of ABILITIES) {
      if (before.savingThrows[ab] === after.savingThrows[ab]) continue;
      push(`save:${ab}`, `Salvaguarda de ${ABILITY_LABELS[ab]}: ${after.savingThrows[ab] ? 'proficiente' : 'sem proficiência'}`,
        before.savingThrows[ab], after.savingThrows[ab]);
    }
  }

  for (const lvl of SLOT_LEVELS) {
    const sb = before.spellSlots[lvl];
    const sa = after.spellSlots[lvl];
    if (!calc && !covered.has(`slot:${lvl}`) && sb.max !== sa.max) {
      push(`slotMax:${lvl}`, `Espaços de ${lvl}º círculo (total): ${sb.max} → ${sa.max}`, sb.max, sa.max);
    }
    if (sb.used !== sa.used) {
      push(`slotUsed:${lvl}`, `Espaços de ${lvl}º círculo gastos: ${sb.used} → ${sa.used}`, sb.used, sa.used, 'counter');
    }
  }

  diffResources(before, after, calc, covered, push);
  diffById('Magia', 'spell', before.spells, after.spells, s => s.name, push, 'feminine');
  for (const sp of after.spells) {
    const prev = before.spells.find(s => s.id === sp.id);
    if (prev && prev.prepared !== sp.prepared) {
      push(`prepared:${sp.id}`, `${sp.prepared ? 'Magia preparada' : 'Magia despreparada'}: ${sp.name}`, prev.prepared, sp.prepared, 'counter');
    }
  }
  diffById('Ataque', 'attack', before.attacks.filter(x => !x.source), after.attacks.filter(x => !x.source), x => x.name, push, 'masculine');
  diffById('Habilidade', 'feature', before.features.filter(x => !x.autoId), after.features.filter(x => !x.autoId), x => x.name, push, 'feminine');
  diffById('Item', 'inventory', before.inventory, after.inventory, i => i.name, push, 'masculine');
  for (const it of after.inventory) {
    const prev = before.inventory.find(i => i.id === it.id);
    if (!prev) continue;
    if (prev.qty !== it.qty) push(`inventory:${it.id}:qty`, `${it.name}: quantidade ${prev.qty} → ${it.qty}`, prev.qty, it.qty, 'counter');
    if (prev.equipped !== it.equipped) {
      // Armadura e escudo mudam a CA: ficam visíveis por padrão; arma e o resto são contador de jogo
      const kind: SheetChangeKind = content && getItem(content, it.itemId)?.armor ? 'edit' : 'counter';
      push(`inventory:${it.id}:equipped`, `${it.equipped ? 'Equipado' : 'Desequipado'}: ${it.name}`, prev.equipped, it.equipped, kind);
    }
  }

  diffBuild(before, after, content, push);
  return out;
}

type Push = (path: string, label: string, b: unknown, a: unknown, kind?: SheetChangeKind) => void;

// Adicionado / removido / editado, casando por id
function diffById<T extends { id: string }>(
  noun: string, prefix: string, before: T[], after: T[], name: (x: T) => string, push: Push,
  gender: 'masculine' | 'feminine',
): void {
  const norm = accessorFor(`${prefix}:x`)?.norm ?? ((v: unknown) => v);
  const [added, removed, edited] = gender === 'feminine'
    ? ['adicionada', 'removida', 'editada'] : ['adicionado', 'removido', 'editado'];
  for (const b of before) {
    const a = after.find(x => x.id === b.id);
    if (!a) push(`${prefix}:${b.id}`, `${noun} ${removed}: ${name(b)}`, b, null);
    else if (!sameJson(norm(b), norm(a))) push(`${prefix}:${b.id}`, `${noun} ${edited}: ${name(a)}`, b, a);
  }
  for (const a of after) {
    if (!before.some(x => x.id === a.id)) push(`${prefix}:${a.id}`, `${noun} ${added}: ${name(a)}`, null, a);
  }
}

function diffResources(before: Character, after: Character, calc: boolean, covered: Set<string>, push: Push): void {
  for (const b of before.classResources) {
    if (!b.autoId && !after.classResources.some(r => r.id === b.id)) push(`resourceDef:${b.id}`, `Recurso removido: ${b.name}`, b, null);
  }
  for (const a of after.classResources) {
    const b = before.classResources.find(r => r.id === a.id);
    if (!b) {
      if (!a.autoId) push(`resourceDef:${a.id}`, `Recurso adicionado: ${a.name}`, null, a);
      continue;
    }
    if (b.current !== a.current) push(`resource:${a.id}`, `${a.name}: ${b.current} → ${a.current}`, b.current, a.current, 'counter');
    const derived = calc && a.autoId !== undefined;
    if (!derived && !(a.autoId && covered.has(`resource:${a.autoId}`)) && b.max !== a.max) {
      push(`resourceMax:${a.id}`, `${a.name} (máximo): ${b.max} → ${a.max}`, b.max, a.max);
    }
  }
}

function diffBuild(before: Character, after: Character, content: Content | null, push: Push): void {
  const bb = before.build;
  const ba = after.build;
  if (!bb && !ba) return;
  if (!bb) {
    if (ba) {
      push('build:activate', 'Escolhas da ficha ativadas (calculadora)', calculatedFields(before), calculatedFields(after));
    }
    return;
  }
  if (!ba) {
    push('build', 'Escolhas da ficha desativadas', bb, ba);
    return;
  }
  const ids: { key: 'classId' | 'subclassId' | 'raceId' | 'subraceId' | 'backgroundId'; label: string; kind: 'class' | 'subclass' | 'race' | 'subrace' | 'background' }[] = [
    { key: 'classId', label: 'Classe', kind: 'class' },
    { key: 'subclassId', label: 'Subclasse', kind: 'subclass' },
    { key: 'raceId', label: 'Raça', kind: 'race' },
    { key: 'subraceId', label: 'Sub-raça', kind: 'subrace' },
    { key: 'backgroundId', label: 'Antecedente', kind: 'background' },
  ];
  for (const d of ids) {
    if (bb[d.key] === ba[d.key]) continue;
    push(`build.${d.key}`, `${d.label}: ${nameOf(content, d.kind, bb[d.key])} → ${nameOf(content, d.kind, ba[d.key])}`, bb[d.key], ba[d.key]);
  }
  for (const ab of ABILITIES) {
    if (bb.baseAbilities[ab] === ba.baseAbilities[ab]) continue;
    push(`build.base:${ab}`, `${ABILITY_LABELS[ab]} base: ${bb.baseAbilities[ab]} → ${ba.baseAbilities[ab]}`, bb.baseAbilities[ab], ba.baseAbilities[ab]);
  }
  for (const lvl of new Set([...Object.keys(bb.asi), ...Object.keys(ba.asi)])) {
    if (sameJson(bb.asi[lvl], ba.asi[lvl])) continue;
    push(`build.asi:${lvl}`, `Aumento de atributo (nível ${lvl}): ${asiText(content, bb.asi[lvl])} → ${asiText(content, ba.asi[lvl])}`,
      bb.asi[lvl] ?? null, ba.asi[lvl] ?? null);
  }
  for (const id of ba.featIds) {
    if (!bb.featIds.includes(id)) push(`build.feat:${id}`, `Talento adicionado: ${featName(content, id)}`, false, true);
  }
  for (const id of bb.featIds) {
    if (!ba.featIds.includes(id)) push(`build.feat:${id}`, `Talento removido: ${featName(content, id)}`, true, false);
  }
  for (const fid of new Set([...Object.keys(bb.featureChoices), ...Object.keys(ba.featureChoices)])) {
    if (sameJson(bb.featureChoices[fid], ba.featureChoices[fid])) continue;
    const feature = content ? getFeature(content, fid)?.name ?? fid : fid;
    push(`build.choice:${fid}`, `Escolha (${feature}): ${optionNames(content, fid, bb.featureChoices[fid])} → ${optionNames(content, fid, ba.featureChoices[fid])}`,
      bb.featureChoices[fid] ?? null, ba.featureChoices[fid] ?? null);
  }
  if (!sameJson(bb.classSkills, ba.classSkills)) {
    const list = (skills: Skill5e[]) => (skills.length ? skills.map(skillName).join(', ') : '—');
    push('build.classSkills', `Perícias de classe: ${list(bb.classSkills)} → ${list(ba.classSkills)}`, bb.classSkills, ba.classSkills);
  }
  if (!sameJson(bb.raceAbilityChoices, ba.raceAbilityChoices)) {
    const list = (abs: Ability5e[]) => (abs.length ? abs.map(a => ABILITY_LABELS[a]).join(', ') : '—');
    push('build.raceAbilityChoices', `Atributos da raça: ${list(bb.raceAbilityChoices)} → ${list(ba.raceAbilityChoices)}`,
      bb.raceAbilityChoices, ba.raceAbilityChoices);
  }
}
