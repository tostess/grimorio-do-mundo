// Progressão por nível: quando a subclasse libera, níveis com aumento de atributo e o resumo
// do que o personagem ganha ao subir de nível.
import type { Character, SpellSlotLevel } from '../types/character.ts';
import { getClass, type Content, type ContentClass } from './content.ts';
import { computeDerived } from './engine.ts';

// Classe com subclasse cadastrada mas sem níveis (biblioteca própria incompleta): nível mais comum no SRD
const DEFAULT_SUBCLASS_LEVEL = 3;

// Nível em que a classe escolhe a subclasse: o primeiro nível com habilidades de qualquer subclasse
// dessa classe no conteúdo (SRD: Clérigo, Feiticeiro e Bruxo 1; Druida e Mago 2; os outros 3).
// null = a classe não tem subclasse no conteúdo.
export function subclassLevel(content: Content, classId: string | null | undefined): number | null {
  if (!classId || !getClass(content, classId)) return null;
  const subs = content.subclasses.filter(s => s.classId === classId);
  if (subs.length === 0) return null;
  const firsts = subs.flatMap(s => s.levels.filter(l => l.featureIds.length > 0).map(l => l.level));
  return firsts.length > 0 ? Math.min(...firsts) : DEFAULT_SUBCLASS_LEVEL;
}

// Níveis até o atual em que a classe concede Aumento no Valor de Atributo (ou talento)
export function asiLevels(cls: ContentClass | undefined, level: number): number[] {
  if (!cls) return [];
  return cls.levels.filter(l => l.asi && l.level <= level).map(l => l.level).sort((a, b) => a - b);
}

export interface LevelUpSummary {
  from: number;
  to: number;
  hpMax: { from: number; to: number } | null;
  proficiencyBonus: { from: number; to: number } | null;
  newFeatures: string[];
  slots: { level: number; from: number; to: number }[];
  resources: { name: string; from: number; to: number }[];
  // O novo nível concede aumento de atributo / libera a escolha da subclasse
  asi: boolean;
  subclass: boolean;
}

function change(a: number | string | undefined, b: number | string | undefined): { from: number; to: number } | null {
  if (typeof a !== 'number' || typeof b !== 'number' || a === b) return null;
  return { from: a, to: b };
}

// O que muda ao passar do nível atual para o seguinte (valores automáticos, sem os ajustes)
export function levelUpSummary(char: Character, content: Content): LevelUpSummary {
  const from = Math.min(20, Math.max(1, Math.floor(char.level) || 1));
  const to = Math.min(20, from + 1);
  const cur = computeDerived({ ...char, level: from }, content);
  const next = computeDerived({ ...char, level: to }, content);
  const curFeatures = new Set(cur.features.map(f => f.autoId));
  const slots: LevelUpSummary['slots'] = [];
  for (let lvl = 1; lvl <= 9; lvl++) {
    const a = cur.spellSlots[lvl as SpellSlotLevel] ?? 0;
    const b = next.spellSlots[lvl as SpellSlotLevel] ?? 0;
    if (a !== b) slots.push({ level: lvl, from: a, to: b });
  }
  const resources: LevelUpSummary['resources'] = [];
  for (const r of next.resources) {
    const prev = cur.resources.find(x => x.autoId === r.autoId)?.max ?? 0;
    if (prev !== r.max) resources.push({ name: r.name, from: prev, to: r.max });
  }
  const cls = getClass(content, char.build?.classId);
  return {
    from, to,
    hpMax: change(cur.values.hpMax, next.values.hpMax),
    proficiencyBonus: change(cur.values.proficiencyBonus, next.values.proficiencyBonus),
    newFeatures: next.features.filter(f => !curFeatures.has(f.autoId)).map(f => f.name),
    slots, resources,
    asi: to > from && Boolean(cls?.levels.find(l => l.level === to)?.asi),
    subclass: to > from && !char.build?.subclassId && subclassLevel(content, cls?.id) === to,
  };
}
