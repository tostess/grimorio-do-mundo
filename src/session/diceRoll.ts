export const MAX_ROLL_NOTATION_LEN = 200;
export const MAX_ROLL_BREAKDOWN_LEN = 2000;
export const MAX_ROLL_LABEL_LEN = 80;
// Um d100 por dado, no máximo 100 dados por rolagem (ver parseDiceRoll) — folga para parcelas e kh/kl
const MAX_ROLLS_LEN = 1000;

// Borda do protocolo: o RollsFeed renderiza esses campos direto, então um cliente modificado
// que mande objeto no lugar de texto/número derrubaria a tela de todos. O host descarta; o guest ignora.
export function isValidDiceRoll(msg: unknown): boolean {
  if (typeof msg !== 'object' || msg === null) return false;
  const m = msg as Record<string, unknown>;
  return typeof m.notation === 'string'
    && m.notation.length <= MAX_ROLL_NOTATION_LEN
    && typeof m.breakdown === 'string'
    && m.breakdown.length <= MAX_ROLL_BREAKDOWN_LEN
    && (m.label === undefined || (typeof m.label === 'string' && m.label.length <= MAX_ROLL_LABEL_LEN))
    && typeof m.total === 'number'
    && Number.isFinite(m.total)
    && Array.isArray(m.rolls)
    && m.rolls.length <= MAX_ROLLS_LEN
    && m.rolls.every(r => typeof r === 'number' && Number.isFinite(r));
}

// Texto do log (e do feed do mestre): o rótulo, quando existe, vem antes da notação
export function diceLogText(playerName: string, notation: string, total: number, breakdown: string, label?: string): string {
  const what = label ? `${label} (${notation})` : notation;
  return `${playerName} rolou ${what}: ${total} (${breakdown})`;
}

export function diceLogExtra(notation: string, total: number, breakdown: string, label?: string) {
  return {
    diceNotation: notation,
    diceTotal: total,
    diceBreakdown: breakdown,
    ...(label ? { diceLabel: label } : {}),
  };
}
