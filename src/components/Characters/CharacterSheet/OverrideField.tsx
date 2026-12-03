import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Character, OverrideKey } from '../../../types/character';
import { normalizeOverrideText, type SheetAlert } from '../../../rules/overrides';
import { readOverrideField } from '../../../rules/engine';
import styles from './OverrideField.module.css';

export type Bounds = readonly [number, number];

// O que os campos calculados da ficha precisam: valor atual, ajustes, alertas e as ações
export interface OverrideApi {
  char: Character;
  alerts: Map<OverrideKey, SheetAlert>;
  // Ficha com escolhas, mas o conteúdo do livro ainda carrega: campo calculado fica só leitura
  locked: boolean;
  commit: (key: OverrideKey, value: number | string) => void;
  // Tira o ajuste (volta ao automático)
  reset: (key: OverrideKey) => void;
  openAdjust: (key: OverrideKey) => void;
}

export const OverrideContext = createContext<OverrideApi | null>(null);

export function useOverrideApi(): OverrideApi {
  const api = useContext(OverrideContext);
  if (!api) throw new Error('OverrideField fora da ficha');
  return api;
}

// id do campo na página, para a faixa de alertas levar até ele
export function overrideFieldId(key: OverrideKey): string {
  return `ovf-${key.replace(/[^a-zA-Z0-9-]/g, '_')}`;
}

const ADJUSTED_TITLE = 'Ajustado à mão — toque para voltar ao automático';
const ALERT_TITLE = 'O cálculo mudou — toque para decidir';

interface Props {
  k: OverrideKey;
  label: string;
  kind?: 'number' | 'text';
  bounds?: Bounds;
  className?: string;
  // Mostra o número sem caixa (ex.: atributo final), mas editável ao tocar
  compact?: boolean;
}

function clampNumber(raw: string, bounds: Bounds | undefined, fallback: number): number {
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return fallback;
  if (!bounds) return n;
  return Math.max(bounds[0], Math.min(bounds[1], n));
}

// Campo de valor calculado com ajuste à mão. Grava ao sair do campo ou com Enter (não a cada tecla).
// ✎ = ajustado à mão; ❗ = o cálculo agora dá outro número. Tocar em qualquer um abre a janela de ajuste.
export function OverrideField({ k, label, kind = 'number', bounds, className, compact }: Props) {
  const { char, alerts, locked, commit, reset, openAdjust } = useOverrideApi();
  const raw = readOverrideField(char, k);
  const value = raw === undefined ? (kind === 'number' ? 0 : '') : raw;
  const [draft, setDraft] = useState(String(value));
  const focused = useRef(false);

  useEffect(() => { if (!focused.current) setDraft(String(value)); }, [value]);

  function finish() {
    focused.current = false;
    if (kind === 'number') {
      const fallback = typeof value === 'number' ? value : Number(value) || 0;
      const n = clampNumber(draft, bounds, fallback);
      setDraft(String(n));
      if (n !== fallback) commit(k, n);
    } else {
      const result = normalizeOverrideText(k, draft);
      if (result.kind === 'invalid') { setDraft(String(value)); return; }
      if (result.kind === 'reset') {
        setDraft(String(value));
        if (k in char.overrides) reset(k);
        return;
      }
      setDraft(result.value);
      if (result.value !== String(value)) commit(k, result.value);
    }
  }

  const adjusted = Boolean(char.build) && k in char.overrides;
  const alert = alerts.has(k);
  const min = bounds && Number.isFinite(bounds[0]) ? bounds[0] : undefined;
  const max = bounds && Number.isFinite(bounds[1]) ? bounds[1] : undefined;

  return (
    <span className={`${styles.wrap} ${compact ? styles.compact : ''} ${className ?? ''}`}>
      <input
        id={overrideFieldId(k)}
        className={`${styles.input} ${alert ? styles.inputAlert : adjusted ? styles.inputAdjusted : ''}`}
        type={kind === 'number' ? 'number' : 'text'}
        inputMode={kind === 'number' ? 'numeric' : undefined}
        min={min} max={max} maxLength={kind === 'text' ? 200 : undefined}
        aria-label={label}
        value={draft}
        readOnly={locked}
        title={locked ? 'Carregando conteúdo do livro…' : undefined}
        onFocus={() => { focused.current = true; }}
        onChange={e => setDraft(e.target.value)}
        onBlur={finish}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
      />
      {(adjusted || alert) && (
        <button type="button"
          className={`${styles.badge} ${alert ? styles.badgeAlert : ''}`}
          title={alert ? ALERT_TITLE : ADJUSTED_TITLE}
          aria-label={`${label}: ${alert ? ALERT_TITLE : ADJUSTED_TITLE}`}
          onClick={() => openAdjust(k)}>
          {alert ? '✎❗' : '✎'}
        </button>
      )}
    </span>
  );
}
