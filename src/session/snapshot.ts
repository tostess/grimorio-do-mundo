import type { SessionSnapshot } from '../types/session';

// O snapshot vai para TODOS os guests (STATE_SYNC/JOIN_ACCEPTED). Copiar campo a campo impede que
// estado só do mestre (papel, NPCs, cadernos, log) vaze quando alguém monta o snapshot com spread.
export function pickSnapshot(source: SessionSnapshot): SessionSnapshot {
  return {
    peers: source.peers,
    assignedCharacters: source.assignedCharacters,
    combat: source.combat,
    audioState: source.audioState,
    battle: source.battle,
    breadcrumb: source.breadcrumb,
  };
}
