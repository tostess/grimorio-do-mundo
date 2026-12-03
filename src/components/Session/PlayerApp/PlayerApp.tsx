import { useEffect, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { SessionGuestShell } from '../SessionGuestShell/SessionGuestShell';
import { decidePlayerStart } from '../../../session/guestCredentials';
import { guestStorage, extractJoinCode } from '../../../session/playerDevice';
import { parseJoinCode } from '../../../net/qr';
import styles from './PlayerApp.module.css';

// App do jogador (celular/tablet): sem mundo, sem fichas do mestre — só entrar numa mesa.
export function PlayerApp() {
  const { session, joinSession } = useSessionStore();
  const [code, setCode] = useState('');

  // Link ?join= ou sessão salva: entra direto, sem digitar nada.
  // O StrictMode roda este efeito duas vezes em dev; joinSession destrói o guest anterior, então é seguro.
  useEffect(() => {
    const start = decidePlayerStart(guestStorage(), parseJoinCode());
    if (start) joinSession(start.hostId, start.auto);
  // Só na montagem
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (session.role === 'guest') return <SessionGuestShell />;

  const joinCode = extractJoinCode(code);

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCode) return;
    joinSession(joinCode);
    // Este componente continua montado durante a sessão; ao sair, a tela de código volta vazia
    setCode('');
  }

  return (
    <div className={styles.root}>
      <form className={styles.card} onSubmit={handleJoin}>
        <h1 className={styles.brand}>⚔ Mesa Digital</h1>
        <p className={styles.hint}>Digite o código que o mestre passou ou abra o link dele.</p>
        <label className={styles.label}>
          Código da sessão
          <input
            className={styles.input}
            value={code}
            onChange={e => setCode(e.target.value)}
            placeholder="abc123 ou o link"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            enterKeyHint="go"
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={!joinCode}>
          Entrar na Sessão
        </button>
      </form>
    </div>
  );
}
