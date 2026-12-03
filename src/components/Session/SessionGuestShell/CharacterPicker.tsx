import { useEffect, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import type { JoinError, RosterEntry } from '../../../types/session';
import styles from './CharacterPicker.module.css';

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('') || '?';
}

function errorText(err: JoinError, secondsLeft: number): string {
  switch (err.reason) {
    case 'wrong_pin':
      return err.attemptsLeft === 1
        ? 'PIN incorreto. Resta 1 tentativa.'
        : `PIN incorreto. Restam ${err.attemptsLeft ?? 0} tentativas.`;
    case 'locked':
      return secondsLeft > 0
        ? `Muitas tentativas. Tente de novo em ${secondsLeft} s.`
        : 'Pode tentar de novo.';
    case 'in_use':
      return 'Esse personagem já está em jogo em outro aparelho.';
    case 'full':
      return 'Mesa cheia (máx. 6 jogadores).';
    default:
      return 'Esse personagem não está disponível. Peça ao mestre para conferir o PIN.';
  }
}

export function CharacterPicker() {
  const { session, chooseCharacter, closeSession } = useSessionStore();
  const [selected, setSelected] = useState<RosterEntry | null>(null);
  const [pin, setPin] = useState('');
  const [sending, setSending] = useState(false);
  // Bloqueio e erro valem para o personagem tentado, não para a tela toda
  const [triedId, setTriedId] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());
  const err = session.joinError;

  // Só reage a erro novo — o CLEAR_JOIN_ERROR do envio não pode destravar o campo antes da resposta
  useEffect(() => {
    if (!err) return;
    setSending(false);
    setPin('');
    if (err.reason === 'locked' && triedId && err.retryInSec) {
      const until = Date.now() + err.retryInSec * 1000;
      setLockedUntil(prev => ({ ...prev, [triedId]: until }));
      setNow(Date.now());
    }
  // triedId é estável durante a espera pela resposta
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [err]);

  const anyLocked = Object.values(lockedUntil).some(t => t > now);
  useEffect(() => {
    if (!anyLocked) return;
    const t = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(t);
  }, [anyLocked, now]);

  const secondsLeft = selected ? Math.max(0, Math.ceil(((lockedUntil[selected.id] ?? 0) - now) / 1000)) : 0;
  // Na tela do PIN, só mostra erro do personagem aberto; na lista, mostra o último (ex.: credencial salva recusada)
  const visibleErr = err && (!selected || triedId === selected.id) ? err : null;

  function submit(value: string) {
    if (!selected || value.length !== 4 || sending || secondsLeft > 0) return;
    setSending(true);
    setTriedId(selected.id);
    chooseCharacter(selected.id, value);
  }

  function handlePin(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    setPin(digits);
    if (digits.length === 4) submit(digits);
  }

  if (selected) {
    return (
      <div className={styles.screen}>
        <button className={styles.back} onClick={() => { setSelected(null); setPin(''); }}>← Escolher outro</button>
        <div className={styles.pinCard}>
          <Avatar entry={selected} large />
          <h2 className={styles.pinName}>{selected.name}</h2>
          <label className={styles.pinLabel} htmlFor="pin-input">Digite o PIN de 4 números</label>
          <input
            id="pin-input"
            className={styles.pinInput}
            value={pin}
            onChange={e => handlePin(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={4}
            autoFocus
            disabled={sending || secondsLeft > 0}
            aria-invalid={Boolean(visibleErr)}
          />
          {visibleErr && <p className={styles.error} role="alert">{errorText(visibleErr, secondsLeft)}</p>}
          {sending && <p className={styles.hint}>Verificando...</p>}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.screen}>
      <h2 className={styles.title}>Escolha seu personagem</h2>
      {visibleErr && visibleErr.reason !== 'locked' && <p className={styles.error} role="alert">{errorText(visibleErr, 0)}</p>}
      {session.roster.length === 0 ? (
        <p className={styles.hint}>
          Nenhum personagem disponível. Peça ao mestre para definir um PIN na ficha do seu personagem.
        </p>
      ) : (
        <ul className={styles.list}>
          {session.roster.map(entry => (
            <li key={entry.id}>
              <button
                className={styles.card}
                disabled={entry.status === 'in_use'}
                onClick={() => setSelected(entry)}
              >
                <Avatar entry={entry} />
                <span className={styles.cardText}>
                  <span className={styles.cardName}>{entry.name}</span>
                  <span className={styles.cardMeta}>
                    {entry.pending
                      ? 'Ficha vazia: você cria pelo guia'
                      : <>{[entry.race, entry.class].filter(Boolean).join(' · ')} · nível {entry.level}</>}
                  </span>
                </span>
                {entry.pending && entry.status === 'free' && <span className={styles.badgeNew}>✨ Criar personagem</span>}
                {entry.status === 'in_use' && <span className={styles.badgeBusy}>Em jogo</span>}
                {entry.status === 'locked' && <span className={styles.badgeLocked}>Bloqueado</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className={`btn btn-sm ${styles.leave}`} onClick={closeSession}>Sair da sessão</button>
    </div>
  );
}

function Avatar({ entry, large = false }: { entry: RosterEntry; large?: boolean }) {
  return (
    <span className={`${styles.avatar} ${large ? styles.avatarLarge : ''}`}>
      {entry.avatarThumb
        ? <img src={entry.avatarThumb} alt="" className={styles.avatarImg} />
        : initials(entry.name)}
    </span>
  );
}
