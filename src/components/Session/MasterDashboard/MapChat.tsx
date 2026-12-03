import { useEffect, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { ChatPanel } from '../SessionGuestShell/tablePanels';
import styles from './MapChat.module.css';

const OPEN_KEY = 'grimorio_master_map_chat';

/** Chat da mesa ao lado do mapa do mestre; recolhível, com contador de mensagens novas. */
export function MapChat() {
  const { session } = useSessionStore();
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) !== '0');
  // session.log vem do mais novo para o mais antigo e é cortado em 200: conta pelo id, não pelo tamanho
  const chats = session.log.filter(e => e.type === 'chat');
  const newestId = chats[0]?.id ?? null;
  const [seenId, setSeenId] = useState<string | null>(newestId);

  useEffect(() => { if (open) setSeenId(newestId); }, [open, newestId]);

  const seenIndex = seenId === null ? -1 : chats.findIndex(e => e.id === seenId);
  const unread = open ? 0 : seenIndex === -1 ? chats.length : seenIndex;

  function toggle() {
    const next = !open;
    setOpen(next);
    localStorage.setItem(OPEN_KEY, next ? '1' : '0');
  }

  if (!open) {
    return (
      <button type="button" className={styles.collapsed} onClick={toggle}
        title="Mostrar chat" aria-label={unread > 0 ? `Mostrar chat (${unread} novas)` : 'Mostrar chat'}>
        💬
        {unread > 0 && <span className={styles.unread}>{unread > 99 ? '99+' : unread}</span>}
      </button>
    );
  }

  return (
    <aside className={styles.panel} aria-label="Chat da mesa">
      <header className={styles.header}>
        <span>💬 Chat</span>
        <button type="button" className="btn btn-sm" onClick={toggle} title="Recolher chat" aria-label="Recolher chat">⟩</button>
      </header>
      <div className={styles.body}>
        <ChatPanel />
      </div>
    </aside>
  );
}
