// Sequência de telas do guia (uma decisão por tela), derivada da avaliação do motor.
// Puro: a interface não inventa requisitos, só ordena os que o motor devolveu.
import type { EvaluateResult, Step } from '../../../domain/character-builder/contract.ts';

export type PageKind = 'goal' | 'name' | 'class' | 'race' | 'background' | 'abilities' | 'story' | 'requirement' | 'review' | 'first_turn';

export interface Page {
  key: string;
  kind: PageKind;
  step: Step;
  requirementId: string | null;
  title: string;
  // done = já decidido; pending = falta; optional = só informativa
  state: 'done' | 'pending' | 'optional';
}

export const STEP_LABELS: Record<Step, string> = {
  idea: 'Ideia', class: 'Classe', ancestry: 'Raça', background: 'Antecedente', abilities: 'Atributos',
  skills: 'Perícias', equipment: 'Equipamento', spells: 'Magias', details: 'Detalhes', review: 'Revisão', first_turn: 'Primeiro turno',
};

const ORDER: Step[] = ['idea', 'class', 'ancestry', 'background', 'abilities', 'skills', 'equipment', 'spells', 'details', 'review', 'first_turn'];

export function buildPages(r: EvaluateResult): Page[] {
  const d = r.draft;
  const pages: Page[] = [];
  const reqPages = (step: Step) => r.requirements.filter(x => x.step === step).forEach(x => pages.push({
    key: `req:${x.id}`, kind: 'requirement', step, requirementId: x.id, title: x.title,
    state: x.status === 'complete' ? 'done' : 'pending',
  }));
  const abilityError = r.issues.some(i => i.step === 'abilities' && i.severity === 'error' && i.requirementId === null);
  for (const step of ORDER) {
    switch (step) {
      case 'idea':
        pages.push({ key: 'goal', kind: 'goal', step, requirementId: null, title: 'O que você quer fazer bem?', state: d.goal ? 'done' : 'pending' });
        pages.push({ key: 'name', kind: 'name', step, requirementId: null, title: 'Nome e ideia do herói', state: d.name.trim() ? 'done' : 'pending' });
        break;
      case 'class':
        pages.push({ key: 'class', kind: 'class', step, requirementId: null, title: 'Classe', state: d.classId ? 'done' : 'pending' });
        reqPages(step);
        break;
      case 'ancestry':
        pages.push({ key: 'race', kind: 'race', step, requirementId: null, title: 'Raça', state: d.raceId ? 'done' : 'pending' });
        reqPages(step);
        break;
      case 'background':
        pages.push({ key: 'background', kind: 'background', step, requirementId: null, title: 'Antecedente', state: d.backgroundId ? 'done' : 'pending' });
        reqPages(step);
        break;
      case 'abilities':
        pages.push({ key: 'abilities', kind: 'abilities', step, requirementId: null, title: 'Atributos', state: d.baseAbilities && !abilityError ? 'done' : 'pending' });
        reqPages(step);
        break;
      case 'details':
        reqPages(step);
        pages.push({ key: 'story', kind: 'story', step, requirementId: null, title: 'Personalidade e aparência', state: 'optional' });
        break;
      case 'review':
        pages.push({ key: 'review', kind: 'review', step, requirementId: null, title: 'Revisão', state: r.canSubmit ? 'done' : 'pending' });
        break;
      case 'first_turn':
        pages.push({ key: 'first_turn', kind: 'first_turn', step, requirementId: null, title: 'Ensaiar o primeiro turno', state: 'optional' });
        break;
      default:
        reqPages(step);
    }
  }
  return pages;
}

// Ao recalcular, a tela atual pode sumir (ex.: troca de classe tira as magias): fica na mais próxima
export function resolvePageIndex(pages: Page[], key: string, fallbackStep: Step): number {
  const exact = pages.findIndex(p => p.key === key);
  if (exact >= 0) return exact;
  const sameStep = pages.findIndex(p => p.step === fallbackStep);
  if (sameStep >= 0) return sameStep;
  const order = ORDER.indexOf(fallbackStep);
  const after = pages.findIndex(p => ORDER.indexOf(p.step) >= order);
  return after >= 0 ? after : 0;
}

export function stepProgress(pages: Page[]): { step: Step; label: string; done: boolean }[] {
  const steps = [...new Set(pages.map(p => p.step))];
  return steps.map(step => ({
    step, label: STEP_LABELS[step],
    // Etapa só com telas opcionais (ensaio do turno) não ganha ✓ sozinha
    done: pages.filter(p => p.step === step).every(p => p.state !== 'pending')
      && pages.some(p => p.step === step && p.state === 'done'),
  }));
}

// Resposta de avaliação velha (revisão anterior à atual) é descartada
export function isStale(current: EvaluateResult | null, incoming: EvaluateResult): boolean {
  return current !== null && incoming.evaluatedRevision < current.evaluatedRevision;
}
