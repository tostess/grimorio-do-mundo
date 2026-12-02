import type {
  Character, Ability5e, Skill5e, CharacterSkills, Attack, Spell, ClassResource, Feature, SpellSlots, SpellSlotLevel,
} from '../types/character';
import { defaultCoins, defaultSkills, defaultSavingThrows, defaultSpellSlots } from '../types/character';
import { DEMO_WORLD_ID } from './demoWorld';
import { normalizeSpellName, type SrdSpell } from './srdSpells';

function skillsFrom(entries: Array<[Skill5e, boolean?]>): CharacterSkills {
  const skills = defaultSkills();
  for (const [id, expertise] of entries) skills[id] = { proficient: true, expertise: !!expertise };
  return skills;
}

function savesFrom(abilities: Ability5e[]): Record<Ability5e, boolean> {
  const saves = defaultSavingThrows();
  for (const a of abilities) saves[a] = true;
  return saves;
}

function slotsFrom(levels: Partial<Record<SpellSlotLevel, number>>): SpellSlots {
  const slots = defaultSpellSlots();
  for (const [level, max] of Object.entries(levels)) {
    slots[Number(level) as SpellSlotLevel] = { max: max as number, used: 0 };
  }
  return slots;
}

function atk(name: string, bonus: string, damage: string, damageType: string, range: string): Attack {
  return { id: `atk-${name.toLowerCase().replace(/\s+/g, '-')}`, name, bonus, damage, damageType, range, notes: '' };
}

function spell(name: string, level: number, school: string, opts: Partial<Spell> = {}): Spell {
  return {
    id: `spl-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name, level, school,
    castingTime: '1 ação', range: '', target: '', components: '', material: '', duration: '',
    concentration: false, ritual: false, prepared: true,
    attack: 'none', damage: '', damageType: '', higherLevelDice: '', cantripScaling: false,
    save: '', saveEffect: '', healing: '', addModifier: false,
    description: '', higherLevels: '', classes: [],
    ...opts,
  };
}

function resource(name: string, current: number, max: number, rechargeOn: ClassResource['rechargeOn'], description = ''): ClassResource {
  return { id: `res-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, current, max, rechargeOn, description };
}

function feature(name: string, source: Feature['source'], description: string): Feature {
  return { id: `ft-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, source, description };
}

// Magia do demo com o mesmo nome (sem acento) de uma do compêndio recebe os campos dele; id e prepared ficam
function applySrd(spells: Spell[], srd: Map<string, SrdSpell>): Spell[] {
  return spells.map(sp => {
    const hit = srd.get(normalizeSpellName(sp.name));
    return hit ? { ...hit, classes: [...hit.classes], id: sp.id, prepared: sp.prepared } : sp;
  });
}

const now = () => new Date().toISOString();

function baseChar(overrides: Partial<Character> & Pick<Character, 'id' | 'playerName' | 'name'>): Character {
  return {
    worldId: DEMO_WORLD_ID,
    race: '', class: '', subclass: '', level: 5, background: '', alignment: '', experience: 0,
    hpMax: 10, hpCurrent: 10, hpTemp: 0, armorClass: 10, initiative: 0, speed: 30,
    proficiencyBonus: 3, inspiration: false,
    deathSaves: { successes: 0, failures: 0 }, conditions: [], exhaustionLevel: 0,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    savingThrows: defaultSavingThrows(),
    skills: defaultSkills(),
    attacks: [],
    spellcastingAbility: '', spellSaveDC: 0, spellAttackBonus: 0,
    spellSlots: defaultSpellSlots(), spells: [],
    classResources: [], features: [],
    build: null, inventory: [], coins: defaultCoins(), overrides: {},
    personality: '', ideals: '', bonds: '', flaws: '', appearance: '', backstory: '', notes: '',
    createdAt: now(), updatedAt: now(),
    ...overrides,
  };
}

/** As 8 fichas do mundo-demo Vháleth: 5 PCs + 3 NPCs-chave (Fase 12 — onboarding). */
export function createDemoCharacters(srdSpells: SrdSpell[] = []): Character[] {
  const srd = new Map(srdSpells.map(s => [normalizeSpellName(s.name), s]));
  const chars: Character[] = [
    baseChar({
      id: 'vhaleth-pc-alaric', pin: '1111', playerName: 'Jogador 1', name: 'Ser Alaric Vharen',
      race: 'Humano', class: 'Guerreiro', subclass: 'Mestre de Batalha', level: 5, alignment: 'Leal e Bom',
      hpMax: 44, hpCurrent: 44, armorClass: 18, initiative: 1,
      abilities: { str: 17, dex: 12, con: 15, int: 10, wis: 13, cha: 11 },
      savingThrows: savesFrom(['str', 'con']),
      skills: skillsFrom([['athletics'], ['intimidation'], ['perception'], ['survival']]),
      attacks: [
        atk('Espada longa', '+6', '1d8+3', 'cortante', 'corpo a corpo'),
        atk('Besta leve', '+4', '1d8+1', 'perfurante', '24/96m'),
      ],
      classResources: [
        resource('Dados de Superioridade (d8)', 4, 4, 'short', 'Gaste um dado em uma manobra e some o resultado ao dano ou ao efeito dela.'),
        resource('Retomar Fôlego', 1, 1, 'short',
          'Uma vez por descanso, como ação bônus, recupera pontos de vida com um dado somado ao nível.'),
      ],
      features: [
        feature('Surto de Ação', 'Classe',
          'Por um instante, ganha uma ação extra no próprio turno. Só se renova após descansar.'),
        feature('Manobras de Batalha', 'Classe',
          'Gasta dados de superioridade para dar golpes especiais: desarmar, empurrar ou ampliar o dano.'),
      ],
      personality: 'Severo, poucas palavras, leal até o osso.',
      ideals: 'Um juramento é um juramento.',
      bonds: 'Jurou proteger a Espinha, custe o que custar.',
      flaws: 'Despreza jogos de corte.',
      notes: 'É o único PC que sabe que os Alvírios são reais.',
    }),

    baseChar({
      id: 'vhaleth-pc-lyanea', pin: '2222', playerName: 'Jogador 2', name: 'Lyanea Aisinn',
      race: 'Meio-elfa', class: 'Ladina', subclass: 'Trapaceira Arcana', level: 5, alignment: 'Neutra',
      hpMax: 33, hpCurrent: 33, armorClass: 15, initiative: 3,
      abilities: { str: 9, dex: 16, con: 12, int: 15, wis: 13, cha: 14 },
      savingThrows: savesFrom(['dex', 'int']),
      skills: skillsFrom([['stealth', true], ['deception'], ['investigation'], ['sleightOfHand'], ['insight'], ['arcana']]),
      attacks: [
        atk('Adaga', '+6', '1d4+3', 'perfurante', '6/18m'),
        atk('Estoque', '+6', '1d6+3', 'perfurante', 'corpo a corpo'),
        atk('Ataque Furtivo', '+0', '3d6', 'extra', 'corpo a corpo'),
      ],
      spellcastingAbility: 'int', spellSaveDC: 13, spellAttackBonus: 5,
      spellSlots: slotsFrom({ 1: 3 }),
      spells: [
        spell('Mão Mágica', 0, 'Conjuração'),
        spell('Ilusão Menor', 0, 'Ilusão'),
        spell('Enfeitiçar Pessoa', 1, 'Encantamento'),
        spell('Detectar Magia', 1, 'Adivinhação', { ritual: true }),
        spell('Disfarçar-se', 1, 'Ilusão'),
      ],
      features: [
        feature('Ataque Furtivo', 'Classe',
          'Uma vez por turno, causa dano extra se tiver vantagem ou um aliado ao lado do alvo.'),
        feature('Ação Ardilosa', 'Classe',
          'Pode correr, desengajar ou se esconder com uma ação bônus em cada turno.'),
        feature('Sentidos Élficos', 'Raça',
          'Enxerga no escuro a curta distância e resiste a ser enfeitiçada.'),
      ],
      personality: 'Calculista, cortês, nunca revela tudo.',
      ideals: 'Informação é poder.',
      bonds: 'Serve à Ordem da Mariposa — ou finge servir.',
      flaws: 'Não resiste a um segredo.',
      notes: 'Pode ter ligação com a Fuga de Névoa-Alta (evento 27).',
    }),

    baseChar({
      id: 'vhaleth-pc-doran', pin: '3333', playerName: 'Jogador 3', name: 'Doran Solmar',
      race: 'Humano', class: 'Bardo', subclass: 'Colégio dos Sussurros', level: 5, alignment: 'Neutro e Mau',
      hpMax: 33, hpCurrent: 33, armorClass: 14, initiative: 2,
      abilities: { str: 8, dex: 14, con: 13, int: 12, wis: 10, cha: 17 },
      savingThrows: savesFrom(['dex', 'cha']),
      skills: skillsFrom([['persuasion', true], ['deception'], ['performance'], ['insight'], ['history'], ['intimidation']]),
      attacks: [atk('Florete', '+5', '1d8+2', 'perfurante', 'corpo a corpo')],
      spellcastingAbility: 'cha', spellSaveDC: 14, spellAttackBonus: 6,
      spellSlots: slotsFrom({ 1: 4, 2: 3, 3: 2 }),
      spells: [
        spell('Zombaria Viciosa', 0, 'Encantamento'),
        spell('Prestidigitação', 0, 'Transmutação'),
        spell('Enfeitiçar Pessoa', 1, 'Encantamento'),
        spell('Comando', 1, 'Encantamento'),
        spell('Sono', 1, 'Encantamento'),
        spell('Sugestão', 2, 'Encantamento', { concentration: true }),
        spell('Imobilizar Pessoa', 2, 'Encantamento', { concentration: true }),
        spell('Medo', 3, 'Ilusão', { concentration: true }),
      ],
      classResources: [resource('Inspiração de Bardo (d8)', 3, 3, 'short', 'Entregue o dado a um aliado a até 18 m; ele soma o resultado a um teste, ataque ou salvaguarda.')],
      features: [
        feature('Canção de Descanso', 'Classe',
          'Durante um descanso curto, a música faz os aliados recuperarem mais pontos de vida.'),
        feature('Versátil em Tudo', 'Classe',
          'Soma metade do bônus de proficiência em testes nos quais não é proficiente.'),
        feature('Ator Habilidoso', 'Talento',
          'Imita vozes e sons que já ouviu, e se disfarça com muita eficiência.'),
      ],
      personality: 'Charmoso, irônico, sempre calculando.',
      ideals: 'Todo mundo tem um preço.',
      bonds: 'A ascensão da Casa Solmar acima de tudo.',
      flaws: 'Subestima quem parece simples.',
      notes: 'Os interesses dele batem com os de Lorde Varr — aliado ou peão?',
    }),

    baseChar({
      id: 'vhaleth-pc-brenna', pin: '4444', playerName: 'Jogador 4', name: 'Brenna Drûval',
      race: 'Humana', class: 'Paladina', subclass: 'Juramento da Coroa', level: 5, alignment: 'Leal e Neutra',
      hpMax: 44, hpCurrent: 44, armorClass: 18, initiative: 0,
      abilities: { str: 16, dex: 10, con: 14, int: 9, wis: 12, cha: 15 },
      savingThrows: savesFrom(['wis', 'cha']),
      skills: skillsFrom([['athletics'], ['persuasion'], ['intimidation'], ['insight']]),
      attacks: [
        atk('Espada longa', '+6', '1d8+3', 'cortante', 'corpo a corpo'),
        atk('Punição Divina', '+0', '+2d8', 'radiante', 'corpo a corpo'),
      ],
      spellcastingAbility: 'cha', spellSaveDC: 14, spellAttackBonus: 6,
      spellSlots: slotsFrom({ 1: 4, 2: 2 }),
      spells: [
        spell('Comando', 1, 'Encantamento'),
        spell('Escudo da Fé', 1, 'Abjuração', { concentration: true }),
        spell('Detectar o Bem e o Mal', 1, 'Adivinhação', { concentration: true }),
        spell('Auxílio', 2, 'Abjuração'),
        spell('Restauração Menor', 2, 'Abjuração'),
      ],
      classResources: [
        resource('Impor as Mãos (PV)', 25, 25, 'long', 'Reserva de pontos de vida que a paladina pode distribuir tocando alguém.'),
        resource('Canalizar Divindade', 1, 1, 'short', 'Invoca um efeito divino do juramento. Uma vez por descanso curto.'),
      ],
      features: [
        feature('Sentido Divino', 'Classe',
          'Percebe a presença de celestiais, ínferos e mortos-vivos próximos.'),
        feature('Punição Divina', 'Classe',
          'Gasta um espaço de magia ao acertar um ataque para causar dano radiante extra.'),
        feature('Saúde Divina', 'Classe',
          'A magia divina a protege: ela não adoece e é imune a doenças comuns.'),
      ],
      personality: 'Honrada, direta, protetora.',
      ideals: 'O reino acima da casa.',
      bonds: 'Jurou proteger a linhagem legítima.',
      flaws: 'Rígida demais para intriga.',
      notes: 'Dividida entre a lealdade à coroa e o ódio Drûval pelos Solmar.',
    }),

    baseChar({
      id: 'vhaleth-pc-kaelith', pin: '5555', playerName: 'Jogador 5', name: 'Kaelith, a Corva',
      race: 'Humana (sangue Torvic)', class: 'Feiticeira', subclass: 'Origem: Sopro Gélido', level: 5, alignment: 'Neutra e Boa',
      hpMax: 33, hpCurrent: 33, armorClass: 12, initiative: 2,
      abilities: { str: 8, dex: 14, con: 14, int: 12, wis: 11, cha: 17 },
      savingThrows: savesFrom(['con', 'cha']),
      skills: skillsFrom([['arcana'], ['deception'], ['persuasion'], ['insight']]),
      attacks: [
        atk('Raio de Gelo', '+6', '1d8', 'frio', '18m'),
        atk('Adaga', '+5', '1d4+2', 'perfurante', 'corpo a corpo'),
      ],
      spellcastingAbility: 'cha', spellSaveDC: 14, spellAttackBonus: 6,
      spellSlots: slotsFrom({ 1: 4, 2: 3, 3: 2 }),
      spells: [
        spell('Raio de Gelo', 0, 'Evocação'),
        spell('Sopro Gélido (reflavor)', 0, 'Evocação'),
        spell('Luz', 0, 'Evocação'),
        spell('Escudo Arcano', 1, 'Abjuração'),
        spell('Mísseis Mágicos', 1, 'Evocação'),
        spell('Sono', 1, 'Encantamento'),
        spell('Névoa Fria (reflavor)', 2, 'Conjuração', { concentration: true }),
        spell('Raio do Enfraquecimento', 2, 'Necromancia', { concentration: true }),
        spell('Contramágica', 3, 'Abjuração'),
        spell('Lança de Gelo (reflavor)', 3, 'Evocação'),
      ],
      classResources: [resource('Pontos de Feitiçaria', 5, 5, 'long', 'Combustível da metamagia; também converte em espaços de magia.')],
      features: [
        feature('Feitiçaria Inata', 'Classe',
          'O poder é de sangue: lança magias com Carisma e usa pontos de feitiçaria para moldá-las.'),
        feature('Alma Gélida', 'Classe',
          'Resiste a dano de frio, e magias de gelo suas atingem com mais força.'),
        feature('Metamagia', 'Classe',
          'Gasta pontos de feitiçaria para alterar uma magia: ampliar o alcance ou conjurar de forma sutil.'),
      ],
      personality: 'Reservada, orgulhosa, marcada pelo exílio.',
      ideals: 'Recuperar o nome Torvic.',
      bonds: 'O sangue Torvic carrega uma afinidade antiga com o frio.',
      flaws: 'Confia demais em profecias.',
      notes: 'A afinidade dela com o gelo pode ser a chave — ou a porta — dos Alvírios.',
    }),

    baseChar({
      id: 'vhaleth-npc-aldric', playerName: 'Mestre (NPC)', name: 'Rei Aldric IV Corvane',
      race: 'Humano idoso', class: 'Nobre', level: 5, alignment: 'Leal e Neutro',
      hpMax: 9, hpCurrent: 9, armorClass: 10, initiative: -1, speed: 20,
      abilities: { str: 8, dex: 9, con: 8, int: 14, wis: 13, cha: 16 },
      savingThrows: savesFrom(['wis', 'cha']),
      skills: skillsFrom([['history'], ['persuasion'], ['insight']]),
      personality: 'Lúcido em lampejos, senil em outros.',
      notes: 'Puramente narrativo. Morre na sessão 1 (evento 29). Cada casa afirma ter ouvido dele um último desejo diferente.',
    }),

    baseChar({
      id: 'vhaleth-npc-varr', playerName: 'Mestre (NPC)', name: 'Lorde Varr Solmar',
      race: 'Humano', class: 'Nobre', subclass: 'Mente-Mestra', level: 6, alignment: 'Leal e Mau',
      hpMax: 42, hpCurrent: 42, armorClass: 15, initiative: 2,
      abilities: { str: 10, dex: 14, con: 12, int: 17, wis: 14, cha: 16 },
      savingThrows: savesFrom(['int', 'wis']),
      skills: skillsFrom([['persuasion'], ['deception'], ['insight'], ['history'], ['investigation'], ['intimidation']]),
      attacks: [atk('Estoque', '+5', '1d6+2', 'perfurante', 'corpo a corpo')],
      personality: 'Frio, paciente, sempre três passos à frente.',
      notes: 'Antagonista político central. Não quer violência aberta — quer o trono legalmente.',
    }),

    baseChar({
      id: 'vhaleth-npc-arauto', playerName: 'Mestre (NPC / monstro)', name: 'O Arauto Pálido',
      race: 'Morto-frio', class: 'Revenante de Gelo', level: 4, alignment: 'Neutro e Mau',
      hpMax: 52, hpCurrent: 52, armorClass: 14, initiative: 2,
      abilities: { str: 16, dex: 14, con: 16, int: 11, wis: 13, cha: 15 },
      skills: skillsFrom([['perception']]),
      attacks: [
        atk('Lâmina de Gelo Antigo', '+5', '2d8+3 cortante + 1d8 frio', 'cortante/frio', 'corpo a corpo'),
        atk('Toque do Esquecimento (recarga 5–6)', '+0', '3d8 frio + apaga 1 min de memória (salvag. SAB CD 13)', 'frio', '1,5m'),
        atk('Coro Gélido (1x/dia)', '+0', 'Enregelado 1 min a 6m (salvag. CON CD 13)', 'frio', '6m'),
      ],
      personality: 'Vanguarda silenciosa do frio antigo.',
      notes: 'Assinatura autoral: rouba memória, não só congela. Boss ideal da sessão-demo. Resist.: frio, necrótico. Imune: enfeitiçado/exausto/amedrontado.',
    }),
  ];
  return chars.map(c => ({ ...c, spells: applySrd(c.spells, srd) }));
}
