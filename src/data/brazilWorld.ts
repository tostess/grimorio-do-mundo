import type { AppState, GrimoireEvent } from '../types';
import { DEFAULT_SIGNIFICANCE } from '../types';
import { createDefaultState } from './defaultState';
import { migrateState } from '../utils/storage';

export const BRAZIL_WORLD_ID = 'world_demo_brasil';
export const BRAZIL_WORLD_NAME = 'História do Brasil';

const PRE = 'Período Pré-Colonial';
const COL = 'Brasil Colônia';
const JOA = 'Período Joanino';
const IMP = 'Brasil Império';
const REP = 'República Velha';
const VAR = 'Era Vargas';
const POP = 'República Populista';
const DIT = 'Ditadura Militar';
const NOV = 'Nova República';

const BRAZIL_ERAS = [PRE, COL, JOA, IMP, REP, VAR, POP, DIT, NOV];

const POL = '🏛️ Político';
const MIL = '⚔️ Conflito';
const REV = '✊ Revolta';
const ECO = '💰 Econômico';
const SOC = '👥 Social';
const CUL = '🎭 Cultural';
const ESP = '⚽ Esporte';
const DES = '🌊 Desastre';
const FUN = '🏙️ Fundação';

const BRAZIL_TYPES = [POL, MIL, REV, ECO, SOC, CUL, ESP, DES, FUN];

const MG = 'Major / Global';
const MR = 'Major / Regional';
const ML = 'Minor / Local';

type Base = Pick<GrimoireEvent, 'name' | 'summary' | 'era' | 'startYear' | 'type' | 'significance'> & Partial<GrimoireEvent>;

function ev(partial: Base): Omit<GrimoireEvent, 'id'> {
  return {
    startMonth: null,
    startDay: null,
    endYear: null,
    endMonth: null,
    endDay: null,
    timeline: '',
    trigger: '',
    result: '',
    location: '',
    chars: '',
    orgs: '',
    article: '',
    other: '',
    spoiler: 'not',
    personal: 'not',
    tags: [],
    masterNotes: '',
    ...partial,
  };
}

const EVENTS: Array<Omit<GrimoireEvent, 'id'>> = [
  // ── Período Pré-Colonial ──
  ev({ name: 'Tratado de Tordesilhas', summary: 'Portugal e Espanha dividem as terras a descobrir por uma linha a 370 léguas de Cabo Verde; o leste fica com Portugal.', era: PRE, startYear: 1494, startMonth: 6, startDay: 7, type: POL, significance: MG, location: 'Tordesilhas (Castela)', tags: ['portugal', 'espanha'] }),
  ev({ name: 'Chegada da esquadra de Cabral', summary: 'A frota de Pedro Álvares Cabral avista o Monte Pascoal e desembarca no litoral da atual Bahia.', era: PRE, startYear: 1500, startMonth: 4, startDay: 22, type: POL, significance: MG, location: 'Porto Seguro (BA)', chars: 'Pedro Álvares Cabral', tags: ['@Cabral', 'descobrimento'] }),
  ev({ name: 'Carta de Pero Vaz de Caminha', summary: 'O escrivão da frota descreve a terra e os povos indígenas ao rei D. Manuel — a "certidão de nascimento" do Brasil.', era: PRE, startYear: 1500, startMonth: 5, startDay: 1, type: CUL, significance: MR, chars: 'Pero Vaz de Caminha', tags: ['documento'] }),
  ev({ name: 'Ciclo do pau-brasil', summary: 'Extração da madeira de tinta pelo escambo com indígenas; dá nome à colônia.', era: PRE, startYear: 1501, endYear: 1530, type: ECO, significance: MR, tags: ['ciclo-econômico'] }),

  // ── Brasil Colônia ──
  ev({ name: 'Expedição de Martim Afonso de Sousa', summary: 'Primeira expedição colonizadora: combate corsários, explora o litoral e inicia o povoamento.', era: COL, startYear: 1530, endYear: 1533, type: POL, significance: MR, chars: 'Martim Afonso de Sousa' }),
  ev({ name: 'Fundação de São Vicente', summary: 'Primeira vila oficial da colônia, com os primeiros engenhos de açúcar.', era: COL, startYear: 1532, startMonth: 1, startDay: 22, type: FUN, significance: ML, location: 'São Vicente (SP)' }),
  ev({ name: 'Capitanias Hereditárias', summary: 'A colônia é dividida em faixas entregues a donatários; a maioria fracassa, Pernambuco e São Vicente prosperam.', era: COL, startYear: 1534, type: POL, significance: MR, tags: ['administração'] }),
  ev({ name: 'Governo-Geral e fundação de Salvador', summary: 'Tomé de Sousa chega como primeiro governador-geral e funda Salvador, primeira capital; com ele vêm os jesuítas.', era: COL, startYear: 1549, startMonth: 3, startDay: 29, type: FUN, significance: MG, location: 'Salvador (BA)', chars: 'Tomé de Sousa, Manuel da Nóbrega', tags: ['capital', 'jesuítas'] }),
  ev({ name: 'Tráfico de africanos escravizados', summary: 'Começa o fluxo regular de africanos escravizados para os engenhos; cerca de 4,8 milhões chegariam até 1850.', era: COL, startYear: 1550, endYear: 1850, type: SOC, significance: MG, tags: ['escravidão'] }),
  ev({ name: 'Ciclo do açúcar', summary: 'Os engenhos do Nordeste fazem do Brasil o maior produtor de açúcar do mundo.', era: COL, startYear: 1550, endYear: 1700, type: ECO, significance: MR, location: 'Pernambuco e Bahia', tags: ['ciclo-econômico'] }),
  ev({ name: 'Fundação de São Paulo', summary: 'Jesuítas fundam o colégio de São Paulo de Piratininga.', era: COL, startYear: 1554, startMonth: 1, startDay: 25, type: FUN, significance: ML, location: 'São Paulo (SP)', chars: 'Manuel da Nóbrega, José de Anchieta' }),
  ev({ name: 'França Antártica', summary: 'Franceses ocupam a baía de Guanabara até serem expulsos pelos portugueses.', era: COL, startYear: 1555, endYear: 1567, type: MIL, significance: ML, location: 'Baía de Guanabara (RJ)', tags: ['invasão'] }),
  ev({ name: 'Fundação do Rio de Janeiro', summary: 'Estácio de Sá funda a cidade de São Sebastião do Rio de Janeiro durante a luta contra os franceses.', era: COL, startYear: 1565, startMonth: 3, startDay: 1, type: FUN, significance: MR, location: 'Rio de Janeiro (RJ)', chars: 'Estácio de Sá' }),
  ev({ name: 'União Ibérica', summary: 'Portugal fica sob a coroa espanhola; a linha de Tordesilhas perde força e os bandeirantes avançam para o interior.', era: COL, startYear: 1580, endYear: 1640, type: POL, significance: MR, tags: ['espanha', 'bandeirantes'] }),
  ev({ name: 'Quilombo dos Palmares', summary: 'Maior quilombo das Américas resiste por quase um século na Serra da Barriga.', era: COL, startYear: 1597, endYear: 1695, type: REV, significance: MR, location: 'Serra da Barriga (AL)', chars: 'Ganga Zumba, Zumbi', tags: ['resistência', 'escravidão'] }),
  ev({ name: 'Invasões holandesas', summary: 'A Companhia das Índias Ocidentais ocupa o Nordeste açucareiro; governo de Maurício de Nassau no Recife; expulsão após as Batalhas dos Guararapes.', era: COL, startYear: 1630, endYear: 1654, type: MIL, significance: MR, location: 'Pernambuco', chars: 'Maurício de Nassau', tags: ['invasão'] }),
  ev({ name: 'Morte de Zumbi dos Palmares', summary: 'Zumbi é morto em emboscada; a data é hoje o Dia da Consciência Negra.', era: COL, startYear: 1695, startMonth: 11, startDay: 20, type: REV, significance: MR, chars: 'Zumbi', tags: ['resistência', 'escravidão'] }),
  ev({ name: 'Ciclo do ouro', summary: 'Bandeirantes encontram ouro em Minas Gerais; corrida do ouro desloca o eixo econômico para o Sudeste.', era: COL, startYear: 1693, endYear: 1785, type: ECO, significance: MG, location: 'Minas Gerais', tags: ['ciclo-econômico', 'bandeirantes'] }),
  ev({ name: 'Guerra dos Emboabas', summary: 'Paulistas e forasteiros ("emboabas") disputam o controle das minas.', era: COL, startYear: 1707, endYear: 1709, type: MIL, significance: ML, location: 'Minas Gerais' }),
  ev({ name: 'Capital transferida para o Rio de Janeiro', summary: 'O centro administrativo sai de Salvador para ficar perto do porto do ouro.', era: COL, startYear: 1763, type: POL, significance: MR, location: 'Rio de Janeiro', tags: ['capital'] }),
  ev({ name: 'Inconfidência Mineira', summary: 'Conspiração da elite mineira contra a derrama e o domínio português, denunciada antes de eclodir.', era: COL, startYear: 1789, type: REV, significance: MR, location: 'Vila Rica (MG)', chars: 'Tiradentes, Tomás Antônio Gonzaga', tags: ['independência'] }),
  ev({ name: 'Execução de Tiradentes', summary: 'Único inconfidente condenado à morte, enforcado e esquartejado no Rio.', era: COL, startYear: 1792, startMonth: 4, startDay: 21, type: REV, significance: MR, location: 'Rio de Janeiro', chars: 'Tiradentes', tags: ['@Tiradentes'] }),
  ev({ name: 'Conjuração Baiana', summary: 'Revolta dos Alfaiates: soldados, artesãos e escravizados pedem república e fim da escravidão.', era: COL, startYear: 1798, type: REV, significance: ML, location: 'Salvador (BA)', tags: ['escravidão'] }),

  // ── Período Joanino ──
  ev({ name: 'Chegada da Família Real', summary: 'Fugindo de Napoleão, a corte portuguesa desembarca em Salvador e segue para o Rio, que vira sede do império.', era: JOA, startYear: 1808, startMonth: 1, startDay: 22, type: POL, significance: MG, location: 'Salvador / Rio de Janeiro', chars: 'D. João VI', tags: ['@DomJoão'] }),
  ev({ name: 'Abertura dos Portos', summary: 'Fim do monopólio comercial português: os portos se abrem às nações amigas.', era: JOA, startYear: 1808, startMonth: 1, startDay: 28, type: ECO, significance: MR, chars: 'D. João VI' }),
  ev({ name: 'Reino Unido de Portugal, Brasil e Algarves', summary: 'O Brasil deixa de ser colônia e é elevado a reino.', era: JOA, startYear: 1815, startMonth: 12, startDay: 16, type: POL, significance: MR }),
  ev({ name: 'Revolução Pernambucana', summary: 'Revolta republicana em Recife, reprimida após cerca de dois meses.', era: JOA, startYear: 1817, startMonth: 3, startDay: 6, type: REV, significance: ML, location: 'Recife (PE)' }),
  ev({ name: 'Dia do Fico', summary: 'D. Pedro desobedece às Cortes de Lisboa e decide permanecer no Brasil.', era: JOA, startYear: 1822, startMonth: 1, startDay: 9, type: POL, significance: MR, chars: 'D. Pedro I', tags: ['independência'] }),

  // ── Brasil Império ──
  ev({ name: 'Independência do Brasil', summary: 'Às margens do Ipiranga, D. Pedro proclama a independência.', era: IMP, startYear: 1822, startMonth: 9, startDay: 7, type: POL, significance: MG, location: 'São Paulo (SP)', chars: 'D. Pedro I, José Bonifácio, Maria Leopoldina', tags: ['independência', '@DomPedroI'] }),
  ev({ name: 'Coroação de D. Pedro I', summary: 'O príncipe é coroado imperador do Brasil.', era: IMP, startYear: 1822, startMonth: 12, startDay: 1, type: POL, significance: ML, chars: 'D. Pedro I' }),
  ev({ name: 'Constituição de 1824', summary: 'Primeira constituição, outorgada, com o Poder Moderador do imperador.', era: IMP, startYear: 1824, startMonth: 3, startDay: 25, type: POL, significance: MR, tags: ['constituição'] }),
  ev({ name: 'Confederação do Equador', summary: 'Províncias do Nordeste se rebelam contra o centralismo imperial; Frei Caneca é executado.', era: IMP, startYear: 1824, startMonth: 7, startDay: 2, type: REV, significance: ML, location: 'Pernambuco', chars: 'Frei Caneca' }),
  ev({ name: 'Abdicação de D. Pedro I', summary: 'O imperador abdica em favor do filho de cinco anos e volta a Portugal.', era: IMP, startYear: 1831, startMonth: 4, startDay: 7, type: POL, significance: MR, chars: 'D. Pedro I, D. Pedro II' }),
  ev({ name: 'Período Regencial', summary: 'Regentes governam em nome de D. Pedro II; década de revoltas provinciais.', era: IMP, startYear: 1831, endYear: 1840, type: POL, significance: MR }),
  ev({ name: 'Revolta dos Malês', summary: 'Levante de africanos muçulmanos escravizados em Salvador.', era: IMP, startYear: 1835, startMonth: 1, startDay: 25, type: REV, significance: ML, location: 'Salvador (BA)', tags: ['escravidão'] }),
  ev({ name: 'Cabanagem', summary: 'Revolta popular no Grão-Pará; uma das mais sangrentas do império.', era: IMP, startYear: 1835, endYear: 1840, type: REV, significance: ML, location: 'Grão-Pará' }),
  ev({ name: 'Revolução Farroupilha', summary: 'Estancieiros gaúchos proclamam a República Rio-Grandense; acordo de paz em Ponche Verde.', era: IMP, startYear: 1835, startMonth: 9, startDay: 20, endYear: 1845, endMonth: 3, endDay: 1, type: MIL, significance: MR, location: 'Rio Grande do Sul', chars: 'Bento Gonçalves, Giuseppe Garibaldi, Anita Garibaldi' }),
  ev({ name: 'Golpe da Maioridade', summary: 'D. Pedro II é declarado maior aos 14 anos e assume o trono.', era: IMP, startYear: 1840, startMonth: 7, startDay: 23, type: POL, significance: MR, chars: 'D. Pedro II', tags: ['@DomPedroII'] }),
  ev({ name: 'Ciclo do café', summary: 'O café vira o principal produto do país, primeiro no Vale do Paraíba e depois no oeste paulista.', era: IMP, startYear: 1830, endYear: 1930, type: ECO, significance: MG, location: 'Vale do Paraíba e São Paulo', tags: ['ciclo-econômico'] }),
  ev({ name: 'Lei Eusébio de Queirós', summary: 'Proíbe o tráfico de africanos escravizados para o Brasil.', era: IMP, startYear: 1850, startMonth: 9, startDay: 4, type: SOC, significance: MR, tags: ['escravidão', 'abolição'] }),
  ev({ name: 'Guerra do Paraguai', summary: 'Tríplice Aliança (Brasil, Argentina, Uruguai) contra o Paraguai de Solano López; maior conflito armado da América do Sul.', era: IMP, startYear: 1864, startMonth: 12, endYear: 1870, endMonth: 3, endDay: 1, type: MIL, significance: MG, chars: 'Duque de Caxias, Solano López', tags: ['guerra'] }),
  ev({ name: 'Lei do Ventre Livre', summary: 'Filhos de mulheres escravizadas nascidos a partir da lei são considerados livres.', era: IMP, startYear: 1871, startMonth: 9, startDay: 28, type: SOC, significance: ML, tags: ['escravidão', 'abolição'] }),
  ev({ name: 'Ciclo da borracha', summary: 'A extração do látex enriquece Manaus e Belém até a concorrência asiática.', era: IMP, startYear: 1879, endYear: 1912, type: ECO, significance: MR, location: 'Amazônia', tags: ['ciclo-econômico'] }),
  ev({ name: 'Lei dos Sexagenários', summary: 'Liberta escravizados com mais de 60 anos.', era: IMP, startYear: 1885, startMonth: 9, startDay: 28, type: SOC, significance: ML, tags: ['escravidão', 'abolição'] }),
  ev({ name: 'Lei Áurea', summary: 'A princesa Isabel assina a abolição da escravidão — o Brasil é o último país das Américas a abolir.', era: IMP, startYear: 1888, startMonth: 5, startDay: 13, type: SOC, significance: MG, chars: 'Princesa Isabel', tags: ['escravidão', 'abolição'] }),

  // ── República Velha ──
  ev({ name: 'Proclamação da República', summary: 'Golpe militar liderado por Deodoro da Fonseca derruba a monarquia; a família imperial parte para o exílio.', era: REP, startYear: 1889, startMonth: 11, startDay: 15, type: POL, significance: MG, location: 'Rio de Janeiro', chars: 'Deodoro da Fonseca', tags: ['república'] }),
  ev({ name: 'Constituição de 1891', summary: 'Primeira constituição republicana: federalismo, presidencialismo e separação entre Igreja e Estado.', era: REP, startYear: 1891, startMonth: 2, startDay: 24, type: POL, significance: MR, tags: ['constituição'] }),
  ev({ name: 'Guerra de Canudos', summary: 'O arraial de Antônio Conselheiro resiste a quatro expedições militares e é destruído.', era: REP, startYear: 1896, startMonth: 11, endYear: 1897, endMonth: 10, endDay: 5, type: MIL, significance: MR, location: 'Canudos (BA)', chars: 'Antônio Conselheiro', tags: ['sertão'] }),
  ev({ name: 'Revolta da Vacina', summary: 'A população do Rio se rebela contra a vacinação obrigatória contra a varíola e as reformas urbanas.', era: REP, startYear: 1904, startMonth: 11, startDay: 10, endYear: 1904, endMonth: 11, endDay: 16, type: REV, significance: ML, location: 'Rio de Janeiro', chars: 'Oswaldo Cruz' }),
  ev({ name: 'Chegada do Kasato Maru', summary: 'Primeiros imigrantes japoneses desembarcam em Santos.', era: REP, startYear: 1908, startMonth: 6, startDay: 18, type: SOC, significance: ML, location: 'Santos (SP)', tags: ['imigração'] }),
  ev({ name: 'Revolta da Chibata', summary: 'Marinheiros liderados por João Cândido se rebelam contra os castigos físicos na Marinha.', era: REP, startYear: 1910, startMonth: 11, startDay: 22, type: REV, significance: ML, location: 'Baía de Guanabara', chars: 'João Cândido' }),
  ev({ name: 'Guerra do Contestado', summary: 'Conflito entre sertanejos e as forças do governo na disputa de terras entre Paraná e Santa Catarina.', era: REP, startYear: 1912, endYear: 1916, type: MIL, significance: ML, location: 'Paraná / Santa Catarina' }),
  ev({ name: 'Semana de Arte Moderna', summary: 'Artistas e escritores rompem com o academicismo no Theatro Municipal de São Paulo.', era: REP, startYear: 1922, startMonth: 2, startDay: 13, endYear: 1922, endMonth: 2, endDay: 18, type: CUL, significance: MR, location: 'São Paulo', chars: 'Mário de Andrade, Oswald de Andrade, Anita Malfatti, Tarsila do Amaral', tags: ['modernismo'] }),
  ev({ name: 'Revolta dos 18 do Forte', summary: 'Primeira revolta tenentista, em Copacabana.', era: REP, startYear: 1922, startMonth: 7, startDay: 5, type: REV, significance: ML, location: 'Rio de Janeiro', tags: ['tenentismo'] }),
  ev({ name: 'Coluna Prestes', summary: 'Marcha tenentista de cerca de 25 mil km pelo interior do país.', era: REP, startYear: 1925, endYear: 1927, type: REV, significance: ML, chars: 'Luís Carlos Prestes', tags: ['tenentismo'] }),
  ev({ name: 'Crise de 1929 e o café', summary: 'A quebra da Bolsa de Nova York derruba o preço do café e abala a política do café com leite.', era: REP, startYear: 1929, startMonth: 10, type: ECO, significance: MR, tags: ['café'] }),

  // ── Era Vargas ──
  ev({ name: 'Revolução de 1930', summary: 'Movimento armado depõe Washington Luís e leva Getúlio Vargas ao poder.', era: VAR, startYear: 1930, startMonth: 10, startDay: 24, type: POL, significance: MG, chars: 'Getúlio Vargas', tags: ['@Vargas'] }),
  ev({ name: 'Revolução Constitucionalista', summary: 'São Paulo pega em armas exigindo uma nova constituição; é derrotado militarmente.', era: VAR, startYear: 1932, startMonth: 7, startDay: 9, endYear: 1932, endMonth: 10, endDay: 2, type: MIL, significance: MR, location: 'São Paulo' }),
  ev({ name: 'Voto feminino', summary: 'O Código Eleitoral de 1932 garante o direito de voto às mulheres.', era: VAR, startYear: 1932, startMonth: 2, startDay: 24, type: SOC, significance: MR, tags: ['direitos'] }),
  ev({ name: 'Constituição de 1934', summary: 'Nova constituição com direitos trabalhistas e voto secreto.', era: VAR, startYear: 1934, startMonth: 7, startDay: 16, type: POL, significance: ML, tags: ['constituição'] }),
  ev({ name: 'Estado Novo', summary: 'Vargas fecha o Congresso e instaura uma ditadura com nova constituição ("Polaca").', era: VAR, startYear: 1937, startMonth: 11, startDay: 10, endYear: 1945, endMonth: 10, endDay: 29, type: POL, significance: MG, chars: 'Getúlio Vargas', tags: ['@Vargas', 'ditadura'] }),
  ev({ name: 'Brasil na Segunda Guerra', summary: 'O Brasil declara guerra ao Eixo; a FEB combate na Itália a partir de 1944.', era: VAR, startYear: 1942, startMonth: 8, startDay: 22, endYear: 1945, type: MIL, significance: MR, location: 'Itália', tags: ['guerra', 'FEB'] }),
  ev({ name: 'CLT', summary: 'A Consolidação das Leis do Trabalho reúne a legislação trabalhista.', era: VAR, startYear: 1943, startMonth: 5, startDay: 1, type: SOC, significance: MR, chars: 'Getúlio Vargas', tags: ['trabalho'] }),
  ev({ name: 'Deposição de Vargas', summary: 'Militares depõem Vargas e encerram o Estado Novo.', era: VAR, startYear: 1945, startMonth: 10, startDay: 29, type: POL, significance: MR, chars: 'Getúlio Vargas', tags: ['@Vargas'] }),

  // ── República Populista ──
  ev({ name: 'Constituição de 1946', summary: 'Redemocratização: nova constituição liberal-democrática.', era: POP, startYear: 1946, startMonth: 9, startDay: 18, type: POL, significance: MR, tags: ['constituição'] }),
  ev({ name: 'Maracanaço', summary: 'O Uruguai vence o Brasil na final da Copa do Mundo disputada no Maracanã.', era: POP, startYear: 1950, startMonth: 7, startDay: 16, type: ESP, significance: ML, location: 'Rio de Janeiro', tags: ['futebol', 'copa'] }),
  ev({ name: 'Criação da Petrobras', summary: 'Lei cria a estatal do petróleo sob o lema "O petróleo é nosso".', era: POP, startYear: 1953, startMonth: 10, startDay: 3, type: ECO, significance: MR, chars: 'Getúlio Vargas' }),
  ev({ name: 'Suicídio de Vargas', summary: 'Em meio a crise política, Vargas se mata no Palácio do Catete e deixa a carta-testamento.', era: POP, startYear: 1954, startMonth: 8, startDay: 24, type: POL, significance: MG, location: 'Rio de Janeiro', chars: 'Getúlio Vargas', tags: ['@Vargas'] }),
  ev({ name: 'Governo JK e o Plano de Metas', summary: '"Cinquenta anos em cinco": industrialização acelerada, indústria automobilística e rodovias.', era: POP, startYear: 1956, endYear: 1961, type: ECO, significance: MR, chars: 'Juscelino Kubitschek', tags: ['@JK'] }),
  ev({ name: 'Primeira Copa do Mundo', summary: 'Com Pelé aos 17 anos, o Brasil vence a Copa na Suécia.', era: POP, startYear: 1958, startMonth: 6, startDay: 29, type: ESP, significance: ML, location: 'Suécia', chars: 'Pelé, Garrincha', tags: ['futebol', 'copa'] }),
  ev({ name: 'Inauguração de Brasília', summary: 'A nova capital, planejada por Lúcio Costa e Oscar Niemeyer, é inaugurada no Planalto Central.', era: POP, startYear: 1960, startMonth: 4, startDay: 21, type: FUN, significance: MG, location: 'Brasília (DF)', chars: 'Juscelino Kubitschek, Lúcio Costa, Oscar Niemeyer', tags: ['capital', '@JK'] }),
  ev({ name: 'Renúncia de Jânio Quadros', summary: 'O presidente renuncia após sete meses; crise da posse de João Goulart e parlamentarismo provisório.', era: POP, startYear: 1961, startMonth: 8, startDay: 25, type: POL, significance: MR, chars: 'Jânio Quadros, João Goulart' }),

  // ── Ditadura Militar ──
  ev({ name: 'Golpe de 1964', summary: 'Militares depõem João Goulart e iniciam 21 anos de ditadura.', era: DIT, startYear: 1964, startMonth: 4, startDay: 1, type: POL, significance: MG, chars: 'João Goulart, Castelo Branco', tags: ['ditadura'] }),
  ev({ name: 'Passeata dos Cem Mil', summary: 'Grande manifestação contra a ditadura no Rio de Janeiro.', era: DIT, startYear: 1968, startMonth: 6, startDay: 26, type: SOC, significance: ML, location: 'Rio de Janeiro', tags: ['ditadura', 'protesto'] }),
  ev({ name: 'AI-5', summary: 'Ato Institucional nº 5 fecha o Congresso, suspende o habeas corpus e endurece a censura.', era: DIT, startYear: 1968, startMonth: 12, startDay: 13, type: POL, significance: MG, chars: 'Costa e Silva', tags: ['ditadura', 'censura'] }),
  ev({ name: 'Milagre econômico', summary: 'Crescimento acelerado com aumento da dívida externa e da concentração de renda.', era: DIT, startYear: 1968, endYear: 1973, type: ECO, significance: MR }),
  ev({ name: 'Tricampeonato mundial', summary: 'O Brasil vence a Copa do México e fica com a Taça Jules Rimet.', era: DIT, startYear: 1970, startMonth: 6, startDay: 21, type: ESP, significance: ML, location: 'Cidade do México', chars: 'Pelé', tags: ['futebol', 'copa'] }),
  ev({ name: 'Lei da Anistia', summary: 'Anistia a presos e exilados políticos — e também a agentes do Estado.', era: DIT, startYear: 1979, startMonth: 8, startDay: 28, type: POL, significance: MR, chars: 'João Figueiredo', tags: ['ditadura', 'abertura'] }),
  ev({ name: 'Diretas Já', summary: 'Campanha de massa por eleições diretas; a emenda Dante de Oliveira é rejeitada na Câmara.', era: DIT, startYear: 1984, startMonth: 1, endYear: 1984, endMonth: 4, endDay: 25, type: SOC, significance: MR, tags: ['abertura', 'protesto'] }),

  // ── Nova República ──
  ev({ name: 'Fim da ditadura', summary: 'Eleito indiretamente, Tancredo Neves adoece; José Sarney toma posse como primeiro presidente civil desde 1964.', era: NOV, startYear: 1985, startMonth: 3, startDay: 15, type: POL, significance: MG, chars: 'Tancredo Neves, José Sarney', tags: ['redemocratização'] }),
  ev({ name: 'Plano Cruzado', summary: 'Congelamento de preços e nova moeda contra a hiperinflação; sucesso breve.', era: NOV, startYear: 1986, startMonth: 2, startDay: 28, type: ECO, significance: ML, tags: ['inflação'] }),
  ev({ name: 'Constituição de 1988', summary: 'A "Constituição Cidadã" amplia direitos sociais e cria o SUS.', era: NOV, startYear: 1988, startMonth: 10, startDay: 5, type: POL, significance: MG, chars: 'Ulysses Guimarães', tags: ['constituição'] }),
  ev({ name: 'Primeira eleição direta pós-ditadura', summary: 'Primeira eleição presidencial direta desde 1960; Fernando Collor vence no segundo turno.', era: NOV, startYear: 1989, startMonth: 11, startDay: 15, type: POL, significance: MR, chars: 'Fernando Collor, Lula', tags: ['eleição'] }),
  ev({ name: 'Impeachment de Collor', summary: 'Após denúncias de corrupção e os "caras-pintadas", Collor renuncia durante o julgamento no Senado.', era: NOV, startYear: 1992, startMonth: 12, startDay: 29, type: POL, significance: MR, chars: 'Fernando Collor, Itamar Franco', tags: ['impeachment'] }),
  ev({ name: 'Plano Real', summary: 'A nova moeda encerra décadas de hiperinflação.', era: NOV, startYear: 1994, startMonth: 7, startDay: 1, type: ECO, significance: MG, chars: 'Itamar Franco, Fernando Henrique Cardoso', tags: ['inflação'] }),
  ev({ name: 'Tetracampeonato mundial', summary: 'O Brasil vence a Copa dos Estados Unidos nos pênaltis.', era: NOV, startYear: 1994, startMonth: 7, startDay: 17, type: ESP, significance: ML, chars: 'Romário', tags: ['futebol', 'copa'] }),
  ev({ name: 'Pentacampeonato mundial', summary: 'O Brasil vence a Copa da Coreia do Sul e Japão.', era: NOV, startYear: 2002, startMonth: 6, startDay: 30, type: ESP, significance: ML, chars: 'Ronaldo', tags: ['futebol', 'copa'] }),
  ev({ name: 'Posse de Lula', summary: 'Primeiro operário eleito presidente toma posse.', era: NOV, startYear: 2003, startMonth: 1, startDay: 1, type: POL, significance: MR, chars: 'Lula', tags: ['eleição'] }),
  ev({ name: 'Jornadas de Junho', summary: 'Protestos contra o aumento das passagens se espalham pelo país.', era: NOV, startYear: 2013, startMonth: 6, type: SOC, significance: MR, tags: ['protesto'] }),
  ev({ name: 'Copa do Mundo no Brasil', summary: 'O país sedia a Copa; derrota de 7 a 1 para a Alemanha na semifinal.', era: NOV, startYear: 2014, startMonth: 6, startDay: 12, endYear: 2014, endMonth: 7, endDay: 13, type: ESP, significance: ML, tags: ['futebol', 'copa'] }),
  ev({ name: 'Rompimento da barragem de Mariana', summary: 'Rejeitos de mineração devastam o Rio Doce até o mar — maior desastre ambiental do país.', era: NOV, startYear: 2015, startMonth: 11, startDay: 5, type: DES, significance: MR, location: 'Mariana (MG)', tags: ['mineração', 'meio-ambiente'] }),
  ev({ name: 'Jogos Olímpicos do Rio', summary: 'Primeira Olimpíada na América do Sul.', era: NOV, startYear: 2016, startMonth: 8, startDay: 5, endYear: 2016, endMonth: 8, endDay: 21, type: ESP, significance: ML, location: 'Rio de Janeiro', tags: ['olimpíadas'] }),
  ev({ name: 'Impeachment de Dilma Rousseff', summary: 'O Senado aprova o impeachment da primeira mulher presidente; Michel Temer assume.', era: NOV, startYear: 2016, startMonth: 8, startDay: 31, type: POL, significance: MR, chars: 'Dilma Rousseff, Michel Temer', tags: ['impeachment'] }),
  ev({ name: 'Rompimento da barragem de Brumadinho', summary: 'A barragem da Vale se rompe e mata 270 pessoas.', era: NOV, startYear: 2019, startMonth: 1, startDay: 25, type: DES, significance: MR, location: 'Brumadinho (MG)', tags: ['mineração', 'meio-ambiente'] }),
  ev({ name: 'Pandemia de Covid-19', summary: 'Primeiro caso confirmado no país; a pandemia deixaria mais de 700 mil mortos no Brasil.', era: NOV, startYear: 2020, startMonth: 2, startDay: 26, endYear: 2023, endMonth: 5, endDay: 5, type: DES, significance: MG, tags: ['saúde'] }),
  ev({ name: 'Ataques de 8 de janeiro', summary: 'Sedes dos Três Poderes são invadidas e depredadas em Brasília.', era: NOV, startYear: 2023, startMonth: 1, startDay: 8, type: POL, significance: MR, location: 'Brasília (DF)', tags: ['democracia'] }),
];

function sortKey(e: Omit<GrimoireEvent, 'id'>): number {
  return e.startYear * 10000 + (e.startMonth ?? 0) * 100 + (e.startDay ?? 0);
}

/** Linha do tempo de exemplo com a história do Brasil (calendário padrão, data atual = hoje). */
export function createBrazilWorldState(): AppState {
  const base = createDefaultState();
  const now = new Date();
  const events: GrimoireEvent[] = [...EVENTS]
    .sort((a, b) => sortKey(a) - sortKey(b))
    .map((e, i) => ({ ...e, id: i + 1 }));
  const merged: AppState = {
    ...base,
    setup: {
      ...base.setup,
      worldName: BRAZIL_WORLD_NAME,
      worldDesc: 'Os principais acontecimentos da história do Brasil, do Tratado de Tordesilhas (1494) aos dias de hoje, divididos nos períodos usados pela historiografia escolar.',
      currentYear: now.getFullYear(),
      currentMonth: now.getMonth() + 1,
      currentDay: now.getDate(),
      calendar: { ...base.setup.calendar, type: 'standard' },
    },
    eras: [...BRAZIL_ERAS],
    customTypes: [...BRAZIL_TYPES],
    significance: [...DEFAULT_SIGNIFICANCE],
    events,
    counters: { nextEventId: events.length + 1 },
  };
  return migrateState(merged);
}
