import { useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { GuestBattleView } from '../BattleMap/GuestBattleView';
import { CharacterPicker } from './CharacterPicker';
import { loadCredentials } from '../../../session/guestCredentials';
import { useWakeLock } from './useWakeLock';
import { NotebookPanel } from './NotebookPanel';
import styles from './SessionGuestShell.module.css';
import { initials, Portrait, CollapsibleSection } from './parts';
import { PlayerSheetView } from './PlayerSheetView';

function AudioUnlockBanner() {
  const { unlockAudio } = useSessionStore();
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <div className={styles.audioBanner}>
      <span>🔊 Clique para habilitar áudio de ambientação</span>
      <button
        className="btn btn-sm"
        onClick={() => { unlockAudio(); setDismissed(true); }}
      >
        Habilitar Áudio
      </button>
      <button
        className="btn btn-sm"
        onClick={() => setDismissed(true)}
        title="Fechar"
      >
        ✕
      </button>
    </div>
  );
}

// Destaque grande e chamativo — o jogador não deve ter dúvida de onde marcar "pronto"
function ReadyBanner() {
  const { session, setReady } = useSessionStore();
  const myPeer = session.peers.find(p => p.peerId === session.myPeerId);
  if (session.combat.active) return null;
  return (
    <div className={styles.readyBanner}>
      <button
        className={`${styles.readyBtnBig} ${myPeer?.ready ? styles.readyBtnBigActive : ''}`}
        onClick={() => setReady(!myPeer?.ready)}
      >
        {myPeer?.ready ? '✅ Pronto para o combate' : '⏳ Marcar como pronto'}
      </button>
    </div>
  );
}

// ── Side Panel (direita) — peers, iniciativa, log de interações, chat, dados ──

function GuestSidePanel() {
  const { session, closeSession, sendChatMessage } = useSessionStore();
  const [chatInput, setChatInput] = useState('');
  const { combat } = session;
  const myCharacter = session.myCharacter;

  function avatarForEntry(peerId?: string, characterId?: string): string | undefined {
    if (peerId) return session.assignedCharacters[peerId]?.avatarDataUrl;
    if (myCharacter && characterId === myCharacter.id) return myCharacter.avatarDataUrl;
    return undefined;
  }

  function avatarForPeer(peerId: string): string | undefined {
    return session.assignedCharacters[peerId]?.avatarDataUrl;
  }

  function characterLabelForPeer(peerId: string): string | null {
    const assigned = session.assignedCharacters[peerId];
    return assigned ? `${assigned.name} - ${assigned.class} ${assigned.level}` : null;
  }

  function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendChatMessage(chatInput);
    setChatInput('');
  }

  // Log de interações: tudo que NÃO é chat livre (movimentos, dano/condição, dados, sistema)
  const logEntries = session.log.filter(e => e.type !== 'chat');
  const chatEntries = session.log.filter(e => e.type === 'chat');

  return (
    <div className={styles.sidePanel}>
      <CollapsibleSection title="Jogadores na Mesa">
        <ul className={styles.peerList}>
          <li className={styles.peerItem}>
            <span className={`${styles.peerDot} ${styles.peerDotHost}`} />
            <span className={styles.peerName}>Mestre</span>
          </li>
          {session.peers.map(p => (
            <li key={p.peerId} className={styles.peerItem}>
              <Portrait name={p.playerName} src={avatarForPeer(p.peerId)} small />
              <span className={styles.peerDot} />
              <span className={styles.peerName}>
                {p.playerName}
                {p.peerId === session.myPeerId && ' (você)'}
              </span>
              {!combat.active && !p.connected && <span className={styles.peerOffline}>desconectado</span>}
              {!combat.active && p.connected && (
                <span className={p.ready ? styles.peerReady : styles.peerNotReady}>
                  {p.ready ? '✅' : '⏳'}
                </span>
              )}
              {characterLabelForPeer(p.peerId) && (
                <span className={styles.peerCharacter}>{characterLabelForPeer(p.peerId)}</span>
              )}
            </li>
          ))}
        </ul>
      </CollapsibleSection>

      {combat.active && (
        <CollapsibleSection title={`⚔️ Iniciativa — Round ${combat.round}`}>
          {combat.entries[combat.currentTurnIndex] && (
            <div className={styles.currentTurnGuest}>
              Turno de <strong>{combat.entries[combat.currentTurnIndex].name}</strong>
            </div>
          )}
          <ul className={styles.initiativeList}>
            {combat.entries.map((entry, idx) => (
              <li
                key={entry.id}
                className={`${styles.initiativeItem} ${idx === combat.currentTurnIndex ? styles.initiativeActive : ''}`}
              >
                <span className={styles.iniIni}>{entry.initiative}</span>
                <Portrait name={entry.name} src={avatarForEntry(entry.peerId, entry.characterId)} small />
                <span className={styles.iniName}>{entry.name}</span>
                <span className={styles.iniHp}>{entry.hp}/{entry.hpMax}</span>
                {entry.conditions.length > 0 && (
                  <span className={styles.iniConds}>{entry.conditions.length} cond.</span>
                )}
                {idx === combat.currentTurnIndex && <span className={styles.iniTurnArrow}>←</span>}
              </li>
            ))}
          </ul>
        </CollapsibleSection>
      )}

      <CollapsibleSection title="Log de Interações">
        <div className={styles.logList}>
          {logEntries.length === 0 ? (
            <p className={styles.empty}>Nenhuma atividade ainda.</p>
          ) : (
            [...logEntries].reverse().map(entry => (
              <div key={entry.id} className={`${styles.logEntry} ${styles[`log_${entry.type}`]}`}>
                <span className={styles.logTime}>
                  {new Date(entry.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
                <span className={styles.logText}>{entry.text}</span>
              </div>
            ))
          )}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="💬 Chat">
        <div className={styles.logList}>
          {chatEntries.length === 0 ? (
            <p className={styles.empty}>Nenhuma mensagem ainda.</p>
          ) : (
            [...chatEntries].reverse().map(entry => (
              <div key={entry.id} className={styles.logEntry}>
                <span className={styles.logTime}>
                  {new Date(entry.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
                <span className={styles.logText}>{entry.text}</span>
              </div>
            ))
          )}
        </div>
        <form className={styles.chatForm} onSubmit={sendChat}>
          <input
            className={styles.chatInput}
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            placeholder="Sua mensagem..."
          />
          <button className="btn btn-sm" type="submit">Enviar</button>
        </form>
      </CollapsibleSection>

      <CollapsibleSection title="📝 Caderno">
        <NotebookPanel />
      </CollapsibleSection>

      <div className={styles.actions}>
        <button className="btn btn-danger btn-sm" onClick={closeSession}>
          Sair da Sessão
        </button>
      </div>
    </div>
  );
}

// ── Connecting / falha de conexão ──────────────────────────────────────────────
// A UI só deve parecer "conectado" depois do JOIN_ACCEPTED de verdade — antes disso o
// peer já tem um id do broker (role já virou 'guest'), mas o handshake P2P com o host
// pode ainda estar em andamento ou nunca completar (firewall/antivírus/VPN bloqueando
// o WebRTC, por exemplo). Ver SessionGuest.onConnectTimeout.

function ConnectionStatusScreen({ status }: { status: 'connecting' | 'failed' }) {
  const { session, joinSession, closeSession } = useSessionStore();

  function retry() {
    if (!session.hostPeerId) return;
    const saved = loadCredentials(sessionStorage);
    joinSession(session.hostPeerId, saved?.hostId === session.hostPeerId ? saved : undefined);
  }

  return (
    <div className={styles.connectScreen}>
      {status === 'connecting' ? (
        <>
          <span className={styles.connectSpinner} />
          <h2>Conectando ao mestre...</h2>
          <p>Aguardando a confirmação da sessão. Isso costuma levar poucos segundos.</p>
        </>
      ) : session.joinError?.reason === 'full' ? (
        <>
          <span className={styles.connectFailIcon}>🪑</span>
          <h2>Mesa cheia</h2>
          <p>A sessão já tem 6 jogadores conectados. Fale com o mestre.</p>
          <div className={styles.connectActions}>
            <button className="btn btn-primary" onClick={retry}>🔄 Tentar novamente</button>
            <button className="btn btn-sm" onClick={closeSession}>← Voltar</button>
          </div>
        </>
      ) : (
        <>
          <span className={styles.connectFailIcon}>⚠️</span>
          <h2>Não foi possível conectar ao mestre</h2>
          <p>
            O dispositivo do mestre não confirmou sua entrada na sessão a tempo. Isso geralmente
            acontece quando um firewall, antivírus ou VPN bloqueia a conexão direta entre os
            dispositivos (P2P/WebRTC). Verifique sua rede e tente novamente.
          </p>
          <div className={styles.connectActions}>
            <button className="btn btn-primary" onClick={retry}>🔄 Tentar novamente</button>
            <button className="btn btn-sm" onClick={closeSession}>← Voltar</button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

export function SessionGuestShell() {
  const { session } = useSessionStore();
  const headerCharacter = session.myCharacter;
  const inSession = session.connectionStatus === 'connected' || session.connectionStatus === 'reconnecting';
  const wakeLock = useWakeLock(inSession);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span>⚔</span>
          <span className={styles.brandName}>Mesa Digital</span>
        </div>
        <div className={styles.status}>
          {headerCharacter?.avatarDataUrl ? (
            <img src={headerCharacter.avatarDataUrl} alt={headerCharacter.name} className={styles.statusAvatar} />
          ) : headerCharacter ? (
            <span className={styles.statusAvatar}>{initials(headerCharacter.name)}</span>
          ) : null}
          <span className={session.connectionStatus === 'reconnecting' ? styles.dotWarn : styles.dot} />
          <span>{session.myPlayerName}</span>
          {wakeLock.supported && inSession && (
            <button
              className={styles.wakeBtn}
              onClick={wakeLock.toggle}
              title={wakeLock.enabled ? 'Tela sempre acesa durante a sessão (toque para desligar)' : 'Tela pode apagar (toque para manter acesa)'}
              aria-label={wakeLock.enabled ? 'Desligar tela sempre acesa' : 'Manter tela acesa'}
              aria-pressed={wakeLock.enabled}
            >
              {wakeLock.enabled ? '☀️' : '🌙'}
            </button>
          )}
        </div>
      </header>

      {session.connectionStatus === 'connecting' || session.connectionStatus === 'failed' ? (
        <ConnectionStatusScreen status={session.connectionStatus} />
      ) : session.connectionStatus === 'choosing' ? (
        <CharacterPicker />
      ) : (
        <>
          {session.connectionStatus === 'reconnecting' && (
            <div className={styles.reconnectBar} role="status">
              <span className={styles.reconnectSpinner} /> Reconectando ao mestre…
            </div>
          )}
          <ReadyBanner />
          <AudioUnlockBanner />

          <div className={styles.panels}>
            <PlayerSheetView />
            <GuestBattleView />
            <GuestSidePanel />
          </div>
        </>
      )}
    </div>
  );
}
