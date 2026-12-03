// Host: decide um BUILDER_SUBMIT contra a ficha guardada. Puro (quem chama grava e responde).
// O personagem vem sempre da conexão; o rascunho só leva escolhas — números são recalculados aqui.
import type { Character } from '../types/character.ts';
import type { Content } from '../rules/content.ts';
import { catalogVersion, parsePolicy } from '../domain/character-builder/catalog.ts';
import { finalizeBuilder, sanitizeDraft } from '../domain/character-builder/engine.ts';

export type BuilderRejectReason = 'invalid' | 'not_reserved' | 'policy_changed' | 'catalog_changed' | 'unavailable' | 'error';

export type BuilderDecision =
  | { kind: 'saved'; character: Character; idempotent: boolean }
  | { kind: 'rejected'; reason: BuilderRejectReason; messages: string[] };

export interface BuilderSubmitInput {
  schemaVersion: unknown;
  submissionId: unknown;
  draft: unknown;
  policyVersion: unknown;
  catalogVersion: unknown;
}

const MAX_DRAFT_BYTES = 64_000;

export function isValidSubmissionId(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{4,80}$/.test(v);
}

export function decideBuilderSubmit(
  stored: Character,
  msg: BuilderSubmitInput,
  content: Content | null,
  now: Date = new Date(),
): BuilderDecision {
  const reject = (reason: BuilderRejectReason, messages: string[] = []): BuilderDecision => ({ kind: 'rejected', reason, messages });
  if (msg.schemaVersion !== 1 || !isValidSubmissionId(msg.submissionId)) return reject('invalid', ['Envio em formato desconhecido.']);
  const creation = stored.creation;
  // Repetição do mesmo envio (a confirmação se perdeu): responde de novo, sem regravar
  if (creation?.status === 'complete') {
    return creation.submissionId === msg.submissionId
      ? { kind: 'saved', character: stored, idempotent: true }
      : reject('not_reserved', ['Esta ficha já foi criada.']);
  }
  if (creation?.status !== 'reserved') return reject('not_reserved', ['O mestre não reservou esta ficha para criação guiada.']);
  const policy = parsePolicy(creation.policy);
  if (!policy) return reject('invalid', ['A reserva do mestre está sem regras válidas.']);
  if (!policy.creationAllowed) return reject('unavailable', ['O mestre ainda não liberou a criação.']);
  if (msg.policyVersion !== policy.policyVersion) return reject('policy_changed', ['O mestre mudou as regras da criação. Revise as escolhas.']);
  if (!content) return reject('unavailable', ['O conteúdo do livro não carregou no computador do mestre. Tente de novo.']);
  if (msg.catalogVersion !== catalogVersion(content)) return reject('catalog_changed', ['O catálogo do mestre mudou. Revise as escolhas.']);
  let size = 0;
  try { size = JSON.stringify(msg.draft ?? null).length; } catch { return reject('invalid'); }
  if (size > MAX_DRAFT_BYTES) return reject('invalid', ['Rascunho grande demais.']);
  const fin = finalizeBuilder(sanitizeDraft(msg.draft), policy, content, stored);
  if (!fin.ok) return reject('invalid', fin.issues.map(i => i.message).slice(0, 20));
  return {
    kind: 'saved',
    idempotent: false,
    character: {
      ...fin.character,
      updatedAt: now.toISOString(),
      creation: { status: 'complete', guided: true, policy, submissionId: msg.submissionId, completedAt: now.toISOString() },
    },
  };
}
