import { useId, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { DicePanel } from '../SessionGuestShell/DicePanel';
import styles from './DiceToolbar.module.css';

const DICE = [4, 6, 8, 10, 12, 20, 100];

export function DiceToolbar() {
  const { rollDice } = useSessionStore();
  const [result, setResult] = useState<{ total: number; breakdown: string } | null>(null);
  const [notation, setNotation] = useState('');
  const [invalid, setInvalid] = useState(false);
  const inputId = useId();

  function roll(value: string) {
    const rolled = rollDice(value);
    setInvalid(!rolled);
    if (rolled) setResult({ total: rolled.total, breakdown: rolled.breakdown });
  }

  return (
    <div className={styles.root}>
      <div className={styles.dice} role="group" aria-label="Dados rápidos">
        {DICE.map(sides => (
          <button key={sides} type="button" className={styles.die}
            title={`Rolar 1d${sides}`} aria-label={`Rolar 1d${sides}`}
            onClick={() => roll(`1d${sides}`)}>
            <img src={`/dice/d${sides}.webp`} alt="" width={36} height={36} />
            <span>d{sides}</span>
          </button>
        ))}
      </div>
      <details className={styles.custom}>
        <summary title="Rolar fórmula personalizada" aria-label="Fórmula personalizada">ƒx</summary>
        <form className={styles.form} onSubmit={e => { e.preventDefault(); roll(notation.trim()); }}>
          <label htmlFor={inputId}>Fórmula de dados</label>
          <div className={styles.fields}>
            <input id={inputId} value={notation} placeholder="2d6+3" maxLength={200}
              aria-invalid={invalid} onChange={e => { setNotation(e.target.value); setInvalid(false); }} />
            <button type="submit" className="btn btn-sm" disabled={!notation.trim()}>Rolar</button>
          </div>
          {invalid && <span role="alert">Notação inválida. Exemplo: 2d6+3.</span>}
        </form>
      </details>
      <output className={styles.result} aria-live="polite" title={result?.breakdown}>
        {result && <><strong>{result.total}</strong><span>{result.breakdown}</span></>}
      </output>
    </div>
  );
}

/** Barra de dados + botão "🎲 Mais" (painel com vários dados e vantagem) — mesma do jogador, usada pelo mestre. */
export function DiceBar() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DiceToolbar />
      <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}
        title="Painel de dados (vantagem, vários dados)" aria-label="Painel de dados">🎲 Mais</button>
      {open && <DicePanel onClose={() => setOpen(false)} />}
    </>
  );
}
