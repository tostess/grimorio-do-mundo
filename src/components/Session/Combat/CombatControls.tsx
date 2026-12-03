import { useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import { canBegin } from '../../../session/combat';
import type { InitiativeEntry } from '../../../types/session';
import { CombatSetupDialog } from './CombatSetupDialog';
import styles from './Combat.module.css';

/** Botões do mestre conforme a fase do combate (barra do mapa e painel de iniciativa). */
export function CombatControls({ onEndCombat, onStarted }: {
  onEndCombat: () => void;
  onStarted?: (entries: InitiativeEntry[]) => void;
}) {
  const { session, combatEndAdvantage, combatRollNpcs, combatBegin, combatNext } = useSessionStore();
  const [setupOpen, setSetupOpen] = useState(false);
  const { combat } = session;

  function confirmEnd() {
    if (confirm('Encerrar o combate?')) onEndCombat();
  }

  return (
    <div className={styles.controls}>
      {combat.phase === 'idle' && (
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setSetupOpen(true)}>⚔️ Combate</button>
      )}
      {combat.phase === 'advantage' && (
        <button type="button" className="btn btn-sm btn-primary" onClick={combatEndAdvantage}>Fim do Turno de Vantagem</button>
      )}
      {combat.phase === 'rolling' && (
        <>
          <button
            type="button"
            className="btn btn-sm"
            onClick={combatRollNpcs}
            disabled={!combat.entries.some(e => e.isNPC && e.initiative === null)}
          >🎲 Rolar NPCs</button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={combatBegin}
            disabled={!canBegin(combat)}
            title={canBegin(combat) ? 'Começar a rodada 1' : 'Falta iniciativa de alguém (toque no retrato para definir)'}
          >▶ Começar</button>
        </>
      )}
      {combat.phase === 'running' && (
        <button type="button" className="btn btn-sm btn-primary" onClick={combatNext}>Próximo →</button>
      )}
      {combat.phase !== 'idle' && (
        <button type="button" className="btn btn-sm btn-danger" onClick={confirmEnd}>Encerrar</button>
      )}
      {setupOpen && <CombatSetupDialog onClose={() => setSetupOpen(false)} onStarted={onStarted} />}
    </div>
  );
}
