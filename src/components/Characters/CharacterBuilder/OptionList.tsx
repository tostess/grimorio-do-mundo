import { useMemo, useState } from 'react';
import type { BuilderOption } from '../../../domain/character-builder/contract';
import { GLOSSARY } from '../../../data/character-builder/guide';
import styles from './CharacterBuilder.module.css';

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

interface Props {
  options: BuilderOption[];
  selected: string[];
  max: number;
  onChange: (ids: string[]) => void;
  // id → motivo da recomendação
  recommended?: Record<string, string>;
  // Mostra só as recomendadas até tocar em "Ver todas"
  collapseToRecommended?: boolean;
  searchable?: boolean;
  label: string;
}

export function Explain({ short, detail, termIds }: { short: string; detail: string; termIds: string[] }) {
  const [open, setOpen] = useState(false);
  const terms = termIds.map(id => GLOSSARY[id]).filter(Boolean);
  if (!detail && terms.length === 0) return <p className={styles.optShort}>{short}</p>;
  return (
    <div>
      <p className={styles.optShort}>{short}</p>
      <button type="button" className={styles.linkBtn} aria-expanded={open}
        onClick={e => { e.stopPropagation(); setOpen(o => !o); }}>
        {open ? 'Esconder explicação' : 'Explica melhor'}
      </button>
      {open && (
        <div className={styles.explainBox} onClick={e => e.stopPropagation()}>
          {detail && <p className={styles.explainText}>{detail}</p>}
          {terms.map(t => <p key={t.term} className={styles.glossary}><strong>{t.term}:</strong> {t.text}</p>)}
        </div>
      )}
    </div>
  );
}

export function OptionList({ options, selected, max, onChange, recommended, collapseToRecommended, searchable, label }: Props) {
  const [showAll, setShowAll] = useState(!collapseToRecommended);
  const [query, setQuery] = useState('');
  const single = max === 1;

  const visible = useMemo(() => {
    let list = options;
    if (!showAll && recommended) {
      const rec = options.filter(o => recommended[o.ref.id] || selected.includes(o.ref.id));
      if (rec.length > 0) list = rec.sort((a, b) => Object.keys(recommended).indexOf(a.ref.id) - Object.keys(recommended).indexOf(b.ref.id));
    }
    if (query.trim()) {
      const q = normalize(query.trim());
      list = list.filter(o => normalize(o.name).includes(q) || normalize(o.explanation.short).includes(q));
    }
    return list;
  }, [options, showAll, recommended, query, selected]);

  const toggle = (o: BuilderOption) => {
    if (!o.available) return;
    const id = o.ref.id;
    if (single) { onChange(selected.includes(id) ? [] : [id]); return; }
    if (selected.includes(id)) { onChange(selected.filter(x => x !== id)); return; }
    if (selected.length >= max) return;
    onChange([...selected, id]);
  };

  return (
    <div className={styles.optionList} role={single ? 'radiogroup' : 'group'} aria-label={label}>
      {searchable && (
        <input className={styles.search} type="search" placeholder="Buscar…" value={query}
          onChange={e => setQuery(e.target.value)} aria-label={`Buscar em ${label}`} />
      )}
      {!single && <p className={styles.counter}>{selected.length} de {max} escolhidas</p>}
      {visible.map(o => {
        const on = selected.includes(o.ref.id);
        const full = !single && !on && selected.length >= max;
        const rec = recommended?.[o.ref.id];
        return (
          <div key={`${o.ref.kind}:${o.ref.id}`}
            className={`${styles.option} ${on ? styles.optionOn : ''} ${!o.available ? styles.optionOff : ''}`}
            role={single ? 'radio' : 'checkbox'} aria-checked={on} aria-disabled={!o.available || full}
            tabIndex={o.available ? 0 : -1}
            onClick={() => toggle(o)}
            onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(o); } }}>
            <div className={styles.optHead}>
              <span className={styles.optMark} aria-hidden>{on ? (single ? '◉' : '☑') : (single ? '○' : '☐')}</span>
              <span className={styles.optName}>{o.name}</span>
              {rec && <span className={styles.badgeRec}>Recomendado</span>}
              {o.coverage !== 'validated' && <span className={styles.badgeRef}>Só referência</span>}
            </div>
            {rec && <p className={styles.optWhy}>{rec}</p>}
            <Explain {...o.explanation} />
            {!o.available && o.reasons.length > 0 && <p className={styles.optReason}>{o.reasons.join(' ')}</p>}
          </div>
        );
      })}
      {visible.length === 0 && <p className={styles.muted}>Nada encontrado.</p>}
      {recommended && collapseToRecommended && (
        <button type="button" className={styles.secondaryBtn} onClick={() => setShowAll(s => !s)}>
          {showAll ? 'Mostrar só as recomendadas' : `Ver todas (${options.length})`}
        </button>
      )}
    </div>
  );
}
