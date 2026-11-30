import type { PeerInfo } from '../types/session';

export const NOTEBOOK_MAX_CHARS = 50_000;

// Rascunho do caderno guardado no aparelho até o host confirmar a gravação
export interface NotebookDraft {
  characterId: string;
  text: string;
  rev: number;
}

// Host: o caderno gravado é sempre o do personagem vinculado ao remetente — nunca um id vindo da mensagem
export function acceptNotebookSave(peer: PeerInfo | undefined, text: string): { characterId: string; text: string } | null {
  if (!peer || !peer.connected || !peer.characterId) return null;
  return { characterId: peer.characterId, text: text.slice(0, NOTEBOOK_MAX_CHARS) };
}

// Guest: ao (re)entrar, um rascunho não confirmado do mesmo personagem vence o texto do host
export function resolveNotebookOnJoin(
  hostText: string,
  draft: NotebookDraft | null,
  characterId: string,
): { text: string; resend: boolean } {
  if (draft && draft.characterId === characterId) return { text: draft.text, resend: true };
  return { text: hostText, resend: false };
}

// Estado do caderno do guest. Vive no store (não no componente): remontar o painel — recolher a
// seção no PC ou girar o celular e trocar de layout — não pode voltar ao texto da entrada nem
// reiniciar o rev, senão a próxima letra sobrescreve no mestre o que já tinha sido salvo.
export interface NotebookLocal {
  characterId: string;
  text: string;
  rev: number;
  ackRev: number;
}

export function notebookOnJoin(
  local: NotebookLocal | null,
  hostText: string,
  draft: NotebookDraft | null,
  characterId: string,
): { local: NotebookLocal; resend: boolean } {
  const prev = local && local.characterId === characterId ? local : null;
  const resolved = resolveNotebookOnJoin(hostText, draft, characterId);
  const rev = Math.max(prev?.rev ?? 0, resolved.resend && draft ? draft.rev : 0);
  const ackRev = resolved.resend ? Math.min(prev?.ackRev ?? 0, rev - 1) : rev;
  return { local: { characterId, text: resolved.text, rev, ackRev }, resend: resolved.resend };
}

export function notebookOnEdit(local: NotebookLocal, text: string): NotebookLocal {
  return { ...local, text: text.slice(0, NOTEBOOK_MAX_CHARS), rev: local.rev + 1 };
}

export function notebookOnAck(local: NotebookLocal, rev: number): { local: NotebookLocal; clearDraft: boolean } {
  const ackRev = Math.max(local.ackRev, rev);
  return { local: { ...local, ackRev }, clearDraft: ackRev >= local.rev };
}

export function isNotebookPending(local: NotebookLocal): boolean {
  return local.rev > local.ackRev;
}
