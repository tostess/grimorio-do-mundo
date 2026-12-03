import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { useContent } from '../../../rules/useContent';
import type { BuilderDraft } from '../../../domain/character-builder/contract';
import { catalogVersion, parsePolicy } from '../../../domain/character-builder/catalog';
import {
  clearBuilder, loadBuilder, newSubmissionId, playerScope, saveBuilder, type StoredBuilder,
} from '../../../domain/character-builder/draftStore';
import { guestStorage } from '../../../session/playerDevice';
import { CharacterBuilder, type SubmitState } from '../../Characters/CharacterBuilder/CharacterBuilder';
import styles from '../../Characters/CharacterBuilder/CharacterBuilder.module.css';

// Ficha reservada pelo mestre (creation.status 'reserved') → o jogador monta pelo guia.
// "Enviada" só aparece quando o mestre gravou: BUILDER_SAVED ou a ficha voltando completa com o
// mesmo submissionId (cobre a confirmação perdida numa queda). O rascunho fica no aparelho até lá.
export interface BuilderGate {
  active: boolean;
  confirmed: string | null;
  dismiss: () => void;
}

export function useBuilderGate(): BuilderGate {
  const { session } = useSessionStore();
  const sheet = session.mySheet;
  const creation = sheet?.creation;
  const scope = sheet && session.hostPeerId ? playerScope(session.hostPeerId, sheet.id) : null;
  const [confirmed, setConfirmed] = useState<string | null>(null);

  useEffect(() => {
    if (!scope || creation?.status !== 'complete' || !creation.submissionId) return;
    const stored = loadBuilder(guestStorage(), scope);
    if (stored?.submission?.submissionId === creation.submissionId) {
      clearBuilder(guestStorage(), scope);
      setConfirmed(sheet?.name ?? '');
    }
  }, [scope, creation?.status, creation?.submissionId, sheet?.name]);

  const dismiss = useCallback(() => setConfirmed(null), []);
  return { active: creation?.status === 'reserved' || confirmed !== null, confirmed, dismiss };
}

export function PlayerBuilder({ gate }: { gate: BuilderGate }) {
  const { session, submitBuilder, builderReply } = useSessionStore();
  const content = useContent();
  const sheet = session.mySheet;
  const hostId = session.hostPeerId;
  const policy = useMemo(() => parsePolicy(sheet?.creation?.policy ?? null), [sheet?.creation?.policy]);
  const scope = sheet && hostId ? playerScope(hostId, sheet.id) : null;
  const [stored, setStored] = useState<StoredBuilder | null>(() => (scope ? loadBuilder(guestStorage(), scope) : null));
  const storedRef = useRef(stored);
  storedRef.current = stored;
  const connected = session.connectionStatus === 'connected';

  const persist = useCallback((next: Omit<StoredBuilder, 'schemaVersion' | 'savedAt'>) => {
    if (!scope) return;
    saveBuilder(guestStorage(), scope, next);
    setStored({ schemaVersion: 1, savedAt: new Date().toISOString(), ...next });
  }, [scope]);

  const send = useCallback((draft: BuilderDraft, submissionId: string): boolean => {
    if (!content || !policy) return false;
    return submitBuilder({
      schemaVersion: 1, submissionId, draft,
      policyVersion: policy.policyVersion, catalogVersion: catalogVersion(content),
    });
  }, [content, policy, submitBuilder]);

  // Reconectou com um envio sem resposta: reenvia o mesmo id (o host não duplica)
  const resentRef = useRef<string | null>(null);
  useEffect(() => {
    const s = storedRef.current;
    if (!connected || !content || !policy || s?.submission?.status !== 'sending') return;
    const key = `${session.myPeerId}:${s.submission.submissionId}`;
    if (resentRef.current === key) return;
    resentRef.current = key;
    send(s.draft, s.submission.submissionId);
  }, [connected, content, policy, session.myPeerId, send]);

  // Recusa do mestre para o envio em andamento
  useEffect(() => {
    const s = storedRef.current;
    if (!builderReply || builderReply.kind !== 'rejected' || !s?.submission) return;
    if (builderReply.submissionId !== s.submission.submissionId || s.submission.status !== 'sending') return;
    persist({ draft: s.draft, submission: { status: 'rejected', submissionId: builderReply.submissionId, reason: builderReply.reason, messages: builderReply.messages } });
  }, [builderReply, persist]);

  if (gate.confirmed !== null) {
    return (
      <div className={styles.shell}>
        <div className={styles.okBox} role="status">
          <h2 className={styles.h3}>✓ Ficha enviada e gravada pelo mestre</h2>
          <p>{gate.confirmed || 'Seu personagem'} está pronto para jogar. A ficha completa está na aba Ficha.</p>
        </div>
        <button type="button" className={styles.primaryBtn} onClick={gate.dismiss}>Ir para a mesa</button>
      </div>
    );
  }
  if (!sheet || !scope) return null;

  const sub = stored?.submission ?? null;
  const submit: SubmitState = sub?.status === 'sending'
    ? (connected ? { status: 'sending' } : { status: 'offline' })
    : !connected ? { status: 'offline' }
    : sub?.status === 'rejected' ? { status: 'rejected', messages: sub.messages.length ? sub.messages : ['Motivo: ' + sub.reason] }
    : { status: 'idle' };

  return (
    <CharacterBuilder
      mode="player"
      content={content}
      policy={policy}
      initialDraft={stored?.draft ?? null}
      draftId={stored?.draft.draftId ?? `draft_${sheet.id}`}
      onDraft={draft => persist({ draft, submission: storedRef.current?.submission ?? null })}
      onSubmit={draft => {
        const prev = storedRef.current?.submission;
        const submissionId = prev?.status === 'sending' ? prev.submissionId : newSubmissionId();
        persist({ draft, submission: { status: 'sending', submissionId, sentAt: new Date().toISOString() } });
        resentRef.current = `${session.myPeerId}:${submissionId}`;
        send(draft, submissionId);
      }}
      submit={submit}
      unavailableText={!policy
        ? 'A reserva do mestre está sem regras válidas. Peça ao mestre para reservar a ficha de novo.'
        : 'Carregando o livro de regras do mestre… Seu rascunho está guardado neste aparelho.'}
    />
  );
}
