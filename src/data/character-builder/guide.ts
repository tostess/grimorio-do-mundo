// Textos do guia para quem nunca jogou: escritos para o app (não são texto do livro).
// Só explicam e sugerem; as regras vêm do catálogo SRD e da calculadora da ficha.
import type { Ability5e, CharacterAbilities } from '../../types/character.ts';
import type { Goal } from '../../domain/character-builder/contract.ts';

export interface GoalDef { id: Goal; label: string; hint: string }

export const GOALS: GoalDef[] = [
  { id: 'protect', label: 'Proteger o grupo e lutar na linha de frente', hint: 'Você fica perto dos inimigos e aguenta pancada.' },
  { id: 'magic', label: 'Usar magia', hint: 'Você resolve problemas com feitiços, de longe ou de perto.' },
  { id: 'investigate', label: 'Investigar, explorar e agir nas sombras', hint: 'Você encontra pistas, armadilhas e caminhos escondidos.' },
  { id: 'social', label: 'Conversar, convencer e liderar', hint: 'Você negocia, engana ou inspira as pessoas.' },
  { id: 'unsure', label: 'Ainda não sei', hint: 'Mostramos opções simples para começar.' },
];

export interface ClassGuide {
  goals: Partial<Record<Goal, number>>;
  complexity: 'simples' | 'média' | 'alta';
  summary: string;
  strengths: string[];
  management: string[];
  typicalTurn: string[];
  whenOther: string;
  keyAbilities: Ability5e[];
  // Distribuição sugerida antes dos bônus raciais (vale para conjunto padrão e compra de pontos)
  suggested: CharacterAbilities;
  keywords: string[];
}

const arr = (str: number, dex: number, con: number, int: number, wis: number, cha: number): CharacterAbilities =>
  ({ str, dex, con, int, wis, cha });

export const CLASS_GUIDE: Record<string, ClassGuide> = {
  fighter: {
    goals: { protect: 10, unsure: 10, investigate: 2, social: 2 },
    complexity: 'simples',
    summary: 'Especialista em armas e armaduras. Fácil de jogar e muito resistente.',
    strengths: ['Muitos pontos de vida e a melhor armadura', 'Recupera fôlego sozinho no meio da luta', 'Usa qualquer arma'],
    management: ['Quase nada: sem magias para escolher', 'Um uso de Retomar o Fôlego por descanso curto'],
    typicalTurn: ['Anda até o inimigo', 'Ataca com a arma', 'Se estiver ferido, usa Retomar o Fôlego (ação bônus)'],
    whenOther: 'Se você quer magia, o Paladino protege igual e conjura a partir do 2º nível.',
    keyAbilities: ['str', 'con'],
    suggested: arr(15, 12, 14, 8, 13, 10),
    keywords: ['espada', 'guerreiro', 'soldado', 'escudo', 'armadura', 'lutar', 'cavaleiro', 'mercenário', 'gladiador'],
  },
  paladin: {
    goals: { protect: 9, social: 6, magic: 3 },
    complexity: 'média',
    summary: 'Guerreiro sagrado que protege, cura com as mãos e, mais tarde, conjura.',
    strengths: ['Armadura pesada e escudo desde o início', 'Cura aliados com Impor as Mãos', 'Bom em conversas (Carisma)'],
    management: ['Uma reserva de pontos de cura', 'Magias só a partir do 2º nível'],
    typicalTurn: ['Ataca com a arma', 'Ou toca um aliado caído e cura com Impor as Mãos'],
    whenOther: 'Se você não quer se preocupar com cura nem com Carisma, o Guerreiro é mais direto.',
    keyAbilities: ['str', 'cha'],
    suggested: arr(15, 10, 13, 8, 12, 14),
    keywords: ['paladino', 'sagrado', 'juramento', 'templo', 'justiça', 'honra', 'cavaleiro', 'fé'],
  },
  barbarian: {
    goals: { protect: 8, unsure: 4 },
    complexity: 'simples',
    summary: 'Guerreiro selvagem que entra em fúria e aguenta golpes como ninguém.',
    strengths: ['Mais pontos de vida do jogo', 'Fúria: mais dano e metade do dano físico', 'Boa CA sem armadura'],
    management: ['Poucos usos de Fúria por dia', 'Não conjura nem se concentra em magias durante a Fúria'],
    typicalTurn: ['Entra em Fúria (ação bônus)', 'Corre até o inimigo e ataca'],
    whenOther: 'Se você prefere armadura pesada e escudo, o Guerreiro protege melhor os outros.',
    keyAbilities: ['str', 'con'],
    suggested: arr(15, 13, 14, 8, 12, 10),
    keywords: ['fúria', 'bárbaro', 'tribo', 'selvagem', 'machado', 'raiva'],
  },
  wizard: {
    goals: { magic: 10, investigate: 4 },
    complexity: 'alta',
    summary: 'Estudioso da magia arcana com a maior lista de feitiços, preparados de um grimório.',
    strengths: ['Mais variedade de magias que qualquer um', 'Troca as magias preparadas todo dia', 'Recupera espaços com Recuperação Arcana'],
    management: ['Truques, grimório e magias preparadas são listas diferentes', 'Poucos pontos de vida: fique longe da linha de frente'],
    typicalTurn: ['Usa um truque de ataque, como Raio de Fogo, sem gastar nada', 'Guarda os espaços de magia para os momentos difíceis'],
    whenOther: 'Se quer menos listas para gerenciar, o Feiticeiro conhece poucas magias fixas e é mais direto.',
    keyAbilities: ['int', 'dex', 'con'],
    suggested: arr(8, 14, 13, 15, 12, 10),
    keywords: ['mago', 'feitiço', 'magia', 'livro', 'grimório', 'estudioso', 'arcano', 'biblioteca', 'sábio'],
  },
  sorcerer: {
    goals: { magic: 9, social: 4 },
    complexity: 'média',
    summary: 'Magia de nascença: poucas magias, sempre prontas, com poder bruto.',
    strengths: ['Mais truques que o Mago', 'Magias conhecidas não precisam ser preparadas', 'Bom em conversas (Carisma)'],
    management: ['Poucas magias conhecidas: escolha com cuidado', 'Poucos pontos de vida'],
    typicalTurn: ['Usa um truque de ataque a distância', 'Gasta um espaço quando precisa de algo forte'],
    whenOther: 'Se você gosta de ter muitas opções e estudar, o Mago tem uma lista maior.',
    keyAbilities: ['cha', 'con', 'dex'],
    suggested: arr(8, 13, 14, 10, 12, 15),
    keywords: ['feiticeiro', 'dragão', 'sangue', 'herança', 'poder', 'nascença'],
  },
  warlock: {
    goals: { magic: 8, social: 6 },
    complexity: 'média',
    summary: 'Fez um pacto com um ser poderoso. Poucos espaços de magia que voltam a cada descanso curto.',
    strengths: ['Rajada Mística é um dos melhores truques de ataque', 'Espaços voltam no descanso curto', 'Bom em conversas (Carisma)'],
    management: ['Só 1 espaço de magia no 1º nível', 'Poucas magias conhecidas'],
    typicalTurn: ['Ataca com um truque a distância', 'Usa o espaço em uma magia importante'],
    whenOther: 'Se você quer muitos espaços de magia, Mago ou Feiticeiro têm mais.',
    keyAbilities: ['cha', 'con', 'dex'],
    suggested: arr(8, 13, 14, 10, 12, 15),
    keywords: ['pacto', 'demônio', 'bruxo', 'patrono', 'proibido', 'sombrio', 'infernal'],
  },
  cleric: {
    goals: { magic: 7, protect: 6, unsure: 8, social: 3 },
    complexity: 'média',
    summary: 'Servo de uma divindade: cura, protege e luta de armadura.',
    strengths: ['O melhor em cura', 'Armadura e escudo', 'Prepara qualquer magia de clérigo a cada dia'],
    management: ['Escolhe as magias preparadas a cada descanso longo', 'Precisa de Sabedoria alta'],
    typicalTurn: ['Ataca com Chama Sagrada ou a arma', 'Cura um aliado com uma magia'],
    whenOther: 'Se você não quer escolher magias, o Paladino também cura e luta.',
    keyAbilities: ['wis', 'con', 'str'],
    suggested: arr(13, 12, 14, 8, 15, 10),
    keywords: ['clérigo', 'cura', 'curar', 'deus', 'deusa', 'sacerdote', 'templo', 'fé', 'religião'],
  },
  druid: {
    goals: { magic: 7, investigate: 4 },
    complexity: 'alta',
    summary: 'Guardião da natureza que conjura com Sabedoria e, mais tarde, vira animal.',
    strengths: ['Magias de cura e de controle do terreno', 'Prepara magias a cada dia', 'Forma Selvagem a partir do 2º nível'],
    management: ['Escolhe magias preparadas todo dia', 'Muitas regras próprias mais tarde'],
    typicalTurn: ['Usa um truque como Criar Chamas', 'Controla o campo com uma magia'],
    whenOther: 'Se quer só curar e proteger, o Clérigo é mais direto.',
    keyAbilities: ['wis', 'con', 'dex'],
    suggested: arr(8, 13, 14, 12, 15, 10),
    keywords: ['natureza', 'druida', 'floresta', 'animal', 'planta', 'terra', 'lua'],
  },
  bard: {
    goals: { social: 10, magic: 6, investigate: 4 },
    complexity: 'média',
    summary: 'Artista mágico: inspira aliados, conversa bem e sabe um pouco de tudo.',
    strengths: ['Inspira aliados com um dado extra', 'Três perícias à escolha (o máximo)', 'Magias de cura e de controle'],
    management: ['Poucos usos de Inspiração', 'Magias conhecidas fixas'],
    typicalTurn: ['Dá Inspiração a um aliado (ação bônus)', 'Usa Zombaria Viciosa ou ataca'],
    whenOther: 'Se você quer só conversar e agir nas sombras, o Ladino tem mais perícias especializadas.',
    keyAbilities: ['cha', 'dex', 'con'],
    suggested: arr(8, 14, 13, 10, 12, 15),
    keywords: ['música', 'bardo', 'canção', 'artista', 'poeta', 'histórias', 'charme', 'diplomata'],
  },
  rogue: {
    goals: { investigate: 10, social: 5, unsure: 7 },
    complexity: 'simples',
    summary: 'Ágil e furtivo: acerta pontos fracos e é o melhor em perícias.',
    strengths: ['Ataque Furtivo: muito dano em um golpe', 'Quatro perícias e Especialização', 'Abre fechaduras e desarma armadilhas'],
    management: ['Precisa de um aliado perto do alvo ou de vantagem para o Ataque Furtivo'],
    typicalTurn: ['Fica escondido ou ao lado de um aliado', 'Ataca para usar o Ataque Furtivo'],
    whenOther: 'Se você quer mais resistência na linha de frente, o Guerreiro aguenta mais.',
    keyAbilities: ['dex', 'con'],
    suggested: arr(8, 15, 14, 12, 13, 10),
    keywords: ['ladino', 'ladrão', 'furtivo', 'sombra', 'espião', 'assassino', 'trapaça', 'fechadura'],
  },
  ranger: {
    goals: { investigate: 8, protect: 4 },
    complexity: 'média',
    summary: 'Caçador e explorador, ótimo com arco e em terrenos selvagens.',
    strengths: ['Ótimo com arco', 'Rastreia e sobrevive na natureza', 'Magias a partir do 2º nível'],
    management: ['Escolhe inimigo e terreno favoritos'],
    typicalTurn: ['Fica a distância e atira com o arco longo'],
    whenOther: 'Se você quer atirar sem cuidar de terreno e inimigo favorito, o Guerreiro com Arquearia faz isso.',
    keyAbilities: ['dex', 'wis'],
    suggested: arr(12, 15, 13, 10, 14, 8),
    keywords: ['arco', 'caçador', 'patrulheiro', 'rastrear', 'floresta', 'flecha', 'explorador'],
  },
  monk: {
    goals: { protect: 5, investigate: 5 },
    complexity: 'média',
    summary: 'Lutador ágil que usa as mãos e o corpo, sem armadura.',
    strengths: ['Ataque extra desarmado como ação bônus', 'Boa CA sem armadura', 'Rápido'],
    management: ['Precisa de Destreza e Sabedoria altas', 'Pontos de ki a partir do 2º nível'],
    typicalTurn: ['Ataca com a arma ou desarmado', 'Dá um soco extra (ação bônus)'],
    whenOther: 'Se você quer armadura e menos atributos importantes, o Guerreiro é mais simples.',
    keyAbilities: ['dex', 'wis'],
    suggested: arr(12, 15, 13, 10, 14, 8),
    keywords: ['monge', 'punho', 'artes marciais', 'mosteiro', 'disciplina', 'meditação'],
  },
};

// Explicações das raças e antecedentes (curtas, próprias do app)
export const RACE_GUIDE: Record<string, { short: string; good: string; watch: string }> = {
  human: { short: 'Versátil: +1 em todos os atributos e um idioma extra.', good: 'Bom com qualquer classe.', watch: 'Sem visão no escuro.' },
  dwarf: { short: 'Resistente: +2 Constituição, resiste a veneno e enxerga no escuro.', good: 'Ótimo para quem luta na frente ou é clérigo.', watch: 'Deslocamento menor (7,5 m).' },
  elf: { short: 'Ágil e atento: +2 Destreza, Percepção e visão no escuro.', good: 'Ótimo para ladino, patrulheiro e conjuradores.', watch: 'Menos resistente que um anão.' },
  halfling: { short: 'Pequeno e sortudo: +2 Destreza e rola de novo o 1 natural.', good: 'Ótimo para ladino.', watch: 'Deslocamento menor (7,5 m); armas pesadas são difíceis.' },
  dragonborn: { short: 'Descendente de dragões: +2 Força, +1 Carisma e sopro elemental.', good: 'Bom para paladino e guerreiro.', watch: 'Sem visão no escuro.' },
  gnome: { short: 'Inventivo: +2 Inteligência e vantagem contra magia mental.', good: 'Ótimo para mago.', watch: 'Deslocamento menor (7,5 m).' },
  'half-elf': { short: 'Carismático: +2 Carisma, +1 em dois atributos e duas perícias à escolha.', good: 'Ótimo para bardo, bruxo, feiticeiro e paladino.', watch: 'Escolhas extras para fazer.' },
  'half-orc': { short: 'Forte e implacável: +2 Força, +1 Constituição e fica de pé com 1 PV uma vez por dia.', good: 'Ótimo para bárbaro e guerreiro.', watch: 'Menos bônus para conjuradores.' },
  tiefling: { short: 'Herança infernal: +2 Carisma, +1 Inteligência e resistência a fogo.', good: 'Ótimo para bruxo e feiticeiro.', watch: 'Sem bônus físico.' },
};

export const BACKGROUND_GUIDE: Record<string, string> = {
  acolyte: 'Cresceu servindo num templo: ganha Intuição e Religião, dois idiomas e abrigo entre os fiéis.',
};

// Glossário contextual (aparece em "Explica melhor")
export const GLOSSARY: Record<string, { term: string; text: string }> = {
  pv: { term: 'Pontos de vida (PV)', text: 'Quanto dano você aguenta. Com 0, você cai inconsciente.' },
  ca: { term: 'Classe de Armadura (CA)', text: 'O número que o inimigo precisa tirar no d20 (somado aos bônus) para te acertar.' },
  proficiencia: { term: 'Bônus de proficiência', text: 'Bônus somado ao que você treinou (armas, perícias, salvaguardas). No 1º nível é +2.' },
  modificador: { term: 'Modificador', text: 'O valor que você soma nas rolagens: atributo 10–11 dá +0, 12–13 dá +1, 14–15 dá +2, 16–17 dá +3.' },
  pericia: { term: 'Perícia', text: 'Algo em que você é bom fora do combate, como Furtividade ou Persuasão. Treinada, soma a proficiência.' },
  truque: { term: 'Truque', text: 'Magia que você usa à vontade, sem gastar espaço de magia.' },
  espaco: { term: 'Espaço de magia', text: 'Energia para conjurar magias de 1º círculo ou mais. Volta com descanso longo (Bruxo: curto).' },
  preparada: { term: 'Magia preparada', text: 'Das magias que você conhece, as que estão prontas hoje. Muda depois de um descanso longo.' },
  acao: { term: 'Ação', text: 'No seu turno você tem uma ação (atacar, conjurar, ajudar…), movimento e às vezes uma ação bônus.' },
  vantagem: { term: 'Vantagem', text: 'Rola dois d20 e fica com o maior.' },
};

export const ABILITY_EXPLAIN: Record<Ability5e, string> = {
  str: 'Força: golpes com armas pesadas, empurrar, escalar.',
  dex: 'Destreza: CA, iniciativa, arcos e armas leves, furtividade.',
  con: 'Constituição: pontos de vida e concentração em magias.',
  int: 'Inteligência: magia do mago, conhecimento e investigação.',
  wis: 'Sabedoria: magia do clérigo e do druida, percepção e intuição.',
  cha: 'Carisma: magia de bardo, bruxo, feiticeiro e paladino; conversas.',
};

// Alinhamento: bússola moral do personagem (texto do app). O nome fica igual ao da ficha.
export interface AlignmentDef { id: string; name: string; short: string }
export const ALIGNMENTS: AlignmentDef[] = [
  { id: 'lawful-good', name: 'Leal e Bom', short: 'Faz o certo seguindo regras, promessas e códigos de honra.' },
  { id: 'neutral-good', name: 'Neutro e Bom', short: 'Ajuda os outros do jeito que der, sem se prender a leis.' },
  { id: 'chaotic-good', name: 'Caótico e Bom', short: 'Tem bom coração e segue a própria consciência, mesmo contra as regras.' },
  { id: 'lawful-neutral', name: 'Leal e Neutro', short: 'Valoriza ordem, tradição e palavra dada acima de bem ou mal.' },
  { id: 'neutral', name: 'Neutro', short: 'Equilibrado ou prático: evita extremos. Boa escolha se estiver em dúvida.' },
  { id: 'chaotic-neutral', name: 'Caótico e Neutro', short: 'Valoriza a própria liberdade acima de tudo; imprevisível.' },
  { id: 'lawful-evil', name: 'Leal e Mau', short: 'Usa regras e hierarquia para conseguir o que quer. Combine com o mestre.' },
  { id: 'neutral-evil', name: 'Neutro e Mau', short: 'Egoísta: faz o que for preciso em benefício próprio. Combine com o mestre.' },
  { id: 'chaotic-evil', name: 'Caótico e Mau', short: 'Violento e sem freios. Muitas mesas não permitem. Combine com o mestre.' },
];

// Exemplos curtos (escritos para o app) que aparecem como placeholder na tela de Detalhes
export const STORY_PROMPTS = {
  personality: 'Ex.: falo pouco, mas nunca deixo um amigo para trás',
  ideals: 'Ex.: todo mundo merece uma segunda chance',
  bonds: 'Ex.: devo minha vida à velha que me criou no templo',
  flaws: 'Ex.: não resisto a uma aposta',
  appearance: 'Ex.: alta, cabelo raspado, cicatriz no queixo, capa remendada',
} as const;
