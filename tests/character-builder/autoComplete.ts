import { changeBuilderChoice, createPolicy, evaluateBuilder } from '../../src/domain/character-builder/engine.ts';
import type { BuilderDraft, EvaluateResult, TablePolicy } from '../../src/domain/character-builder/contract.ts';
import { srdContent } from './srdContent.ts';

const policy = createPolicy('standard_array');

// Completa um rascunho escolhendo as primeiras opções disponíveis (para varrer o catálogo)
export function autoComplete(draft: BuilderDraft, pol: TablePolicy = policy): EvaluateResult {
  let r = evaluateBuilder({ requestId: 'auto', draft, policy: pol }, srdContent());
  for (let i = 0; i < 30; i++) {
    const missing = r.requirements.find(x => x.status === 'missing');
    if (!missing) break;
    const ids = missing.options.filter(o => o.available && !missing.selectedIds.includes(o.ref.id)).map(o => o.ref.id);
    const pick = [...missing.selectedIds, ...ids].slice(0, missing.min);
    const change = missing.id === 'class:subclass' ? { kind: 'subclass' as const, id: pick[0] }
      : missing.id === 'race:subrace' ? { kind: 'subrace' as const, id: pick[0] }
      : { kind: 'select' as const, requirementId: missing.id, ids: pick };
    r = changeBuilderChoice(r.draft, change, pol, srdContent());
  }
  return r;
}

