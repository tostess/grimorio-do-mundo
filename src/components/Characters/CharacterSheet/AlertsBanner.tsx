import { useEffect, useState } from 'react';
import type { OverrideKey } from '../../../types/character';
import type { SheetAlert } from '../../../rules/overrides';
import { Dialog } from './Dialog';
import styles from './AlertsBanner.module.css';

function show(v: number | string | undefined): string {
  return v === undefined || v === '' ? '—' : String(v);
}

interface AdjustProps {
  label: string;
  auto: number | string | undefined;
  current: number | string | undefined;
  onRecalc: () => void;
  onKeep: () => void;
}

// Corpo da decisão de um campo ajustado: "Calculado agora: X · Seu valor: Y" + [Recalcular (X)] [Manter Y]
function AdjustChoice({ label, auto, current, onRecalc, onKeep }: AdjustProps) {
  return (
    <div className={styles.choice}>
      <strong className={styles.choiceLabel}>{label}</strong>
      <span className={styles.choiceValues}>
        Calculado agora: <strong>{show(auto)}</strong> · Seu valor: <strong>{show(current)}</strong>
      </span>
      <span className={styles.choiceButtons}>
        <button type="button" className={styles.recalcBtn} onClick={onRecalc}>Recalcular ({show(auto)})</button>
        <button type="button" className={styles.keepBtn} onClick={onKeep}>Manter {show(current)}</button>
      </span>
    </div>
  );
}

export function AdjustDialog(props: AdjustProps & { onClose: () => void }) {
  const { onClose, onRecalc, onKeep } = props;
  return (
    <Dialog title="Valor ajustado à mão" size="small" onClose={onClose}>
      <AdjustChoice {...props}
        onRecalc={() => { onRecalc(); onClose(); }}
        onKeep={() => { onKeep(); onClose(); }} />
    </Dialog>
  );
}

interface BannerProps {
  alerts: SheetAlert[];
  onGoTo: (key: OverrideKey) => void;
  onRecalc: (key: OverrideKey) => void;
  onKeep: (key: OverrideKey) => void;
  // Só informa (ficha travada do jogador): sem links nem revisão
  readOnly?: boolean;
}

// Faixa no topo da ficha: campos ajustados à mão cujo cálculo mudou (❗)
export function AlertsBanner({ alerts, onGoTo, onRecalc, onKeep, readOnly = false }: BannerProps) {
  const [reviewing, setReviewing] = useState(false);
  // A faixa some sem desmontar (retorna null): sem isso, o próximo ❗ reabriria a revisão sozinho
  useEffect(() => { if (alerts.length === 0) setReviewing(false); }, [alerts.length]);
  if (alerts.length === 0) return null;
  const n = alerts.length;
  const text = n === 1
    ? '❗ 1 valor ajustado à mão ficou diferente do cálculo: '
    : `❗ ${n} valores ajustados à mão ficaram diferentes do cálculo: `;

  return (
    <div className={styles.banner} role="status">
      <span className={styles.text}>
        {text}
        {alerts.map((a, i) => (
          <span key={a.key}>
            {i > 0 && ', '}
            {readOnly
              ? a.label
              : <button type="button" className={styles.link} onClick={() => onGoTo(a.key)}>{a.label}</button>}
          </span>
        ))}
      </span>
      {!readOnly && <button type="button" className={styles.reviewBtn} onClick={() => setReviewing(true)}>Revisar todos</button>}
      {reviewing && !readOnly && (
        <Dialog title="Revisar valores ajustados" onClose={() => setReviewing(false)}>
          {alerts.map(a => (
            <AdjustChoice key={a.key} label={a.label} auto={a.auto} current={a.current}
              onRecalc={() => onRecalc(a.key)} onKeep={() => onKeep(a.key)} />
          ))}
        </Dialog>
      )}
    </div>
  );
}
