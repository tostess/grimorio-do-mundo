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
