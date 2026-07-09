// Besitário 5e (SRD) — stat blocks resumidos para uso rápido em mesa.
// Não é o texto completo do Manual dos Monstros: traits/actions trazem o efeito
// mecânico essencial (dano, CD, condição) em texto curto, o suficiente para o
// mestre narrar e aplicar sem precisar consultar um livro à parte.

export interface MonsterAbilities {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export interface MonsterAttack {
  name: string;
  bonus: string;
  damage: string;
  damageType: string;
  range: string;
}

export interface MonsterFeature {
  name: string;
  description: string;
}

export interface MonsterStat {
  id: string;
  name: string;
  size: string;
  type: string;
  alignment: string;
  cr: number;
  xp: number;
  ac: number;
  acNote: string;
  hp: number;
  hpFormula: string;
  speed: string;
  abilities: MonsterAbilities;
  senses: string;
  languages: string;
  traits: MonsterFeature[];
  actions: MonsterFeature[];
  legendaryActions: MonsterFeature[];
  attacks: MonsterAttack[];
}

export function formatCr(cr: number): string {
  if (cr === 0.125) return '1/8';
  if (cr === 0.25) return '1/4';
  if (cr === 0.5) return '1/2';
  return String(cr);
}

export const BESTIARY: MonsterStat[] = [
  {
    id: 'kobold', name: 'Kobold', size: 'Pequeno', type: 'Humanoide (kobold)', alignment: 'Leal e mau',
    cr: 0.125, xp: 25, ac: 12, acNote: '', hp: 5, hpFormula: '2d6-2', speed: '9 m',
    abilities: { str: 7, dex: 15, con: 9, int: 8, wis: 7, cha: 8 },
    senses: 'Visão no escuro 18 m, Percepção passiva 9', languages: 'Dracônico',
    traits: [
      { name: 'Tática de Bando', description: 'Vantagem para acertar um alvo se pelo menos um aliado do kobold estiver a 1,5 m do alvo e não incapacitado.' },
      { name: 'Sensibilidade à Luz Solar', description: 'Desvantagem em ataques e Percepção baseada em visão sob luz solar direta.' },
    ],
    actions: [], legendaryActions: [],
    attacks: [{ name: 'Adaga', bonus: '+4', damage: '1d4+2', damageType: 'perfurante', range: 'corpo a corpo ou 6/18 m' }],
  },
  {
    id: 'goblin', name: 'Goblin', size: 'Pequeno', type: 'Humanoide (goblinoide)', alignment: 'Neutro e mau',
    cr: 0.25, xp: 50, ac: 15, acNote: 'armadura de couro, escudo', hp: 7, hpFormula: '2d6', speed: '9 m',
    abilities: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 },
    senses: 'Visão no escuro 18 m, Percepção passiva 9', languages: 'Comum, Goblin',
    traits: [{ name: 'Fuga Ágil', description: 'Pode usar Desengajar ou Esconder-se como ação bônus.' }],
    actions: [], legendaryActions: [],
    attacks: [
      { name: 'Cimitarra', bonus: '+4', damage: '1d6+2', damageType: 'cortante', range: 'corpo a corpo' },
      { name: 'Arco Curto', bonus: '+4', damage: '1d6+2', damageType: 'perfurante', range: '24/96 m' },
    ],
  },
  {
    id: 'skeleton', name: 'Esqueleto', size: 'Médio', type: 'Morto-vivo', alignment: 'Leal e mau',
    cr: 0.25, xp: 50, ac: 13, acNote: 'armadura remendada', hp: 13, hpFormula: '2d8+4', speed: '9 m',
    abilities: { str: 10, dex: 14, con: 15, int: 6, wis: 8, cha: 5 },
    senses: 'Visão no escuro 18 m, Percepção passiva 9', languages: 'entende os idiomas que tinha em vida (não fala)',
    traits: [
      { name: 'Imunidades', description: 'Imune a veneno; vulnerável a dano de concussão.' },
    ],
    actions: [], legendaryActions: [],
    attacks: [
      { name: 'Espada Curta', bonus: '+4', damage: '1d6+2', damageType: 'perfurante', range: 'corpo a corpo' },
      { name: 'Arco Curto', bonus: '+4', damage: '1d6+2', damageType: 'perfurante', range: '24/96 m' },
    ],
  },
  {
    id: 'zombie', name: 'Zumbi', size: 'Médio', type: 'Morto-vivo', alignment: 'Neutro e mau',
    cr: 0.25, xp: 50, ac: 8, acNote: '', hp: 22, hpFormula: '3d8+9', speed: '6 m',
    abilities: { str: 13, dex: 6, con: 16, int: 3, wis: 6, cha: 5 },
    senses: 'Visão no escuro 18 m, Percepção passiva 8', languages: 'entende os idiomas que tinha em vida (não fala)',
    traits: [{ name: 'Fortitude de Morto-Vivo', description: 'Se o dano não for radiante nem crítico e reduzir o zumbi a 0 PV, ele faz um teste de CON (CD 5 + dano); se passar, fica com 1 PV.' }],
    actions: [], legendaryActions: [],
    attacks: [{ name: 'Golpe', bonus: '+3', damage: '1d6+1', damageType: 'concussão', range: 'corpo a corpo' }],
  },
  {
    id: 'cultist', name: 'Cultista', size: 'Médio', type: 'Humanoide (qualquer raça)', alignment: 'Qualquer não-legal',
    cr: 0.125, xp: 25, ac: 12, acNote: 'armadura de couro', hp: 9, hpFormula: '2d8', speed: '9 m',
    abilities: { str: 11, dex: 12, con: 10, int: 10, wis: 11, cha: 10 },
    senses: 'Percepção passiva 10', languages: 'Comum',
    traits: [{ name: 'Devoção Sombria', description: 'Vantagem em testes contra ser enfeitiçado ou amedrontado.' }],
    actions: [], legendaryActions: [],
    attacks: [{ name: 'Cimitarra', bonus: '+3', damage: '1d6+1', damageType: 'cortante', range: 'corpo a corpo' }],
  },
  {
    id: 'bandit', name: 'Bandido', size: 'Médio', type: 'Humanoide (qualquer raça)', alignment: 'Qualquer não-legal',
    cr: 0.125, xp: 25, ac: 12, acNote: 'armadura de couro', hp: 11, hpFormula: '2d8+2', speed: '9 m',
    abilities: { str: 11, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
    senses: 'Percepção passiva 10', languages: 'Comum',
    traits: [], actions: [], legendaryActions: [],
    attacks: [
      { name: 'Cimitarra', bonus: '+3', damage: '1d6+1', damageType: 'cortante', range: 'corpo a corpo' },
      { name: 'Besta Leve', bonus: '+3', damage: '1d8+1', damageType: 'perfurante', range: '24/96 m' },
    ],
  },
  {
    id: 'wolf', name: 'Lobo', size: 'Médio', type: 'Besta', alignment: 'Neutro',
    cr: 0.25, xp: 50, ac: 13, acNote: '', hp: 11, hpFormula: '2d8+2', speed: '12 m',
    abilities: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
    senses: 'Percepção passiva 13', languages: '—',
    traits: [
      { name: 'Tática de Bando', description: 'Vantagem para acertar um alvo com um aliado a 1,5 m dele.' },
      { name: 'Audição e Olfato Aguçados', description: 'Vantagem em Percepção que dependa de audição ou olfato.' },
    ],
    actions: [], legendaryActions: [],
    attacks: [{ name: 'Mordida', bonus: '+4', damage: '2d4+2', damageType: 'perfurante', range: 'corpo a corpo — DC 11 FOR ou caído' }],
  },
  {
    id: 'orc', name: 'Orc', size: 'Médio', type: 'Humanoide (orc)', alignment: 'Caótico e mau',
    cr: 0.5, xp: 100, ac: 13, acNote: 'armadura de peles', hp: 15, hpFormula: '2d8+6', speed: '9 m',
    abilities: { str: 16, dex: 12, con: 16, int: 7, wis: 11, cha: 10 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: 'Comum, Órquico',
    traits: [{ name: 'Agressivo', description: 'Como ação bônus, pode se mover até sua velocidade em direção a um inimigo visível.' }],
    actions: [], legendaryActions: [],
    attacks: [
      { name: 'Machado Grande', bonus: '+5', damage: '1d12+3', damageType: 'cortante', range: 'corpo a corpo' },
      { name: 'Azagaia', bonus: '+5', damage: '1d6+3', damageType: 'perfurante', range: '9/36 m' },
    ],
  },
  {
    id: 'hobgoblin', name: 'Hobgoblin', size: 'Médio', type: 'Humanoide (goblinoide)', alignment: 'Leal e mau',
    cr: 0.5, xp: 100, ac: 18, acNote: 'cota de malha, escudo', hp: 11, hpFormula: '2d8+2', speed: '9 m',
    abilities: { str: 13, dex: 12, con: 12, int: 10, wis: 10, cha: 9 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: 'Comum, Goblin',
    traits: [{ name: 'Vantagem Marcial', description: 'Uma vez por turno, +2d6 de dano contra um alvo flanqueado por um aliado a 1,5 m dele.' }],
    actions: [], legendaryActions: [],
    attacks: [
      { name: 'Espada Longa', bonus: '+3', damage: '1d8+1', damageType: 'cortante', range: 'corpo a corpo' },
      { name: 'Arco Longo', bonus: '+3', damage: '1d8+1', damageType: 'perfurante', range: '45/180 m' },
    ],
  },
  {
    id: 'gnoll', name: 'Gnoll', size: 'Médio', type: 'Humanoide (gnoll)', alignment: 'Caótico e mau',
    cr: 0.5, xp: 100, ac: 15, acNote: 'armadura de peles, escudo', hp: 22, hpFormula: '5d8', speed: '9 m',
    abilities: { str: 14, dex: 12, con: 11, int: 6, wis: 10, cha: 8 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: 'Gnoll',
    traits: [{ name: 'Investida', description: 'Se ataca com mordida um alvo que já sofreu dano neste turno, causa +2d6 dano extra.' }],
    actions: [], legendaryActions: [],
    attacks: [
      { name: 'Mordida', bonus: '+4', damage: '1d4+2', damageType: 'perfurante', range: 'corpo a corpo' },
      { name: 'Lança', bonus: '+4', damage: '1d6+2', damageType: 'perfurante', range: 'corpo a corpo ou 9/36 m' },
    ],
  },
  {
    id: 'giant_rat', name: 'Rato Gigante', size: 'Pequeno', type: 'Besta', alignment: 'Neutro',
    cr: 0.125, xp: 25, ac: 12, acNote: '', hp: 7, hpFormula: '2d6', speed: '9 m',
    abilities: { str: 7, dex: 15, con: 11, int: 2, wis: 10, cha: 4 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: '—',
    traits: [
      { name: 'Tática de Bando', description: 'Vantagem para acertar com um aliado a 1,5 m do alvo.' },
      { name: 'Olfato Aguçado', description: 'Vantagem em Percepção baseada em olfato.' },
    ],
    actions: [], legendaryActions: [],
    attacks: [{ name: 'Mordida', bonus: '+4', damage: '1d4+2', damageType: 'perfurante', range: 'corpo a corpo' }],
  },
  {
    id: 'giant_spider', name: 'Aranha Gigante', size: 'Grande', type: 'Besta', alignment: 'Neutro e mau',
    cr: 1, xp: 200, ac: 14, acNote: 'carapaça natural', hp: 26, hpFormula: '4d10+4', speed: '9 m, escalar 9 m',
    abilities: { str: 14, dex: 16, con: 12, int: 2, wis: 11, cha: 4 },
    senses: 'Visão no escuro 9 m, sentido de teia 18 m, Percepção passiva 10', languages: '—',
    traits: [
      { name: 'Andarilha de Teias', description: 'Ignora restrições de movimento causadas por teias.' },
      { name: 'Sentido de Teia', description: 'Sabe a localização exata de qualquer criatura em contato com sua teia.' },
    ],
    actions: [{ name: 'Teia (recarga 5-6)', description: 'Alvo a até 18 m fica restringido por teia (CD 12 FOR para se libertar).' }],
    legendaryActions: [],
    attacks: [{ name: 'Mordida', bonus: '+5', damage: '1d8+3', damageType: 'perfurante', range: 'corpo a corpo — +2d8 veneno, DC 11 CON' }],
  },
  {
    id: 'brown_bear', name: 'Urso Pardo', size: 'Grande', type: 'Besta', alignment: 'Neutro',
    cr: 1, xp: 200, ac: 11, acNote: '', hp: 34, hpFormula: '4d10+12', speed: '12 m, escalar 9 m',
    abilities: { str: 19, dex: 10, con: 16, int: 2, wis: 13, cha: 7 },
    senses: 'Percepção passiva 13', languages: '—',
    traits: [{ name: 'Olfato Aguçado', description: 'Vantagem em Percepção baseada em olfato.' }],
    actions: [{ name: 'Multiataque', description: 'Um ataque de mordida e um de garra.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Mordida', bonus: '+6', damage: '1d8+5', damageType: 'perfurante', range: 'corpo a corpo' },
      { name: 'Garra', bonus: '+6', damage: '2d6+5', damageType: 'cortante', range: 'corpo a corpo' },
    ],
  },
  {
    id: 'dire_wolf', name: 'Lobo Terrível', size: 'Grande', type: 'Besta', alignment: 'Neutro',
    cr: 1, xp: 200, ac: 14, acNote: '', hp: 37, hpFormula: '5d10+10', speed: '15 m',
    abilities: { str: 17, dex: 15, con: 15, int: 3, wis: 12, cha: 7 },
    senses: 'Percepção passiva 13', languages: '—',
    traits: [
      { name: 'Tática de Bando', description: 'Vantagem para acertar com um aliado a 1,5 m do alvo.' },
      { name: 'Audição e Olfato Aguçados', description: 'Vantagem em Percepção baseada em audição ou olfato.' },
    ],
    actions: [], legendaryActions: [],
    attacks: [{ name: 'Mordida', bonus: '+5', damage: '2d6+3', damageType: 'perfurante', range: 'corpo a corpo — DC 13 FOR ou caído' }],
  },
  {
    id: 'ghoul', name: 'Carniçal', size: 'Médio', type: 'Morto-vivo', alignment: 'Caótico e mau',
    cr: 1, xp: 200, ac: 12, acNote: '', hp: 22, hpFormula: '5d8', speed: '9 m',
    abilities: { str: 13, dex: 15, con: 10, int: 7, wis: 10, cha: 6 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: 'Comum',
    traits: [{ name: 'Imunidades', description: 'Imune a veneno; imune a envenenado.' }],
    actions: [], legendaryActions: [],
    attacks: [
      { name: 'Mordida', bonus: '+2', damage: '2d6+2', damageType: 'perfurante', range: 'corpo a corpo' },
      { name: 'Garras', bonus: '+4', damage: '2d4+2', damageType: 'cortante', range: 'corpo a corpo — DC 10 CON ou paralisado 1 min' },
    ],
  },
  {
    id: 'specter', name: 'Espectro', size: 'Médio', type: 'Morto-vivo', alignment: 'Caótico e mau',
    cr: 1, xp: 200, ac: 12, acNote: '', hp: 22, hpFormula: '5d8', speed: '0 m, voo 15 m (flutuar)',
    abilities: { str: 1, dex: 14, con: 11, int: 10, wis: 10, cha: 11 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: 'idiomas que tinha em vida',
    traits: [
      { name: 'Incorpóreo', description: 'Pode se mover através de outras criaturas e objetos como se fossem terreno difícil.' },
      { name: 'Resistências/Imunidades', description: 'Resiste a dano de concussão/cortante/perfurante não-mágico; imune a necrótico e veneno.' },
    ],
    actions: [], legendaryActions: [],
    attacks: [{ name: 'Dreno de Vida', bonus: '+4', damage: '3d6', damageType: 'necrótico', range: 'corpo a corpo' }],
  },
  {
    id: 'harpy', name: 'Harpia', size: 'Médio', type: 'Monstruosidade', alignment: 'Caótico e mau',
    cr: 1, xp: 200, ac: 11, acNote: '', hp: 38, hpFormula: '7d8+7', speed: '6 m, voo 12 m',
    abilities: { str: 12, dex: 13, con: 12, int: 7, wis: 10, cha: 13 },
    senses: 'Percepção passiva 10', languages: 'Comum',
    traits: [], actions: [{ name: 'Multiataque', description: 'Dois ataques de garra.' }],
    legendaryActions: [],
    attacks: [{ name: 'Garra', bonus: '+4', damage: '2d4+1', damageType: 'cortante', range: 'corpo a corpo' }],
  },
  {
    id: 'ogre', name: 'Ogro', size: 'Grande', type: 'Gigante', alignment: 'Caótico e mau',
    cr: 2, xp: 450, ac: 11, acNote: 'armadura de peles', hp: 59, hpFormula: '7d10+21', speed: '12 m',
    abilities: { str: 19, dex: 8, con: 16, int: 5, wis: 7, cha: 7 },
    senses: 'Visão no escuro 18 m, Percepção passiva 8', languages: 'Comum, Gigante',
    traits: [], actions: [], legendaryActions: [],
    attacks: [
      { name: 'Clava Grande', bonus: '+6', damage: '2d8+4', damageType: 'concussão', range: 'corpo a corpo' },
      { name: 'Azagaia', bonus: '+6', damage: '2d6+4', damageType: 'perfurante', range: '9/36 m' },
    ],
  },
  {
    id: 'mimic', name: 'Mímico', size: 'Grande', type: 'Monstruosidade (metamorfo)', alignment: 'Neutro',
    cr: 2, xp: 450, ac: 12, acNote: 'natural', hp: 58, hpFormula: '9d8+18', speed: '4,5 m',
    abilities: { str: 17, dex: 12, con: 15, int: 5, wis: 13, cha: 8 },
    senses: 'Visão no escuro 18 m, Percepção passiva 11', languages: '—',
    traits: [
      { name: 'Metamorfo', description: 'Pode usar a ação para se transformar em objeto ou voltar à forma amorfa.' },
      { name: 'Adesivo', description: 'Criaturas presas ao mímico ficam agarradas (CD 13 FOR para escapar).' },
      { name: 'Falsa Aparência', description: 'Enquanto imóvel, indistinguível de um objeto comum.' },
    ],
    actions: [], legendaryActions: [],
    attacks: [
      { name: 'Pseudópode', bonus: '+5', damage: '1d8+3', damageType: 'concussão', range: 'corpo a corpo — agarra' },
      { name: 'Mordida', bonus: '+5', damage: '1d8+3', damageType: 'perfurante', range: 'corpo a corpo — +1d8 ácido' },
    ],
  },
  {
    id: 'gargoyle', name: 'Gárgula', size: 'Médio', type: 'Elemental', alignment: 'Neutro e mau',
    cr: 2, xp: 450, ac: 15, acNote: 'natural', hp: 52, hpFormula: '7d8+21', speed: '9 m, voo 18 m',
    abilities: { str: 15, dex: 11, con: 16, int: 6, wis: 11, cha: 7 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: 'Terran',
    traits: [{ name: 'Falsa Aparência', description: 'Enquanto imóvel, indistinguível de uma estátua.' }],
    actions: [{ name: 'Multiataque', description: 'Um ataque de mordida e um de garras.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Mordida', bonus: '+4', damage: '1d6+2', damageType: 'perfurante', range: 'corpo a corpo' },
      { name: 'Garras', bonus: '+4', damage: '2d6+2', damageType: 'cortante', range: 'corpo a corpo' },
    ],
  },
  {
    id: 'hell_hound', name: 'Cão Infernal', size: 'Médio', type: 'Ser Infernal', alignment: 'Leal e mau',
    cr: 3, xp: 700, ac: 15, acNote: 'natural', hp: 45, hpFormula: '7d8+14', speed: '15 m',
    abilities: { str: 17, dex: 12, con: 14, int: 6, wis: 13, cha: 6 },
    senses: 'Visão no escuro 18 m, Percepção passiva 15', languages: 'entende Infernal (não fala)',
    traits: [
      { name: 'Tática de Bando', description: 'Vantagem para acertar com um aliado a 1,5 m do alvo.' },
      { name: 'Imunidade a Fogo', description: 'Imune a dano de fogo.' },
    ],
    actions: [{ name: 'Sopro de Fogo (recarga 5-6)', description: 'Cone de 4,5 m: 4d6 fogo, DC 12 DEST reduz à metade.' }],
    legendaryActions: [],
    attacks: [{ name: 'Mordida', bonus: '+5', damage: '1d8+3', damageType: 'perfurante', range: 'corpo a corpo — +2d6 fogo' }],
  },
  {
    id: 'mummy', name: 'Múmia', size: 'Médio', type: 'Morto-vivo', alignment: 'Leal e mau',
    cr: 3, xp: 700, ac: 11, acNote: 'natural', hp: 58, hpFormula: '9d8+18', speed: '6 m',
    abilities: { str: 16, dex: 8, con: 15, int: 6, wis: 10, cha: 12 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: 'idioma que tinha em vida',
    traits: [{ name: 'Resistências/Imunidades', description: 'Resiste a dano físico não-mágico; imune a necrótico e veneno.' }],
    actions: [{ name: 'Olhar Terrível (recarga 5-6)', description: 'Alvo a até 18 m: DC 11 SAB ou amedrontado até 1 min.' }],
    legendaryActions: [],
    attacks: [{ name: 'Punho Putrefato', bonus: '+5', damage: '2d6+3', damageType: 'concussão', range: 'corpo a corpo — DC 12 CON ou podridão de múmia' }],
  },
  {
    id: 'manticore', name: 'Manticora', size: 'Grande', type: 'Monstruosidade', alignment: 'Caótico e mau',
    cr: 3, xp: 700, ac: 14, acNote: 'natural', hp: 68, hpFormula: '8d10+24', speed: '9 m, voo 15 m',
    abilities: { str: 17, dex: 16, con: 17, int: 7, wis: 12, cha: 8 },
    senses: 'Percepção passiva 11', languages: 'Comum',
    traits: [], actions: [{ name: 'Multiataque', description: 'Uma mordida e duas garras, ou três espinhos da cauda.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Mordida', bonus: '+5', damage: '1d8+3', damageType: 'perfurante', range: 'corpo a corpo' },
      { name: 'Garra', bonus: '+5', damage: '1d6+3', damageType: 'cortante', range: 'corpo a corpo' },
      { name: 'Espinho da Cauda', bonus: '+5', damage: '1d8+3', damageType: 'perfurante', range: '15/30 m' },
    ],
  },
  {
    id: 'minotaur', name: 'Minotauro', size: 'Grande', type: 'Monstruosidade', alignment: 'Caótico e mau',
    cr: 3, xp: 700, ac: 14, acNote: 'natural', hp: 76, hpFormula: '9d10+27', speed: '12 m',
    abilities: { str: 18, dex: 11, con: 16, int: 6, wis: 16, cha: 9 },
    senses: 'Visão no escuro 18 m, Percepção passiva 20', languages: 'Abissal',
    traits: [
      { name: 'Recordação Labiríntica', description: 'Nunca fica perdido em labirintos e nunca precisa refazer o caminho.' },
      { name: 'Investida com Chifres', description: 'Se move ao menos 3 m em linha reta e acerta com Chifrada: +2d6 de dano.' },
    ],
    actions: [], legendaryActions: [],
    attacks: [
      { name: 'Machado Grande', bonus: '+6', damage: '2d12+4', damageType: 'cortante', range: 'corpo a corpo' },
      { name: 'Chifrada', bonus: '+6', damage: '2d8+4', damageType: 'perfurante', range: 'corpo a corpo' },
    ],
  },
  {
    id: 'owlbear', name: 'Coruja-Ursa', size: 'Grande', type: 'Monstruosidade', alignment: 'Neutro',
    cr: 3, xp: 700, ac: 13, acNote: 'natural', hp: 59, hpFormula: '7d10+21', speed: '12 m',
    abilities: { str: 20, dex: 12, con: 17, int: 3, wis: 12, cha: 7 },
    senses: 'Visão no escuro 18 m, Percepção passiva 13', languages: '—',
    traits: [{ name: 'Visão e Olfato Aguçados', description: 'Vantagem em Percepção baseada em visão ou olfato.' }],
    actions: [{ name: 'Multiataque', description: 'Um ataque de bico e um de garras.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Bico', bonus: '+7', damage: '1d10+5', damageType: 'perfurante', range: 'corpo a corpo' },
      { name: 'Garras', bonus: '+7', damage: '2d8+5', damageType: 'cortante', range: 'corpo a corpo' },
    ],
  },
  {
    id: 'wight', name: 'Vulto', size: 'Médio', type: 'Morto-vivo', alignment: 'Neutro e mau',
    cr: 3, xp: 700, ac: 14, acNote: 'natural', hp: 45, hpFormula: '6d8+18', speed: '9 m',
    abilities: { str: 15, dex: 14, con: 16, int: 10, wis: 13, cha: 15 },
    senses: 'Visão no escuro 18 m, Percepção passiva 11', languages: 'idiomas que tinha em vida',
    traits: [{ name: 'Resistências/Imunidades', description: 'Resiste a dano físico não-mágico; imune a necrótico e veneno.' }],
    actions: [{ name: 'Multiataque', description: 'Dois ataques corpo a corpo.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Espada Longa', bonus: '+4', damage: '1d8+2', damageType: 'cortante', range: 'corpo a corpo' },
      { name: 'Dreno de Vida', bonus: '+4', damage: '1d6+2', damageType: 'necrótico', range: 'corpo a corpo — reduz PV máx.' },
    ],
  },
  {
    id: 'werewolf', name: 'Lobisomem', size: 'Médio', type: 'Humanoide (metamorfo)', alignment: 'Caótico e mau',
    cr: 3, xp: 700, ac: 12, acNote: '(11 em forma humana)', hp: 58, hpFormula: '9d8+18', speed: '9 m (12 m em forma de lobo)',
    abilities: { str: 15, dex: 13, con: 14, int: 10, wis: 11, cha: 10 },
    senses: 'Visão no escuro 18 m (híbrido/lobo), Percepção passiva 12', languages: 'Comum (não fala em forma de lobo)',
    traits: [
      { name: 'Metamorfo', description: 'Transforma-se entre humano, lobo e híbrido lobo-humanoide.' },
      { name: 'Regeneração', description: 'Recupera 10 PV no início do turno, exceto se atingido por prata no turno anterior.' },
    ],
    actions: [], legendaryActions: [],
    attacks: [
      { name: 'Mordida (híbrido/lobo)', bonus: '+4', damage: '1d8+2', damageType: 'perfurante', range: 'corpo a corpo — DC 12 CON ou maldição de lobisomem' },
      { name: 'Garras (híbrido)', bonus: '+4', damage: '2d4+2', damageType: 'cortante', range: 'corpo a corpo' },
    ],
  },
  {
    id: 'banshee', name: 'Banshee', size: 'Médio', type: 'Morto-vivo', alignment: 'Caótico e neutro',
    cr: 4, xp: 1100, ac: 12, acNote: '', hp: 58, hpFormula: '13d8', speed: '0 m, voo 12 m (flutuar)',
    abilities: { str: 1, dex: 14, con: 10, int: 12, wis: 11, cha: 17 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: 'Comum, Élfico',
    traits: [{ name: 'Resistências/Imunidades', description: 'Resiste a físico não-mágico; imune a frio, necrótico, veneno.' }],
    actions: [
      { name: 'Semblante Horripilante', description: 'Humanoides a até 18 m: DC 13 SAB ou amedrontado 1 min.' },
      { name: 'Lamento Mortal (1/dia)', description: 'Não mortos-vivos a até 18 m: DC 13 CON ou 5d6 psíquico (metade se passar); falha por 0 causa morte instantânea.' },
    ],
    legendaryActions: [],
    attacks: [{ name: 'Toque Corruptor', bonus: '+4', damage: '3d6', damageType: 'necrótico', range: 'corpo a corpo' }],
  },
  {
    id: 'troll', name: 'Troll', size: 'Grande', type: 'Gigante', alignment: 'Caótico e mau',
    cr: 5, xp: 1800, ac: 15, acNote: 'natural', hp: 84, hpFormula: '8d10+40', speed: '9 m',
    abilities: { str: 18, dex: 13, con: 20, int: 7, wis: 9, cha: 7 },
    senses: 'Visão no escuro 18 m, Percepção passiva 13', languages: 'Gigante',
    traits: [{ name: 'Regeneração', description: 'Recupera 10 PV no início do turno; se sofrer dano de fogo ou ácido nesse turno, a regeneração não funciona até o fim do próximo turno. Só morre de fato se reduzido a 0 PV e não regenerar.' }],
    actions: [{ name: 'Multiataque', description: 'Uma mordida e duas garras.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Mordida', bonus: '+7', damage: '1d6+4', damageType: 'perfurante', range: 'corpo a corpo' },
      { name: 'Garra', bonus: '+7', damage: '2d6+4', damageType: 'cortante', range: 'corpo a corpo' },
    ],
  },
  {
    id: 'hill_giant', name: 'Gigante das Colinas', size: 'Enorme', type: 'Gigante', alignment: 'Caótico e mau',
    cr: 5, xp: 1800, ac: 13, acNote: 'natural', hp: 105, hpFormula: '10d12+40', speed: '12 m',
    abilities: { str: 21, dex: 8, con: 19, int: 5, wis: 9, cha: 6 },
    senses: 'Percepção passiva 9', languages: 'Gigante',
    traits: [], actions: [{ name: 'Multiataque', description: 'Dois ataques com clava grande.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Clava Grande', bonus: '+8', damage: '3d8+6', damageType: 'concussão', range: 'corpo a corpo' },
      { name: 'Rocha', bonus: '+8', damage: '4d10+6', damageType: 'concussão', range: '18/36 m' },
    ],
  },
  {
    id: 'vampire_spawn', name: 'Vampiro Sanguessuga', size: 'Médio', type: 'Morto-vivo', alignment: 'Neutro e mau',
    cr: 5, xp: 1800, ac: 15, acNote: 'natural', hp: 82, hpFormula: '11d8+33', speed: '9 m, escalar 9 m',
    abilities: { str: 16, dex: 16, con: 16, int: 11, wis: 10, cha: 12 },
    senses: 'Visão no escuro 18 m, Percepção passiva 10', languages: 'idiomas que tinha em vida',
    traits: [
      { name: 'Regeneração', description: 'Recupera 10 PV no início do turno se tiver ao menos 1 PV, exceto se sofreu dano radiante ou de água benta.' },
      { name: 'Aranha nas Paredes', description: 'Pode escalar superfícies difíceis, inclusive tetos, sem testes.' },
    ],
    actions: [{ name: 'Multiataque', description: 'Dois ataques corpo a corpo, apenas um pode ser mordida.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Investida', bonus: '+6', damage: '1d6+3', damageType: 'concussão', range: 'corpo a corpo' },
      { name: 'Mordida', bonus: '+6', damage: '1d6+3', damageType: 'perfurante', range: 'corpo a corpo — +2d6 necrótico, cura o vampiro' },
    ],
  },
  {
    id: 'chimera', name: 'Quimera', size: 'Grande', type: 'Monstruosidade', alignment: 'Caótico e mau',
    cr: 6, xp: 2300, ac: 14, acNote: 'natural', hp: 114, hpFormula: '12d10+48', speed: '9 m, voo 15 m',
    abilities: { str: 19, dex: 11, con: 19, int: 3, wis: 14, cha: 10 },
    senses: 'Visão no escuro 18 m, Percepção passiva 16', languages: 'entende Draconico (não fala)',
    traits: [], actions: [{ name: 'Multiataque', description: 'Mordida, chifrada e garras; ou sopro de fogo no lugar da mordida.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Mordida', bonus: '+6', damage: '2d6+4', damageType: 'perfurante', range: 'corpo a corpo' },
      { name: 'Chifrada', bonus: '+6', damage: '1d12+4', damageType: 'concussão', range: 'corpo a corpo' },
      { name: 'Garras', bonus: '+6', damage: '2d6+4', damageType: 'cortante', range: 'corpo a corpo' },
    ],
  },
  {
    id: 'young_red_dragon', name: 'Dragão Jovem Vermelho', size: 'Grande', type: 'Dragão', alignment: 'Caótico e mau',
    cr: 10, xp: 5900, ac: 18, acNote: 'natural', hp: 178, hpFormula: '17d10+85', speed: '12 m, escalar 12 m, voo 24 m',
    abilities: { str: 23, dex: 10, con: 21, int: 14, wis: 11, cha: 19 },
    senses: 'Visão cega 9 m, Visão no escuro 36 m, Percepção passiva 20', languages: 'Comum, Dracônico',
    traits: [{ name: 'Imunidade a Fogo', description: 'Imune a dano de fogo.' }],
    actions: [
      { name: 'Multiataque', description: 'Uma mordida e duas garras.' },
      { name: 'Sopro de Fogo (recarga 5-6)', description: 'Cone de 18 m: 16d6 fogo, DC 18 DEST reduz à metade.' },
    ],
    legendaryActions: [],
    attacks: [
      { name: 'Mordida', bonus: '+10', damage: '2d10+6', damageType: 'perfurante', range: 'corpo a corpo — +2d6 fogo' },
      { name: 'Garra', bonus: '+10', damage: '2d6+6', damageType: 'cortante', range: 'corpo a corpo' },
    ],
  },
  {
    id: 'vampire', name: 'Vampiro', size: 'Médio', type: 'Morto-vivo', alignment: 'Leal e mau',
    cr: 13, xp: 10000, ac: 16, acNote: 'natural', hp: 144, hpFormula: '17d8+68', speed: '9 m, escalar 9 m',
    abilities: { str: 18, dex: 18, con: 18, int: 17, wis: 15, cha: 18 },
    senses: 'Visão no escuro 36 m, Percepção passiva 17', languages: 'idiomas que tinha em vida',
    traits: [
      { name: 'Metamorfo', description: 'Pode se transformar em nevoeiro ou morcego como ação.' },
      { name: 'Regeneração', description: 'Recupera 20 PV no início do turno, a menos que tenha sofrido dano radiante ou de água benta.' },
      { name: 'Fuga Nebulosa', description: 'Quando reduzido a 0 PV, transforma-se em nevoeiro em vez de cair inconsciente.' },
    ],
    actions: [{ name: 'Multiataque', description: 'Dois ataques desarmados, apenas um pode ser mordida.' }],
    legendaryActions: [],
    attacks: [
      { name: 'Desarmado', bonus: '+9', damage: '1d8+4', damageType: 'concussão', range: 'corpo a corpo — agarra' },
      { name: 'Mordida', bonus: '+9', damage: '1d6+4', damageType: 'perfurante', range: 'corpo a corpo — +2d6 necrótico, cura o vampiro' },
    ],
  },
  {
    id: 'lich', name: 'Lich', size: 'Médio', type: 'Morto-vivo', alignment: 'Qualquer mau',
    cr: 21, xp: 33000, ac: 17, acNote: 'natural + amuleto', hp: 135, hpFormula: '18d8+54', speed: '9 m',
    abilities: { str: 11, dex: 16, con: 16, int: 20, wis: 14, cha: 16 },
    senses: 'Visão no escuro 36 m, Percepção passiva 12', languages: 'Comum + até 5 idiomas',
    traits: [
      { name: 'Resistência Lendária (3/dia)', description: 'Se falha em um teste de resistência, pode escolher passar.' },
      { name: 'Rejuvenescimento', description: 'Se tiver um receptáculo, ressurge perto dele em 1d10 dias após ser destruído.' },
      { name: 'Resistência a Reversão', description: 'Vantagem contra efeitos que revertem mortos-vivos.' },
    ],
    actions: [
      { name: 'Toque Paralisante', description: 'DC 18 CON ou paralisado por 1 minuto (repete o teste a cada turno).' },
      { name: 'Conjuração (DC 20)', description: 'Lança magias de nível 1-9 usando INT como habilidade de conjuração.' },
    ],
    legendaryActions: [
      { name: 'Truque', description: 'Conjura um truque.' },
      { name: 'Toque Paralisante (custa 2)', description: 'Usa o Toque Paralisante.' },
      { name: 'Olhar Assustador (custa 2)', description: 'Uma criatura visível: DC 18 SAB ou amedrontada 1 min.' },
      { name: 'Interromper Vida (custa 3)', description: 'Criatura a até 18 m: DC 18 CON ou 21 (6d6) de dano necrótico.' },
    ],
    attacks: [{ name: 'Toque Paralisante', bonus: '+12', damage: '3d6', damageType: 'frio', range: 'corpo a corpo' }],
  },
];
