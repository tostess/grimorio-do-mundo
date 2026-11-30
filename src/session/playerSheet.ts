import type { Character } from '../types/character';

// Ficha completa enviada só ao dono. `notes` são as anotações do mestre sobre o personagem.
export type PlayerSheet = Omit<Character, 'notes' | 'worldId' | 'createdAt' | 'updatedAt' | 'pin'> & {
  avatarDataUrl?: string;
};

export function toPlayerSheet(char: Character, avatarDataUrl?: string): PlayerSheet {
  const {
    notes: _notes, worldId: _worldId, createdAt: _createdAt, updatedAt: _updatedAt, pin: _pin,
    ...rest
  } = char;
  return { ...rest, avatarDataUrl };
}
