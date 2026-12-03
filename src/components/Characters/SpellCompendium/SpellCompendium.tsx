import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SPELL_SCHOOLS, type Spell } from '../../../types/character';
import {
  loadSrdSpells, normalizeSpellName, srdToSpell, SRD_ATTRIBUTION, type SrdSpell,
} from '../../../data/srdSpells';
import { SpellCardView } from '../SpellCard/SpellCard';
import { SpellName } from '../SpellCard/RitualMark';
import styles from './SpellCompendium.module.css';

const SRD_CLASSES = ['Bardo', 'Bruxo', 'Clérigo', 'Druida', 'Feiticeiro', 'Mago', 'Paladino', 'Patrulheiro'] as const;

interface Props {
  owned: Spell[];
  onAdd: (spell: Spell) => void;
  onAddBlank: () => void;
  onClose: () => void;
}

export function SpellCompendium({ owned, onAdd, onAddBlank, onClose }: Props) {
  const [spells, setSpells] = useState<SrdSpell[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('all');
  const [cls, setCls] = useState('all');
  const [school, setSchool] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pressStartedOnOverlay = useRef(false);

  useEffect(() => {
    let alive = true;
    loadSrdSpells().then(list => { if (alive) setSpells(list); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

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

  const ownedIndexes = useMemo(
    () => new Set(owned.map(s => s.srdIndex).filter((i): i is string => Boolean(i))),
    [owned],
  );

  const visible = useMemo(() => {
    if (!spells) return [];
    const q = normalizeSpellName(query);
    return spells.filter(s =>
      (q === '' || normalizeSpellName(s.name).includes(q)) &&
      (level === 'all' || s.level === Number(level)) &&
      (cls === 'all' || s.classes.includes(cls)) &&
      (school === 'all' || s.school === school));
  }, [spells, query, level, cls, school]);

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
      <div className={styles.panel} role="dialog" aria-modal="true" aria-label="Compêndio de magias">
        <div className={styles.header}>
          <span className={styles.title}>📖 Compêndio de magias</span>
          <button ref={closeRef} type="button" className={styles.closeBtn} onClick={onClose} aria-label="Fechar">✕</button>
        </div>

        <button type="button" className={styles.blankBtn} onClick={onAddBlank}>✨ Magia em branco</button>

        <div className={styles.filters}>
          <input className={styles.search} type="search" value={query} placeholder="Buscar magia…"
            aria-label="Buscar magia" onChange={e => setQuery(e.target.value)} />
          <select className={styles.select} value={level} aria-label="Filtrar por círculo"
            onChange={e => setLevel(e.target.value)}>
            <option value="all">Todos os círculos</option>
            <option value="0">Truques</option>
            {Array.from({ length: 9 }, (_, i) => i + 1).map(lv => (
              <option key={lv} value={lv}>{lv}º círculo</option>
            ))}
          </select>
          <select className={styles.select} value={cls} aria-label="Filtrar por classe"
            onChange={e => setCls(e.target.value)}>
            <option value="all">Todas as classes</option>
            {SRD_CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className={styles.select} value={school} aria-label="Filtrar por escola"
            onChange={e => setSchool(e.target.value)}>
            <option value="all">Todas as escolas</option>
            {SPELL_SCHOOLS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className={styles.list}>
          {failed && <p className={styles.status}>Não foi possível carregar as magias.</p>}
          {!failed && !spells && <p className={styles.status}>Carregando magias…</p>}
          {spells && visible.length === 0 && <p className={styles.status}>Nenhuma magia encontrada.</p>}
          {visible.map(s => {
            const isOpen = expanded === s.srdIndex;
            const inSheet = ownedIndexes.has(s.srdIndex);
            return (
              <div key={s.srdIndex} className={styles.item}>
                <div className={styles.row}>
                  <button type="button" className={styles.nameBtn} aria-expanded={isOpen}
                    onClick={() => setExpanded(isOpen ? null : s.srdIndex)}>
                    <span className={styles.name}><SpellName name={s.name} ritual={s.ritual} /></span>
                    <span className={styles.meta}>
                      {s.level === 0 ? 'Truque' : `${s.level}º`} · {s.school}
                    </span>
                  </button>
                  {inSheet
                    ? <span className={styles.owned}>✓ na ficha</span>
                    : <button type="button" className={styles.addBtn} onClick={() => onAdd(srdToSpell(s))}>Adicionar</button>}
                </div>
                {isOpen && <SpellCardView spell={{ ...srdToSpell(s), id: s.srdIndex }} />}
              </div>
            );
          })}
        </div>

        <p className={styles.credits}>{SRD_ATTRIBUTION}</p>
      </div>
    </div>,
    document.body,
  );
}
