import {
  createBlankSpell, createDefaultCharacter, defaultBuild, defaultCoins, FEATURE_SOURCES,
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

// Só objeto vira build; campos que faltam ganham o padrão. Validação fina fica na política.
function normalizeBuild(raw: unknown): Rec | null {
  if (!isRecord(raw)) return null;
  const defaults = defaultBuild() as unknown as Rec;
  const build = withDefaults(raw, defaults);
  build.baseAbilities = mergeRecord(raw.baseAbilities, defaults.baseAbilities as Rec);
  for (const key of ['asi', 'featureChoices']) if (!isRecord(build[key])) build[key] = {};
  for (const key of ['featIds', 'classSkills', 'raceAbilityChoices']) if (!Array.isArray(build[key])) build[key] = [];
  const auto = isRecord(raw.autoProfs) ? raw.autoProfs : {};
  build.autoProfs = {
    saves: Array.isArray(auto.saves) ? auto.saves : [],
    skills: Array.isArray(auto.skills) ? auto.skills : [],
    expertise: Array.isArray(auto.expertise) ? auto.expertise : [],
  };
  if (isRecord(raw.legacyProfs)) {
    const legacy = raw.legacyProfs;
    build.legacyProfs = {
      saves: Array.isArray(legacy.saves) ? legacy.saves : [],
      skills: Array.isArray(legacy.skills) ? legacy.skills : [],
      expertise: Array.isArray(legacy.expertise) ? legacy.expertise : [],
    };
  } else delete build.legacyProfs;
  return build;
}

function normalizeInventoryItem(item: Rec): Rec {
  const entry = withDefaults(item, {
    id: newId(), itemId: null, name: '', qty: 1, equipped: false, attuned: false, notes: '',
  });
  if (typeof entry.id !== 'string') entry.id = newId();
  return entry;
}

function normalizeOverrides(raw: unknown): Rec {
  const out: Rec = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!isRecord(value)) continue;
    const ack = value.autoAck;
    if (typeof ack === 'string' || (typeof ack === 'number' && Number.isFinite(ack))) out[key] = { autoAck: ack };
  }
  return out;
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
  out.build = normalizeBuild(raw.build);
  out.inventory = items(raw.inventory, normalizeInventoryItem);
  out.coins = mergeRecord(raw.coins, defaultCoins() as unknown as Rec);
  out.overrides = normalizeOverrides(raw.overrides);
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
