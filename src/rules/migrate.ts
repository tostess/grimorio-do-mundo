// Conversão de ficha antiga (sem build) para escolhas + ajustes, sem mudar nenhum número:
// o que difere do cálculo vira ajuste com autoAck = cálculo (✎ sem ❗).
import {
  ABILITIES, defaultBuild,
  type Character, type CharacterAbilities, type CharacterBuild, type Override, type OverrideKey,
} from '../types/character.ts';
import { getRace, type Content } from './content.ts';
import { applyBuild, computeDerived, readOverrideField } from './engine.ts';
import { nameMatches } from './names.ts';

export function migrateToBuild(char: Character, content: Content): Character {
  if (char.build) return char;

  const cls = content.classes.find(c => nameMatches(char.class, c.name));
  const subclass = cls
    ? content.subclasses.find(s => s.classId === cls.id && nameMatches(char.subclass, s.name))
    : undefined;
  // "Anão da Colina" digitado como raça casa com a sub-raça
  const subrace = content.subraces.find(s => nameMatches(char.race, s.name));
  const race = subrace ? getRace(content, subrace.raceId) : content.races.find(r => nameMatches(char.race, r.name));
  const background = content.backgrounds.find(b => nameMatches(char.background, b.name));

  const baseAbilities = { ...char.abilities } as CharacterAbilities;
  for (const ab of ABILITIES) {
    baseAbilities[ab] -= (race?.abilityBonuses[ab] ?? 0) + (race && subrace ? subrace.abilityBonuses[ab] ?? 0 : 0);
  }

  const fromOthers = new Set([...(race?.skillProfs ?? []), ...(background?.skillProfs ?? [])]);
  const classSkills = cls
    ? cls.skillChoices.from
      .filter(s => char.skills[s]?.proficient && !fromOthers.has(s))
      .slice(0, cls.skillChoices.choose)
    : [];

  const build: CharacterBuild = {
    ...defaultBuild(),
    classId: cls?.id ?? null,
    subclassId: subclass?.id ?? null,
    raceId: race?.id ?? null,
    subraceId: race && subrace ? subrace.id : null,
    backgroundId: background?.id ?? null,
    baseAbilities,
    classSkills,
  };
  const withBuild: Character = { ...char, build };
  const derived = computeDerived(withBuild, content);
  const legacyProfs = {
    saves: derived.savingThrows.filter(ab => !char.savingThrows[ab]),
    skills: derived.skillProfs.filter(skill => !char.skills[skill]?.proficient),
    expertise: derived.expertise.filter(skill => !char.skills[skill]?.expertise),
  };
  if (legacyProfs.saves.length || legacyProfs.skills.length || legacyProfs.expertise.length) {
    build.legacyProfs = legacyProfs;
  }

  // Recurso manual com o nome de um automático passa a ser ele (mantém id, atual e máximo)
  const claimed = new Set<string>();
  withBuild.classResources = char.classResources.map(r => {
    if (r.autoId !== undefined) return r;
    const auto = derived.resources.find(a => !claimed.has(a.autoId!) && nameMatches(r.name, a.name));
    if (!auto) return r;
    claimed.add(auto.autoId!);
    return { ...r, autoId: auto.autoId };
  });

  const overrides: Record<OverrideKey, Override> = { ...char.overrides };
  for (const [key, auto] of Object.entries(derived.values)) {
    const current = readOverrideField(withBuild, key);
    if (current !== undefined && current !== auto) overrides[key] = { autoAck: auto };
  }

  return applyBuild({ ...withBuild, overrides }, content);
}
