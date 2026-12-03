export interface DiceResult {
  notation: string;
  rolls: number[];
  modifier: number;
  total: number;
  breakdown: string;
}

export const DIE_SIDES = [4, 6, 8, 10, 12, 20, 100] as const;
export type DieSides = typeof DIE_SIDES[number];
export type D20Mode = 'normal' | 'advantage' | 'disadvantage';

const MAX_DICE = 100;
const MAX_TERMS = 20;
const MAX_SIDES = 10000;

const DICE_TERM = /^([+-])?(\d*)d(\d+)(?:(kh|kl)(\d+))?$/;
// até 6 dígitos: acima disso o Number perde precisão e o total vira lixo
const CONST_TERM = /^([+-])?(\d{1,6})$/;

const defaultRand = (sides: number): number => Math.floor(Math.random() * sides) + 1;

export function parseDiceRoll(notation: string, rand: (sides: number) => number = defaultRand): DiceResult | null {
  const norm = notation.toLowerCase().replace(/\s+/g, '');
  if (!norm) return null;

  // "2d6++3" gera uma parcela só com "+", que não casa com nenhuma gramática
  const parts = norm.split(/(?=[+-])/);
  if (parts.length > MAX_TERMS) return null;

  const rolls: number[] = [];
  const pieces: string[] = [];
  let modifier = 0;
  let total = 0;
  let totalDice = 0;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const dice = DICE_TERM.exec(part);
    const cst = dice ? null : CONST_TERM.exec(part);
    if (!dice && !cst) return null;
    const sign = (dice ?? cst)![1] === '-' ? -1 : 1;
    const prefix = i === 0 ? (sign < 0 ? '-' : '') : sign < 0 ? ' - ' : ' + ';

    if (cst) {
      const value = parseInt(cst[2], 10);
      modifier += sign * value;
      total += sign * value;
      pieces.push(`${prefix}${value}`);
      continue;
    }

    const count = parseInt(dice![2] || '1', 10);
    const sides = parseInt(dice![3], 10);
    if (count < 1 || sides < 2 || sides > MAX_SIDES) return null;
    totalDice += count;
    if (totalDice > MAX_DICE) return null;

    const keepMode = dice![4];
    const keep = keepMode ? parseInt(dice![5], 10) : count;
    if (keep < 1 || keep > count) return null;

    const rolled = Array.from({ length: count }, () => rand(sides));
    const keptIdx = new Set<number>();
    if (keepMode) {
      const order = rolled.map((_, idx) => idx).sort((a, b) =>
        keepMode === 'kh' ? rolled[b] - rolled[a] : rolled[a] - rolled[b]);
      order.slice(0, keep).forEach(idx => keptIdx.add(idx));
    } else {
      rolled.forEach((_, idx) => keptIdx.add(idx));
    }
    const kept = rolled.filter((_, idx) => keptIdx.has(idx));
    const dropped = rolled.filter((_, idx) => !keptIdx.has(idx));

    rolls.push(...kept);
    total += sign * kept.reduce((a, b) => a + b, 0);
    const shown = [...kept.map(String), ...dropped.map(v => `✗${v}`)].join(', ');
    pieces.push(`${prefix}${count}d${sides}${keepMode ? `${keepMode}${keep}` : ''} [${shown}]`);
  }

  return { notation: norm, rolls, modifier, total, breakdown: `${pieces.join('')} = ${total}` };
}

export function buildNotation(counts: Partial<Record<DieSides, number>>, bonus: number, d20Mode: D20Mode): string | null {
  const terms: string[] = [];
  for (const sides of DIE_SIDES) {
    const n = counts[sides] ?? 0;
    if (n < 1) continue;
    // vantagem/desvantagem só faz sentido com exatamente um d20
    if (sides === 20 && n === 1 && d20Mode !== 'normal') {
      terms.push(d20Mode === 'advantage' ? '2d20kh1' : '2d20kl1');
    } else {
      terms.push(`${n}d${sides}`);
    }
  }
  if (terms.length === 0) return null;
  const mod = bonus > 0 ? `+${bonus}` : bonus < 0 ? `-${Math.abs(bonus)}` : '';
  return terms.join('+') + mod;
}

export function formatNotation(notation: string): string {
  // sem lookbehind: Safari/iOS < 16.4 falha ao parsear o bundle inteiro com ele
  return notation.slice(0, 1) + notation.slice(1).replace(/([+-])/g, ' $1 ');
}
