import type { SheetChangeEntry } from '../rules/sheetDiff';

type Listener = (worldId: string, entry: SheetChangeEntry) => void;

const listeners = new Set<Listener>();

// Avisa o painel do mestre que o host registrou uma alteração nova (o registro nunca sai do PC dele)
export function emitSheetChange(worldId: string, entry: SheetChangeEntry): void {
  for (const cb of [...listeners]) {
    try {
      cb(worldId, entry);
    } catch (err) {
      console.warn('[sheetChangeEvents] ouvinte falhou:', err);
    }
  }
}

export function onSheetChange(cb: Listener): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
