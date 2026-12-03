// Equipamento inicial por classe e antecedente, como no SRD 5.1 (D&D 5e 2014).
// Só pacotes: o ouro inicial alternativo não é oferecido pelo guia. Nenhum item mágico.

export interface Grant { itemId: string; qty: number }

export type PickFilter =
  | 'martial' | 'martial-melee' | 'simple' | 'simple-melee'
  | 'instrument' | 'arcane-focus' | 'holy-symbol' | 'druidic-focus';

// Item à escolha dentro de uma opção ("qualquer arma marcial")
export interface Pick { id: string; label: string; filter: PickFilter }

export interface PackageOption {
  id: string;
  label: string;
  items: Grant[];
  picks: Pick[];
  // Só se o personagem tiver a proficiência (ex.: Cota de Malha para clérigo de domínio com armadura pesada)
  requires?: { armor?: string; weapon?: string };
}

export interface PackageChoice { id: string; label: string; options: PackageOption[] }

export interface StartingEquipment {
  choices: PackageChoice[];
  fixed: Grant[];
  fixedPicks: Pick[];
  coinsGp: number;
}

const g = (itemId: string, qty = 1): Grant => ({ itemId, qty });
const opt = (id: string, label: string, items: Grant[], picks: Pick[] = [], requires?: PackageOption['requires']): PackageOption =>
  ({ id, label, items, picks, ...(requires ? { requires } : {}) });
const pick = (id: string, label: string, filter: PickFilter): Pick => ({ id, label, filter });

const explorerOrDungeon = (id: string): PackageChoice => ({
  id, label: 'Pacote de aventura',
  options: [opt('dungeoneer', 'Pacote de Desbravador de Masmorras', [g('dungeoneers-pack')]), opt('explorer', 'Pacote de Explorador', [g('explorers-pack')])],
});

const CROSSBOW = (id = 'crossbow') => opt(id, 'Besta leve e 20 virotes', [g('crossbow-light'), g('crossbow-bolt', 20)]);
const FOCUS: PackageChoice = {
  id: 'focus', label: 'Foco de conjuração',
  options: [
    opt('pouch', 'Bolsa de componentes', [g('component-pouch')]),
    opt('arcane-focus', 'Foco arcano', [], [pick('focus', 'Qual foco arcano', 'arcane-focus')]),
  ],
};

export const CLASS_EQUIPMENT: Record<string, StartingEquipment> = {
  barbarian: {
    choices: [
      { id: 'main', label: 'Arma principal', options: [
        opt('greataxe', 'Machado Grande', [g('greataxe')]),
        opt('martial', 'Uma arma marcial corpo a corpo', [], [pick('w1', 'Arma marcial corpo a corpo', 'martial-melee')]),
      ] },
      { id: 'second', label: 'Arma secundária', options: [
        opt('handaxes', 'Duas machadinhas', [g('handaxe', 2)]),
        opt('simple', 'Uma arma simples', [], [pick('w1', 'Arma simples', 'simple')]),
      ] },
    ],
    fixed: [g('explorers-pack'), g('javelin', 4)], fixedPicks: [], coinsGp: 0,
  },
  bard: {
    choices: [
      { id: 'weapon', label: 'Arma', options: [
        opt('rapier', 'Rapieira', [g('rapier')]),
        opt('longsword', 'Espada Longa', [g('longsword')]),
        opt('simple', 'Uma arma simples', [], [pick('w1', 'Arma simples', 'simple')]),
      ] },
      { id: 'pack', label: 'Pacote de aventura', options: [
        opt('diplomat', 'Pacote de Diplomata', [g('diplomats-pack')]),
        opt('entertainer', 'Pacote de Artista', [g('entertainers-pack')]),
      ] },
      { id: 'instrument', label: 'Instrumento musical', options: [
        opt('lute', 'Alaúde', [g('lute')]),
        opt('other', 'Outro instrumento', [], [pick('i1', 'Instrumento', 'instrument')]),
      ] },
    ],
    fixed: [g('leather-armor'), g('dagger')], fixedPicks: [], coinsGp: 0,
  },
  cleric: {
    choices: [
      { id: 'weapon', label: 'Arma', options: [
        opt('mace', 'Maça', [g('mace')]),
        opt('warhammer', 'Martelo de Guerra', [g('warhammer')], [], { weapon: 'warhammer' }),
      ] },
      { id: 'armor', label: 'Armadura', options: [
        opt('scale', 'Brunea', [g('scale-mail')]),
        opt('leather', 'Armadura de Couro', [g('leather-armor')]),
        opt('chain', 'Cota de Malha', [g('chain-mail')], [], { armor: 'heavy' }),
      ] },
      { id: 'ranged', label: 'Arma de apoio', options: [
        CROSSBOW(),
        opt('simple', 'Uma arma simples', [], [pick('w1', 'Arma simples', 'simple')]),
      ] },
      { id: 'pack', label: 'Pacote de aventura', options: [
        opt('priest', 'Pacote de Sacerdote', [g('priests-pack')]),
        opt('explorer', 'Pacote de Explorador', [g('explorers-pack')]),
      ] },
    ],
    fixed: [g('shield')], fixedPicks: [pick('holy-symbol', 'Símbolo sagrado', 'holy-symbol')], coinsGp: 0,
  },
  druid: {
    choices: [
      { id: 'first', label: 'Defesa ou arma', options: [
        opt('shield', 'Escudo de madeira', [g('shield')]),
        opt('simple', 'Uma arma simples', [], [pick('w1', 'Arma simples', 'simple')]),
      ] },
      { id: 'second', label: 'Arma', options: [
        opt('scimitar', 'Cimitarra', [g('scimitar')]),
        opt('simple-melee', 'Uma arma simples corpo a corpo', [], [pick('w1', 'Arma simples corpo a corpo', 'simple-melee')]),
      ] },
    ],
    fixed: [g('leather-armor'), g('explorers-pack')], fixedPicks: [pick('druidic-focus', 'Foco druídico', 'druidic-focus')], coinsGp: 0,
  },
  fighter: {
    choices: [
      { id: 'armor', label: 'Armadura', options: [
        opt('chain', 'Cota de Malha', [g('chain-mail')]),
        opt('leather-bow', 'Armadura de Couro, Arco Longo e 20 flechas', [g('leather-armor'), g('longbow'), g('arrow', 20)]),
      ] },
      { id: 'weapons', label: 'Armas', options: [
        opt('martial-shield', 'Uma arma marcial e um escudo', [g('shield')], [pick('w1', 'Arma marcial', 'martial')]),
        opt('two-martial', 'Duas armas marciais', [], [pick('w1', 'Primeira arma marcial', 'martial'), pick('w2', 'Segunda arma marcial', 'martial')]),
      ] },
      { id: 'ranged', label: 'Arma de apoio', options: [
        CROSSBOW(),
        opt('handaxes', 'Duas machadinhas', [g('handaxe', 2)]),
      ] },
      explorerOrDungeon('pack'),
    ],
    fixed: [], fixedPicks: [], coinsGp: 0,
  },
  monk: {
    choices: [
      { id: 'weapon', label: 'Arma', options: [
        opt('shortsword', 'Espada Curta', [g('shortsword')]),
        opt('simple', 'Uma arma simples', [], [pick('w1', 'Arma simples', 'simple')]),
      ] },
      explorerOrDungeon('pack'),
    ],
    fixed: [g('dart', 10)], fixedPicks: [], coinsGp: 0,
  },
  paladin: {
    choices: [
      { id: 'weapons', label: 'Armas', options: [
        opt('martial-shield', 'Uma arma marcial e um escudo', [g('shield')], [pick('w1', 'Arma marcial', 'martial')]),
        opt('two-martial', 'Duas armas marciais', [], [pick('w1', 'Primeira arma marcial', 'martial'), pick('w2', 'Segunda arma marcial', 'martial')]),
      ] },
      { id: 'second', label: 'Arma de apoio', options: [
        opt('javelins', 'Cinco azagaias', [g('javelin', 5)]),
        opt('simple-melee', 'Uma arma simples corpo a corpo', [], [pick('w1', 'Arma simples corpo a corpo', 'simple-melee')]),
      ] },
      { id: 'pack', label: 'Pacote de aventura', options: [
        opt('priest', 'Pacote de Sacerdote', [g('priests-pack')]),
        opt('explorer', 'Pacote de Explorador', [g('explorers-pack')]),
      ] },
    ],
    fixed: [g('chain-mail')], fixedPicks: [pick('holy-symbol', 'Símbolo sagrado', 'holy-symbol')], coinsGp: 0,
  },
  ranger: {
    choices: [
      { id: 'armor', label: 'Armadura', options: [
        opt('scale', 'Brunea', [g('scale-mail')]),
        opt('leather', 'Armadura de Couro', [g('leather-armor')]),
      ] },
      { id: 'weapons', label: 'Armas', options: [
        opt('shortswords', 'Duas espadas curtas', [g('shortsword', 2)]),
        opt('simple-melee', 'Duas armas simples corpo a corpo', [], [pick('w1', 'Primeira arma simples', 'simple-melee'), pick('w2', 'Segunda arma simples', 'simple-melee')]),
      ] },
      explorerOrDungeon('pack'),
    ],
    fixed: [g('longbow'), g('quiver'), g('arrow', 20)], fixedPicks: [], coinsGp: 0,
  },
  rogue: {
    choices: [
      { id: 'weapon', label: 'Arma', options: [
        opt('rapier', 'Rapieira', [g('rapier')]),
        opt('shortsword', 'Espada Curta', [g('shortsword')]),
      ] },
      { id: 'second', label: 'Segunda arma', options: [
        opt('shortbow', 'Arco Curto, aljava e 20 flechas', [g('shortbow'), g('quiver'), g('arrow', 20)]),
        opt('shortsword', 'Espada Curta', [g('shortsword')]),
      ] },
      { id: 'pack', label: 'Pacote de aventura', options: [
        opt('burglar', 'Pacote de Arrombador', [g('burglars-pack')]),
        opt('dungeoneer', 'Pacote de Desbravador de Masmorras', [g('dungeoneers-pack')]),
        opt('explorer', 'Pacote de Explorador', [g('explorers-pack')]),
      ] },
    ],
    fixed: [g('leather-armor'), g('dagger', 2), g('thieves-tools')], fixedPicks: [], coinsGp: 0,
  },
  sorcerer: {
    choices: [
      { id: 'weapon', label: 'Arma', options: [
        CROSSBOW(),
        opt('simple', 'Uma arma simples', [], [pick('w1', 'Arma simples', 'simple')]),
      ] },
      FOCUS,
      explorerOrDungeon('pack'),
    ],
    fixed: [g('dagger', 2)], fixedPicks: [], coinsGp: 0,
  },
  warlock: {
    choices: [
      { id: 'weapon', label: 'Arma', options: [
        CROSSBOW(),
        opt('simple', 'Uma arma simples', [], [pick('w1', 'Arma simples', 'simple')]),
      ] },
      FOCUS,
      { id: 'pack', label: 'Pacote de aventura', options: [
        opt('scholar', 'Pacote de Estudioso', [g('scholars-pack')]),
        opt('dungeoneer', 'Pacote de Desbravador de Masmorras', [g('dungeoneers-pack')]),
      ] },
    ],
    fixed: [g('leather-armor'), g('dagger', 2)], fixedPicks: [pick('simple', 'Arma simples', 'simple')], coinsGp: 0,
  },
  wizard: {
    choices: [
      { id: 'weapon', label: 'Arma', options: [
        opt('quarterstaff', 'Bordão', [g('quarterstaff')]),
        opt('dagger', 'Adaga', [g('dagger')]),
      ] },
      FOCUS,
      { id: 'pack', label: 'Pacote de aventura', options: [
        opt('scholar', 'Pacote de Estudioso', [g('scholars-pack')]),
        opt('explorer', 'Pacote de Explorador', [g('explorers-pack')]),
      ] },
    ],
    fixed: [g('spellbook')], fixedPicks: [], coinsGp: 0,
  },
};

export const BACKGROUND_EQUIPMENT: Record<string, StartingEquipment> = {
  // Acólito: símbolo sagrado, livro de orações, 5 incensos, paramentos, roupas comuns, bolsa com 15 po
  acolyte: {
    choices: [],
    fixed: [g('book'), g('block-of-incense', 5), g('vestments'), g('clothes-common'), g('pouch')],
    fixedPicks: [pick('holy-symbol', 'Símbolo sagrado (presente do templo)', 'holy-symbol')],
    coinsGp: 15,
  },
};
