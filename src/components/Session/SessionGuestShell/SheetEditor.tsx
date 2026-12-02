import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useSessionStore } from '../../../store/sessionContext';
import type { Character } from '../../../types/character';
import type { PlayerSheet } from '../../../session/playerSheet';
import { toEditableCharacter, fromEditableCharacter } from '../../../session/sheetAdapter';
import { CharacterSheet } from '../../Characters/CharacterSheet/CharacterSheet';
import { useIsMobile } from './useIsMobile';
import styles from './SheetEditor.module.css';

interface Props {
  sheet: PlayerSheet;
  // PV, condições, exaustão e salvaguardas contra a morte pertencem ao mestre: o editor só os mostra
  live: Pick<Character, 'hpCurrent' | 'hpTemp' | 'conditions'>;
  onClose: () => void;
}

// Edição da própria ficha. No celular ocupa a aba Ficha; no PC abre por cima da tela (a coluna da ficha é estreita).
export function SheetEditor({ sheet, live, onClose }: Props) {
  const { editMySheet } = useSessionStore();
  const isMobile = useIsMobile();

  const { hpCurrent, hpTemp, conditions } = live;
  const character = useMemo(
    () => ({ ...toEditableCharacter(sheet), hpCurrent, hpTemp, conditions }),
    [sheet, hpCurrent, hpTemp, conditions],
  );

  function handleChange(next: Character) {
    const edited = fromEditableCharacter(next, sheet.avatarDataUrl);
    editMySheet({
      ...edited,
      hpCurrent: sheet.hpCurrent, hpTemp: sheet.hpTemp, conditions: sheet.conditions,
      exhaustionLevel: sheet.exhaustionLevel, deathSaves: sheet.deathSaves,
    });
  }

  const body = (
    <CharacterSheet character={character} onChange={handleChange} onBack={onClose}
      mode="player" backLabel="✓ Concluir" />
  );

  if (isMobile) return <div className={styles.inline}>{body}</div>;
  return createPortal(
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Editar ficha">
      <div className={styles.window}>{body}</div>
    </div>,
    document.body,
  );
}
