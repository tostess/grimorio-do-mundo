import type { Character } from '../types/character';
import type { PlayerSheet } from './playerSheet';

// O editor de fichas trabalha com Character; a ficha do jogador não leva notas do mestre, PIN, mundo nem datas.
// Os campos que só existem no Character recebem valores vazios na ida e são descartados na volta.
export function toEditableCharacter(sheet: PlayerSheet): Character {
  const { avatarDataUrl: _avatar, ...rest } = sheet;
  return { ...rest, worldId: '', notes: '', createdAt: '', updatedAt: '' };
}

export function fromEditableCharacter(char: Character, avatarDataUrl?: string): PlayerSheet {
  const {
    notes: _notes, worldId: _worldId, createdAt: _createdAt, updatedAt: _updatedAt, pin: _pin,
    ...rest
  } = char;
  return { ...rest, avatarDataUrl };
}
