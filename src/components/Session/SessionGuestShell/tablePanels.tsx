import { useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import type { LogEntry } from '../../../types/session';
import { formatNotation } from '../../../session/dice';
import { Portrait } from './parts';
import styles from './SessionGuestShell.module.css';

// Painéis da mesa usados pelos dois layouts do jogador (colunas no PC, abas no celular)

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function PeersList() {
  const { session } = useSessionStore();
  const { combat } = session;
  return (
    <ul className={styles.peerList}>
      <li className={styles.peerItem}>
        <span className={`${styles.peerDot} ${styles.peerDotHost}`} />
        <span className={styles.peerName}>Mestre</span>
      </li>
      {session.peers.map(p => {
        const assigned = session.assignedCharacters[p.peerId];
        return (
          <li key={p.peerId} className={styles.peerItem}>
            <Portrait name={p.playerName} src={assigned?.avatarDataUrl} small />
            <span className={styles.peerDot} />
            <span className={styles.peerName}>
              {p.playerName}
              {p.peerId === session.myPeerId && ' (você)'}
            </span>
            {!combat.active && !p.connected && <span className={styles.peerOffline}>desconectado</span>}
            {!combat.active && p.connected && (
              <span className={p.ready ? styles.peerReady : styles.peerNotReady}>{p.ready ? '✅' : '⏳'}</span>
            )}
            {assigned && <span className={styles.peerCharacter}>{assigned.class} {assigned.level}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function InitiativeList() {
  const { session } = useSessionStore();
  const { combat, myCharacter } = session;

  function avatarFor(peerId?: string, characterId?: string): string | undefined {
    if (peerId) return session.assignedCharacters[peerId]?.avatarDataUrl;
    if (myCharacter && characterId === myCharacter.id) return myCharacter.avatarDataUrl;
    return undefined;
  }

  return (
    <>
      {combat.phase === 'running' && combat.entries[combat.currentTurnIndex] && (
        <div className={styles.currentTurnGuest}>
          Turno de <strong>{combat.entries[combat.currentTurnIndex].name}</strong>
        </div>
      )}
      <ul className={styles.initiativeList}>
        {combat.entries.map((entry, idx) => (
          <li key={entry.id} className={`${styles.initiativeItem} ${combat.phase === 'running' && idx === combat.currentTurnIndex ? styles.initiativeActive : ''}`}>
            <span className={styles.iniIni}>{entry.initiative ?? (combat.phase === 'rolling' ? '⏳' : '—')}</span>
            <Portrait name={entry.name} src={avatarFor(entry.peerId, entry.characterId)} small />
            <span className={styles.iniName}>{entry.name}</span>
            <span className={styles.iniHp}>{entry.hp}/{entry.hpMax}</span>
            {entry.conditions.length > 0 && <span className={styles.iniConds}>{entry.conditions.length} cond.</span>}
            {combat.phase === 'running' && idx === combat.currentTurnIndex && <span className={styles.iniTurnArrow}>←</span>}
          </li>
        ))}
      </ul>
    </>
  );
}

function Feed({ entries, empty, typed }: { entries: LogEntry[]; empty: string; typed: boolean }) {
  return (
    <div className={styles.logList}>
      {entries.length === 0 ? <p className={styles.empty}>{empty}</p> : (
        [...entries].reverse().map(entry => (
          <div key={entry.id} className={`${styles.logEntry} ${typed ? styles[`log_${entry.type}`] ?? '' : ''}`}>
            <span className={styles.logTime}>{time(entry.timestamp)}</span>
            <span className={styles.logText}>{entry.text}</span>
          </div>
        ))
      )}
    </div>
  );
}

// Log de interações: tudo que NÃO é chat livre nem rolagem (movimentos, dano/condição, sistema)
export function LogFeed() {
  const { session } = useSessionStore();
  return <Feed entries={session.log.filter(e => e.type !== 'chat' && e.type !== 'dice')} empty="Nenhuma atividade ainda." typed />;
}

// Todas as rolagens da mesa, mais recente no topo (session.log já vem do mais novo para o mais antigo)
export function RollsFeed() {
  const { session } = useSessionStore();
  const rolls = session.log.filter(e => e.type === 'dice');
  return (
    <div className={styles.logList}>
      {rolls.length === 0 ? <p className={styles.empty}>Nenhuma rolagem ainda.</p> : (
        rolls.map(entry => (
          // Entradas sem diceTotal (sessões antigas) caem no texto simples
          entry.diceTotal === undefined ? (
            <div key={entry.id} className={`${styles.logEntry} ${styles.log_dice}`}>
              <span className={styles.logTime}>{time(entry.timestamp)}</span>
              <span className={styles.logText}>{entry.text}</span>
            </div>
          ) : (
            <div key={entry.id} className={styles.rollEntry}>
              <span className={styles.rollTotal}>{entry.diceTotal}</span>
              <span className={styles.rollBody}>
                <span className={styles.rollHead}>
                  <span className={styles.rollWho}>{entry.playerName}</span>
                  <span className={styles.logTime}>{time(entry.timestamp)}</span>
                </span>
                {entry.diceLabel && <span className={styles.rollLabel}>{entry.diceLabel}</span>}
                {entry.diceNotation && <span className={styles.rollNotation}>{formatNotation(entry.diceNotation)}</span>}
                {entry.diceBreakdown && <span className={styles.rollBreakdown}>{entry.diceBreakdown}</span>}
              </span>
            </div>
          )
        ))
      )}
    </div>
  );
}

export function ChatPanel() {
  const { session, sendChatMessage } = useSessionStore();
  const [input, setInput] = useState('');

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    sendChatMessage(input);
    setInput('');
  }

  return (
    <>
      <Feed entries={session.log.filter(e => e.type === 'chat')} empty="Nenhuma mensagem ainda." typed={false} />
      <form className={styles.chatForm} onSubmit={send}>
        <input
          className={styles.chatInput}
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Sua mensagem..."
          aria-label="Mensagem para a mesa"
          enterKeyHint="send"
        />
        <button className="btn btn-sm" type="submit">Enviar</button>
      </form>
    </>
  );
}
