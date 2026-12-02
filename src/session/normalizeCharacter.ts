import {
  createBlankSpell, createDefaultCharacter, FEATURE_SOURCES,
  type Character, type FeatureSource,
} from '../types/character.ts';
import { toPlayerSheet, type PlayerSheet } from './playerSheet.ts';

type Rec = Record<string, unknown>;

function isRecord(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// Valores presentes ganham; só o que falta (ou veio undefined) é preenchido.
function withDefaults(raw: Rec, defaults: Rec): Rec {
  const out: Rec = { ...defaults };
  for (const [k, v] of Object.entries(raw)) if (v !== undefined) out[k] = v;
  return out;
}

function mergeRecord(raw: unknown, defaults: Rec): Rec {
  return isRecord(raw) ? withDefaults(raw, defaults) : { ...defaults };
}

function mergeEach(raw: unknown, defaults: Rec): Rec {
  const base = isRecord(raw) ? raw : {};
  const out: Rec = {};
  for (const key of Object.keys(defaults)) {
    const def = defaults[key];
    out[key] = isRecord(def) ? mergeRecord(base[key], def) : (base[key] ?? def);
  }
  for (const key of Object.keys(base)) if (!(key in out)) out[key] = base[key];
  return out;
}

function items(raw: unknown, build: (item: Rec) => Rec): Rec[] {
  return Array.isArray(raw) ? raw.filter(isRecord).map(build) : [];
}

function normalizeSpell(item: Rec): Rec {
  const spell = withDefaults(item, createBlankSpell() as unknown as Rec);
  if (!Array.isArray(spell.classes)) spell.classes = [];
  return spell;
}

function normalizeResource(item: Rec): Rec {
  return withDefaults(item, {
    id: newId(), name: 'Novo Recurso', current: 0, max: 0, rechargeOn: 'long', description: '',
  });
}

function normalizeFeature(item: Rec): Rec {
  const feature = withDefaults(item, {
    id: newId(), name: 'Nova característica', source: 'Outro', description: '',
  });
  if (!FEATURE_SOURCES.includes(feature.source as FeatureSource)) feature.source = 'Outro';
  return feature;
}

// Ataque sem id (ou com id que não é texto) ganha um novo: a política e o editor casam por id
function normalizeAttack(item: Rec): Rec {
  const attack = withDefaults(item, {
    id: newId(), name: '', bonus: '', damage: '', damageType: '', range: '', notes: '',
  });
  if (typeof attack.id !== 'string') attack.id = newId();
  return attack;
}

function fill(raw: unknown, defaults: Rec): Rec {
  if (!isRecord(raw) || typeof raw.id !== 'string') throw new Error('Ficha inválida: sem id.');
  const out = withDefaults(raw, defaults);
  out.abilities = mergeRecord(raw.abilities, defaults.abilities as Rec);
  out.savingThrows = mergeRecord(raw.savingThrows, defaults.savingThrows as Rec);
  out.deathSaves = mergeRecord(raw.deathSaves, defaults.deathSaves as Rec);
  out.skills = mergeEach(raw.skills, defaults.skills as Rec);
  out.spellSlots = mergeEach(raw.spellSlots, defaults.spellSlots as Rec);
  out.spells = items(raw.spells, normalizeSpell);
  out.classResources = items(raw.classResources, normalizeResource);
  out.features = items(raw.features, normalizeFeature);
  out.attacks = items(raw.attacks, normalizeAttack);
  if (!Array.isArray(out.conditions)) out.conditions = [];
  return out;
}

// Fichas gravadas antes de um campo existir (SQLite, import, MY_SHEET) ganham os padrões.
export function normalizeCharacter(raw: unknown): Character {
  return fill(raw, createDefaultCharacter('') as unknown as Rec) as unknown as Character;
}

export function normalizePlayerSheet(raw: PlayerSheet): PlayerSheet {
  const defaults = toPlayerSheet(createDefaultCharacter('')) as unknown as Rec;
  return fill(raw, defaults) as unknown as PlayerSheet;
}
