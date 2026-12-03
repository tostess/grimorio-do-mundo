import type { Character, CharacterBuild } from '../../../types/character';
import type { Content } from '../../../rules/content';
import { SHEET_RANGES } from '../../../session/sheetPolicy';
import type { Bounds } from './OverrideField';

export interface SheetBounds {
  level: Bounds; ability: Bounds; ac: Bounds; hpMax: Bounds; speed: Bounds; prof: Bounds;
  xp: Bounds; spellDC: Bounds; spellAttack: Bounds; slots: Bounds; initiative: Bounds; resource: Bounds;
}

const INF = Number.POSITIVE_INFINITY;
// Mesmas faixas que o host aceita (sheetPolicy): um valor fora delas faz o host recusar a ficha inteira
export const PLAYER_BOUNDS: SheetBounds = {
  level: SHEET_RANGES.level, ability: SHEET_RANGES.ability, ac: SHEET_RANGES.armorClass,
  hpMax: SHEET_RANGES.hpMax, speed: SHEET_RANGES.speed, prof: SHEET_RANGES.proficiencyBonus,
  xp: SHEET_RANGES.experience, spellDC: SHEET_RANGES.spellSaveDC, spellAttack: SHEET_RANGES.spellAttackBonus,
  slots: SHEET_RANGES.slot, initiative: SHEET_RANGES.initiative, resource: SHEET_RANGES.resource,
};
export const MASTER_BOUNDS: SheetBounds = {
  level: [1, 20], ability: [1, 30], ac: [-INF, INF], hpMax: [1, INF], speed: [0, INF], prof: [2, INF],
  xp: [0, INF], spellDC: [-INF, INF], spellAttack: [-INF, INF], slots: [0, INF],
  initiative: [-INF, INF], resource: [0, INF],
};

export function clamp(raw: string, [lo, hi]: Bounds, fallback: number): number {
  const n = parseInt(raw, 10);
  return Math.max(lo, Math.min(hi, Number.isNaN(n) ? fallback : n));
}

// min/max só quando finitos (o mestre não tem teto)
export function limitAttrs([lo, hi]: Bounds): { min?: number; max?: number } {
  return { min: Number.isFinite(lo) ? lo : undefined, max: Number.isFinite(hi) ? hi : undefined };
}

export interface TabProps {
  char: Character;
  update: (p: Partial<Character>) => void;
  player: boolean;
  bounds: SheetBounds;
  // Conteúdo do livro (null enquanto carrega); com build e conteúdo, a ficha é interativa
  content: Content | null;
  updateBuild: (p: Partial<CharacterBuild>) => void;
}
