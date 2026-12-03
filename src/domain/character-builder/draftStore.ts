// Rascunho do guia guardado no aparelho (localStorage no celular, via guestStorage(); localStorage no PC do
// mestre). Sobrevive a fechar a tela e a quedas de conexão. Nunca guarda PIN nem números derivados.
import type { BuilderDraft } from './contract.ts';
import { sanitizeDraft } from './engine.ts';

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export type SubmissionState =
  | { status: 'sending'; submissionId: string; sentAt: string }
  | { status: 'rejected'; submissionId: string; reason: string; messages: string[] };

export interface StoredBuilder {
  schemaVersion: 1;
  draft: BuilderDraft;
  submission: SubmissionState | null;
  savedAt: string;
}

const PREFIX = 'grimorio_builder_v1_';

// Escopo: jogador = código da sessão + personagem reservado; mestre = mundo
export const playerScope = (hostId: string, characterId: string) => `player:${hostId.toLowerCase()}:${characterId}`;
export const masterScope = (worldId: string) => `master:${worldId}`;

function parseSubmission(raw: unknown): SubmissionState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.submissionId !== 'string' || r.submissionId.length > 80) return null;
  if (r.status === 'sending' && typeof r.sentAt === 'string') return { status: 'sending', submissionId: r.submissionId, sentAt: r.sentAt };
  if (r.status === 'rejected' && typeof r.reason === 'string') {
    const messages = Array.isArray(r.messages) ? r.messages.filter((m): m is string => typeof m === 'string').slice(0, 20) : [];
    return { status: 'rejected', submissionId: r.submissionId, reason: r.reason, messages };
  }
  return null;
}

export function loadBuilder(s: KV, scope: string): StoredBuilder | null {
  const raw = s.getItem(PREFIX + scope);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (data.schemaVersion !== 1 || typeof data.draft !== 'object' || data.draft === null) return null;
    return {
      schemaVersion: 1,
      draft: sanitizeDraft(data.draft),
      submission: parseSubmission(data.submission),
      savedAt: typeof data.savedAt === 'string' ? data.savedAt : '',
    };
  } catch {
    return null;
  }
}

export function saveBuilder(s: KV, scope: string, stored: Omit<StoredBuilder, 'schemaVersion' | 'savedAt'>, now = new Date()): void {
  try {
    s.setItem(PREFIX + scope, JSON.stringify({ schemaVersion: 1, draft: sanitizeDraft(stored.draft), submission: stored.submission, savedAt: now.toISOString() }));
  } catch (err) {
    console.warn('[Guia] não foi possível salvar o rascunho:', err);
  }
}

export function clearBuilder(s: KV, scope: string): void {
  s.removeItem(PREFIX + scope);
}

export function newSubmissionId(random: () => number = Math.random): string {
  return `sub_${Date.now().toString(36)}${Math.floor(random() * 1e9).toString(36)}`;
}
