import { useMemo, useState } from 'react';
import type { BuilderOption } from '../../../domain/character-builder/contract';
import type { Spell } from '../../../types/character';
import { SpellCardView } from '../SpellCard/SpellCard';
import { SpellName } from '../SpellCard/RitualMark';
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
  // Ouro/prata/bronze: id → posição e motivo
  medals?: Record<string, Medal>;
  // Magias: marca de ritual no nome e "Detalhes" com o bloco completo
  spellLookup?: (id: string) => Spell | undefined;
}

export interface Medal { rank: 1 | 2 | 3; reason: string }

const MEDAL_TEXT: Record<Medal['rank'], string> = { 1: 'Melhor combinação', 2: '2ª melhor', 3: '3ª melhor' };
const MEDAL_CLASS: Record<Medal['rank'], string> = { 1: styles.medalGold, 2: styles.medalSilver, 3: styles.medalBronze };

export function MedalBadge({ rank, text }: { rank: Medal['rank']; text?: string }) {
  return (
    <span className={`${styles.medal} ${MEDAL_CLASS[rank]}`}>
      <span className={styles.medalIcon} aria-hidden>{rank}</span>{text ?? MEDAL_TEXT[rank]}
    </span>
  );
}

function SpellDetails({ short, spell }: { short: string; spell: Spell }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <p className={styles.optShort}>{short}</p>
      <button type="button" className={styles.detailsBtn} aria-expanded={open}
        onClick={e => { e.stopPropagation(); setOpen(o => !o); }}>
        {open ? '▾ Esconder detalhes' : '▸ DETALHES'}
      </button>
      {open && <div className={styles.spellDetails} onClick={e => e.stopPropagation()}><SpellCardView spell={spell} /></div>}
    </div>
  );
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

export function OptionList({ options, selected, max, onChange, recommended, collapseToRecommended, searchable, label, medals, spellLookup }: Props) {
  const [showAll, setShowAll] = useState(!collapseToRecommended);
  const [query, setQuery] = useState('');
  const single = max === 1;

  const visible = useMemo(() => {
    let list = options;
    if (!showAll && recommended) {
      const rec = options.filter(o => recommended[o.ref.id] || selected.includes(o.ref.id));
      if (rec.length > 0) list = rec.sort((a, b) => Object.keys(recommended).indexOf(a.ref.id) - Object.keys(recommended).indexOf(b.ref.id));
    }
    if (medals) {
      const rank = (o: BuilderOption) => medals[o.ref.id]?.rank ?? 9;
      list = [...list].sort((a, b) => rank(a) - rank(b));
    }
    if (query.trim()) {
      const q = normalize(query.trim());
      list = list.filter(o => normalize(o.name).includes(q) || normalize(o.explanation.short).includes(q));
    }
    return list;
  }, [options, showAll, recommended, query, selected, medals]);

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
        const medal = medals?.[o.ref.id];
        const spell = o.ref.kind === 'spell' ? spellLookup?.(o.ref.id) : undefined;
        return (
          <div key={`${o.ref.kind}:${o.ref.id}`}
            className={`${styles.option} ${on ? styles.optionOn : ''} ${!o.available ? styles.optionOff : ''}`}
            role={single ? 'radio' : 'checkbox'} aria-checked={on} aria-disabled={!o.available || full}
            tabIndex={o.available ? 0 : -1}
            onClick={() => toggle(o)}
            onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(o); } }}>
            <div className={styles.optHead}>
              <span className={styles.optMark} aria-hidden>{on ? (single ? '◉' : '☑') : (single ? '○' : '☐')}</span>
              <span className={styles.optName}>{spell ? <SpellName name={o.name} ritual={spell.ritual} /> : o.name}</span>
              {medal && <MedalBadge rank={medal.rank} />}
              {rec && <span className={styles.badgeRec}>Recomendado</span>}
              {o.coverage !== 'validated' && <span className={styles.badgeRef}>Só referência</span>}
            </div>
            {rec && <p className={styles.optWhy}>{rec}</p>}
            {medal && <p className={styles.medalWhy}>{medal.reason}</p>}
            {spell ? <SpellDetails short={o.explanation.short} spell={spell} /> : <Explain {...o.explanation} />}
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
