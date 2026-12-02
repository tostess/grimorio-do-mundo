import type { ContentData } from '../rules/content';
import { rowsToLibrary, type CustomKind } from '../session/contentLibrary';
import { dbRun, dbQuery, persistDB } from './db';

// Biblioteca de conteúdo próprio de um mundo (uma linha por entrada; o id é `custom:<uuid>`).
// Cada linha passa pela validação do CONTENT_LIBRARY: uma com defeito é ignorada.
export async function loadCustomContentDB(worldId: string): Promise<ContentData> {
  const rows = await dbQuery<{ kind: string; data_json: string }>(
    'SELECT kind, data_json FROM custom_content WHERE world_id = ?',
    [worldId],
  );
  return rowsToLibrary(rows.map(r => ({ kind: r.kind as string, data_json: r.data_json as string })));
}

export async function upsertCustomContentDB(worldId: string, kind: CustomKind, entry: { id: string }): Promise<void> {
  await dbRun(
    'INSERT OR REPLACE INTO custom_content (id, world_id, kind, data_json) VALUES (?, ?, ?, ?)',
    [entry.id, worldId, kind, JSON.stringify(entry)],
  );
}

export async function deleteCustomContentDB(worldId: string, id: string): Promise<void> {
  await dbRun('DELETE FROM custom_content WHERE world_id = ? AND id = ?', [worldId, id]);
}

export function persistCustomContent(): void {
  persistDB().catch(console.warn);
}
