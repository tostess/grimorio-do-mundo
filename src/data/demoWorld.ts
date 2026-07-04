import type { AppState, GrimoireEvent } from '../types';
import { DEFAULT_SIGNIFICANCE } from '../types';
import { createDefaultState } from './defaultState';
import { migrateState } from '../utils/storage';

export const DEMO_WORLD_ID = 'world_demo_vhaleth';
export const DEMO_WORLD_NAME = 'Vháleth — O Trono de Cinzas';

const DEMO_ERAS = [
  'Era da Unificação',
  'Era dos Três Reis',
  'Era da Paz de Pedra',
  'Era do Gelo Sussurrante',
  'Era da Sucessão',
];

const DEMO_CUSTOM_TYPES = [
  '👑 Político',
  '🔮 Arcano',
  '⚔️ Militar',
  '🌊 Natural',
  '🗡️ Traição',
  '💀 Morte',
  '👪 Dinástico',
  '❄️ Ameaça Gélida',
];

function ev(partial: Pick<GrimoireEvent, 'id' | 'name' | 'summary' | 'era' | 'startYear' | 'type' | 'significance'> & Partial<GrimoireEvent>): GrimoireEvent {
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

const DEMO_EVENTS: GrimoireEvent[] = [
  ev({ id: 1, name: 'A Coroação de Aldric Corvane', summary: 'Aldric I une os reinos e ergue a primeira coroa.', era: 'Era da Unificação', startYear: 1, startMonth: 5, type: '👑 Político', significance: 'Major / Global', tags: ['@Corvane', 'fundação'] }),
  ev({ id: 2, name: 'A Forja do Trono de Cinzas', summary: 'As armas dos derrotados são derretidas num único trono.', era: 'Era da Unificação', startYear: 2, type: '🔮 Arcano', significance: 'Major / Global', tags: ['@Corvane', 'relíquia'] }),
  ev({ id: 3, name: 'O Juramento de Fortegelo', summary: 'Casa Vharen jura guardar a Espinha Gélida para sempre.', era: 'Era da Unificação', startYear: 5, type: '👑 Político', significance: 'Major / Regional', tags: ['@Vharen', 'juramento', 'norte'] }),
  ev({ id: 4, name: 'A Linha de Vigília', summary: 'Construção dos fortes de vigília ao longo da Espinha.', era: 'Era da Unificação', startYear: 8, endYear: 24, type: '⚔️ Militar', significance: 'Major / Regional', tags: ['@Vharen', 'norte', 'construção'] }),
  ev({ id: 5, name: 'O Pacto das Marés', summary: 'Casa Solmar recebe o monopólio do comércio marítimo.', era: 'Era da Unificação', startYear: 15, type: '👑 Político', significance: 'Minor / Local', tags: ['@Solmar', 'comércio'] }),
  ev({ id: 6, name: 'A Morte Súbita de Aldric II', summary: 'O rei tomba a uma taça envenenada.', era: 'Era dos Três Reis', startYear: 62, type: '💀 Morte', significance: 'Major / Global', spoiler: 'minor', tags: ['@Corvane', 'morte'], masterNotes: 'O veneno veio da Casa Solmar. Nunca provado. Semente da desconfiança eterna.' }),
  ev({ id: 7, name: 'A Guerra dos Três Reis', summary: 'Três pretendentes rasgam o reino.', era: 'Era dos Três Reis', startYear: 63, endYear: 71, type: '⚔️ Militar', significance: 'Major / Global', tags: ['guerra', '@Corvane', '@Drûval', '@Solmar'] }),
  ev({ id: 8, name: 'O Cerco de Campoferro', summary: 'Drûval resiste um ano inteiro ao cerco.', era: 'Era dos Três Reis', startYear: 67, type: '⚔️ Militar', significance: 'Major / Regional', tags: ['@Drûval', 'cerco'] }),
  ev({ id: 9, name: 'A Traição do Portão', summary: 'Um portão é aberto de dentro; a guerra vira numa noite.', era: 'Era dos Três Reis', startYear: 69, type: '🗡️ Traição', significance: 'Major / Regional', spoiler: 'major', tags: ['@Aislinn', 'traição'], masterNotes: 'Foi um agente Aisinn. A casa nega até hoje; os arquivos existem em Névoa-Alta.' }),
  ev({ id: 10, name: 'O Casamento de Ferro e Névoa', summary: 'Paz selada por um casamento Drûval à Aisinn.', era: 'Era dos Três Reis', startYear: 72, type: '👪 Dinástico', significance: 'Major / Regional', tags: ['@Drûval', '@Aislinn', 'casamento'] }),
  ev({ id: 11, name: 'A Restauração Corvane', summary: 'Um rei forte reunifica o reino e enterra a guerra.', era: 'Era da Paz de Pedra', startYear: 101, type: '👑 Político', significance: 'Major / Global', tags: ['@Corvane'] }),
  ev({ id: 12, name: 'A Idade de Ouro de Porto-Sol', summary: 'Solmar prospera como nunca.', era: 'Era da Paz de Pedra', startYear: 120, endYear: 180, type: '👑 Político', significance: 'Major / Regional', tags: ['@Solmar', 'prosperidade'] }),
  ev({ id: 13, name: 'O Grande Inverno de 145', summary: 'Um inverno cruel mata milhares. Presságio ignorado.', era: 'Era da Paz de Pedra', startYear: 145, startMonth: 1, type: '🌊 Natural', significance: 'Major / Global', tags: ['inverno', 'presságio'] }),
  ev({ id: 14, name: 'A Fundação da Ordem da Mariposa', summary: 'Aisinn ergue sua ordem de fé militante.', era: 'Era da Paz de Pedra', startYear: 150, type: '👑 Político', significance: 'Minor / Local', tags: ['@Aislinn', 'fé', 'ordem'] }),
  ev({ id: 15, name: 'A Peste Cinzenta', summary: 'Uma praga varre as terras centrais.', era: 'Era da Paz de Pedra', startYear: 168, endYear: 170, type: '🌊 Natural', significance: 'Major / Regional', tags: ['peste'] }),
  ev({ id: 16, name: 'O Torneio do Século', summary: 'Um torneio lendário reúne todas as casas em paz.', era: 'Era da Paz de Pedra', startYear: 190, startMonth: 4, type: '👑 Político', significance: 'Minor / Local', tags: ['torneio', 'festa'] }),
  ev({ id: 17, name: 'O Primeiro Sussurro', summary: 'Uma patrulha do norte some; sobreviventes falam de figuras pálidas.', era: 'Era do Gelo Sussurrante', startYear: 252, startMonth: 8, type: '❄️ Ameaça Gélida', significance: 'Minor / Local', spoiler: 'major', tags: ['norte', '@Vharen', 'alvírios'], masterNotes: 'O real despertar dos Alvírios. Vharen registra; a corte ridiculariza.' }),
  ev({ id: 18, name: 'A Rachadura na Espinha', summary: 'Um passo antes intransponível se abre na geleira.', era: 'Era do Gelo Sussurrante', startYear: 258, type: '🌊 Natural', significance: 'Major / Regional', tags: ['norte', 'espinha-gélida'] }),
  ev({ id: 19, name: 'O Nascimento de Kaelith Corvane', summary: 'Nasce a herdeira do rei que hoje morre.', era: 'Era do Gelo Sussurrante', startYear: 260, type: '👪 Dinástico', significance: 'Major / Regional', tags: ['@Corvane', 'herdeiro'] }),
  ev({ id: 20, name: 'A Ascensão de Varr Solmar', summary: 'Um lorde impiedoso toma a cadeira de Porto-Sol.', era: 'Era do Gelo Sussurrante', startYear: 265, type: '👑 Político', significance: 'Major / Regional', tags: ['@Solmar'], masterNotes: 'O principal articulador político da campanha. Quer o trono.' }),
  ev({ id: 21, name: 'O Exílio da Casa Torvic', summary: 'Torvic é despojada e banida após um golpe fracassado.', era: 'Era do Gelo Sussurrante', startYear: 270, type: '🗡️ Traição', significance: 'Major / Global', spoiler: 'minor', tags: ['@Torvic', 'exílio', 'traição'] }),
  ev({ id: 22, name: 'A Noite dos Faróis Apagados', summary: 'Por uma noite, todas as fogueiras do norte se apagam; muitos vigias morrem.', era: 'Era do Gelo Sussurrante', startYear: 275, startMonth: 8, type: '❄️ Ameaça Gélida', significance: 'Major / Regional', spoiler: 'major', tags: ['norte', '@Vharen', 'alvírios'] }),
  ev({ id: 23, name: 'O Casamento Frustrado', summary: 'Uma união Drûval à Solmar desmorona e reacende a rixa.', era: 'Era do Gelo Sussurrante', startYear: 280, type: '👪 Dinástico', significance: 'Minor / Local', tags: ['@Drûval', '@Solmar', 'casamento'] }),
  ev({ id: 24, name: 'A Doença do Rei Aldric IV', summary: 'O rei adoece; a sucessão fica em aberto.', era: 'Era da Sucessão', startYear: 295, type: '👑 Político', significance: 'Major / Global', tags: ['@Corvane', 'sucessão'] }),
  ev({ id: 25, name: 'O Conselho Partido', summary: 'O conselho real se fragmenta em facções rivais.', era: 'Era da Sucessão', startYear: 296, type: '👑 Político', significance: 'Major / Regional', tags: ['@Corvane', 'conselho'] }),
  ev({ id: 26, name: 'O Retorno Sussurrado dos Torvic', summary: 'Boatos: um pretendente Torvic reúne apoio além-mar.', era: 'Era da Sucessão', startYear: 297, type: '🗡️ Traição', significance: 'Minor / Local', spoiler: 'minor', tags: ['@Torvic', 'reivindicação'] }),
  ev({ id: 27, name: 'A Fuga de Névoa-Alta', summary: 'Um mestre-espião Aisinn some com segredos capazes de derrubar casas.', era: 'Era da Sucessão', startYear: 297, startMonth: 7, type: '🗡️ Traição', significance: 'Major / Regional', spoiler: 'major', tags: ['@Aislinn', 'espião', 'segredos'], masterNotes: 'Os segredos incluem a prova da Traição do Portão (evento 9). Moeda de chantagem.' }),
  ev({ id: 28, name: 'O Corvo do Norte', summary: 'Mensagem desesperada de Fortegelo: a Espinha foi rompida.', era: 'Era da Sucessão', startYear: 298, startMonth: 8, startDay: 3, type: '❄️ Ameaça Gélida', significance: 'Major / Global', spoiler: 'major', tags: ['norte', '@Vharen', 'alvírios', 'urgente'], masterNotes: 'O incidente incitante. Chega durante o Conclave.' }),
  ev({ id: 29, name: 'A Morte do Rei', summary: 'Aldric IV morre. O trono fica vago.', era: 'Era da Sucessão', startYear: 298, startMonth: 8, startDay: 10, type: '💀 Morte', significance: 'Major / Global', spoiler: 'major', tags: ['@Corvane', 'morte', 'sucessão'], masterNotes: 'Acontece durante a sessão 1. Estopim político.' }),
  ev({ id: 30, name: 'O Grande Conclave de Corvalta', summary: 'As seis casas são convocadas à capital.', era: 'Era da Sucessão', startYear: 298, startMonth: 8, startDay: 12, type: '👑 Político', significance: 'Major / Global', tags: ['conclave', 'todas-as-casas'], masterNotes: 'O mundo abre aqui. Os PCs estão presentes.' }),
];

/**
 * Mundo-demo de onboarding: mescla o payload fixo de Vháleth com
 * createDefaultState() para preservar os 400 prompts e as 190 ideias.
 */
export function createDemoWorldState(): AppState {
  const base = createDefaultState();
  const merged: AppState = {
    ...base,
    setup: {
      ...base.setup,
      worldName: DEMO_WORLD_NAME,
      worldDesc: 'Reino continental unificado há quase três séculos sob o Trono de Cinzas, forjado com as armas dos reinos conquistados. Seis grandes casas mantêm exércitos e rancores próprios. O velho Rei Aldric IV Corvane morre sem herdeiro consolidado, e o reino range. Ao norte, além da Espinha Gélida, os Alvírios — revenantes de gelo que roubam a memória dos vivos — despertam. Política e sobrenatural colidem no Grande Conclave de Corvalta.',
      currentYear: 298,
      currentMonth: 8,
      currentDay: 12,
      calendar: {
        type: 'custom',
        customMonths: [
          { name: 'Gélido', days: 40 },
          { name: 'Degelo', days: 40 },
          { name: 'Semear', days: 45 },
          { name: 'Viço', days: 45 },
          { name: 'Solstício', days: 50 },
          { name: 'Cheia', days: 45 },
          { name: 'Míngua', days: 45 },
          { name: 'Bruma', days: 40 },
        ],
      },
    },
    eras: [...DEMO_ERAS],
    customTypes: [...DEMO_CUSTOM_TYPES],
    significance: [...DEFAULT_SIGNIFICANCE],
    events: DEMO_EVENTS.map(e => ({ ...e })),
    counters: { nextEventId: 31 },
  };
  return migrateState(merged);
}
