import { useState, type ReactNode } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import styles from './SessionGuestShell.module.css';

// Peças compartilhadas pelos layouts do jogador (PC em colunas e celular em abas)

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase() ?? '')
    .join('') || '?';
}

// Saída da tela de jogo (os dois layouts): sair apaga código e PIN salvos, então confirma antes
export function useConfirmLeave(): () => void {
  const { closeSession } = useSessionStore();
  return () => {
    if (window.confirm('Sair da sessão? Para voltar você vai precisar do código e do PIN.')) closeSession();
  };
}

export function Portrait({ name, src, small = false }: { name: string; src?: string; small?: boolean }) {
  return (
    <span className={`${styles.portrait} ${small ? styles.portraitSmall : ''}`}>
      {src
        ? <img src={src} alt={name} className={styles.portraitImg} />
        : <span>{initials(name)}</span>}
    </span>
  );
}

export function CollapsibleSection({
  title, defaultCollapsed = false, children,
}: { title: string; defaultCollapsed?: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  return (
    <div className={styles.panelBlock}>
      <button className={styles.sectionHeader} onClick={() => setCollapsed(c => !c)}>
        <span className={styles.sectionChevron}>{collapsed ? '▶' : '▼'}</span>
        <span className={styles.sectionTitle}>{title}</span>
      </button>
      {!collapsed && children}
    </div>
  );
}

// ── Dice Roller ───────────────────────────────────────────────────────────────

export function DiceRoller() {
  const { rollDice } = useSessionStore();
  const [notation, setNotation] = useState('');
  const [lastResult, setLastResult] = useState<{ total: number; breakdown: string } | null>(null);
  const [invalid, setInvalid] = useState(false);

  const QUICK = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'];

  function handleRoll(n: string) {
    const r = rollDice(n);
    if (r) {
      setLastResult({ total: r.total, breakdown: r.breakdown });
      setInvalid(false);
    } else {
      setInvalid(true);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (notation.trim()) handleRoll(notation.trim());
  }

  return (
    <div className={styles.diceRoller}>
      <div className={styles.quickDice}>
        {QUICK.map(d => (
          <button key={d} className={`btn btn-sm ${styles.dieBadge}`} onClick={() => { setNotation(d); handleRoll(d); }}>
            {d}
          </button>
        ))}
      </div>
      <form className={styles.diceForm} onSubmit={handleSubmit}>
        <input
          className={`${styles.diceInput} ${invalid ? styles.diceInputError : ''}`}
          value={notation}
          onChange={e => { setNotation(e.target.value); setInvalid(false); }}
          placeholder="ex: 2d6+3"
          aria-label="Notação de dados"
        />
        <button className="btn btn-sm btn-primary" type="submit">🎲 Rolar</button>
      </form>
      {lastResult && (
        <div className={styles.diceResult}>
          <span className={styles.diceTotal}>{lastResult.total}</span>
          <span className={styles.diceBreakdown}>{lastResult.breakdown}</span>
        </div>
      )}
      {invalid && <p className={styles.diceError}>Notação inválida. Use: 1d20, 2d6+3, d8-1</p>}
    </div>
  );
}

export function AudioUnlockBanner() {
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
