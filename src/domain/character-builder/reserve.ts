// Ficha vazia reservada pelo mestre: o jogador a escolhe na lista com o PIN e monta pelo guia.
import { createNewCharacter, type Character } from '../../types/character.ts';
import type { AbilityMethod, BuilderDraft } from './contract.ts';
import { createPolicy } from './catalog.ts';
import { generatePin } from '../../session/pin.ts';

export const RESERVED_NAME = 'Personagem a criar';

export function createReservedCharacter(worldId: string, method: AbilityMethod, random: () => number = Math.random): Character {
  return {
    ...createNewCharacter(worldId),
    name: RESERVED_NAME,
    pin: generatePin(random),
    creation: { status: 'reserved', guided: true, policy: createPolicy(method), submissionId: null, completedAt: null },
  };
}

// O método de atributos faz parte da versão da política; o rascunho guarda só a versão
export function methodOfDraft(draft: BuilderDraft): AbilityMethod {
  return draft.policyVersion.includes('/point_buy/') ? 'point_buy' : 'standard_array';
}
