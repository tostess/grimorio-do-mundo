import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useSessionStore } from '../../../store/sessionContext';
import type { Character } from '../../../types/character';
import type { PlayerSheet } from '../../../session/playerSheet';
import { toEditableCharacter, applyEditorChange } from '../../../session/sheetAdapter';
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
  const { session, editMySheet, dismissSheetNotice } = useSessionStore();
  const isMobile = useIsMobile();

  const { hpCurrent, hpTemp, conditions } = live;
  const character = useMemo(
    () => ({ ...toEditableCharacter(sheet), hpCurrent, hpTemp, conditions }),
    [sheet, hpCurrent, hpTemp, conditions],
  );

  function handleChange(next: Character) {
    editMySheet(applyEditorChange(sheet, next));
  }

  // Esc fecha como "✓ Concluir" (só no overlay do PC). Com o compêndio de magias aberto por cima (outro
  // diálogo, em portal), o Esc é dele.
  useEffect(() => {
    if (isMobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const dialog = e.target instanceof Element ? e.target.closest('[role="dialog"]') : null;
      if (dialog && dialog.getAttribute('aria-label') !== 'Editar ficha') return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isMobile, onClose]);

  // O editor cobre a faixa de avisos da ficha: o aviso de conflito ("o mestre prevalece") tem de aparecer aqui
  const body = (
    <>
      {session.sheetNotice && (
        <div className={styles.notice} role="status">
          <span>{session.sheetNotice}</span>
          <button type="button" className={styles.noticeClose} aria-label="Fechar aviso" onClick={dismissSheetNotice}>✕</button>
        </div>
      )}
      <CharacterSheet character={character} onChange={handleChange} onBack={onClose}
        mode="player" backLabel="✓ Concluir" />
    </>
  );

  if (isMobile) return <div className={styles.inline}>{body}</div>;
  return createPortal(
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Editar ficha">
      <div className={styles.window}>{body}</div>
    </div>,
    document.body,
  );
}
