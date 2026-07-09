import { useState, useEffect } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { useWorldStore } from '../../../store/worldContext';
import { parseJoinCode } from '../../../net/qr';
import type { SessionRecord } from '../../../types/session';
import { loadSessionsDB, deleteSessionDB } from '../../../utils/storageDB';
import { MasterDashboard } from '../MasterDashboard/MasterDashboard';
import styles from './SessionLobby.module.css';

// ── Host View — delegates to MasterDashboard ──────────────────────────────────

function HostView() {
  const { closeSession } = useSessionStore();
  return <MasterDashboard onClose={closeSession} />;
}

// ── Join Form (offline, entering session as guest) ────────────────────────────

function JoinForm() {
  const { joinSession } = useSessionStore();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [joining, setJoining] = useState(false);

  // Pre-fill code from URL; auto-reconnect if sessionStorage has saved name from previous session
  useEffect(() => {
    const urlCode = parseJoinCode();
    if (!urlCode) return;
    setCode(urlCode.toLowerCase());
    const savedName = sessionStorage.getItem('grimorio_join_name');
    const savedHost = sessionStorage.getItem('grimorio_join_host');
    if (savedName && savedHost === urlCode.toLowerCase()) {
      // Page was refreshed mid-session — reconnect automatically
      setName(savedName);
      setJoining(true);
      joinSession(urlCode.toLowerCase(), savedName);
    }
  // Run once on mount only
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const trimCode = code.trim().toLowerCase();
    const trimName = name.trim();
    if (!trimCode || !trimName) return;
    setJoining(true);
    joinSession(trimCode, trimName);
  }

  return (
    <div className={styles.joinForm}>
      <h3 className={styles.joinTitle}>Entrar na Sessão</h3>
      <p className={styles.joinHint}>
        Receba o código ou link do mestre da campanha
      </p>
      <form onSubmit={handleJoin} className={styles.form}>
        <label className={styles.label}>
          Seu nome
          <input
            className={styles.input}
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Nome do jogador"
            maxLength={30}
            required
          />
        </label>
        <label className={styles.label}>
          Código da sessão
          <input
            className={styles.input}
            value={code}
            onChange={e => setCode(e.target.value.toLowerCase())}
            placeholder="abc123"
            maxLength={6}
            pattern="[a-z0-9]{1,6}"
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={joining || !code.trim() || !name.trim()}>
          {joining ? 'Conectando...' : 'Entrar na Sessão'}
        </button>
      </form>
    </div>
  );
}

// ── Offline View (mestre, sem sessão ativa) ────────────────────────────────────

function OfflineView() {
  const { openSession } = useSessionStore();
  const { activeWorldId } = useWorldStore();
  const [savedSessions, setSavedSessions] = useState<SessionRecord[]>([]);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (!activeWorldId) return;
    loadSessionsDB(activeWorldId).then(setSavedSessions).catch(console.warn);
  }, [activeWorldId]);

  function handleNew() {
    openSession({ worldId: activeWorldId });
    setOpened(true);
  }

  function handleResume(record: SessionRecord) {
    openSession({ worldId: activeWorldId, resume: record });
    setOpened(true);
  }

  function handleDelete(record: SessionRecord) {
    if (!confirm(`Excluir a sessão "${record.name}"? Grids, tokens e vínculos salvos serão perdidos.`)) return;
    deleteSessionDB(record.id).catch(console.warn);
    setSavedSessions(prev => prev.filter(s => s.id !== record.id));
  }

  return (
    <div className={styles.offlineView}>
      <div className={styles.hostSection}>
        <h2 className={styles.sectionTitle}>Mesa Digital</h2>
        <p className={styles.desc}>
          Abra uma sessão para conectar jogadores em tempo real via P2P.
          O dispositivo do mestre é a fonte da verdade — nenhum dado passa por servidor.
        </p>
        <button className="btn btn-primary" onClick={handleNew} disabled={opened}>
          ⚔️ Nova Sessão
        </button>

        {savedSessions.length > 0 && (
          <div className={styles.sessionList}>
            <span className={styles.sessionListLabel}>Continuar sessão anterior</span>
            {savedSessions.map(record => (
              <div key={record.id} className={styles.sessionCard}>
                <div className={styles.sessionCardInfo}>
                  <span className={styles.sessionCardName}>{record.name}</span>
                  <span className={styles.sessionCardMeta}>
                    {new Date(record.updatedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    {' · '}{record.data.battleMaps.length} grid{record.data.battleMaps.length !== 1 ? 's' : ''}
                    {' · '}{Object.keys(record.data.assignmentsByPlayer).length} ficha{Object.keys(record.data.assignmentsByPlayer).length !== 1 ? 's' : ''} vinculada{Object.keys(record.data.assignmentsByPlayer).length !== 1 ? 's' : ''}
                    {' · '}código {record.code.toUpperCase()}
                  </span>
                </div>
                <button className="btn btn-sm btn-primary" onClick={() => handleResume(record)} disabled={opened}>
                  ▶ Continuar
                </button>
                <button className="btn btn-sm btn-danger" onClick={() => handleDelete(record)} title="Excluir sessão salva">
                  🗑️
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.divider} />

      <JoinForm />
    </div>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────
// A visão do jogador conectado ('guest') vive inteiramente em SessionGuestShell —
// App.tsx roteia session.role==='guest' direto pra lá, então este componente nunca
// é renderizado com role==='guest' fora daquele fluxo.

export function SessionLobby() {
  const { session } = useSessionStore();

  if (session.role === 'host') return <HostView />;
  return <OfflineView />;
}
