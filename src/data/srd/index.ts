import type {
  ContentBackground, ContentClass, ContentData, ContentFeat, ContentFeature, ContentItem, ContentRace,
  ContentSubclass, ContentSubrace, ContentTrait,
} from '../../rules/content.ts';
import type { Spell } from '../../types/character.ts';
import { loadSrdSpells } from '../srdSpells.ts';

// O JSON não repete `kind: 'srd'` em cada entrada; loadSrdContent acrescenta.
type Raw<T> = Omit<T, 'kind'>;

interface SrdCoreFile {
  classes: Raw<ContentClass>[];
  subclasses: Raw<ContentSubclass>[];
  features: Raw<ContentFeature>[];
  races: Raw<ContentRace>[];
  subraces: Raw<ContentSubrace>[];
  traits: Raw<ContentTrait>[];
  backgrounds: Raw<ContentBackground>[];
  feats: Raw<ContentFeat>[];
}

interface SrdItemsFile { items: Raw<ContentItem>[] }

let cache: Promise<ContentData> | null = null;

const srd = <T extends object>(list: T[]): (T & { kind: 'srd' })[] => list.map(x => ({ ...x, kind: 'srd' as const }));

async function build(): Promise<ContentData> {
  // Dois chunks à parte (~300 KB e ~440 KB), baixados só quando a ficha precisa do conteúdo
  const [coreModule, itemsModule, spells] = await Promise.all([
    import('./srdCore.json'), import('./srdItems.json'), loadSrdSpells(),
  ]);
  const core = coreModule.default as unknown as SrdCoreFile;
  const items = itemsModule.default as unknown as SrdItemsFile;
  return {
    classes: srd(core.classes) as ContentClass[],
    subclasses: srd(core.subclasses) as ContentSubclass[],
    features: srd(core.features) as ContentFeature[],
    races: srd(core.races) as ContentRace[],
    subraces: srd(core.subraces) as ContentSubrace[],
    traits: srd(core.traits) as ContentTrait[],
    backgrounds: srd(core.backgrounds) as ContentBackground[],
    feats: srd(core.feats) as ContentFeat[],
    items: srd(items.items) as ContentItem[],
    // O id da magia no conteúdo é o índice do SRD; `prepared` é da ficha, não do livro
    spells: spells.map((s): Spell => ({ ...s, id: s.srdIndex, prepared: true, classes: [...s.classes], kind: 'srd' } as Spell)),
  };
}

export function loadSrdContent(): Promise<ContentData> {
  if (!cache) {
    cache = build();
    cache.catch(() => { cache = null; });
  }
  return cache;
}
