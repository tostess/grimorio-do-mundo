import { useState } from 'react';
import { Dialog } from '../../Characters/CharacterSheet/Dialog';
import { useSessionStore } from '../../../store/sessionContext';
import { playerEntry } from '../../../session/combat';
import type { AdvantageSide, InitiativeEntry } from '../../../types/session';
import styles from './Combat.module.css';

interface NpcRow {
  id: string;
  name: string;
  hp: string;
  ac: string;
  bonus: string;
  color?: string;
  checked: boolean;
}

function toInt(v: string, fallback: number): number {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

/** Janela "Iniciar combate" do mestre: prontos, NPCs e Turno de Vantagem. */
export function CombatSetupDialog({ onClose, onStarted }: { onClose: () => void; onStarted?: (entries: InitiativeEntry[]) => void }) {
  const { session, combatSetup, setPeerReadyAsMaster } = useSessionStore();
  const activeRecord = session.activeBattleMapId
    ? session.battleMaps.find(b => b.map.id === session.activeBattleMapId) ?? null
    : null;

  const [npcs, setNpcs] = useState<NpcRow[]>(() => {
    const rows: NpcRow[] = session.npcs.map(n => ({
      id: n.id, name: n.name, hp: String(n.hp), ac: String(n.ac), bonus: '0', color: n.color, checked: false,
    }));
    for (const t of activeRecord?.tokens ?? []) {
      if (!t.isNPC || rows.some(r => r.id === t.id || r.name === t.name)) continue;
      rows.push({ id: t.id, name: t.name, hp: '10', ac: '10', bonus: '0', color: t.color, checked: true });
    }
    return rows;
  });
  const [side, setSide] = useState<AdvantageSide | null>(null);
  const [newName, setNewName] = useState('');

  const connected = session.peers.filter(p => p.connected);
  const ready = connected.filter(p => p.ready);

  function patch(id: string, p: Partial<NpcRow>) {
    setNpcs(prev => prev.map(r => r.id === id ? { ...r, ...p } : r));
  }

  function addNpcRow() {
    const name = newName.trim();
    if (!name) return;
    setNpcs(prev => [...prev, {
      id: 'npc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name, hp: '10', ac: '10', bonus: '0', checked: true,
    }]);
    setNewName('');
  }

  const chosenNpcs = npcs.filter(r => r.checked && r.name.trim());
  const total = ready.length + chosenNpcs.length;

  function start() {
    const entries: InitiativeEntry[] = [
      ...ready.map(p => playerEntry(p.peerId, p.playerName, session.assignedCharacters[p.peerId])),
      ...chosenNpcs.map(r => {
        const hp = Math.max(1, toInt(r.hp, 10));
        return {
          id: r.id, name: r.name.trim(), initiative: null, initBonus: toInt(r.bonus, 0),
          hp, hpMax: hp, ac: toInt(r.ac, 10), isNPC: true, conditions: [], color: r.color,
        } satisfies InitiativeEntry;
      }),
    ];
    if (entries.length === 0) return;
    combatSetup(entries, side);
    onStarted?.(entries);
    onClose();
  }

  return (
    <Dialog
      title="⚔️ Iniciar combate"
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn btn-primary" onClick={start} disabled={total === 0}>
            Iniciar ({total})
          </button>
        </>
      )}
    >
      <section className={styles.setupSection}>
        <h4>Jogadores</h4>
        <p className={styles.hint}>Só entra quem está pronto. Toque para marcar ou desmarcar.</p>
        {connected.length === 0 && <p className={styles.hint}>Nenhum jogador conectado.</p>}
        <ul className={styles.setupList}>
          {connected.map(p => {
            const char = session.assignedCharacters[p.peerId];
            return (
              <li key={p.peerId}>
                <button
                  type="button"
                  className={`btn ${styles.readyToggle} ${p.ready ? styles.readyToggleOn : ''}`}
                  aria-pressed={p.ready}
                  onClick={() => setPeerReadyAsMaster(p.peerId, !p.ready)}
                >
                  {p.ready ? '✅' : '⏳'} {char?.name ?? p.playerName}
                  {char && <span className={styles.hint}> · {char.hpCurrent}/{char.hpMax} PV · CA {char.armorClass}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className={styles.setupSection}>
        <h4>NPCs e inimigos</h4>
        <ul className={styles.setupList}>
          {npcs.map(r => (
            <li key={r.id} className={styles.npcRow}>
              <label className={styles.npcCheck}>
                <input type="checkbox" checked={r.checked} onChange={e => patch(r.id, { checked: e.target.checked })} />
                <span>{r.name}</span>
              </label>
              <label className={styles.npcField}>PV
                <input type="number" inputMode="numeric" value={r.hp} onChange={e => patch(r.id, { hp: e.target.value })} />
              </label>
              <label className={styles.npcField}>CA
                <input type="number" inputMode="numeric" value={r.ac} onChange={e => patch(r.id, { ac: e.target.value })} />
              </label>
              <label className={styles.npcField}>Ini +
                <input type="number" inputMode="numeric" value={r.bonus} onChange={e => patch(r.id, { bonus: e.target.value })} />
              </label>
            </li>
          ))}
        </ul>
        <div className={styles.addNpc}>
          <input
            className={styles.textInput}
            value={newName}
            placeholder="Nome do NPC"
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') addNpcRow(); }}
          />
          <button type="button" className="btn" onClick={addNpcRow} disabled={!newName.trim()}>+ NPC</button>
        </div>
      </section>

      <section className={styles.setupSection}>
        <h4>Turno de Vantagem</h4>
        <p className={styles.hint}>Um lado age livremente antes de rolar a iniciativa.</p>
        <div className={styles.sideChoice} role="radiogroup" aria-label="Turno de Vantagem">
          {([[null, 'Nenhum'], ['players', 'Jogadores'], ['enemies', 'Inimigos']] as const).map(([value, label]) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={side === value}
              className={`btn ${side === value ? 'btn-primary' : ''}`}
              onClick={() => setSide(value)}
            >{label}</button>
          ))}
        </div>
      </section>
    </Dialog>
  );
}
