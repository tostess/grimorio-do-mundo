import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSessionStore } from '../../../store/sessionContext';
import {
  DIE_SIDES, buildNotation, formatNotation,
  type DieSides, type D20Mode, type DiceResult,
} from '../../../session/dice';
import styles from './DicePanel.module.css';

const MAX_PER_DIE = 20;
// Mesmo teto do parseDiceRoll: acima disso a rolagem seria recusada
const MAX_TOTAL_DICE = 100;
const MAX_BONUS = 999999;

const MODES: Array<{ id: D20Mode; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'advantage', label: 'Vantagem' },
  { id: 'disadvantage', label: 'Desvantagem' },
];

function clampBonus(n: number): number {
  return Math.max(-MAX_BONUS, Math.min(MAX_BONUS, n));
}

export function DicePanel({ onClose }: { onClose: () => void }) {
  const { rollDice } = useSessionStore();
  const [counts, setCounts] = useState<Partial<Record<DieSides, number>>>({});
  const [bonusText, setBonusText] = useState('');
  const [d20Mode, setD20Mode] = useState<D20Mode>('normal');
  const [last, setLast] = useState<DiceResult | null>(null);
  // Notação que a rolagem recusou: o aviso some sozinho quando a seleção muda
  const [errorFor, setErrorFor] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  // O toque no fundo só fecha no click (e se começou no fundo): fechar no pointerdown deixa o
  // click do toque cair no que está embaixo (Pronto?, 🚪) e arrastar de dentro do painel para fora fecharia
  const pressStartedOnOverlay = useRef(false);
  // O pai passa uma função nova a cada render; guardar a última evita refazer o foco
  // (que fecharia o teclado do celular durante a digitação do bônus)
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, []);

  useEffect(() => {
    // Em tela baixa o resultado nasce abaixo da dobra do painel
    resultRef.current?.scrollIntoView({ block: 'nearest' });
  }, [last]);

  const parsed = parseInt(bonusText, 10);
  const bonus = Number.isNaN(parsed) ? 0 : clampBonus(parsed);
  const advantageEnabled = (counts[20] ?? 0) === 1;
  const effectiveMode: D20Mode = advantageEnabled ? d20Mode : 'normal';
  // Vantagem/desvantagem rola 2d20 no lugar do d20 escolhido
  const totalDice = DIE_SIDES.reduce((sum, s) => sum + (counts[s] ?? 0), 0) + (effectiveMode !== 'normal' ? 1 : 0);
  const tooMany = totalDice > MAX_TOTAL_DICE;
  const notation = buildNotation(counts, bonus, effectiveMode);
  const canRoll = notation !== null && !tooMany;

  const changeCount = (sides: DieSides, delta: number) => {
    setCounts(prev => {
      const next = Math.max(0, Math.min(MAX_PER_DIE, (prev[sides] ?? 0) + delta));
      return { ...prev, [sides]: next };
    });
  };

  const changeBonus = (delta: number) => setBonusText(String(clampBonus(bonus + delta)));

  const handleRoll = () => {
    if (!notation || !canRoll) return;
    const result = rollDice(notation);
    setErrorFor(result === null ? notation : null);
    if (result) setLast(result);
  };

  const handleClear = () => {
    setCounts({});
    setBonusText('');
    setD20Mode('normal');
    setLast(null);
    setErrorFor(null);
  };

  return createPortal(
    <div
      className={styles.overlay}
      onPointerDown={e => { pressStartedOnOverlay.current = e.target === e.currentTarget; }}
      onClick={e => {
        const started = pressStartedOnOverlay.current;
        pressStartedOnOverlay.current = false;
        if (started && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label="Dados"
      >
        <div className={styles.header}>
          <span className={styles.title}>🎲 Dados</span>
          <button ref={closeRef} className={styles.closeBtn} onClick={onClose} aria-label="Fechar">✕</button>
        </div>

        <div className={styles.diceGrid}>
          {DIE_SIDES.map(sides => {
            const n = counts[sides] ?? 0;
            return (
              <div key={sides} className={`${styles.dieCell} ${n > 0 ? styles.dieActive : ''}`}>
                <span className={styles.dieLabel}>d{sides}</span>
                <div className={styles.stepper}>
                  <button
                    className={styles.stepBtn}
                    onClick={() => changeCount(sides, -1)}
                    disabled={n <= 0}
                    aria-label={`Menos um d${sides}`}
                  >−</button>
                  <span className={styles.count} aria-live="polite">{n}</span>
                  <button
                    className={styles.stepBtn}
                    onClick={() => changeCount(sides, 1)}
                    disabled={n >= MAX_PER_DIE}
                    aria-label={`Mais um d${sides}`}
                  >+</button>
                </div>
              </div>
            );
          })}
        </div>

        <div className={styles.row}>
          <span className={styles.rowLabel}>Bônus</span>
          <div className={styles.stepper}>
            <button className={styles.stepBtn} onClick={() => changeBonus(-1)} aria-label="Diminuir bônus">−</button>
            <input
              className={styles.bonusInput}
              type="text"
              inputMode="numeric"
              value={bonusText}
              placeholder="0"
              onChange={e => setBonusText(e.target.value)}
              aria-label="Bônus"
            />
            <button className={styles.stepBtn} onClick={() => changeBonus(1)} aria-label="Aumentar bônus">+</button>
          </div>
        </div>

        <div className={styles.modes} role="group" aria-label="Vantagem ou desvantagem">
          {MODES.map(m => (
            <button
              key={m.id}
              className={`${styles.modeBtn} ${effectiveMode === m.id ? styles.modeActive : ''}`}
              onClick={() => setD20Mode(m.id)}
              disabled={!advantageEnabled}
              aria-pressed={effectiveMode === m.id}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className={styles.preview}>
          {notation ? formatNotation(notation) : 'Escolha os dados'}
        </div>
        {tooMany && <div className={styles.hint}>Máximo de 100 dados por rolagem.</div>}
        {errorFor !== null && errorFor === notation && <div className={styles.hint}>Não foi possível rolar. Confira os dados escolhidos.</div>}

        <div className={styles.actions}>
          <button className={`btn btn-primary ${styles.actionBtn}`} onClick={handleRoll} disabled={!canRoll}>
            Rolar
          </button>
          <button className={`btn ${styles.actionBtn}`} onClick={handleClear}>Limpar</button>
        </div>

        {last && (
          <div ref={resultRef} className={styles.result} aria-live="polite">
            <div className={styles.total}>{last.total}</div>
            <div className={styles.breakdown}>{last.breakdown}</div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
