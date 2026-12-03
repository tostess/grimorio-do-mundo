// Escolhas de nível 1 que o catálogo da ficha guarda só como texto (traços) e o guia precisa estruturar.
// Fonte: SRD 5.1 (raças e subclasses do 1º nível). Ids de item/magia/traço são os do catálogo SRD do app.

export interface RaceExtra {
  // Idiomas extras à escolha
  extraLanguages: number;
  // Perícias à escolha (Meio-elfo: Versatilidade em Perícias)
  skillChoices: number;
  // Ferramenta à escolha entre estas (Anão: Proficiência com Ferramentas)
  toolChoices: string[];
  // Ferramentas concedidas
  tools: string[];
  // Truque à escolha da lista desta classe (Alto Elfo: lista de mago)
  cantripFromClass: string | null;
  // Truques concedidos
  cantrips: string[];
  // Traços de ancestralidade à escolha (Draconato)
  ancestryTraits: string[];
}

const NONE: RaceExtra = {
  extraLanguages: 0, skillChoices: 0, toolChoices: [], tools: [], cantripFromClass: null, cantrips: [], ancestryTraits: [],
};

const DRAGON_COLORS = ['black', 'blue', 'brass', 'bronze', 'copper', 'gold', 'green', 'red', 'silver', 'white'];

// Chave: id da raça ou da sub-raça
const EXTRAS: Record<string, Partial<RaceExtra>> = {
  human: { extraLanguages: 1 },
  'half-elf': { extraLanguages: 1, skillChoices: 2 },
  dwarf: { toolChoices: ['smiths-tools', 'brewers-supplies', 'masons-tools'] },
  'high-elf': { extraLanguages: 1, cantripFromClass: 'wizard' },
  'rock-gnome': { tools: ['tinkers-tools'] },
  tiefling: { cantrips: ['thaumaturgy'] },
  dragonborn: { ancestryTraits: DRAGON_COLORS.map(c => `draconic-ancestry-${c}`) },
};

export function raceExtra(raceId: string | null, subraceId: string | null): RaceExtra {
  const race = raceId ? EXTRAS[raceId] ?? {} : {};
  const sub = subraceId ? EXTRAS[subraceId] ?? {} : {};
  return {
    extraLanguages: (race.extraLanguages ?? 0) + (sub.extraLanguages ?? 0),
    skillChoices: (race.skillChoices ?? 0) + (sub.skillChoices ?? 0),
    toolChoices: [...(race.toolChoices ?? []), ...(sub.toolChoices ?? [])],
    tools: [...(race.tools ?? []), ...(sub.tools ?? [])],
    cantripFromClass: sub.cantripFromClass ?? race.cantripFromClass ?? NONE.cantripFromClass,
    cantrips: [...(race.cantrips ?? []), ...(sub.cantrips ?? [])],
    ancestryTraits: [...(race.ancestryTraits ?? []), ...(sub.ancestryTraits ?? [])],
  };
}

// Subclasses escolhidas no 1º nível: proficiências e magias que o catálogo não estrutura
export interface SubclassExtra {
  armorProf: string[];
  // Magias sempre preparadas (não contam no limite)
  alwaysPrepared: string[];
  // Magias que entram na lista de opções da classe (Bruxo: lista expandida do patrono)
  expandedSpells: string[];
}

const SUBCLASS_EXTRAS: Record<string, Partial<SubclassExtra>> = {
  life: { armorProf: ['heavy'], alwaysPrepared: ['bless', 'cure-wounds'] },
  fiend: { expandedSpells: ['burning-hands', 'command'] },
};

export function subclassExtra(subclassId: string | null): SubclassExtra {
  const e = subclassId ? SUBCLASS_EXTRAS[subclassId] ?? {} : {};
  return { armorProf: e.armorProf ?? [], alwaysPrepared: e.alwaysPrepared ?? [], expandedSpells: e.expandedSpells ?? [] };
}

// Patrulheiro: Inimigo Favorito ensina um idioma
export const CLASS_EXTRA_LANGUAGES: Record<string, number> = { ranger: 1 };
