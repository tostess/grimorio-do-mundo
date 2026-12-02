import { ABILITY_LABELS, formatMod, type Spell, type SpellSlots, type SpellSlotLevel } from '../types/character.ts';
import { parseDiceRoll } from './dice.ts';

export interface CastContext {
  level: number;
  spellAttackBonus: number;
  spellSaveDC: number;
  spellMod: number;
}

export interface CastPlan {
  rolls: { label: string; notation: string }[];
  announce: string;
}

const DICE_TERM = /^([+-])?(\d*)d(\d+)$/;
const CONST_TERM = /^([+-])?(\d+)$/;

function isValidNotation(notation: string): boolean {
  return parseDiceRoll(notation, () => 1) !== null;
}

// "1d8+1d6" ×2 → "2d8+2d6"; só dados simples e constantes (sem kh/kl)
export function scaleNotation(notation: string, times: number): string | null {
  if (!Number.isInteger(times) || times < 1) return null;
  const norm = notation.toLowerCase().replace(/\s+/g, '');
  if (!norm || !isValidNotation(norm)) return null;
  let out = '';
  for (const part of norm.split(/(?=[+-])/)) {
    const dice = DICE_TERM.exec(part);
    const cst = dice ? null : CONST_TERM.exec(part);
    if (!dice && !cst) return null;
    const sign = (dice ?? cst)![1] === '-' ? '-' : out ? '+' : '';
    out += dice
      ? `${sign}${parseInt(dice[2] || '1', 10) * times}d${dice[3]}`
      : `${sign}${parseInt(cst![2], 10) * times}`;
  }
  return isValidNotation(out) ? out : null;
}

function cantripTier(level: number): number {
  if (level >= 17) return 4;
  if (level >= 11) return 3;
  if (level >= 5) return 2;
  return 1;
}

function withModifier(notation: string, mod: number): string {
  return mod === 0 ? notation : `${notation}${formatMod(mod)}`;
}

export function spellCastRolls(
  spell: Spell,
  castLevel: number,
  ctx: CastContext,
  opts: { asRitual?: boolean } = {},
): CastPlan {
  const rolls: CastPlan['rolls'] = [];
  const circle = spell.level > 0 ? ` (${castLevel}º círculo)` : '';
  const hasHealing = isValidNotation(spell.healing);
  const extra = spell.level > 0 && castLevel > spell.level
    ? scaleNotation(spell.higherLevelDice, castLevel - spell.level)
    : null;

  // escala de círculo ou de truque aplicada a uma notação base
  function scaled(base: string): string {
    if (spell.level === 0) {
      if (!spell.cantripScaling) return base;
      return scaleNotation(base, cantripTier(ctx.level)) ?? base;
    }
    return extra ? `${base}+${extra}` : base;
  }

  if (spell.attack === 'melee' || spell.attack === 'ranged') {
    rolls.push({
      label: `${spell.name} — ataque mágico`,
      notation: `1d20${formatMod(ctx.spellAttackBonus)}`,
    });
  }

  if (isValidNotation(spell.damage)) {
    let notation = scaled(spell.damage.replace(/\s+/g, ''));
    if (spell.addModifier && !hasHealing) notation = withModifier(notation, ctx.spellMod);
    const kind = spell.damageType ? `dano de ${spell.damageType}` : 'dano';
    rolls.push({ label: `${spell.name} — ${kind}${circle}`, notation });
  }

  if (hasHealing) {
    // com dano na mesma magia, higherLevelDice pertence ao dano
    const base = spell.healing.replace(/\s+/g, '');
    let notation = isValidNotation(spell.damage) && spell.level > 0 ? base : scaled(base);
    if (spell.addModifier) notation = withModifier(notation, ctx.spellMod);
    rolls.push({ label: `${spell.name} — cura${circle}`, notation });
  }

  let announce = `conjurou ${spell.name}${circle}`;
  if (opts.asRitual) announce += ' como ritual';
  if (spell.save) {
    announce += ` — CD ${ctx.spellSaveDC} de ${ABILITY_LABELS[spell.save]}`;
    if (spell.saveEffect) announce += `, ${spell.saveEffect} se passar`;
  }

  return { rolls, announce };
}

export function freeSlotLevels(spellLevel: number, slots: SpellSlots): number[] {
  const out: number[] = [];
  for (let lv = Math.max(1, spellLevel); lv <= 9; lv++) {
    const slot = slots[lv as SpellSlotLevel];
    if (slot && slot.used < slot.max) out.push(lv);
  }
  return out;
}
