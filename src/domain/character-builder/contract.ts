// Contrato do guia de criação de personagem (nível 1, D&D 5e 2014 / SRD 5.1).
// Tipos puros: sem React, DOM, rede ou banco. O motor (engine.ts) recebe escolhas e devolve
// opções, requisitos, validações e prévia; a interface só mostra o que vem daqui.
import type { Character, CharacterAbilities } from '../../types/character.ts';

export const BUILDER_SCHEMA_VERSION = 1;

export type Ruleset = 'dnd5e-2014';
export type Coverage = 'validated' | 'reference_only' | 'awaiting_authorized_source';

export type ContentRefKind =
  | 'class' | 'subclass' | 'race' | 'subrace' | 'background'
  | 'skill' | 'feature' | 'trait' | 'feat' | 'language' | 'tool' | 'item' | 'spell'
  | 'option' | 'package' | 'ability';

export interface ContentRef { kind: ContentRefKind; id: string }

export type Goal = 'protect' | 'magic' | 'investigate' | 'social' | 'unsure';

export const STEPS = [
  'idea', 'class', 'ancestry', 'background', 'abilities',
  'skills', 'equipment', 'spells', 'details', 'review', 'first_turn',
] as const;
export type Step = typeof STEPS[number];

export type AbilityMethod = 'standard_array' | 'point_buy';

export interface TablePolicy {
  schemaVersion: 1;
  ruleset: Ruleset;
  policyVersion: string;
  startingLevel: 1;
  abilityMethod: AbilityMethod;
  equipmentMethod: 'starting_packages';
  allowedSources: string[];
  creationAllowed: boolean;
}

export interface BuilderDraft {
  schemaVersion: 1;
  draftId: string;
  revision: number;
  ruleset: Ruleset;
  policyVersion: string;
  catalogVersion: string;
  currentStep: Step;
  name: string;
  goal: Goal | null;
  // Texto livre do jogador sobre o herói: só alimenta sugestões por palavra-chave
  concept: string;
  classId: string | null;
  subclassId: string | null;
  raceId: string | null;
  subraceId: string | null;
  backgroundId: string | null;
  // Valores antes dos bônus raciais
  baseAbilities: CharacterAbilities | null;
  // requisito estável → ids escolhidos
  selections: Record<string, string[]>;
  // Escolhas que deixaram de valer depois de trocar algo anterior; voltam se a opção voltar a valer
  parked: Record<string, string[]>;
  // Texto livre da etapa Detalhes (opcional); o alinhamento é um requisito ('details:alignment')
  story: BuilderStory;
}

export interface BuilderStory {
  personality: string;
  ideals: string;
  bonds: string;
  flaws: string;
  appearance: string;
}
export type StoryField = keyof BuilderStory;
export const EMPTY_STORY: BuilderStory = { personality: '', ideals: '', bonds: '', flaws: '', appearance: '' };

export interface Explanation {
  short: string;
  detail: string;
  termIds: string[];
}

export interface BuilderOption {
  ref: ContentRef;
  name: string;
  sourceId: string;
  ruleset: Ruleset;
  sourceRef: string;
  coverage: Coverage;
  available: boolean;
  reasons: string[];
  explanation: Explanation;
}

export type RequirementStatus = 'missing' | 'complete' | 'invalid';

export interface ChoiceRequirement {
  id: string;
  step: Step;
  title: string;
  min: number;
  max: number;
  selectedIds: string[];
  options: BuilderOption[];
  status: RequirementStatus;
  explanation: Explanation;
}

export type IssueSeverity = 'hint' | 'warning' | 'error';

export interface BuilderIssue {
  code: string;
  severity: IssueSeverity;
  step: Step;
  requirementId: string | null;
  message: string;
  correction: string | null;
}

export interface BuilderChange {
  requirementId: string;
  keptIds: string[];
  removedIds: string[];
  restoredIds: string[];
  reason: string;
}

export interface Gain { ref: ContentRef; name: string; from: string; explanation: Explanation }
export interface FutureGain { ref: ContentRef; name: string; level: number; explanation: Explanation }

export interface Recommendation { ref: ContentRef; rank: number; reasons: string[] }

// Medalhas (1 = ouro, 2 = prata, 3 = bronze): melhor combinação de raça/sub-raça para a classe
export interface Ranking { ref: ContentRef; rank: 1 | 2 | 3; reasons: string[] }

export interface Comparison {
  ref: ContentRef;
  name: string;
  strengths: string[];
  management: string[];
  typicalTurn: string[];
  whenOther: string;
}

export interface Impact {
  field: string;
  label: string;
  before: number | string | null;
  after: number | string | null;
}

export type FirstTurnAction = 'move' | 'attack' | 'cast' | 'help' | 'bonus';

export interface FirstTurnEntry {
  action: FirstTurnAction;
  label: string;
  available: boolean;
  // Rolagem de ensaio (local, nada vai à mesa): rótulo + notação
  rolls: { label: string; notation: string }[];
  explanation: Explanation;
}

export interface EvaluateResult {
  schemaVersion: 1;
  requestId: string;
  evaluatedRevision: number;
  policyVersion: string;
  catalogVersion: string;
  status: 'ready' | 'incomplete' | 'unavailable';
  draft: BuilderDraft;
  // Opções das escolhas principais (classe, raça, sub-raça, antecedente)
  classOptions: BuilderOption[];
  subclassOptions: BuilderOption[];
  raceOptions: BuilderOption[];
  subraceOptions: BuilderOption[];
  backgroundOptions: BuilderOption[];
  requirements: ChoiceRequirement[];
  automaticGains: Gain[];
  futureGains: FutureGain[];
  recommendations: Recommendation[];
  // Raças e sub-raças que melhor somam nos atributos prioritários da classe (vazio sem classe)
  raceRanking: Ranking[];
  subraceRanking: Ranking[];
  comparisons: Comparison[];
  issues: BuilderIssue[];
  changes: BuilderChange[];
  // Ficha materializada pelas regras da ficha (applyBuild); null sem classe
  preview: Character | null;
  impacts: Impact[];
  firstTurn: FirstTurnEntry[];
  canSubmit: boolean;
}

// Mudança tipada: nunca caminho arbitrário
export type BuilderChoiceChange =
  | { kind: 'name'; value: string }
  | { kind: 'goal'; value: Goal | null }
  | { kind: 'concept'; value: string }
  | { kind: 'class'; id: string | null }
  | { kind: 'subclass'; id: string | null }
  | { kind: 'race'; id: string | null }
  | { kind: 'subrace'; id: string | null }
  | { kind: 'background'; id: string | null }
  | { kind: 'abilities'; value: CharacterAbilities | null }
  | { kind: 'select'; requirementId: string; ids: string[] }
  | { kind: 'story'; field: StoryField; value: string }
  | { kind: 'step'; value: Step };

export type FinalizeResult =
  | { ok: true; character: Character; result: EvaluateResult }
  | { ok: false; issues: BuilderIssue[]; result: EvaluateResult };

// Estado da criação gravado na ficha
export type CreationStatus = 'reserved' | 'complete';
export interface CharacterCreation {
  status: CreationStatus;
  guided: boolean;
  policy: TablePolicy | null;
  // Recibo do envio do celular: repetir o mesmo id não regrava nem duplica
  submissionId: string | null;
  completedAt: string | null;
}
