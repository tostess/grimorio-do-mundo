import type { ContentData } from '../rules/content';

type Listener = (worldId: string, data: ContentData) => void;

const listeners = new Set<Listener>();

// Avisa a tela do mestre, o carregamento do conteúdo e a sessão (que reenvia aos jogadores)
// que a biblioteca de conteúdo próprio de um mundo mudou
export function emitCustomContentChanged(worldId: string, data: ContentData): void {
  for (const cb of [...listeners]) {
    try {
      cb(worldId, data);
    } catch (err) {
      console.warn('[customContentEvents] ouvinte falhou:', err);
    }
  }
}

export function onCustomContentChanged(cb: Listener): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
