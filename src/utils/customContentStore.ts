import type { ContentData } from '../rules/content';
import { diffLibrary, validateLibraryChange } from '../session/contentLibrary';
import { createSerialQueue } from '../session/join';
import { loadCustomContentDB, upsertCustomContentDB, deleteCustomContentDB, persistCustomContent } from './customContentDB';
import { emitCustomContentChanged } from './customContentEvents';

// Cache em memória da biblioteca de cada mundo no PC do mestre. Toda gravação passa pela fila:
// duas edições seguidas não leem a biblioteca velha nem se atropelam no banco.
const cache = new Map<string, ContentData>();
const queue = createSerialQueue();

export function getCachedLibrary(worldId: string): ContentData | undefined {
  return cache.get(worldId);
}

export function getCustomLibrary(worldId: string): Promise<ContentData> {
  return queue(async () => {
    const hit = cache.get(worldId);
    if (hit) return hit;
    const lib = await loadCustomContentDB(worldId);
    cache.set(worldId, lib);
    return lib;
  });
}

// Aplica a mudança sobre a biblioteca atual (InvalidLibraryError se o resultado não passa na validação), grava só o que mudou e avisa os ouvintes
export function updateCustomLibrary(worldId: string, change: (lib: ContentData) => ContentData): Promise<ContentData> {
  return queue(async () => {
    const prev = cache.get(worldId) ?? await loadCustomContentDB(worldId);
    const next = validateLibraryChange(prev, change);
    const { upserts, deletes } = diffLibrary(prev, next);
    for (const row of upserts) await upsertCustomContentDB(worldId, row.kind, row.entry);
    for (const row of deletes) await deleteCustomContentDB(worldId, row.id);
    if (upserts.length + deletes.length > 0) persistCustomContent();
    cache.set(worldId, next);
    if (upserts.length + deletes.length > 0) emitCustomContentChanged(worldId, next);
    return next;
  });
}
