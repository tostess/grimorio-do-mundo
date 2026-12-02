// Ajustes manuais (✎) e alertas (❗): o valor ajustado fica no campo; autoAck guarda o valor
// automático que o usuário já viu. ❗ = o automático de agora é diferente do autoAck.
import { ABILITY_LABELS, formatMod, type Ability5e, type Character, type OverrideKey } from '../types/character.ts';
import type { Content } from './content.ts';
import { applyBuild, computeDerived, readOverrideField, writeOverrideField } from './engine.ts';

export interface SheetAlert { key: OverrideKey; label: string; auto: number | string; current: number | string }

const SCALAR_LABELS: Record<string, string> = {
  hpMax: 'PV máximo',
  armorClass: 'CA',
  initiative: 'Iniciativa',
  speed: 'Deslocamento',
  proficiencyBonus: 'Bônus de proficiência',
  spellSaveDC: 'CD de magia',
  spellAttackBonus: 'Ataque mágico',
};

export function overrideLabel(key: OverrideKey, char: Character): string {
  if (SCALAR_LABELS[key]) return SCALAR_LABELS[key];
  const [kind, a, b] = key.split(':');
  if (kind === 'slot' && a) return `Espaços de ${a}º círculo`;
  if (kind === 'ability' && a in ABILITY_LABELS) return ABILITY_LABELS[a as Ability5e];
  if (kind === 'resource') {
    const res = char.classResources.find(r => r.autoId === a);
    return res ? `Máximo de ${res.name}` : 'Máximo de recurso';
  }
  if (kind === 'attack') {
    const name = char.attacks.find(x => x.source === `item:${a}`)?.name
      ?? char.inventory.find(i => i.id === a)?.name
      ?? 'arma';
    if (b === 'bonus') return `Bônus de ataque (${name})`;
    if (b === 'damage') return `Dano (${name})`;
  }
  return key;
}

export function sameValue(a: number | string, b: number | string): boolean {
  return String(a).trim() === String(b).trim();
}

export function sheetAlerts(char: Character, content: Content): SheetAlert[] {
  if (!char.build) return [];
  const { values } = computeDerived(char, content);
  const alerts: SheetAlert[] = [];
  for (const [key, override] of Object.entries(char.overrides)) {
    const auto = values[key];
    if (auto === undefined || auto === override.autoAck) continue;
    const current = readOverrideField(char, key);
    // O cálculo novo chegou ao valor que o usuário escolheu: nada a decidir
    if (current === undefined || sameValue(auto, current)) continue;
    alerts.push({ key, label: overrideLabel(key, char), auto, current });
  }
  return alerts;
}

// Grava o valor e marca o automático atual como já visto
export function setOverride(char: Character, key: OverrideKey, value: number | string, content: Content): Character {
  const auto = computeDerived(char, content).values[key];
  const marked: Character = { ...char, overrides: { ...char.overrides, [key]: { autoAck: auto ?? value } } };
  // Grava antes do recálculo (um atributo ajustado muda ataques, CA…) e de novo depois,
  // para o caso de o campo (ataque, recurso) só existir depois do recálculo
  const recalculated = applyBuild(writeOverrideField(marked, key, value), content);
  return writeOverrideField(recalculated, key, value);
}

// Tira o ajuste: o campo volta ao automático
export function recalc(char: Character, key: OverrideKey, content: Content): Character {
  if (!(key in char.overrides)) return applyBuild(char, content);
  const { [key]: _removed, ...rest } = char.overrides;
  return applyBuild({ ...char, overrides: rest }, content);
}

// Mantém o valor ajustado e marca o automático atual como visto (some o ❗)
export function keep(char: Character, key: OverrideKey, content: Content): Character {
  if (!(key in char.overrides)) return char;
  const auto = computeDerived(char, content).values[key];
  if (auto === undefined) return char;
  return { ...char, overrides: { ...char.overrides, [key]: { autoAck: auto } } };
}

// Edição de um campo calculado pela interface (✎). Sem escolhas (ficha antiga) ou sem o conteúdo
// carregado, só grava o valor. Com escolhas: valor igual ao cálculo tira o ajuste; diferente ajusta.
export function commitOverride(
  char: Character, key: OverrideKey, value: number | string, content: Content | null,
): Character {
  if (!char.build || !content) return writeOverrideField(char, key, value);
  const auto = computeDerived(char, content).values[key];
  if (auto !== undefined && sameValue(auto, value)) return recalc(char, key, content);
  return setOverride(char, key, value, content);
}

export type OverrideTextResult = { kind: 'value'; value: string } | { kind: 'reset' } | { kind: 'invalid' };

// Texto digitado num ajuste de ataque. Vazio = volta ao automático. Bônus: só número inteiro,
// gravado com sinal ("7" → "+7"); outra coisa é recusada (o campo volta ao valor anterior).
export function normalizeOverrideText(key: OverrideKey, raw: string): OverrideTextResult {
  const text = raw.trim();
  if (text === '') return { kind: 'reset' };
  if (key.endsWith(':bonus')) {
    if (!/^[+-]?\d{1,4}$/.test(text)) return { kind: 'invalid' };
    return { kind: 'value', value: formatMod(parseInt(text, 10)) };
  }
  return { kind: 'value', value: text.slice(0, 200) };
}
