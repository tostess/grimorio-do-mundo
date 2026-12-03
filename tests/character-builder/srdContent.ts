// Conteúdo real do SRD 5.1 do app (mesmo que o guia usa em produção), lido do disco.
import { readFileSync } from 'node:fs';
import { buildContent, emptyContent, type Content, type ContentData, type ContentItem } from '../../src/rules/content.ts';
import type { Spell } from '../../src/types/character.ts';

type Core = Omit<ContentData, 'items' | 'spells'>;
const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../src/data/${path}`, import.meta.url), 'utf8')) as T;
const kind = <T extends object>(list: T[]) => list.map(x => ({ ...x, kind: 'srd' as const }));

export function srdData(): ContentData {
  const core = read<Core>('srd/srdCore.json');
  const items = read<{ items: ContentItem[] }>('srd/srdItems.json').items;
  const spells = read<(Omit<Spell, 'id' | 'prepared'> & { srdIndex: string })[]>('srdSpells.json');
  return {
    ...emptyContent(),
    classes: kind(core.classes), subclasses: kind(core.subclasses), features: kind(core.features),
    races: kind(core.races), subraces: kind(core.subraces), traits: kind(core.traits),
    backgrounds: kind(core.backgrounds), feats: kind(core.feats), items: kind(items),
    spells: spells.map(s => ({ ...s, id: s.srdIndex, prepared: true, classes: [...s.classes], kind: 'srd' }) as Spell),
  };
}

let cached: Content | null = null;
export function srdContent(): Content {
  if (!cached) cached = buildContent(srdData(), emptyContent());
  return cached;
}
