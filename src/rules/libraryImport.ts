import type { ContentData } from './content.ts';
import { CUSTOM_KINDS, parseContentLibrary } from '../session/contentLibrary.ts';

export const MAX_LIBRARY_IMPORT_BYTES = 3_000_000;

// Ponte para a Biblioteca existente: nenhuma substituição silenciosa de registros.
export function importLibrary(prev: ContentData, raw: unknown): ContentData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)
    || Object.keys(raw).some(k => !CUSTOM_KINDS.includes(k as typeof CUSTOM_KINDS[number]))) {
    throw new Error('Use um objeto com as categorias da Biblioteca; classes próprias não são importáveis.');
  }
  const incoming = parseContentLibrary(raw);
  if (!incoming) throw new Error('Arquivo inválido ou grande demais. Confira os campos e os IDs repetidos.');
  const next = { ...prev };
  for (const kind of CUSTOM_KINDS) {
    const existing = new Set(prev[kind].map(x => x.id));
    for (const entry of incoming[kind]) {
      if (!entry.id.startsWith('custom:')) throw new Error('Os IDs importados precisam começar com custom: para preservar o SRD.');
      if (existing.has(entry.id)) throw new Error(`Já existe um registro com o ID ${entry.id}. Edite-o na Biblioteca ou use outro ID.`);
    }
    Object.assign(next, { [kind]: [...prev[kind], ...incoming[kind]] });
  }
  if (!parseContentLibrary(next)) throw new Error('A biblioteca resultante excede os limites permitidos.');
  return next;
}
