import { useEffect, useRef, useState } from 'react';
import { Dialog } from '../../Characters/CharacterSheet/Dialog';
import { useSessionStore } from '../../../store/sessionContext';
import { INITIATIVE_MAX, INITIATIVE_MIN } from '../../../session/combat';
import { OPEN_INITIATIVE_EVENT } from '../Combat/combatEvents';
import { formatMod } from '../../../types/character';
import styles from '../Combat/Combat.module.css';

const EXTRA_LIMIT = 20;

/**
 * Janela "Role sua iniciativa" (celular e PC). Abre sozinha na fase de iniciativa enquanto o jogador
 * não rolou; minimizada, volta pelo botão da faixa de retratos. Reconectando nessa fase, reabre.
 */
export function InitiativePrompt() {
  const { session, rollDice, sendInitiativeRoll } = useSessionStore();
  const { combat, myPeerId, myCharacter } = session;
  const mine = combat.entries.find(e => e.peerId && e.peerId === myPeerId);
  const pending = combat.phase === 'rolling' && mine !== undefined && mine.initiative === null;

  const [minimized, setMinimized] = useState(false);
  const [extra, setExtra] = useState(0);
  const [result, setResult] = useState<{ total: number; breakdown: string } | null>(null);
  const closeTimer = useRef<number | null>(null);

  // Nova fase de iniciativa (ou reconexão): abre de novo, sem resultado antigo
  useEffect(() => {
    if (pending) { setMinimized(false); setResult(null); }
  }, [pending]);

  useEffect(() => {
    const open = () => setMinimized(false);
    window.addEventListener(OPEN_INITIATIVE_EVENT, open);
    return () => window.removeEventListener(OPEN_INITIATIVE_EVENT, open);
  }, []);

  useEffect(() => () => { if (closeTimer.current) window.clearTimeout(closeTimer.current); }, []);

  const showing = (pending && !minimized) || result !== null;
  if (!showing) return null;

  const base = mine?.initBonus ?? myCharacter?.initiative ?? 0;
  const bonus = base + extra;
  const notation = `1d20${bonus === 0 ? '' : bonus > 0 ? `+${bonus}` : `${bonus}`}`;

  function roll() {
    const r = rollDice(notation, 'Iniciativa');
    if (!r) return;
    const total = Math.max(INITIATIVE_MIN, Math.min(INITIATIVE_MAX, r.total));
    sendInitiativeRoll(total);
    setResult({ total, breakdown: r.breakdown });
    closeTimer.current = window.setTimeout(() => { setResult(null); setExtra(0); }, 1800);
  }

  function setExtraSafe(n: number) {
    setExtra(Math.max(-EXTRA_LIMIT, Math.min(EXTRA_LIMIT, Math.round(n))));
  }

  return (
    <Dialog
      title="🎲 Role sua iniciativa"
      size="small"
      onClose={() => { if (result) { setResult(null); setExtra(0); } else setMinimized(true); }}
    >
      <div className={styles.menuBody}>
        {result ? (
          <div className={styles.iniResult} role="status">
            <span className={styles.iniTotal}>{result.total}</span>
            <span className={styles.hint}>{result.breakdown}</span>
          </div>
        ) : (
          <>
            <p className={styles.hint}>
              d20 {formatMod(base)} (iniciativa da ficha)
            </p>
            <div className={styles.menuRow}>
              <span className={styles.npcField}>Bônus extra</span>
            </div>
            <div className={styles.extraRow}>
              <button type="button" className="btn" aria-label="Diminuir bônus" onClick={() => setExtraSafe(extra - 1)}>−</button>
              <input
                type="number"
                inputMode="numeric"
                className={styles.textInput}
                value={extra}
                aria-label="Bônus extra"
                onChange={e => { const n = parseInt(e.target.value, 10); setExtraSafe(Number.isFinite(n) ? n : 0); }}
              />
              <button type="button" className="btn" aria-label="Aumentar bônus" onClick={() => setExtraSafe(extra + 1)}>+</button>
            </div>
            <p className={styles.hint}>Total: <strong>{notation}</strong></p>
            <button type="button" className={`btn btn-primary ${styles.bigBtn}`} onClick={roll}>🎲 Rolar iniciativa</button>
          </>
        )}
      </div>
    </Dialog>
  );
}
