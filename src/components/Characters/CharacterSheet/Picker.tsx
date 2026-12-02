import { useMemo, useState } from 'react';
import { normalizeName } from '../../../rules/names';
import { Dialog } from './Dialog';
import styles from './Picker.module.css';

export interface PickerItem {
  id: string;
  name: string;
  // Linha curta abaixo do nome (ex.: "Dado de vida d10")
  meta?: string;
  description: string;
  // Conteúdo da biblioteca própria do mestre → selo "Próprio"
  custom?: boolean;
  // Já vem de outra fonte (ex.: perícia da raça): não pode ser marcado aqui
  disabledReason?: string;
  // Valor do filtro (ex.: categoria do item), quando o seletor tem filtro
  group?: string;
}

interface Props {
  title: string;
  items: PickerItem[];
  selected: string[];
  // 1 = escolhe na hora; >1 = marca até N e conclui
  max?: number;
  // Rótulo do botão que tira a escolha (só no modo de uma escolha)
  noneLabel?: string;
  onConfirm: (ids: string[]) => void;
  onClose: () => void;
  // Filtro por grupo (ex.: categoria do item) acima da lista
  filters?: { id: string; label: string }[];
  filterLabel?: string;
  // Rótulo do botão de escolha (padrão "Escolher")
  chooseLabel?: string;
}

// Lista com busca (sem acento) e descrição completa antes de escolher. Tela cheia no celular.
export function Picker({
  title, items, selected, max = 1, noneLabel, onConfirm, onClose, filters, filterLabel = 'Filtro', chooseLabel = 'Escolher',
}: Props) {
  const multi = max > 1;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState<string | null>(multi ? null : selected[0] ?? null);
  const [marked, setMarked] = useState<string[]>(selected);

  const visible = useMemo(() => {
    const q = normalizeName(query);
    const inGroup = filter ? items.filter(i => i.group === filter) : items;
    if (!q) return inGroup;
    return inGroup.filter(i => normalizeName(`${i.name} ${i.meta ?? ''}`).includes(q));
  }, [items, query, filter]);

  function choose(id: string) {
    onConfirm([id]);
    onClose();
  }

  function toggle(id: string) {
    setMarked(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= max) return prev;
      return [...prev, id];
    });
  }

  const footer = multi ? (
    <>
      <span className={styles.count}>{marked.length}/{max} escolhidos</span>
      <button type="button" className={styles.primaryBtn} onClick={() => { onConfirm(marked); onClose(); }}>Concluir</button>
    </>
  ) : undefined;

  return (
    <Dialog title={title} onClose={onClose} footer={footer}>
      <input className={styles.search} type="search" value={query} placeholder="Buscar…"
        aria-label="Buscar" onChange={e => setQuery(e.target.value)} />
      {filters && (
        <select className={styles.filter} value={filter} aria-label={filterLabel} onChange={e => setFilter(e.target.value)}>
          <option value="">Todas as categorias</option>
          {filters.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      )}
      {!multi && noneLabel && selected.length > 0 && (
        <button type="button" className={styles.noneBtn} onClick={() => { onConfirm([]); onClose(); }}>{noneLabel}</button>
      )}
      <div className={styles.list}>
        {visible.length === 0 && <p className={styles.status}>Nada encontrado.</p>}
        {visible.map(item => {
          const isOpen = open === item.id;
          const isMarked = multi ? marked.includes(item.id) : selected.includes(item.id);
          const full = multi && !isMarked && marked.length >= max;
          return (
            <div key={item.id} className={`${styles.item} ${isMarked ? styles.itemMarked : ''}`}>
              <div className={styles.row}>
                <button type="button" className={styles.nameBtn} aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : item.id)}>
                  <span className={styles.name}>
                    {item.name}
                    {item.custom && <span className={styles.customSeal}>Próprio</span>}
                  </span>
                  {item.meta && <span className={styles.meta}>{item.meta}</span>}
                </button>
                {item.disabledReason
                  ? <span className={styles.disabled}>{item.disabledReason}</span>
                  : multi
                    ? (
                      <button type="button" className={isMarked ? styles.markedBtn : styles.chooseBtn}
                        aria-pressed={isMarked} disabled={full} onClick={() => toggle(item.id)}>
                        {isMarked ? '✓ Marcado' : 'Marcar'}
                      </button>
                    )
                    : isMarked
                      ? <span className={styles.current}>✓ Escolhido</span>
                      : <button type="button" className={styles.chooseBtn} onClick={() => choose(item.id)}>{chooseLabel}</button>}
              </div>
              {isOpen && <p className={styles.description}>{item.description || 'Sem descrição.'}</p>}
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}
