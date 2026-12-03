import type { AppState, WorldMeta, Checkpoint } from '../types';
import type { Character } from '../types/character';
import type { SheetChange, SheetChangeEntry } from '../rules/sheetDiff';
import { normalizeCharacter } from '../session/normalizeCharacter';
import { createSerialQueue } from '../session/join';
import type { SessionRecord, PersistedSessionData, NotebookEntry } from '../types/session';
import { dbRun, dbQuery, dbExec, persistDB } from './db';
import { migrateState, migrateLegacyIfNeeded, loadWorlds, loadActiveWorldId, loadWorldState, loadCheckpoints } from './storage';
import { createDefaultState } from '../data/defaultState';

const MAX_CHECKPOINTS = 10;

// ── Worlds ────────────────────────────────────────────────────────────────────

export async function loadWorldsDB(): Promise<WorldMeta[]> {
  const rows = await dbQuery<{
    id: string; name: string; created_at: string; updated_at: string; event_count: number;
  }>('SELECT id, name, created_at, updated_at, event_count FROM worlds ORDER BY created_at');
  return rows.map(r => ({
    id: r.id as string,
    name: r.name as string,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
    eventCount: r.event_count as number,
  }));
}

export async function upsertWorldDB(world: WorldMeta): Promise<void> {
  await dbRun(
    `INSERT OR REPLACE INTO worlds (id, name, created_at, updated_at, event_count)
     VALUES (?, ?, ?, ?, ?)`,
    [world.id, world.name, world.createdAt, world.updatedAt, world.eventCount],
  );
}

export async function deleteWorldFromDB(id: string): Promise<void> {
  await dbRun('DELETE FROM worlds WHERE id = ?', [id]);
  await dbRun('DELETE FROM world_states WHERE world_id = ?', [id]);
  await dbRun('DELETE FROM checkpoints WHERE world_id = ?', [id]);
  await dbRun('DELETE FROM sessions WHERE world_id = ?', [id]);
  await dbRun('DELETE FROM notebooks WHERE world_id = ?', [id]);
  await dbRun('DELETE FROM sheet_changes WHERE world_id = ?', [id]);
  await dbRun('DELETE FROM custom_content WHERE world_id = ?', [id]);
}

// ── Active world ──────────────────────────────────────────────────────────────

export async function loadActiveWorldIdDB(): Promise<string | null> {
  const rows = await dbQuery<{ world_id: string | null }>(
    'SELECT world_id FROM active_world WHERE singleton = 1',
  );
  return (rows[0]?.world_id as string | null) ?? null;
}

export async function saveActiveWorldIdDB(id: string | null): Promise<void> {
  await dbRun(
    'INSERT OR REPLACE INTO active_world (singleton, world_id) VALUES (1, ?)',
    [id],
  );
}

// ── World state ───────────────────────────────────────────────────────────────

export async function loadWorldStateDB(worldId: string): Promise<AppState> {
  const rows = await dbQuery<{ state_json: string }>(
    'SELECT state_json FROM world_states WHERE world_id = ?',
    [worldId],
  );
  if (!rows[0]) return createDefaultState();
  try {
    return migrateState(JSON.parse(rows[0].state_json as string) as Partial<AppState>);
  } catch {
    return createDefaultState();
  }
}

export async function saveWorldStateDB(worldId: string, state: AppState): Promise<void> {
  await dbRun(
    'INSERT OR REPLACE INTO world_states (world_id, state_json) VALUES (?, ?)',
    [worldId, JSON.stringify(state)],
  );
  persistDB().catch(console.warn);
}

// ── Checkpoints ───────────────────────────────────────────────────────────────

export async function loadCheckpointsDB(worldId: string): Promise<Checkpoint[]> {
  const rows = await dbQuery<{
    id: string; label: string; timestamp: string; event_count: number; state_json: string;
  }>(
    `SELECT id, label, timestamp, event_count, state_json
     FROM checkpoints WHERE world_id = ? ORDER BY timestamp DESC`,
    [worldId],
  );
  return rows.map(r => ({
    id: r.id as string,
    label: r.label as string,
    timestamp: r.timestamp as string,
    eventCount: r.event_count as number,
    state: JSON.parse(r.state_json as string) as AppState,
  }));
}

export async function addCheckpointDB(
  worldId: string,
  label: string,
  state: AppState,
): Promise<Checkpoint> {
  const cp: Checkpoint = {
    id: Date.now().toString(36),
    label,
    timestamp: new Date().toISOString(),
    eventCount: state.events.length,
    state,
  };

  await dbRun(
    `INSERT INTO checkpoints (id, world_id, label, timestamp, event_count, state_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [cp.id, worldId, cp.label, cp.timestamp, cp.eventCount, JSON.stringify(cp.state)],
  );

  // Trim to MAX_CHECKPOINTS, keeping the newest
  await dbExec(`
    DELETE FROM checkpoints
    WHERE world_id = '${worldId}'
      AND id NOT IN (
        SELECT id FROM checkpoints
        WHERE world_id = '${worldId}'
        ORDER BY timestamp DESC
        LIMIT ${MAX_CHECKPOINTS}
      )
  `);

  return cp;
}

export async function deleteCheckpointByIdDB(worldId: string, cpId: string): Promise<void> {
  await dbRun('DELETE FROM checkpoints WHERE id = ? AND world_id = ?', [cpId, worldId]);
}

// ── Legacy migration (localStorage → SQLite) ──────────────────────────────────

// Singleton: React StrictMode mounts effects twice — this ensures migration
// only runs once even when called concurrently.
let _migrationPromise: Promise<{ worlds: WorldMeta[]; activeId: string } | null> | null = null;

export function migrateLegacyIfNeededDB(): Promise<{ worlds: WorldMeta[]; activeId: string } | null> {
  if (_migrationPromise) return _migrationPromise;
  _migrationPromise = _doMigrate();
  return _migrationPromise;
}

async function _doMigrate(): Promise<{ worlds: WorldMeta[]; activeId: string } | null> {
  const existing = await loadWorldsDB();
  if (existing.length > 0) return null; // SQLite already has data

  // Handle old single-world localStorage format → new multi-world format
  migrateLegacyIfNeeded();

  const lsWorlds = loadWorlds();
  if (lsWorlds.length === 0) return null; // nothing to migrate

  const lsActiveId = loadActiveWorldId() ?? lsWorlds[0].id;

  // Copy each world to SQLite
  for (const world of lsWorlds) {
    await upsertWorldDB(world);
    const state = loadWorldState(world.id);
    await saveWorldStateDB(world.id, state);

    const cps = loadCheckpoints(world.id);
    for (const cp of cps) {
      await dbRun(
        `INSERT OR IGNORE INTO checkpoints (id, world_id, label, timestamp, event_count, state_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [cp.id, world.id, cp.label, cp.timestamp, cp.eventCount, JSON.stringify(cp.state)],
      );
    }
  }
  await saveActiveWorldIdDB(lsActiveId);
  await persistDB();

  return { worlds: lsWorlds, activeId: lsActiveId };
}

// ── Fresh world helper ────────────────────────────────────────────────────────

export async function createWorldDB(name: string): Promise<{ id: string; meta: WorldMeta; state: AppState }> {
  const id = Date.now().toString(36);
  const now = new Date().toISOString();
  const meta: WorldMeta = { id, name, createdAt: now, updatedAt: now, eventCount: 0 };
  const state = createDefaultState();
  state.setup.worldName = name;

  await upsertWorldDB(meta);
  await saveWorldStateDB(id, state);

  return { id, meta, state };
}

// ── Characters ────────────────────────────────────────────────────────────────

export async function loadCharactersDB(worldId: string): Promise<Character[]> {
  const rows = await dbQuery<{ data_json: string }>(
    'SELECT data_json FROM characters WHERE world_id = ? ORDER BY rowid',
    [worldId],
  );
  const characters: Character[] = [];
  for (const r of rows) {
    try {
      characters.push(normalizeCharacter(JSON.parse(r.data_json as string)));
    } catch (err) {
      console.warn('Ficha ilegível ignorada:', err);
    }
  }
  return characters;
}

export async function upsertCharacterDB(char: Character): Promise<void> {
  await dbRun(
    `INSERT OR REPLACE INTO characters (id, world_id, player_name, data_json)
     VALUES (?, ?, ?, ?)`,
    [char.id, char.worldId, char.playerName, JSON.stringify(char)],
  );
  persistDB().catch(console.warn);
}

export async function loadCharacterDB(id: string): Promise<Character | null> {
  const rows = await dbQuery<{ data_json: string }>('SELECT data_json FROM characters WHERE id = ?', [id]);
  if (!rows.length) return null;
  try {
    return normalizeCharacter(JSON.parse(rows[0].data_json as string));
  } catch (err) {
    console.warn('Ficha ilegível:', err);
    return null;
  }
}

// Ler, mesclar e gravar sem intercalar: dois patches da mesma ficha nunca leem a mesma versão
const patchQueue = createSerialQueue();

// Criação remota idempotente: nunca substitui uma ficha existente e só confirma após persistir.
export function insertCharacterIfAbsentDB(char: Character): Promise<Character> {
  return patchQueue(async () => {
    await dbRun('INSERT OR IGNORE INTO characters (id, world_id, player_name, data_json) VALUES (?, ?, ?, ?)',
      [char.id, char.worldId, char.playerName, JSON.stringify(char)]);
    const stored = await loadCharacterDB(char.id);
    if (!stored || stored.worldId !== char.worldId) throw new Error('Não foi possível preparar a ficha nesta campanha.');
    await persistDB(true);
    return stored;
  });
}

export function patchCharacterDB(id: string, fn: (c: Character) => Character | null): Promise<Character | null> {
  return patchQueue(async () => {
    const current = await loadCharacterDB(id);
    if (!current) return null;
    const next = fn(current);
    if (!next) return null;
    await upsertCharacterDB(next);
    return next;
  });
}

export async function deleteCharacterDB(id: string): Promise<void> {
  await dbRun('DELETE FROM characters WHERE id = ?', [id]);
  persistDB().catch(console.warn);
}

// ── Sessões retomáveis (Fase 9.5) ─────────────────────────────────────────────

export async function loadSessionsDB(worldId: string): Promise<SessionRecord[]> {
  const rows = await dbQuery<{
    id: string; world_id: string; name: string; code: string;
    created_at: string; updated_at: string; data_json: string;
  }>(
    `SELECT id, world_id, name, code, created_at, updated_at, data_json
     FROM sessions WHERE world_id = ? ORDER BY updated_at DESC`,
    [worldId],
  );
  return rows.flatMap(r => {
    try {
      return [{
        id: r.id as string,
        worldId: r.world_id as string,
        name: r.name as string,
        code: r.code as string,
        createdAt: r.created_at as string,
        updatedAt: r.updated_at as string,
        data: JSON.parse(r.data_json as string) as PersistedSessionData,
      }];
    } catch {
      return [];
    }
  });
}

export async function upsertSessionDB(record: SessionRecord): Promise<void> {
  await dbRun(
    `INSERT OR REPLACE INTO sessions (id, world_id, name, code, created_at, updated_at, data_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [record.id, record.worldId, record.name, record.code, record.createdAt, record.updatedAt, JSON.stringify(record.data)],
  );
  persistDB().catch(console.warn);
}

export async function deleteSessionDB(id: string): Promise<void> {
  await dbRun('DELETE FROM sessions WHERE id = ?', [id]);
  persistDB().catch(console.warn);
}

// ── Cadernos dos jogadores (Fase 15) ──────────────────────────────────────────

export async function loadNotebooksDB(worldId: string): Promise<NotebookEntry[]> {
  const rows = await dbQuery<{ character_id: string; text: string; updated_at: string }>(
    'SELECT character_id, text, updated_at FROM notebooks WHERE world_id = ?',
    [worldId],
  );
  return rows.map(r => ({
    worldId,
    characterId: r.character_id as string,
    text: r.text as string,
    updatedAt: r.updated_at as string,
  }));
}

export async function upsertNotebookDB(entry: NotebookEntry): Promise<void> {
  await dbRun(
    `INSERT OR REPLACE INTO notebooks (world_id, character_id, text, updated_at) VALUES (?, ?, ?, ?)`,
    [entry.worldId, entry.characterId, entry.text, entry.updatedAt],
  );
  persistDB().catch(console.warn);
}

// ── Registro de alterações das fichas (só o mestre vê) ────────────────────────

const MAX_CHANGE_ENTRIES_PER_CHARACTER = 200;

interface SheetChangeData { characterName: string; changes: SheetChange[]; undone: string[] }

export async function addSheetChangeEntryDB(worldId: string, entry: SheetChangeEntry): Promise<void> {
  const data: SheetChangeData = { characterName: entry.characterName, changes: entry.changes, undone: entry.undone ?? [] };
  await dbRun(
    'INSERT OR REPLACE INTO sheet_changes (id, world_id, character_id, ts, data_json) VALUES (?, ?, ?, ?, ?)',
    [entry.id, worldId, entry.characterId, entry.ts, JSON.stringify(data)],
  );
  // Só as mais novas de cada personagem
  await dbRun(
    `DELETE FROM sheet_changes WHERE world_id = ? AND character_id = ? AND id NOT IN (
       SELECT id FROM sheet_changes WHERE world_id = ? AND character_id = ? ORDER BY ts DESC, id DESC LIMIT ${MAX_CHANGE_ENTRIES_PER_CHARACTER}
     )`,
    [worldId, entry.characterId, worldId, entry.characterId],
  );
  persistDB().catch(console.warn);
}

// Da mais nova para a mais antiga
export async function loadSheetChangesDB(worldId: string): Promise<SheetChangeEntry[]> {
  const rows = await dbQuery<{ id: string; character_id: string; ts: string; data_json: string }>(
    'SELECT id, character_id, ts, data_json FROM sheet_changes WHERE world_id = ? ORDER BY ts DESC, id DESC',
    [worldId],
  );
  return rows.flatMap(r => {
    try {
      const data = JSON.parse(r.data_json as string) as SheetChangeData;
      return [{
        id: r.id as string,
        characterId: r.character_id as string,
        characterName: data.characterName,
        ts: r.ts as string,
        changes: data.changes,
        undone: data.undone ?? [],
      }];
    } catch {
      return [];
    }
  });
}

// Marca a linha como desfeita (a flag fica no data_json da entrada)
export async function markSheetChangeUndoneDB(entryId: string, changeId: string): Promise<void> {
  const rows = await dbQuery<{ data_json: string }>('SELECT data_json FROM sheet_changes WHERE id = ?', [entryId]);
  if (!rows.length) return;
  try {
    const data = JSON.parse(rows[0].data_json as string) as SheetChangeData;
    if (!(data.undone ?? []).includes(changeId)) data.undone = [...(data.undone ?? []), changeId];
    await dbRun('UPDATE sheet_changes SET data_json = ? WHERE id = ?', [JSON.stringify(data), entryId]);
    persistDB().catch(console.warn);
  } catch (err) {
    console.warn('Registro de alterações ilegível:', err);
  }
}
