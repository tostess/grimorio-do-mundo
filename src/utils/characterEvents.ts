import type { Character } from '../types/character';

// master: editor de fichas do PC; player: edição aceita do jogador; live: PV/condições da mesa
export type CharacterSavedSource = 'master' | 'player' | 'live';

type Listener = (char: Character, source: CharacterSavedSource) => void;

const listeners = new Set<Listener>();

// Avisa as telas do mestre (lista de fichas, painel da sessão) e a sessão que uma ficha foi gravada
export function emitCharacterSaved(char: Character, source: CharacterSavedSource): void {
  for (const cb of [...listeners]) {
    try {
      cb(char, source);
    } catch (err) {
      console.warn('[characterEvents] ouvinte falhou:', err);
    }
  }
}

export function onCharacterSaved(cb: Listener): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
