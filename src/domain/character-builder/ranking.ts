// Prioridade de atributos por classe e medalhas de raça (ouro/prata/bronze). Puro.
// A ordem vem da distribuição sugerida pela classe ("Sugerir pela classe"): a sugestão e as
// medalhas nunca discordam.
import { ABILITIES, ABILITY_SHORT, type Ability5e } from '../../types/character.ts';
import type { Content, ContentRace, ContentSubrace } from '../../rules/content.ts';
import { raceAbilityChoiceRule } from '../../rules/engine.ts';
import { CLASS_GUIDE } from '../../data/character-builder/guide.ts';
import type { Ranking } from './contract.ts';
import { isSrd } from './catalog.ts';

export const PRIORITY_LABEL = ['1ª', '2ª', '3ª'] as const;

// Os três atributos mais importantes da classe, do mais para o menos importante
export function abilityPriorities(classId: string | null): Ability5e[] {
  const g = classId ? CLASS_GUIDE[classId] : undefined;
  if (!g) return [];
  const order = ABILITIES.map((ab, i) => ({ ab, v: g.suggested[ab], i }));
  order.sort((a, b) => b.v - a.v || a.i - b.i);
  return order.slice(0, 3).map(x => x.ab);
}

// O atributo principal pesa o dobro do segundo: +2 no principal vale mais que +2 no secundário
const WEIGHTS = [4, 2, 1];

interface Scored { score: number; primary: number; bonuses: Partial<Record<Ability5e, number>> }

function scoreBonuses(bonuses: Partial<Record<Ability5e, number>>, priorities: Ability5e[]): number {
  return priorities.reduce((sum, ab, i) => sum + (bonuses[ab] ?? 0) * WEIGHTS[i], 0);
}

// Bônus totais de raça + sub-raça; a escolha livre (meio-elfo) vai para os melhores atributos permitidos
function combined(race: ContentRace, sub: ContentSubrace | undefined, priorities: Ability5e[]): Scored {
  const bonuses: Partial<Record<Ability5e, number>> = { ...race.abilityBonuses };
  for (const [ab, v] of Object.entries(sub?.abilityBonuses ?? {}) as [Ability5e, number][]) bonuses[ab] = (bonuses[ab] ?? 0) + v;
  const rule = raceAbilityChoiceRule(race);
  if (rule) {
    const pool = [...priorities, ...ABILITIES.filter(ab => !priorities.includes(ab))]
      .filter(ab => !rule.exclude.includes(ab));
    for (const ab of pool.slice(0, rule.count)) bonuses[ab] = (bonuses[ab] ?? 0) + rule.amount;
  }
  return { score: scoreBonuses(bonuses, priorities), primary: bonuses[priorities[0]] ?? 0, bonuses };
}

function reasonText(bonuses: Partial<Record<Ability5e, number>>, priorities: Ability5e[], className: string, subName: string | null): string {
  const parts = priorities
    .map((ab, i) => ({ ab, i, v: bonuses[ab] ?? 0 }))
    .filter(x => x.v > 0)
    .map(x => `+${x.v} ${ABILITY_SHORT[x.ab]} (${PRIORITY_LABEL[x.i]} prioridade)`);
  const base = parts.length > 0 ? `Para ${className}: ${parts.join(', ')}.` : `Para ${className}: bônus fora dos atributos prioritários.`;
  return subName ? `${base} Melhor com ${subName}.` : base;
}

const top3 = <T extends { score: number; primary: number; name: string }>(xs: T[]) =>
  xs.filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || b.primary - a.primary || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, 3);

export function rankRaces(content: Content, classId: string | null): Ranking[] {
  const cls = content.classes.find(c => c.id === classId);
  const priorities = abilityPriorities(classId);
  if (!cls || priorities.length === 0) return [];
  const scored = content.races.filter(r => isSrd(r)).map(race => {
    const subs = race.subraceIds.map(id => content.subraces.find(s => s.id === id)).filter((s): s is ContentSubrace => s !== undefined && isSrd(s));
    const options = subs.length > 0 ? subs.map(s => ({ sub: s, ...combined(race, s, priorities) })) : [{ sub: undefined, ...combined(race, undefined, priorities) }];
    const best = options.sort((a, b) => b.score - a.score || b.primary - a.primary)[0];
    return { race, name: race.name, ...best };
  });
  return top3(scored).map((x, i) => ({
    ref: { kind: 'race', id: x.race.id }, rank: (i + 1) as 1 | 2 | 3,
    reasons: [reasonText(x.bonuses, priorities, cls.name, x.sub?.name ?? null)],
  }));
}

export function rankSubraces(content: Content, classId: string | null, raceId: string | null): Ranking[] {
  const cls = content.classes.find(c => c.id === classId);
  const race = content.races.find(r => r.id === raceId);
  const priorities = abilityPriorities(classId);
  if (!cls || !race || priorities.length === 0) return [];
  const scored = race.subraceIds
    .map(id => content.subraces.find(s => s.id === id))
    .filter((s): s is ContentSubrace => s !== undefined && isSrd(s))
    .map(s => ({ s, name: s.name, ...combined(race, s, priorities) }));
  return top3(scored).map((x, i) => ({
    ref: { kind: 'subrace', id: x.s.id }, rank: (i + 1) as 1 | 2 | 3,
    reasons: [reasonText(x.bonuses, priorities, cls.name, null)],
  }));
}
