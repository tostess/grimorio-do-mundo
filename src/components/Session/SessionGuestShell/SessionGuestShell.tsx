
import { useSessionStore } from '../../../store/sessionContext';
import type { SessionState } from '../../../types/session';
import { GuestBattleView } from '../BattleMap/GuestBattleView';
import { CharacterPicker } from './CharacterPicker';
import { loadCredentials } from '../../../session/guestCredentials';
import { guestStorage } from '../../../session/playerDevice';
import { useWakeLock } from './useWakeLock';
import { NotebookPanel } from './NotebookPanel';
import styles from './SessionGuestShell.module.css';
import { initials, CollapsibleSection, AudioUnlockBanner, useConfirmLeave } from './parts';
import { PeersList, InitiativeList, LogFeed, RollsFeed, ChatPanel } from './tablePanels';
import { MobileShell } from './MobileShell';
import { useIsMobile } from './useIsMobile';
import { PlayerSheetView } from './PlayerSheetView';
import { InitiativePrompt } from './InitiativePrompt';
import { PlayerBuilder, useBuilderGate } from './PlayerBuilder';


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
  const { session } = useSessionStore();
  const confirmLeave = useConfirmLeave();
  return (
    <div className={styles.sidePanel}>
      <CollapsibleSection title="Jogadores na Mesa">
        <PeersList />
      </CollapsibleSection>

      {session.combat.active && (
        <CollapsibleSection title={`⚔️ Iniciativa — Round ${session.combat.round}`}>
          <InitiativeList />
        </CollapsibleSection>
      )}

      <CollapsibleSection title="Log de Interações">
        <LogFeed />
      </CollapsibleSection>

      <CollapsibleSection title="🎲 Rolagens">
        <RollsFeed />
      </CollapsibleSection>

      <CollapsibleSection title="💬 Chat">
        <ChatPanel />
      </CollapsibleSection>

      <CollapsibleSection title="📝 Caderno">
        <NotebookPanel />
      </CollapsibleSection>

      <div className={styles.actions}>
        <button className="btn btn-danger btn-sm" onClick={confirmLeave}>
          Sair da sessão
        </button>
      </div>
    </div>
  );
}

// ── Connecting / falha de conexão ──────────────────────────────────────────────
// A UI só deve parecer "conectado" depois do JOIN_ACCEPTED de verdade — role vira 'guest'
// assim que a entrada começa, mas o broker pode nem responder (sem internet) ou o handshake
// P2P com o host pode nunca completar (firewall/antivírus/VPN bloqueando o WebRTC, por
// exemplo). Ver SessionGuest.onConnectTimeout.

function ConnectionStatusScreen({ status }: { status: 'connecting' | 'failed' }) {
  const { session, joinSession, closeSession } = useSessionStore();

  function retry() {
    if (!session.hostPeerId) return;
    const saved = loadCredentials(guestStorage());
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
            <button className="btn btn-sm" onClick={closeSession}>Sair da sessão</button>
          </div>
        </>
      ) : (
        <>
          <span className={styles.connectFailIcon}>⚠️</span>
          <h2>Não foi possível conectar ao mestre</h2>
          <p>
            O mestre não confirmou sua entrada a tempo. Confira se ele está com a sessão aberta
            (ou se ela já foi encerrada) e se o código está certo. Se estiver, um firewall,
            antivírus ou VPN pode estar bloqueando a conexão direta entre os aparelhos (P2P/WebRTC).
          </p>
          <div className={styles.connectActions}>
            <button className="btn btn-primary" onClick={retry}>🔄 Tentar novamente</button>
            <button className="btn btn-sm" onClick={closeSession}>Sair da sessão</button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

function dotClass(status: SessionState['connectionStatus']): string {
  if (status === 'reconnecting') return styles.dotWarn;
  if (status === 'connecting') return styles.dotIdle;
  if (status === 'failed') return styles.dotFail;
  return styles.dot;
}

export function SessionGuestShell() {
  const { session } = useSessionStore();
  const headerCharacter = session.myCharacter;
  const inSession = session.connectionStatus === 'connected' || session.connectionStatus === 'reconnecting';
  const wakeLock = useWakeLock(inSession);
  const isMobile = useIsMobile();
  const confirmLeave = useConfirmLeave();
  const builderGate = useBuilderGate();

  if (inSession && builderGate.active) {
    return (
      <div className={styles.builderScreen}>
        {session.connectionStatus === 'reconnecting' && (
          <div className={styles.reconnectBar} role="status">
            <span className={styles.reconnectSpinner} /> Reconectando ao mestre… seu rascunho está salvo.
          </div>
        )}
        <PlayerBuilder gate={builderGate} />
        <p className={styles.builderLeave}>
          <button type="button" className="btn btn-sm" onClick={confirmLeave}>🚪 Sair da sessão</button>
        </p>
      </div>
    );
  }

  if (isMobile && inSession) return <MobileShell wakeLock={wakeLock} />;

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
          <span className={dotClass(session.connectionStatus)} />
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
          {inSession && (
            <button
              className={styles.wakeBtn}
              onClick={confirmLeave}
              title="Sair da sessão"
              aria-label="Sair da sessão"
            >
              🚪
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
          <InitiativePrompt />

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
