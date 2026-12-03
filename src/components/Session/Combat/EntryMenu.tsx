import { useState } from 'react';
import { Dialog } from '../../Characters/CharacterSheet/Dialog';
import { useSessionStore } from '../../../store/sessionContext';
import { isDown, isValidInitiative } from '../../../session/combat';
import styles from './Combat.module.css';

/** Menu do mestre ao tocar num retrato: iniciativa, posição, dano/cura e remover. */
export function EntryMenu({ entryId, onClose }: { entryId: string; onClose: () => void }) {
  const { session, combatSetInitiative, combatMove, combatRemove, applyHp } = useSessionStore();
  const { combat } = session;
  const index = combat.entries.findIndex(e => e.id === entryId);
  const entry = index >= 0 ? combat.entries[index] : undefined;
  const [ini, setIni] = useState(entry?.initiative === null || entry?.initiative === undefined ? '' : String(entry.initiative));
  const [amount, setAmount] = useState('');

  if (!entry) return null;
  const parsedIni = ini.trim() === '' ? null : Number(ini);
  const iniOk = parsedIni === null || isValidInitiative(parsedIni);

  function rollIni() {
    if (!entry) return;
    const total = Math.floor(Math.random() * 20) + 1 + Math.round(entry.initBonus);
    setIni(String(Math.max(-20, Math.min(60, total))));
  }

  function hpChange(sign: 1 | -1) {
    if (!entry) return;
    const n = parseInt(amount, 10);
    if (!Number.isFinite(n) || n <= 0) return;
    const hp = sign < 0 ? Math.max(0, entry.hp - n) : Math.min(entry.hpMax, entry.hp + n);
    applyHp(entry.id, hp);
    setAmount('');
  }

  return (
    <Dialog title={entry.name} onClose={onClose} size="small">
      <div className={styles.menuBody}>
        <p className={styles.hint}>
          {entry.hp}/{entry.hpMax} PV · CA {entry.ac}{isDown(entry) ? ' · caído' : ''}
          {entry.initiative !== null ? ` · iniciativa ${entry.initiative}` : ''}
        </p>

        <div className={styles.menuRow}>
          <label className={styles.npcField}>Iniciativa
            <input type="number" inputMode="numeric" value={ini} onChange={e => setIni(e.target.value)} placeholder="—" />
          </label>
          <button type="button" className="btn" onClick={rollIni} title={`d20 ${entry.initBonus >= 0 ? '+' : ''}${entry.initBonus}`}>🎲</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!iniOk}
            onClick={() => { combatSetInitiative(entry.id, parsedIni); }}
          >Salvar</button>
        </div>

        <div className={styles.menuRow}>
          <label className={styles.npcField}>PV
            <input type="number" inputMode="numeric" min={1} value={amount} onChange={e => setAmount(e.target.value)} />
          </label>
          <button type="button" className="btn btn-danger" onClick={() => hpChange(-1)}>Dano</button>
          <button type="button" className="btn" onClick={() => hpChange(1)}>Cura</button>
        </div>

        <div className={styles.menuRow}>
          <button type="button" className="btn" disabled={index === 0} onClick={() => combatMove(entry.id, index - 1)}>← Antes</button>
          <button type="button" className="btn" disabled={index === combat.entries.length - 1} onClick={() => combatMove(entry.id, index + 1)}>Depois →</button>
        </div>

        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            if (!confirm(`Tirar ${entry.name} da ordem do combate?`)) return;
            combatRemove(entry.id);
            onClose();
          }}
        >Remover da ordem</button>
      </div>
    </Dialog>
  );
}
