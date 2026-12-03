import type {
  Character, Ability5e, Skill5e, CharacterSkills, Attack, Spell, ClassResource, Feature, SpellSlots, SpellSlotLevel,
  CharacterBuild, Coins, InventoryItem, Override, OverrideKey,
} from '../types/character';
import { defaultBuild, defaultCoins, defaultSkills, defaultSavingThrows, defaultSpellSlots } from '../types/character.ts';
import type { Content } from '../rules/content';
import { applyBuild, computeDerived, readOverrideField } from '../rules/engine.ts';
import { DEMO_WORLD_ID } from './demoIds.ts';
import { normalizeSpellName, type SrdSpell } from './srdSpells.ts';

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

// Item do catálogo do SRD. O id do inventário é fixo: o mundo-demo é sempre o mesmo.
function gear(owner: string, itemId: string, name: string, opts: { qty?: number; equipped?: boolean } = {}): InventoryItem {
  return { id: `inv-${owner}-${itemId}`, itemId, name, qty: opts.qty ?? 1, equipped: opts.equipped ?? false, attuned: false, notes: '' };
}

function buildFrom(
  partial: Partial<CharacterBuild> & Pick<CharacterBuild, 'classId' | 'raceId' | 'baseAbilities'>,
): CharacterBuild {
  return { ...defaultBuild(), ...partial };
}

function coinsOf(po: number, pp = 0, pe = 0): Coins {
  return { ...defaultCoins(), po, pp, pe };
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
export function createDemoCharacters(srdSpells: SrdSpell[] = [], content?: Content): Character[] {
  const srd = new Map(srdSpells.map(s => [normalizeSpellName(s.name), s]));
  const chars: Character[] = [
    baseChar({
      id: 'vhaleth-pc-alaric', pin: '1111', playerName: 'Jogador 1', name: 'Ser Alaric Vharen',
      race: 'Humano', class: 'Guerreiro', subclass: 'Mestre de Batalha', level: 5, alignment: 'Leal e Bom',
      hpMax: 44, hpCurrent: 44, armorClass: 18, initiative: 1,
      abilities: { str: 17, dex: 12, con: 15, int: 10, wis: 13, cha: 11 },
      savingThrows: savesFrom(['str', 'con']),
      skills: skillsFrom([['athletics'], ['intimidation'], ['perception'], ['survival']]),
      build: buildFrom({
        classId: 'fighter', raceId: 'human',
        baseAbilities: { str: 14, dex: 11, con: 14, int: 9, wis: 12, cha: 10 },
        asi: { '4': { kind: 'asi', bonuses: { str: 2 } } },
        classSkills: ['athletics', 'perception'],
        featureChoices: { 'fighter-fighting-style': ['fighter-fighting-style-dueling'] },
      }),
      inventory: [
        gear('alaric', 'chain-mail', 'Cota de Malha', { equipped: true }),
        gear('alaric', 'shield', 'Escudo', { equipped: true }),
        gear('alaric', 'longsword', 'Espada Longa', { equipped: true }),
        gear('alaric', 'crossbow-light', 'Besta Leve', { equipped: true }),
        gear('alaric', 'crossbow-bolt', 'Virote de besta', { qty: 20 }),
        gear('alaric', 'backpack', 'Mochila'),
        gear('alaric', 'rations-1-day', 'Rações (1 dia)', { qty: 5 }),
      ],
      coins: coinsOf(87, 12),
      classResources: [
        resource('Dados de Superioridade (d8)', 4, 4, 'short', 'Gaste um dado em uma manobra e some o resultado ao dano ou ao efeito dela.'),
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
      build: buildFrom({
        classId: 'rogue', raceId: 'half-elf',
        baseAbilities: { str: 9, dex: 13, con: 12, int: 14, wis: 13, cha: 12 },
        asi: { '4': { kind: 'asi', bonuses: { dex: 2 } } },
        raceAbilityChoices: ['dex', 'int'],
        classSkills: ['stealth', 'deception', 'investigation', 'sleightOfHand'],
        featureChoices: { 'rogue-expertise-1': ['stealth', 'sleightOfHand'] },
      }),
      inventory: [
        gear('lyanea', 'studded-leather-armor', 'Armadura de Couro Batido', { equipped: true }),
        gear('lyanea', 'rapier', 'Rapieira', { equipped: true }),
        gear('lyanea', 'dagger', 'Adaga', { equipped: true, qty: 2 }),
        gear('lyanea', 'thieves-tools', 'Ferramentas de Ladrão'),
        gear('lyanea', 'backpack', 'Mochila'),
      ],
      coins: coinsOf(143, 6, 4),
      attacks: [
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
      build: buildFrom({
        classId: 'bard', raceId: 'human',
        baseAbilities: { str: 7, dex: 13, con: 12, int: 11, wis: 9, cha: 14 },
        asi: { '4': { kind: 'asi', bonuses: { cha: 2 } } },
        classSkills: ['persuasion', 'deception', 'performance'],
        featureChoices: { 'bard-expertise-1': ['persuasion', 'deception'] },
      }),
      inventory: [
        gear('doran', 'studded-leather-armor', 'Armadura de Couro Batido', { equipped: true }),
        gear('doran', 'rapier', 'Rapieira', { equipped: true }),
        gear('doran', 'lute', 'Alaúde'),
        gear('doran', 'backpack', 'Mochila'),
        gear('doran', 'rations-1-day', 'Rações (1 dia)', { qty: 3 }),
      ],
      coins: coinsOf(210, 8),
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
      abilities: { str: 16, dex: 10, con: 14, int: 9, wis: 12, cha: 16 },
      savingThrows: savesFrom(['wis', 'cha']),
      skills: skillsFrom([['athletics'], ['persuasion'], ['intimidation'], ['insight'], ['religion']]),
      background: 'Acólito',
      build: buildFrom({
        classId: 'paladin', raceId: 'human', backgroundId: 'acolyte',
        baseAbilities: { str: 15, dex: 9, con: 13, int: 8, wis: 11, cha: 13 },
        asi: { '4': { kind: 'asi', bonuses: { cha: 2 } } },
        classSkills: ['athletics', 'persuasion'],
        featureChoices: { 'paladin-fighting-style': ['fighting-style-protection'] },
      }),
      inventory: [
        gear('brenna', 'chain-mail', 'Cota de Malha', { equipped: true }),
        gear('brenna', 'shield', 'Escudo', { equipped: true }),
        gear('brenna', 'longsword', 'Espada Longa', { equipped: true }),
        gear('brenna', 'holy-water-flask', 'Água benta (frasco)', { qty: 2 }),
        gear('brenna', 'backpack', 'Mochila'),
      ],
      coins: coinsOf(64, 9),
      attacks: [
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
      race: 'Humana', class: 'Feiticeira', subclass: 'Origem: Sopro Gélido', level: 5, alignment: 'Neutra e Boa',
      hpMax: 32, hpCurrent: 32, armorClass: 12, initiative: 2,
      abilities: { str: 8, dex: 14, con: 14, int: 12, wis: 11, cha: 17 },
      savingThrows: savesFrom(['con', 'cha']),
      skills: skillsFrom([['arcana'], ['deception'], ['persuasion'], ['insight']]),
      build: buildFrom({
        classId: 'sorcerer', raceId: 'human',
        baseAbilities: { str: 7, dex: 13, con: 13, int: 11, wis: 10, cha: 14 },
        asi: { '4': { kind: 'asi', bonuses: { cha: 2 } } },
        classSkills: ['arcana', 'persuasion'],
        featureChoices: { 'metamagic-1': ['metamagic-distant-spell', 'metamagic-subtle-spell'] },
      }),
      inventory: [
        gear('kaelith', 'dagger', 'Adaga', { equipped: true }),
        gear('kaelith', 'component-pouch', 'Bolsa de componentes'),
        gear('kaelith', 'backpack', 'Mochila'),
      ],
      coins: coinsOf(52, 3),
      attacks: [
        atk('Raio de Gelo', '+6', '1d8', 'frio', '18m'),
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
      backstory: 'Humana de sangue Torvic, de uma casa exilada.',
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
  const withSpells = chars.map(c => ({ ...c, spells: applySrd(c.spells, srd) }));
  return content ? withSpells.map(c => computeDemoSheet(c, content)) : withSpells;
}

// Os números escritos na ficha são o alvo. Onde a calculadora chega ao mesmo valor, nada de ✎;
// onde não chega (a Trapaceira Arcana conjura pela subclasse, que não é do SRD), vira ajuste explícito.
function computeDemoSheet(char: Character, content: Content): Character {
  if (!char.build) return char;
  const derived = computeDerived(char, content);
  const overrides: Record<OverrideKey, Override> = { ...char.overrides };
  for (const [key, auto] of Object.entries(derived.values)) {
    const current = readOverrideField(char, key);
    if (current !== undefined && current !== auto) overrides[key] = { autoAck: auto };
  }
  return applyBuild({ ...char, overrides }, content);
}
