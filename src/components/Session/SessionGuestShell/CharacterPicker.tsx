import { useEffect, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import type { JoinError, RosterEntry } from '../../../types/session';
import { loadPlayerCreation } from '../../../session/playerCreation';
import { guestStorage } from '../../../session/playerDevice';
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
  const { session, chooseCharacter, closeSession, startPlayerCharacter, playerCreationError } = useSessionStore();
  const [creating, setCreating] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [starting, setStarting] = useState(false);
  const [startTimedOut, setStartTimedOut] = useState(false);
  const [selected, setSelected] = useState<RosterEntry | null>(null);
  const [pin, setPin] = useState('');
  const [sending, setSending] = useState(false);
  // Bloqueio e erro valem para o personagem tentado, não para a tela toda
  const [triedId, setTriedId] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());
  const err = session.joinError;

  useEffect(() => {
    if (playerCreationError || err) setStarting(false);
  }, [playerCreationError, err]);
  useEffect(() => {
    if (!starting) return;
    const timer = setTimeout(() => { setStarting(false); setStartTimedOut(true); }, 12000);
    return () => clearTimeout(timer);
  }, [starting]);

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

  if (creating) {
    const pending = session.hostPeerId ? loadPlayerCreation(guestStorage(), session.hostPeerId) : null;
    return (
      <div className={styles.screen}>
        <button className={styles.back} disabled={starting} onClick={() => setCreating(false)}>← Voltar aos personagens</button>
        <h2 className={styles.title}>Criar novo personagem</h2>
        <p className={styles.hint}>Você vai montar uma ficha do zero pelo guia. Não precisa pedir ao mestre uma ficha reservada.</p>
        <form className={styles.pinCard} onSubmit={e => {
          e.preventDefault();
          if (starting || (!pending && !/^\d{4}$/.test(newPin))) return;
          setStartTimedOut(false);
          setStarting(true);
          startPlayerCharacter(pending?.pin ?? newPin);
        }}>
          {pending ? <p className={styles.hint}>Retome seu pedido com o PIN que você definiu antes.</p> : <>
            <label className={styles.pinLabel} htmlFor="new-character-pin">Escolha um PIN de 4 números</label>
            <input id="new-character-pin" className={styles.pinInput} inputMode="numeric" autoComplete="new-password"
              type="password" value={newPin} maxLength={4} disabled={starting}
              onChange={e => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))} />
            <p className={styles.hint}>Guarde este PIN para retomar seu personagem em outro aparelho.</p>
          </>}
          <button type="submit" className={styles.createButton} disabled={starting || (!pending && newPin.length !== 4)}>
            {starting ? 'Preparando o guia…' : pending ? 'Retomar criação' : 'Começar pelo guia'}
          </button>
          {playerCreationError && <p className={styles.error} role="alert">{playerCreationError}</p>}
          {err && <p className={styles.error} role="alert">{errorText(err, 0)}</p>}
          {startTimedOut && <p className={styles.hint} role="status">O mestre ainda não respondeu. Tente retomar: o mesmo pedido não cria outra ficha.</p>}
        </form>
      </div>
    );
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
      <button className={styles.createButton} onClick={() => { setCreating(true); setNewPin(''); setStartTimedOut(false); }}>
        ✨ Criar novo personagem
      </button>
      {playerCreationError && <p className={styles.error} role="alert">{playerCreationError}</p>}
      {visibleErr && visibleErr.reason !== 'locked' && <p className={styles.error} role="alert">{errorText(visibleErr, 0)}</p>}
      {session.roster.length === 0 ? (
        <p className={styles.hint}>
          Ainda não há personagens disponíveis. Toque em “Criar novo personagem” para começar pelo guia.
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
