import { useMemo, useState } from 'react';
import { useAppStore } from '../../../store/context';
import { EventModal } from '../../Timeline/EventModal';
import { DEFAULT_TYPES, type GrimoireEvent } from '../../../types';
import type { InitiativeEntry } from '../../../types/session';
import styles from './CombatReport.module.css';

export interface CombatReportData {
  finalEntries: InitiativeEntry[];
  initialEntries: InitiativeEntry[];
  round: number;
}

export function CombatReport({ report, onClose }: { report: CombatReportData; onClose: () => void }) {
  const { state } = useAppStore();
  const [notes, setNotes] = useState('');
  const [showEventModal, setShowEventModal] = useState(false);

  const rows = useMemo(() => {
    return report.finalEntries.map(entry => {
      const initial = report.initialEntries.find(e => e.id === entry.id);
      const initialHp = initial?.hp ?? entry.hp;
      return {
        entry,
        initialHp,
        delta: initialHp - entry.hp,
        defeated: entry.hp <= 0,
      };
    });
  }, [report]);

  const characterNames = report.finalEntries.filter(e => !e.isNPC).map(e => e.name);
  const npcNames = report.finalEntries.filter(e => e.isNPC).map(e => e.name);
  const npcsTotal = npcNames.length;
  const npcsDefeated = rows.filter(r => r.entry.isNPC && r.defeated).length;
  const pcsTotal = characterNames.length;
  const pcsDown = rows.filter(r => !r.entry.isNPC && r.defeated).length;

  const resultText = npcsTotal > 0 && npcsDefeated === npcsTotal && pcsDown === 0
    ? 'Vitória dos jogadores'
    : pcsTotal > 0 && pcsDown === pcsTotal
      ? 'Derrota do grupo'
      : 'Combate interrompido';

  const summary = `Participantes: ${characterNames.join(', ') || '—'}` +
    (npcNames.length ? `. NPCs: ${npcNames.join(', ')}` : '') +
    `. Rounds: ${report.round}. Resultado: ${resultText}.`;

  const defaultValues: Partial<Omit<GrimoireEvent, 'id'>> = {
    name: `Combate — ${new Date().toLocaleDateString('pt-BR')}`,
    summary,
    era: state.eras[state.eras.length - 1] ?? state.eras[0] ?? '',
    startYear: state.setup.currentYear,
    startMonth: state.setup.currentMonth,
    startDay: state.setup.currentDay,
    tags: [...characterNames.map(n => '@' + n), 'combate', 'sessão'],
    type: DEFAULT_TYPES[0],
    masterNotes: notes,
  };

  if (showEventModal) {
    return (
      <EventModal
        event={null}
        defaultValues={defaultValues}
        onClose={() => { setShowEventModal(false); onClose(); }}
      />
    );
  }

  return (
    <div className={styles.overlay} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <h2>⚔️ Relatório de Combate</h2>
          <button className={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        <p className={styles.resultLine}>
          {report.round} round(s) · <strong>{resultText}</strong>
        </p>

        <div className={styles.table}>
          <div className={styles.tableHeadRow}>
            <span>Nome</span>
            <span>PV inicial → final</span>
            <span>Status</span>
          </div>
          {rows.map(({ entry, initialHp, delta, defeated }) => (
            <div key={entry.id} className={styles.tableRow}>
              <span className={styles.rowName}>
                {entry.name}
                {entry.isNPC && <span className={styles.npcTag}>NPC</span>}
              </span>
              <span className={styles.rowHp}>
                {initialHp} → {entry.hp}
                {delta !== 0 && (
                  <span className={delta > 0 ? styles.dmgTag : styles.healTag}>
                    {delta > 0 ? `-${delta}` : `+${Math.abs(delta)}`}
                  </span>
                )}
              </span>
              <span className={defeated ? styles.statusDown : styles.statusOk}>
                {defeated ? 'Derrotado' : 'De pé'}
              </span>
            </div>
          ))}
        </div>

        <label className={styles.notesLabel}>
          Notas do Mestre
          <textarea
            className={styles.notesArea}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="O que aconteceu de importante neste combate?"
            rows={3}
          />
        </label>

        <div className={styles.previewBox}>
          <span className={styles.previewLabel}>Prévia do evento</span>
          <p className={styles.previewText}>{summary}</p>
        </div>

        <div className={styles.footer}>
          <button className="btn btn-sm" onClick={onClose}>Fechar sem salvar</button>
          <button className="btn btn-primary" onClick={() => setShowEventModal(true)}>
            💾 Salvar como Evento na Timeline
          </button>
        </div>
      </div>
    </div>
  );
}
