import type { CharacterCreation } from '../domain/character-builder/contract.ts';

// ── Ability Scores ────────────────────────────────────────────────────────────

export type Ability5e = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export const ABILITY_LABELS: Record<Ability5e, string> = {
  str: 'Força', dex: 'Destreza', con: 'Constituição',
  int: 'Inteligência', wis: 'Sabedoria', cha: 'Carisma',
};
export const ABILITY_SHORT: Record<Ability5e, string> = {
  str: 'FOR', dex: 'DES', con: 'CON', int: 'INT', wis: 'SAB', cha: 'CAR',
};
export const ABILITIES: Ability5e[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export type CharacterAbilities = Record<Ability5e, number>;

// ── Skills (18 standard D&D 5e) ───────────────────────────────────────────────

export type Skill5e =
  | 'acrobatics' | 'animalHandling' | 'arcana' | 'athletics'
  | 'deception' | 'history' | 'insight' | 'intimidation'
  | 'investigation' | 'medicine' | 'nature' | 'perception'
  | 'performance' | 'persuasion' | 'religion' | 'sleightOfHand'
  | 'stealth' | 'survival';

export interface SkillDef { id: Skill5e; label: string; ability: Ability5e }

export const SKILL_LIST: SkillDef[] = [
  { id: 'athletics',      label: 'Atletismo',       ability: 'str' },
  { id: 'acrobatics',     label: 'Acrobacia',        ability: 'dex' },
  { id: 'sleightOfHand',  label: 'Prestidigitação',  ability: 'dex' },
  { id: 'stealth',        label: 'Furtividade',      ability: 'dex' },
  { id: 'arcana',         label: 'Arcanismo',        ability: 'int' },
  { id: 'history',        label: 'História',         ability: 'int' },
  { id: 'investigation',  label: 'Investigação',     ability: 'int' },
  { id: 'nature',         label: 'Natureza',         ability: 'int' },
  { id: 'religion',       label: 'Religião',         ability: 'int' },
  { id: 'animalHandling', label: 'Adestramento',     ability: 'wis' },
  { id: 'insight',        label: 'Intuição',         ability: 'wis' },
  { id: 'medicine',       label: 'Medicina',         ability: 'wis' },
  { id: 'perception',     label: 'Percepção',        ability: 'wis' },
  { id: 'survival',       label: 'Sobrevivência',    ability: 'wis' },
  { id: 'deception',      label: 'Enganação',        ability: 'cha' },
  { id: 'intimidation',   label: 'Intimidação',      ability: 'cha' },
  { id: 'performance',    label: 'Atuação',          ability: 'cha' },
  { id: 'persuasion',     label: 'Persuasão',        ability: 'cha' },
];

export interface SkillEntry { proficient: boolean; expertise: boolean }
export type CharacterSkills = Record<Skill5e, SkillEntry>;

// ── Attacks ───────────────────────────────────────────────────────────────────

export interface Attack {
  id: string;
  name: string;
  bonus: string;       // "+5", "STR+prof"
  damage: string;      // "1d8+3"
  damageType: string;
  range: string;
  notes: string;
  // 'item:<id do inventário>' = gerado pela calculadora a partir de uma arma equipada
  source?: string;
  // Dano com as duas mãos (arma versátil), só em ataques automáticos
  versatileDamage?: string;
}

// ── Spells ────────────────────────────────────────────────────────────────────

export const SPELL_SCHOOLS = [
  'Abjuração', 'Adivinhação', 'Conjuração', 'Encantamento',
  'Evocação', 'Ilusão', 'Necromancia', 'Transmutação',
] as const;

export type SpellAttack = 'none' | 'melee' | 'ranged';

export interface Spell {
  id: string;
  name: string;
  level: number;        // 0 = truque
  school: string;
  castingTime: string;
  range: string;
  target: string;
  components: string;   // "V, S, M"
  material: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  prepared: boolean;
  attack: SpellAttack;
  damage: string;
  damageType: string;
  // Somado por círculo acima do nível da magia (dano, ou cura se não houver dano); ex. "1d6", "5"
  higherLevelDice: string;
  // Truque: dados ×2/×3/×4 nos níveis 5/11/17
  cantripScaling: boolean;
  save: Ability5e | '';
  saveEffect: string;
  healing: string;
  addModifier: boolean;
  description: string;
  higherLevels: string;
  classes: string[];
  srdIndex?: string;
}

export function createBlankSpell(): Spell {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: 'Nova Magia', level: 1, school: 'Evocação',
    castingTime: '1 ação', range: '', target: '',
    components: 'V, S', material: '',
    duration: 'Instantânea', concentration: false, ritual: false, prepared: true,
    attack: 'none', damage: '', damageType: '',
    higherLevelDice: '', cantripScaling: false,
    save: '', saveEffect: '',
    healing: '', addModifier: false,
    description: '', higherLevels: '',
    classes: [],
  };
}

// ── Features (características, talentos) ──────────────────────────────────────

export const FEATURE_SOURCES = ['Classe', 'Subclasse', 'Raça', 'Talento', 'Antecedente', 'Outro'] as const;
export type FeatureSource = typeof FEATURE_SOURCES[number];

export interface Feature {
  id: string;
  name: string;
  source: FeatureSource;
  description: string;
  // Presente = gerada pela calculadora (classe, raça, antecedente, talento); trocada a cada recálculo
  autoId?: string;
}

// ── Conditions (15 SRD) ───────────────────────────────────────────────────────

export type Condition5e =
  | 'blinded' | 'charmed' | 'deafened' | 'exhaustion'
  | 'frightened' | 'grappled' | 'incapacitated' | 'invisible'
  | 'paralyzed' | 'petrified' | 'poisoned' | 'prone'
  | 'restrained' | 'stunned' | 'unconscious';

export const CONDITIONS: Condition5e[] = [
  'blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled',
  'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone',
  'restrained', 'stunned', 'unconscious',
];

export const CONDITION_LABELS: Record<Condition5e, string> = {
  blinded: 'Cego', charmed: 'Enfeitiçado', deafened: 'Surdo',
  exhaustion: 'Exaustão', frightened: 'Amedrontado', grappled: 'Agarrado',
  incapacitated: 'Incapacitado', invisible: 'Invisível', paralyzed: 'Paralisado',
  petrified: 'Petrificado', poisoned: 'Envenenado', prone: 'Caído',
  restrained: 'Contido', stunned: 'Atordoado', unconscious: 'Inconsciente',
};

// Descrição mecânica curta de cada condição (SRD) — usada em tooltips (title) para
// que o mestre/jogador não precise abrir um livro à parte para lembrar o efeito
export const CONDITION_DESCRIPTIONS: Record<Condition5e, string> = {
  blinded: 'Não pode ver; falha automaticamente em testes que exijam visão. Ataques contra a criatura têm vantagem; os dela têm desvantagem.',
  charmed: 'Não pode atacar o enfeitiçador nem alvejá-lo com efeitos nocivos. O enfeitiçador tem vantagem em testes sociais contra ela.',
  deafened: 'Não pode ouvir; falha automaticamente em testes que exijam audição.',
  exhaustion: 'Níveis acumulativos (1-6): penalidades crescentes em testes, velocidade, HP máximo, até a morte no nível 6.',
  frightened: 'Desvantagem em testes e ataques enquanto a fonte do medo estiver visível; não pode se aproximar dela voluntariamente.',
  grappled: 'Velocidade 0; termina se quem agarrou for incapacitado ou a criatura sair do alcance.',
  incapacitated: 'Não pode realizar ações nem reações.',
  invisible: 'Impossível de ver sem magia ou sentido especial; ataques dela têm vantagem, ataques contra ela têm desvantagem.',
  paralyzed: 'Incapacitada, não pode se mover ou falar; falha automaticamente em testes de FOR/DES; ataques contra ela acertam automaticamente e são críticos a até 1,5 m.',
  petrified: 'Transformada em substância sólida (pedra); incapacitada, não sabe de nada ao redor; resistente a todo dano; imune a veneno e doença.',
  poisoned: 'Desvantagem em jogadas de ataque e testes de habilidade.',
  prone: 'Só pode se arrastar ou gastar metade do movimento para ficar em pé; desvantagem em ataques; ataques corpo a corpo contra ela têm vantagem (à distância, desvantagem).',
  restrained: 'Velocidade 0; desvantagem em ataques e testes de DES (salvaguardas); ataques contra a criatura têm vantagem.',
  stunned: 'Incapacitada, não pode se mover, fala titubeante; falha automaticamente em testes de FOR/DES; ataques contra ela têm vantagem.',
  unconscious: 'Incapacitada, não pode se mover ou falar, larga o que segura, cai prona; falha automaticamente em testes de FOR/DES; ataques contra ela têm vantagem e são críticos a até 1,5 m.',
};

// ── Class Resources ───────────────────────────────────────────────────────────

export interface ClassResource {
  id: string;
  name: string;
  current: number;
  max: number;
  rechargeOn: 'short' | 'long' | 'dawn' | 'other';
  description: string;
  // Presente = recurso automático da classe (ex. 'rage', 'ki'); o máximo vem da calculadora
  autoId?: string;
}

// ── Spell Slots ───────────────────────────────────────────────────────────────

export type SpellSlotLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type SpellSlots = Record<SpellSlotLevel, { max: number; used: number }>;

// ── Default factories ─────────────────────────────────────────────────────────

export function defaultSpellSlots(): SpellSlots {
  return {
    1: { max: 0, used: 0 }, 2: { max: 0, used: 0 }, 3: { max: 0, used: 0 },
    4: { max: 0, used: 0 }, 5: { max: 0, used: 0 }, 6: { max: 0, used: 0 },
    7: { max: 0, used: 0 }, 8: { max: 0, used: 0 }, 9: { max: 0, used: 0 },
  };
}

export function defaultSkills(): CharacterSkills {
  const s = {} as CharacterSkills;
  for (const sk of SKILL_LIST) s[sk.id] = { proficient: false, expertise: false };
  return s;
}

export function defaultSavingThrows(): Record<Ability5e, boolean> {
  return { str: false, dex: false, con: false, int: false, wis: false, cha: false };
}

// ── Build (escolhas), inventário e ajustes manuais ────────────────────────────

export type AsiChoice =
  | { kind: 'asi'; bonuses: Partial<Record<Ability5e, number>> }
  | { kind: 'feat'; featId: string };

export interface CharacterBuild {
  classId: string | null;
  subclassId: string | null;
  raceId: string | null;
  subraceId: string | null;
  backgroundId: string | null;
  // Valores antes de bônus raciais e de aumento de atributo
  baseAbilities: CharacterAbilities;
  // Chave = nível (texto) em que o aumento foi escolhido
  asi: Record<string, AsiChoice>;
  // Talentos ganhos fora de aumento de atributo
  featIds: string[];
  // featureId → ids das opções escolhidas (Estilo de Luta, Especialização…)
  featureChoices: Record<string, string[]>;
  classSkills: Skill5e[];
  // Meio-elfo: os dois atributos que ganham +1 à escolha
  raceAbilityChoices: Ability5e[];
  // Proficiências que a calculadora marcou (as outras são manuais e nunca são desmarcadas por ela)
  autoProfs: { saves: Ability5e[]; skills: Skill5e[]; expertise: Skill5e[] };
  legacyProfs?: CharacterBuild['autoProfs'];
}

export interface InventoryItem {
  id: string;
  // null = item livre (fora do catálogo)
  itemId: string | null;
  name: string;
  qty: number;
  equipped: boolean;
  attuned: boolean;
  notes: string;
}

export interface Coins { pc: number; pp: number; pe: number; po: number; pl: number }

// 'hpMax' | 'armorClass' | 'initiative' | 'speed' | 'proficiencyBonus' | 'spellSaveDC' |
// 'spellAttackBonus' | `slot:${1-9}` | `ability:${Ability5e}` | `resource:${autoId}` |
// `attack:${invId}:bonus` | `attack:${invId}:damage`
export type OverrideKey = string;

// O valor ajustado fica no próprio campo; autoAck = valor automático que o usuário já viu.
export interface Override { autoAck: number | string }

export function defaultCoins(): Coins {
  return { pc: 0, pp: 0, pe: 0, po: 0, pl: 0 };
}

export function defaultBuild(): CharacterBuild {
  return {
    classId: null, subclassId: null, raceId: null, subraceId: null, backgroundId: null,
    baseAbilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    asi: {}, featIds: [], featureChoices: {}, classSkills: [],
    raceAbilityChoices: [], autoProfs: { saves: [], skills: [], expertise: [] },
  };
}

// ── Character ─────────────────────────────────────────────────────────────────

export interface Character {
  id: string;
  worldId: string;
  playerName: string;
  // 4 dígitos; com PIN o personagem aparece na lista de entrada da sessão. Nunca enviado a guests.
  pin?: string;
  avatarId?: string;
  // Basic
  name: string;
  race: string;
  class: string;
  subclass: string;
  level: number;
  background: string;
  alignment: string;
  experience: number;
  // Combat
  hpMax: number;
  hpCurrent: number;
  hpTemp: number;
  armorClass: number;
  initiative: number;
  speed: number;
  proficiencyBonus: number;
  inspiration: boolean;
  deathSaves: { successes: number; failures: number };
  conditions: Condition5e[];
  exhaustionLevel: number;
  // Abilities & skills
  abilities: CharacterAbilities;
  savingThrows: Record<Ability5e, boolean>;
  skills: CharacterSkills;
  // Attacks
  attacks: Attack[];
  // Spells
  spellcastingAbility: Ability5e | '';
  spellSaveDC: number;
  spellAttackBonus: number;
  spellSlots: SpellSlots;
  spells: Spell[];
  // Class resources
  classResources: ClassResource[];
  features: Feature[];
  // Escolhas (null = ficha livre, sem calculadora), inventário e ajustes manuais
  build: CharacterBuild | null;
  inventory: InventoryItem[];
  coins: Coins;
  overrides: Record<OverrideKey, Override>;
  // Criação guiada: reserva do mestre para o jogador criar no celular, ou recibo da conclusão
  creation?: CharacterCreation;
  // Notes
  personality: string;
  ideals: string;
  bonds: string;
  flaws: string;
  appearance: string;
  backstory: string;
  notes: string;
  // Meta
  createdAt: string;
  updatedAt: string;
}

export function createDefaultCharacter(worldId: string): Character {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2),
    worldId,
    playerName: '',
    name: 'Novo Personagem',
    race: '',
    class: '',
    subclass: '',
    level: 1,
    background: '',
    alignment: '',
    experience: 0,
    hpMax: 10,
    hpCurrent: 10,
    hpTemp: 0,
    armorClass: 10,
    initiative: 0,
    speed: 30,
    proficiencyBonus: 2,
    inspiration: false,
    deathSaves: { successes: 0, failures: 0 },
    conditions: [],
    exhaustionLevel: 0,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    savingThrows: defaultSavingThrows(),
    skills: defaultSkills(),
    attacks: [],
    spellcastingAbility: '',
    spellSaveDC: 0,
    spellAttackBonus: 0,
    spellSlots: defaultSpellSlots(),
    spells: [],
    classResources: [],
    features: [],
    build: null,
    inventory: [],
    coins: defaultCoins(),
    overrides: {},
    personality: '',
    ideals: '',
    bonds: '',
    flaws: '',
    appearance: '',
    backstory: '',
    notes: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

// Personagem criado agora: já nasce com escolhas vazias (calculadora ligada). createDefaultCharacter
// continua com build null porque também serve de molde para fichas antigas (normalizeCharacter).
export function createNewCharacter(worldId: string): Character {
  return { ...createDefaultCharacter(worldId), build: defaultBuild() };
}

// ── Derived helpers ───────────────────────────────────────────────────────────

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function profBonus(level: number): number {
  return Math.ceil(level / 4) + 1;
}

export function skillMod(char: Character, skillId: Skill5e): number {
  const def = SKILL_LIST.find(s => s.id === skillId)!;
  const base = abilityMod(char.abilities[def.ability]);
  const entry = char.skills[skillId];
  const pb = char.proficiencyBonus;
  if (entry.expertise) return base + pb * 2;
  if (entry.proficient) return base + pb;
  return base;
}

export function savingThrowMod(char: Character, ability: Ability5e): number {
  const base = abilityMod(char.abilities[ability]);
  return char.savingThrows[ability] ? base + char.proficiencyBonus : base;
}

export function formatMod(n: number): string {
  return n >= 0 ? `+${n}` : String(n);
}
