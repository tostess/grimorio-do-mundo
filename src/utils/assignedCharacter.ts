import type { Character } from '../types/character';
import type { AssignedCharacter } from '../types/session';
import type { AvatarEntry } from './avatarStorage';

export function toAssignedCharacter(char: Character, avatars: AvatarEntry[]): AssignedCharacter {
  const avatar = char.avatarId ? avatars.find(a => a.id === char.avatarId) : undefined;
  return {
    id: char.id,
    playerName: char.playerName,
    avatarId: char.avatarId,
    avatarDataUrl: avatar?.dataUrl,
    name: char.name,
    race: char.race,
    class: char.class,
    subclass: char.subclass,
    level: char.level,
    hpCurrent: char.hpCurrent,
    hpMax: char.hpMax,
    hpTemp: char.hpTemp,
    armorClass: char.armorClass,
    initiative: char.initiative,
    speed: char.speed,
    conditions: char.conditions,
    attacks: char.attacks,
    spells: char.spells.map(spell => ({
      id: spell.id,
      name: spell.name,
      level: spell.level,
      school: spell.school,
      prepared: spell.prepared,
      description: spell.description,
    })),
    classResources: char.classResources,
  };
}
