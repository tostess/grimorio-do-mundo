// Idiomas do SRD 5.1 (padrão e exóticos). O id é estável; o nome é o exibido na ficha.
export interface LanguageDef { id: string; name: string; exotic: boolean }

export const LANGUAGES: LanguageDef[] = [
  { id: 'common', name: 'Comum', exotic: false },
  { id: 'dwarvish', name: 'Anão', exotic: false },
  { id: 'elvish', name: 'Élfico', exotic: false },
  { id: 'giant', name: 'Gigante', exotic: false },
  { id: 'gnomish', name: 'Gnômico', exotic: false },
  { id: 'goblin', name: 'Goblin', exotic: false },
  { id: 'halfling', name: 'Halfling', exotic: false },
  { id: 'orc', name: 'Orc', exotic: false },
  { id: 'abyssal', name: 'Abissal', exotic: true },
  { id: 'celestial', name: 'Celestial', exotic: true },
  { id: 'draconic', name: 'Dracônico', exotic: true },
  { id: 'deep-speech', name: 'Dialeto Subterrâneo', exotic: true },
  { id: 'infernal', name: 'Infernal', exotic: true },
  { id: 'primordial', name: 'Primordial', exotic: true },
  { id: 'sylvan', name: 'Silvestre', exotic: true },
  { id: 'undercommon', name: 'Subcomum', exotic: true },
];

const BY_NAME = new Map(LANGUAGES.map(l => [l.name.toLowerCase(), l.id]));

// A raça do catálogo lista os idiomas pelo nome exibido ("Comum", "Anão")
export function languageIdFromName(name: string): string | null {
  return BY_NAME.get(name.trim().toLowerCase()) ?? null;
}

export function languageName(id: string): string {
  return LANGUAGES.find(l => l.id === id)?.name ?? id;
}
