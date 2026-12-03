import { useSessionStore } from '../../../store/sessionContext';
import { isDown, sideOf } from '../../../session/combat';
import type { InitiativeEntry } from '../../../types/session';
import { OPEN_INITIATIVE_EVENT } from './combatEvents';
import styles from './Combat.module.css';

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('') || '?';
}

function phaseLabel(phase: string, side: string | null, round: number, current?: InitiativeEntry): string {
  if (phase === 'advantage') return `Turno de Vantagem — ${side === 'enemies' ? 'Inimigos' : 'Jogadores'}`;
  if (phase === 'rolling') return 'Rolando iniciativa';
  return `Rodada ${round} · Vez de ${current?.name ?? '—'}`;
}

/**
 * Ordem do combate em retratos — a mesma faixa para mestre e jogadores (celular e PC).
 * `overlay` posiciona sobre o topo do mapa; sem ele, ocupa a própria linha.
 */
export function CombatStrip({ overlay = false, onEntryClick }: {
  overlay?: boolean;
  onEntryClick?: (entryId: string) => void;
}) {
  const { session } = useSessionStore();
  const { combat, assignedCharacters, myPeerId, role } = session;
  if (!combat.active || combat.entries.length === 0) return null;

  const current = combat.phase === 'running' ? combat.entries[combat.currentTurnIndex] : undefined;
  const mine = combat.entries.find(e => e.peerId && e.peerId === myPeerId);
  const mustRoll = role === 'guest' && combat.phase === 'rolling' && mine?.initiative === null;

  return (
    <div className={`${styles.strip} ${overlay ? styles.stripOverlay : ''}`} aria-label="Ordem do combate">
      <div className={styles.stripLabel}>
        <span>⚔️ {phaseLabel(combat.phase, combat.advantageSide, combat.round, current)}</span>
        {mustRoll && (
          <button
            type="button"
            className={`btn btn-sm btn-primary ${styles.rollBtn}`}
            onClick={() => window.dispatchEvent(new Event(OPEN_INITIATIVE_EVENT))}
          >🎲 Rolar iniciativa</button>
        )}
      </div>
      <ul className={styles.portraits}>
        {combat.entries.map(entry => {
          const isCurrent = entry === current;
          const down = isDown(entry);
          const dimmed = combat.phase === 'advantage' && combat.advantageSide !== sideOf(entry);
          const avatar = entry.peerId ? assignedCharacters[entry.peerId]?.avatarDataUrl : undefined;
          const isMe = Boolean(mine && entry.id === mine.id);
          const cls = [
            styles.portrait,
            isCurrent ? styles.portraitCurrent : '',
            dimmed ? styles.portraitDimmed : '',
            down ? styles.portraitDown : '',
          ].join(' ');
          const content = (
            <>
              <span className={styles.portraitImg} style={!avatar ? { background: entry.color ?? (entry.isNPC ? '#6b3a8a' : '#2a4a8b') } : undefined}>
                {avatar ? <img src={avatar} alt="" /> : initials(entry.name)}
                {down && <span className={styles.downX} aria-hidden="true">✕</span>}
              </span>
              {combat.phase === 'rolling' && (
                <span className={styles.iniBadge}>{entry.initiative ?? '⏳'}</span>
              )}
              {isCurrent && <span className={styles.turnArrow} aria-hidden="true">▶</span>}
              <span className={styles.portraitName}>{isMe ? 'você' : entry.name}</span>
            </>
          );
          return (
            <li key={entry.id} className={cls} title={`${entry.name}${down ? ' — caído' : ''}`}>
              {onEntryClick
                ? <button type="button" className={styles.portraitBtn} onClick={() => onEntryClick(entry.id)}>{content}</button>
                : <div className={styles.portraitBtn}>{content}</div>}
            </li>
          );
        })}
      </ul>
      <ul className="sr-only">
        {combat.entries.map((entry, i) => (
          <li key={entry.id}>
            {i + 1}º {entry.name}
            {entry === current ? ', na vez' : ''}
            {isDown(entry) ? ', caído' : ''}
            {combat.phase === 'rolling' ? (entry.initiative === null ? ', ainda não rolou' : `, iniciativa ${entry.initiative}`) : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}
