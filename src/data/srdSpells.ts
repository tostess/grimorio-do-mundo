import type { Spell } from '../types/character';

export type SrdSpell = Omit<Spell, 'id' | 'prepared'> & { srdIndex: string };

let cache: Promise<SrdSpell[]> | null = null;

// import() dinâmico: as 319 magias (~400 KB) viram um chunk à parte, baixado só ao abrir o compêndio
export function loadSrdSpells(): Promise<SrdSpell[]> {
  if (!cache) {
    cache = import('./srdSpells.json').then(m => m.default as unknown as SrdSpell[]);
    cache.catch(() => { cache = null; });
  }
  return cache;
}

export function srdToSpell(s: SrdSpell): Spell {
  return {
    ...s,
    classes: [...s.classes],
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    prepared: true,
  };
}

export function normalizeSpellName(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export const SRD_ATTRIBUTION =
  'Este trabalho inclui material do System Reference Document 5.1 ("SRD 5.1") da Wizards of the Coast LLC, ' +
  'disponível em https://dnd.wizards.com/resources/systems-reference-document. ' +
  'O SRD 5.1 é licenciado sob a Creative Commons Attribution 4.0 International License. ' +
  'Tradução para o português: Grimório do Mundo.';
