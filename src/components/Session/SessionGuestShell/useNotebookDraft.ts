import { useCallback, useEffect, useRef, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { resolveNotebookOnJoin, NOTEBOOK_MAX_CHARS } from '../../../session/notebook';
import { loadNotebookDraft, saveNotebookDraft, clearNotebookDraft } from '../../../session/guestCredentials';

const SAVE_DELAY_MS = 1000;

export type NotebookStatus = 'saved' | 'saving' | 'offline';

// O rascunho fica no sessionStorage até o host confirmar a gravação: sobrevive a tela bloqueada,
// queda de conexão e F5, e é reenviado quando o host manda o caderno de novo na (re)entrada
export function useNotebookDraft(): { text: string; setText: (t: string) => void; status: NotebookStatus; ready: boolean } {
  const { session, sendNotebook } = useSessionStore();
  const characterId = session.myCharacterId;
  const online = session.connectionStatus === 'connected';
  const [text, setTextState] = useState('');
  const [pending, setPending] = useState(false);
  const revRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textRef = useRef('');

  const flush = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    sendNotebook(textRef.current, revRef.current);
  }, [sendNotebook]);

  // Caderno chegou do host (entrada ou reconexão)
  useEffect(() => {
    if (!characterId || !session.notebook) return;
    const draft = loadNotebookDraft(sessionStorage, characterId);
    const resolved = resolveNotebookOnJoin(session.notebook.text, draft, characterId);
    revRef.current = Math.max(revRef.current, draft?.rev ?? 0);
    textRef.current = resolved.text;
    setTextState(resolved.text);
    setPending(resolved.resend);
    if (resolved.resend) flush();
  }, [session.notebook, characterId, flush]);

  // Confirmação do host — ack 0 significa "nenhuma ainda" (ex.: logo após um F5), nunca "tudo salvo"
  useEffect(() => {
    if (!characterId || session.notebookAckRev === 0 || session.notebookAckRev < revRef.current) return;
    clearNotebookDraft(sessionStorage, characterId);
    setPending(false);
  }, [session.notebookAckRev, characterId]);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const setText = useCallback((value: string) => {
    if (!characterId) return;
    const next = value.slice(0, NOTEBOOK_MAX_CHARS);
    revRef.current += 1;
    textRef.current = next;
    setTextState(next);
    setPending(true);
    saveNotebookDraft(sessionStorage, { characterId, text: next, rev: revRef.current });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, SAVE_DELAY_MS);
  }, [characterId, flush]);

  const status: NotebookStatus = !online ? (pending ? 'offline' : 'saved') : pending ? 'saving' : 'saved';
  return { text, setText, status, ready: Boolean(characterId && session.notebook) };
}
