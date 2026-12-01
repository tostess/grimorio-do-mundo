import { useEffect, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { GuestBattleView } from '../BattleMap/GuestBattleView';
import { PlayerSheetView } from './PlayerSheetView';
import { NotebookPanel } from './NotebookPanel';
import { PeersList, InitiativeList, LogFeed, RollsFeed, ChatPanel } from './tablePanels';
import { initials, AudioUnlockBanner, useConfirmLeave } from './parts';
import styles from './MobileShell.module.css';

type Tab = 'map' | 'chat' | 'sheet' | 'notes';
type ChatView = 'chat' | 'rolls' | 'log' | 'table';

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'map', icon: '🗺️', label: 'Mapa' },
  { id: 'chat', icon: '💬', label: 'Chat' },
  { id: 'sheet', icon: '📜', label: 'Ficha' },
  { id: 'notes', icon: '📝', label: 'Caderno' },
];

// Layout do jogador no celular: uma área por vez, abas fixas no rodapé.
// Todas as abas ficam montadas (só escondidas) para o mapa não perder zoom nem o caderno o texto.
export function MobileShell({ wakeLock }: { wakeLock: { supported: boolean; enabled: boolean; toggle: () => void } }) {
  const { session, setReady } = useSessionStore();
  const handleLeave = useConfirmLeave();
  const [tab, setTab] = useState<Tab>('map');
  const [chatView, setChatView] = useState<ChatView>('chat');
  const [iniOpen, setIniOpen] = useState(false);
  const { combat, myCharacter } = session;

  // Não lidas: mensagens de chat dos outros desde a última vez que o jogador olhou o chat
  const othersChat = session.log.filter(e => e.type === 'chat' && e.peerId !== session.myPeerId).length;
  const [seenChat, setSeenChat] = useState(othersChat);
  const viewingChat = tab === 'chat' && chatView === 'chat';
  useEffect(() => { if (viewingChat) setSeenChat(othersChat); }, [viewingChat, othersChat]);
  const unread = Math.max(0, othersChat - seenChat);

  const myPeer = session.peers.find(p => p.peerId === session.myPeerId);
  const entry = myCharacter ? combat.entries.find(e => e.characterId === myCharacter.id) : undefined;
  const hp = entry?.hp ?? myCharacter?.hpCurrent;
  const hpMax = entry?.hpMax ?? myCharacter?.hpMax;
  const current = combat.active ? combat.entries[combat.currentTurnIndex] : undefined;
  const next = combat.active && combat.entries.length > 1
    ? combat.entries[(combat.currentTurnIndex + 1) % combat.entries.length]
    : undefined;

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <span className={styles.avatar}>
          {myCharacter?.avatarDataUrl
            ? <img src={myCharacter.avatarDataUrl} alt="" />
            : initials(myCharacter?.name ?? session.myPlayerName)}
        </span>
        <span className={styles.who}>
          <strong>{myCharacter?.name ?? session.myPlayerName}</strong>
          {hp !== undefined && hpMax !== undefined && <span className={styles.hp}>{hp}/{hpMax} PV</span>}
        </span>
        {!combat.active && (
          <button
            className={`${styles.readyBtn} ${myPeer?.ready ? styles.readyOn : ''}`}
            onClick={() => setReady(!myPeer?.ready)}
            aria-pressed={Boolean(myPeer?.ready)}
          >
            {myPeer?.ready ? '✅ Pronto' : '⏳ Pronto?'}
          </button>
        )}
        {wakeLock.supported && (
          <button
            className={styles.iconBtn}
            onClick={wakeLock.toggle}
            aria-label={wakeLock.enabled ? 'Desligar tela sempre acesa' : 'Manter tela acesa'}
            aria-pressed={wakeLock.enabled}
            title={wakeLock.enabled ? 'Tela sempre acesa' : 'Tela pode apagar'}
          >
            {wakeLock.enabled ? '☀️' : '🌙'}
          </button>
        )}
        <button
          className={styles.iconBtn}
          onClick={handleLeave}
          aria-label="Sair da sessão"
          title="Sair da sessão"
        >
          🚪
        </button>
      </header>

      {session.connectionStatus === 'reconnecting' && (
        <div className={styles.reconnect} role="status">Reconectando ao mestre…</div>
      )}
      <AudioUnlockBanner />

      <main className={styles.main}>
        <section className={`${styles.pane} ${styles.mapPane}`} hidden={tab !== 'map'} aria-label="Mapa">
          {combat.active && current && (
            <button className={styles.turnStrip} onClick={() => setIniOpen(o => !o)} aria-expanded={iniOpen}>
              <span>Round {combat.round} · Turno: <strong>{current.name}</strong></span>
              {next && <span className={styles.turnNext}>Próximo: {next.name}</span>}
              <span aria-hidden>{iniOpen ? '▲' : '▼'}</span>
            </button>
          )}
          {combat.active && iniOpen && <div className={styles.iniDrawer}><InitiativeList /></div>}
          <GuestBattleView />
        </section>

        <section className={`${styles.pane} ${styles.chatPane}`} hidden={tab !== 'chat'} aria-label="Chat">
          <div className={styles.segmented} role="tablist">
            {([['chat', 'Chat'], ['rolls', 'Rolagens'], ['log', 'Log'], ['table', 'Mesa']] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={chatView === id}
                className={`${styles.segment} ${chatView === id ? styles.segmentOn : ''}`}
                onClick={() => setChatView(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className={styles.segmentBody}>
            {chatView === 'chat' && <ChatPanel />}
            {chatView === 'rolls' && <RollsFeed />}
            {chatView === 'log' && <LogFeed />}
            {chatView === 'table' && <PeersList />}
          </div>
        </section>

        <section className={styles.pane} hidden={tab !== 'sheet'} aria-label="Ficha">
          <PlayerSheetView />
        </section>

        <section className={`${styles.pane} ${styles.notesPane}`} hidden={tab !== 'notes'} aria-label="Caderno">
          <NotebookPanel fill />
        </section>
      </main>

      <nav className={styles.tabbar} aria-label="Seções">
        {TABS.map(t => (
          <button key={t.id} className={`${styles.tab} ${tab === t.id ? styles.tabOn : ''}`}
            onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <span className={styles.tabIcon} aria-hidden>{t.icon}</span>
            <span className={styles.tabLabel}>{t.label}</span>
            {t.id === 'chat' && unread > 0 && (
              <span className={styles.badge} aria-label={`${unread} mensagens não lidas`}>{unread > 9 ? '9+' : unread}</span>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}
