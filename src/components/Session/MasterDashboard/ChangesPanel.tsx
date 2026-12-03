import { useEffect, useMemo, useState } from 'react';
import { revertChange, type SheetChange, type SheetChangeEntry } from '../../../rules/sheetDiff';
import { applyBuild } from '../../../rules/engine';
import { loadMasterContent } from '../../../rules/masterContent';
import {
  loadCharacterDB, loadSheetChangesDB, markSheetChangeUndoneDB, patchCharacterDB,
} from '../../../utils/storageDB';
import { emitCharacterSaved } from '../../../utils/characterEvents';
import { onSheetChange } from '../../../utils/sheetChangeEvents';
import { sameJson } from '../../../session/sameJson';
import styles from './ChangesPanel.module.css';

const CONFLICT_QUESTION = 'Este campo mudou depois. Desfazer mesmo assim?';
const CONTENT_UNAVAILABLE = 'Conteúdo do livro não carregou; tente de novo em instantes.';

function needsContent(path: string): boolean {
  // 'build:activate' restaura um retrato guardado: não precisa recalcular
  if (path === 'build:activate') return false;
  return path === 'level' || path.startsWith('build') || path.startsWith('inventory');
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

interface Row { entry: SheetChangeEntry; change: SheetChange; undone: boolean }

// Só o mestre vê: o que cada jogador mudou na própria ficha, com desfazer por linha
export function ChangesPanel({ worldId }: { worldId: string }) {
  const [entries, setEntries] = useState<SheetChangeEntry[]>([]);
  const [filterId, setFilterId] = useState('');
  const [showCounters, setShowCounters] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadSheetChangesDB(worldId).then(list => { if (alive) setEntries(list); }).catch(console.warn);
    const off = onSheetChange((wid, entry) => {
      if (wid !== worldId) return;
      setEntries(prev => (prev.some(e => e.id === entry.id) ? prev : [entry, ...prev]));
    });
    return () => { alive = false; off(); };
  }, [worldId]);

  const people = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of entries) if (!seen.has(e.characterId)) seen.set(e.characterId, e.characterName);
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  }, [entries]);

  const rows = useMemo<Row[]>(() => entries
    .filter(e => !filterId || e.characterId === filterId)
    .flatMap(entry => entry.changes
      .filter(c => showCounters || c.kind !== 'counter')
      .map(change => ({ entry, change, undone: (entry.undone ?? []).includes(change.id) }))),
  [entries, filterId, showCounters]);

  async function undo(row: Row) {
    setError(null);
    const { entry, change } = row;
    try {
      const current = await loadCharacterDB(entry.characterId);
      if (!current) { setError('Personagem não encontrado.'); return; }
      const content = await loadMasterContent(worldId);
      // Sem o livro a calculadora não roda: desfazer nível/escolhas/itens deixaria os números velhos
      if (!content && current.build && needsContent(change.path)) { setError(CONTENT_UNAVAILABLE); return; }
      const conflictConfirmed = revertChange(current, change).conflict;
      if (conflictConfirmed && !window.confirm(CONFLICT_QUESTION)) return;
      // Lê de novo dentro da fila: o jogador pode ter gravado enquanto o aviso estava aberto
      const saved = await patchCharacterDB(entry.characterId, stored => {
        const { result, conflict } = revertChange(stored, change);
        if (conflict && (!conflictConfirmed || !sameJson(stored, current))) return null;
        const next = content && result.build ? applyBuild(result, content) : result;
        return { ...next, updatedAt: new Date().toISOString() };
      });
      if (!saved) { setError('Não foi possível desfazer.'); return; }
      // Sobe a versão da ficha e reenvia ao celular do dono (a ficha do mestre prevalece)
      emitCharacterSaved(saved, 'master');
      await markSheetChangeUndoneDB(entry.id, change.id);
      setEntries(prev => prev.map(e => (e.id === entry.id ? { ...e, undone: [...(e.undone ?? []), change.id] } : e)));
    } catch (err) {
      console.warn('[Alterações] falha ao desfazer:', err);
      setError('Não foi possível desfazer.');
    }
  }

  return (
    <section className={styles.panel} aria-label="Alterações dos jogadores">
      <div className={styles.head}>
        <h3 className={styles.title}>📋 Alterações dos jogadores</h3>
        <select
          className={styles.filter}
          value={filterId}
          onChange={e => setFilterId(e.target.value)}
          aria-label="Filtrar por personagem"
        >
          <option value="">Todos os personagens</option>
          {people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <label className={styles.check}>
          <input type="checkbox" checked={showCounters} onChange={e => setShowCounters(e.target.checked)} />
          Mostrar contadores de jogo
        </label>
      </div>
      <p className={styles.hint}>
        Só você vê este registro. Desfazer devolve o campo ao valor de antes e o celular do jogador recebe a sua versão.
      </p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {rows.length === 0 ? (
        <p className={styles.empty}>Nenhuma alteração registrada.</p>
      ) : (
        <ul className={styles.list} aria-label="Alterações">
          {rows.map(row => (
            <li
              key={`${row.entry.id}:${row.change.id}`}
              className={`${styles.row} ${row.change.kind === 'counter' ? styles.rowCounter : ''} ${row.undone ? styles.rowUndone : ''}`}
            >
              <span className={styles.time}>{formatTime(row.entry.ts)}</span>
              <span className={styles.who}>{row.entry.characterName}</span>
              <span className={styles.text}>{row.change.label}</span>
              {row.undone
                ? <span className={styles.undone}>desfeito</span>
                : <button className={`btn btn-sm ${styles.undoBtn}`} onClick={() => { void undo(row); }}>↩ Desfazer</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
