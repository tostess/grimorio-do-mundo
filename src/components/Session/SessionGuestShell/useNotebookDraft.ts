import { useSessionStore } from '../../../store/sessionContext';
import { isNotebookPending } from '../../../session/notebook';

export type NotebookStatus = 'saved' | 'saving' | 'offline';

// Texto, rev e confirmação vivem no store da sessão: o painel pode desmontar e remontar
// (seção recolhida no PC, celular girado trocando de layout) sem perder nem reverter nada
export function useNotebookDraft(): { text: string; setText: (t: string) => void; status: NotebookStatus; ready: boolean } {
  const { session, editNotebook } = useSessionStore();
  const nb = session.notebook && session.notebook.characterId === session.myCharacterId ? session.notebook : null;
  const online = session.connectionStatus === 'connected';
  const pending = nb ? isNotebookPending(nb) : false;
  const status: NotebookStatus = pending ? (online ? 'saving' : 'offline') : 'saved';
  return { text: nb?.text ?? '', setText: editNotebook, status, ready: Boolean(nb) };
}
