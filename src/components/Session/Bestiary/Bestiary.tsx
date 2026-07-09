import { useMemo, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { BESTIARY, formatCr, type MonsterStat } from '../../../data/bestiary';
import { rollDice } from '../../../utils/dice';
import { gridDims } from '../../../utils/gridMath';
import { TOKEN_COLORS, tokenInitials, type MapToken } from '../../../types/map';
import type { InitiativeEntry } from '../../../types/session';
import { ABILITY_SHORT, ABILITIES, abilityMod, formatMod } from '../../../types/character';
import styles from './Bestiary.module.css';

type SortKey = 'cr' | 'name';

function rollHp(formula: string, fallback: number): number {
  try {
    return Math.max(1, rollDice(formula).total);
  } catch {
    return fallback;
  }
}

function MonsterCard({ monster }: { monster: MonsterStat }) {
  const { session, startCombat, setBattleTokens, addNpc } = useSessionStore();
  const [expanded, setExpanded] = useState(false);

  const activeRecord = session.activeBattleMapId
    ? session.battleMaps.find(b => b.map.id === session.activeBattleMapId) ?? null
    : null;

  function addToInitiative() {
    if (!session.combat.active) return;
    const hp = rollHp(monster.hpFormula, monster.hp);
    const initiative = Math.floor(Math.random() * 20) + 1 + abilityMod(monster.abilities.dex);
    const entry: InitiativeEntry = {
      id: 'mon_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: monster.name, initiative, hp, hpMax: hp, ac: monster.ac, isNPC: true, conditions: [],
    };
    const entries = [...session.combat.entries, entry].sort((a, b) => b.initiative - a.initiative);
    startCombat(entries);
  }

  function placeOnMap() {
    if (!activeRecord) return;
    const { cols, rows } = gridDims(activeRecord.map.gridType, activeRecord.map.cellSize, activeRecord.map.width, activeRecord.map.height);
    const token: MapToken = {
      id: 'tok_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: monster.name,
      initials: tokenInitials(monster.name),
      color: TOKEN_COLORS[Math.floor(Math.random() * TOKEN_COLORS.length)],
      characterId: null,
      peerId: null,
      x: Math.floor(cols / 2),
      y: Math.floor(rows / 2),
      size: monster.size === 'Enorme' ? 3 : monster.size === 'Grande' ? 2 : 1,
      isNPC: true,
      locked: false,
      avatarDataUrl: null,
    };
    setBattleTokens(activeRecord.map.id, [...activeRecord.tokens, token]);
  }

  function addToRoster() {
    const hp = rollHp(monster.hpFormula, monster.hp);
    addNpc({
      name: monster.name, hp, hpMax: hp, ac: monster.ac,
      color: TOKEN_COLORS[Math.floor(Math.random() * TOKEN_COLORS.length)], conditions: [],
    });
  }

  return (
    <div className={styles.card}>
      <button className={styles.cardHead} onClick={() => setExpanded(e => !e)}>
        <span className={styles.chevron}>{expanded ? '▼' : '▶'}</span>
        <span className={styles.name}>{monster.name}</span>
        <span className={styles.crBadge}>CR {formatCr(monster.cr)}</span>
        <span className={styles.hpAc}>PV {monster.hp} · CA {monster.ac}</span>
      </button>

      {expanded && (
        <div className={styles.details}>
          <p className={styles.subline}>
            {monster.size} · {monster.type} · {monster.alignment}
          </p>
          <p className={styles.subline}>
            <strong>CA</strong> {monster.ac}{monster.acNote ? ` (${monster.acNote})` : ''} ·{' '}
            <strong>PV</strong> {monster.hp} ({monster.hpFormula}) · <strong>Desl.</strong> {monster.speed}
          </p>
          <div className={styles.abilityGrid}>
            {ABILITIES.map(a => (
              <div key={a} className={styles.abilityCell}>
                <span className={styles.abilityLabel}>{ABILITY_SHORT[a]}</span>
                <span className={styles.abilityScore}>{monster.abilities[a]}</span>
                <span className={styles.abilityMod}>{formatMod(abilityMod(monster.abilities[a]))}</span>
              </div>
            ))}
          </div>
          <p className={styles.subline}>{monster.senses} · Idiomas: {monster.languages}</p>

          {monster.attacks.length > 0 && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>Ataques</h4>
              {monster.attacks.map(atk => (
                <p key={atk.name} className={styles.featureLine}>
                  <strong>{atk.name}.</strong> {atk.bonus} para acertar, {atk.range}. Dano: {atk.damage} {atk.damageType}.
                </p>
              ))}
            </div>
          )}

          {monster.traits.length > 0 && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>Características</h4>
              {monster.traits.map(t => (
                <p key={t.name} className={styles.featureLine}><strong>{t.name}.</strong> {t.description}</p>
              ))}
            </div>
          )}

          {monster.actions.length > 0 && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>Ações</h4>
              {monster.actions.map(t => (
                <p key={t.name} className={styles.featureLine}><strong>{t.name}.</strong> {t.description}</p>
              ))}
            </div>
          )}

          {monster.legendaryActions.length > 0 && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>Ações Lendárias</h4>
              {monster.legendaryActions.map(t => (
                <p key={t.name} className={styles.featureLine}><strong>{t.name}.</strong> {t.description}</p>
              ))}
            </div>
          )}

          <div className={styles.cardActions}>
            <button className="btn btn-sm" onClick={addToRoster} title="Adicionar ao roster de NPCs do mestre">
              + Roster
            </button>
            <button
              className="btn btn-sm" disabled={!session.combat.active} onClick={addToInitiative}
              title={session.combat.active ? 'Adicionar à Iniciativa' : 'Nenhum combate ativo'}
            >
              ⚔️ Iniciativa
            </button>
            <button
              className="btn btn-sm" disabled={!activeRecord} onClick={placeOnMap}
              title={activeRecord ? 'Colocar no Mapa' : 'Nenhum mapa ativo'}
            >
              🗺️ Mapa
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Bestiary() {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('cr');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? BESTIARY.filter(m =>
          m.name.toLowerCase().includes(q) ||
          m.type.toLowerCase().includes(q) ||
          formatCr(m.cr).includes(q),
        )
      : BESTIARY;
    return [...list].sort((a, b) => sortKey === 'cr' ? a.cr - b.cr : a.name.localeCompare(b.name, 'pt-BR'));
  }, [search, sortKey]);

  return (
    <div className={styles.bestiary}>
      <div className={styles.toolbar}>
        <h3 className={styles.panelTitle}>📖 Bestiário 5e</h3>
        <input
          className={styles.searchInput}
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por nome, tipo ou CR..."
        />
        <div className={styles.sortToggle}>
          <button className={`btn btn-sm ${sortKey === 'cr' ? styles.sortActive : ''}`} onClick={() => setSortKey('cr')}>CR</button>
          <button className={`btn btn-sm ${sortKey === 'name' ? styles.sortActive : ''}`} onClick={() => setSortKey('name')}>Nome</button>
        </div>
        <span className={styles.countBadge}>{filtered.length} monstro(s)</span>
      </div>

      <div className={styles.list}>
        {filtered.length === 0
          ? <p className={styles.empty}>Nenhum monstro encontrado.</p>
          : filtered.map(m => <MonsterCard key={m.id} monster={m} />)}
      </div>
    </div>
  );
}
