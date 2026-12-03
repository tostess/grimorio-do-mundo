import { useState } from 'react';
import type { Character } from '../../../types/character';
import { isValidPin } from '../../../session/pin';
import styles from './MasterDashboard.module.css';

export function PinsSection({ characters }: { characters: Character[] }) {
  const [collapsed, setCollapsed] = useState(true);
  const withPin = characters
    .filter(c => isValidPin(c.pin))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <div className={styles.sectionBlock}>
      <button className={styles.sectionHeader} onClick={() => setCollapsed(c => !c)}>
        <span className={styles.sectionChevron}>{collapsed ? '▶' : '▼'}</span>
        <span className={styles.panelTitle}>🔑 PINs dos personagens</span>
        <span className={styles.sectionCount}>({withPin.length})</span>
      </button>

      {!collapsed && (
        withPin.length === 0 ? (
          <p className={styles.empty}>Nenhum personagem tem PIN. Defina na aba Fichas → Básico.</p>
        ) : (
          <ul className={styles.pinList}>
            {withPin.map(c => (
              <li key={c.id} className={styles.pinItem}>
                <span>{c.name}</span>
                <code className={styles.pinCode}>{c.pin}</code>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}
