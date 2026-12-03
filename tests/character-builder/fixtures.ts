// Exemplos A (guerreiro) e B (mago) do contrato v1, completos e tipados.
import type { BuilderDraft } from '../../src/domain/character-builder/contract.ts';

const base = (draftId: string): BuilderDraft => ({
  schemaVersion: 1, draftId, revision: 0, ruleset: 'dnd5e-2014', policyVersion: '', catalogVersion: '',
  currentStep: 'review', name: '', goal: null, concept: '', classId: null, subclassId: null, raceId: null,
  subraceId: null, backgroundId: null, baseAbilities: null, selections: {}, parked: {},
  story: { personality: '', ideals: '', bonds: '', flaws: '', appearance: '' },
});

export function fighterDraft(): BuilderDraft {
  return {
    ...base('fixture-fighter'),
    name: 'Brann', goal: 'protect', classId: 'fighter', raceId: 'human', backgroundId: 'acolyte',
    baseAbilities: { str: 15, dex: 12, con: 14, int: 8, wis: 13, cha: 10 },
    selections: {
      'class:skills': ['athletics', 'perception'],
      'details:alignment': ['lawful-good'],
      'feature:fighter-fighting-style': ['fighter-fighting-style-defense'],
      languages: ['dwarvish', 'elvish', 'giant'],
      'equipment:armor': ['chain'],
      'equipment:weapons': ['martial-shield'],
      'equipment:weapons:martial-shield:w1': ['longsword'],
      'equipment:ranged': ['crossbow'],
      'equipment:pack': ['explorer'],
      'equipment:bg:holy-symbol': ['amulet'],
    },
  };
}

export function wizardDraft(): BuilderDraft {
  return {
    ...base('fixture-wizard'),
    name: 'Ilsa', goal: 'magic', classId: 'wizard', raceId: 'human', backgroundId: 'acolyte',
    baseAbilities: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    selections: {
      'class:skills': ['investigation', 'arcana'],
      'details:alignment': ['neutral'],
      languages: ['dwarvish', 'elvish', 'draconic'],
      'equipment:weapon': ['quarterstaff'],
      'equipment:focus': ['arcane-focus'],
      'equipment:focus:arcane-focus:focus': ['crystal'],
      'equipment:pack': ['scholar'],
      'equipment:bg:holy-symbol': ['amulet'],
      'spells:cantrips': ['fire-bolt', 'light', 'mage-hand'],
      'spells:spellbook': ['magic-missile', 'shield', 'mage-armor', 'sleep', 'burning-hands', 'detect-magic'],
      'spells:prepared': ['magic-missile', 'shield', 'mage-armor', 'sleep'],
    },
  };
}
