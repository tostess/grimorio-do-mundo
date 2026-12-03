import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Content } from '../../../rules/content';
import type {
  BuilderChange, BuilderChoiceChange, BuilderDraft, EvaluateResult, Impact, TablePolicy,
} from '../../../domain/character-builder/contract';
import { changeBuilderChoice, evaluateBuilder, newDraft } from '../../../domain/character-builder/engine';
import { isStale } from './pages';

export interface LastChange { changes: BuilderChange[]; impacts: Impact[]; names: Record<string, string> }

// Nome exibível de um id removido: procura nas opções da avaliação anterior
function namesFrom(prev: EvaluateResult, changes: BuilderChange[]): Record<string, string> {
  const out: Record<string, string> = {};
  const lists = [prev.classOptions, prev.subclassOptions, prev.raceOptions, prev.subraceOptions, prev.backgroundOptions,
    ...prev.requirements.map(r => r.options)];
  for (const c of changes) {
    for (const id of [...c.removedIds, ...c.restoredIds]) {
      for (const list of lists) {
        const o = list.find(x => x.ref.id === id);
        if (o) { out[id] = o.name; break; }
      }
    }
  }
  return out;
}

export function useBuilder(opts: {
  content: Content | null;
  policy: TablePolicy | null;
  initialDraft: BuilderDraft | null;
  draftId: string;
  onDraft?: (draft: BuilderDraft) => void;
}) {
  const { content, policy, onDraft } = opts;
  const [draft, setDraft] = useState<BuilderDraft | null>(opts.initialDraft);
  const [result, setResult] = useState<EvaluateResult | null>(null);
  const [lastChange, setLastChange] = useState<LastChange | null>(null);
  const onDraftRef = useRef(onDraft);
  onDraftRef.current = onDraft;

  // Primeira avaliação (e reavaliação quando política/catálogo mudam): o rascunho guardado é revalidado
  useEffect(() => {
    if (!content || !policy) return;
    const base = draft ?? newDraft(policy, content, opts.draftId);
    const r = evaluateBuilder({ requestId: `init-${base.revision}`, draft: base, policy }, content);
    setResult(r);
    setDraft(r.draft);
    if (r.changes.length > 0) setLastChange({ changes: r.changes, impacts: [], names: {} });
    onDraftRef.current?.(r.draft);
  }, [content, policy]);

  const change = useCallback((c: BuilderChoiceChange) => {
    if (!content || !policy || !result) return;
    const next = changeBuilderChoice(result.draft, c, policy, content, `rev-${result.draft.revision + 1}`);
    setResult(prev => (isStale(prev, next) ? prev : next));
    setDraft(next.draft);
    if (c.kind !== 'step') {
      setLastChange(next.changes.length + next.impacts.length > 0
        ? { changes: next.changes, impacts: next.impacts, names: { ...namesFrom(next, next.changes), ...namesFrom(result, next.changes) } }
        : null);
    }
    onDraftRef.current?.(next.draft);
  }, [content, policy, result]);

  const dismissChange = useCallback(() => setLastChange(null), []);

  const status = useMemo(() => {
    if (!policy) return 'no-policy' as const;
    if (!content) return 'loading' as const;
    return 'ready' as const;
  }, [content, policy]);

  return { draft, result, change, lastChange, dismissChange, status };
}
