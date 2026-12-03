import { backgroundEquipment } from '../../rules/backgroundCreation.ts';
// Do rascunho para a ficha: escreve as escolhas no formato da ficha e deixa a calculadora da ficha
// (applyBuild) gerar todos os números. Nada de fórmula própria aqui.
import {
  createNewCharacter, defaultBuild,
  type Ability5e, type Character, type Feature, type InventoryItem, type Skill5e, type Spell,
} from '../../types/character.ts';
import { getBackground, getItem, getTrait, type Content } from '../../rules/content.ts';
import { applyBuild } from '../../rules/engine.ts';
import { languageName } from '../../data/character-builder/languages.ts';
import { ALIGNMENTS } from '../../data/character-builder/guide.ts';
import { BACKGROUND_EQUIPMENT, CLASS_EQUIPMENT, type Grant } from '../../data/character-builder/startingEquipment.ts';
import { raceExtra, subclassExtra } from '../../data/character-builder/raceExtras.ts';
import type { BuilderDraft } from './contract.ts';
import { knownLanguageIds, PREPARES_FROM_LIST, type Ctx } from './requirements.ts';

const sel = (d: BuilderDraft, id: string) => d.selections[id] ?? [];

export function equipmentGrants(draft: BuilderDraft, content?: Content, includePicks = true): { grants: Grant[]; gp: number } {
  const grants: Grant[] = [];
  let gp = 0;
  const eq = draft.classId ? CLASS_EQUIPMENT[draft.classId] : undefined;
  if (eq) {
    for (const choice of eq.choices) {
      const id = `equipment:${choice.id}`;
      const o = choice.options.find(x => sel(draft, id).includes(x.id));
      if (!o) continue;
      grants.push(...o.items);
      for (const p of includePicks ? o.picks : []) for (const itemId of sel(draft, `${id}:${o.id}:${p.id}`)) grants.push({ itemId, qty: 1 });
    }
    grants.push(...eq.fixed);
    for (const p of includePicks ? eq.fixedPicks : []) for (const itemId of sel(draft, `equipment:fixed:${p.id}`)) grants.push({ itemId, qty: 1 });
    gp += eq.coinsGp;
  }
  const bg = content ? backgroundEquipment(getBackground(content, draft.backgroundId)) : draft.backgroundId ? BACKGROUND_EQUIPMENT[draft.backgroundId] : undefined;
  if (bg) {
    grants.push(...bg.fixed);
    for (const choice of bg.choices) {
      const id = `equipment:bg:${choice.id}`;
      const o = choice.options.find(x => sel(draft, id).includes(x.id));
      if (!o) continue;
      grants.push(...o.items);
      for (const p of includePicks ? o.picks : []) for (const itemId of sel(draft, `${id}:${o.id}:${p.id}`)) grants.push({ itemId, qty: 1 });
    }
    for (const p of includePicks ? bg.fixedPicks : []) for (const itemId of sel(draft, `equipment:bg:${p.id}`)) grants.push({ itemId, qty: 1 });
    gp += bg.coinsGp;
  }
  return { grants, gp };
}

// Armadura, escudo e armas do pacote entram equipados (viram CA e ataques); o resto fica na mochila
function buildInventory(content: Content, grants: Grant[]): InventoryItem[] {
  const merged = new Map<string, number>();
  for (const g of grants) merged.set(g.itemId, (merged.get(g.itemId) ?? 0) + g.qty);
  const out: InventoryItem[] = [];
  let armorEquipped = false;
  let shieldEquipped = false;
  for (const [itemId, qty] of merged) {
    const item = getItem(content, itemId);
    if (!item) continue;
    let equipped = false;
    if (item.armor?.group === 'shield') { equipped = !shieldEquipped; shieldEquipped = true; }
    else if (item.armor) { equipped = !armorEquipped; armorEquipped = true; }
    else if (item.weapon) equipped = true;
    out.push({ id: `inv-${itemId}`, itemId, name: item.name, qty, equipped, attuned: false, notes: '' });
  }
  return out;
}

function spellCopy(content: Content, id: string, prepared: boolean): Spell | null {
  const s = content.spells.find(x => x.id === id);
  if (!s) return null;
  const { kind: _kind, ...rest } = s as Spell & { kind?: string };
  return { ...rest, classes: [...rest.classes], srdIndex: rest.srdIndex ?? id, id: `spell-${id}`, prepared };
}

function buildSpells(ctx: Ctx): Spell[] {
  const { draft, content, cls } = ctx;
  const picks: { id: string; prepared: boolean }[] = [];
  for (const id of sel(draft, 'spells:cantrips')) picks.push({ id, prepared: true });
  for (const id of sel(draft, 'race:cantrip')) picks.push({ id, prepared: true });
  for (const id of raceExtra(draft.raceId, draft.subraceId).cantrips) picks.push({ id, prepared: true });
  for (const id of sel(draft, 'spells:known')) picks.push({ id, prepared: true });
  if (cls?.id === 'wizard') {
    const prepared = new Set(sel(draft, 'spells:prepared'));
    for (const id of sel(draft, 'spells:spellbook')) picks.push({ id, prepared: prepared.has(id) });
  } else if (cls && PREPARES_FROM_LIST.has(cls.id)) {
    for (const id of sel(draft, 'spells:prepared')) picks.push({ id, prepared: true });
  }
  for (const id of subclassExtra(draft.subclassId).alwaysPrepared) picks.push({ id, prepared: true });
  const out: Spell[] = [];
  const seen = new Set<string>();
  for (const p of picks) {
    if (seen.has(p.id)) continue;
    const s = spellCopy(content, p.id, p.prepared);
    if (s) { out.push(s); seen.add(p.id); }
  }
  return out;
}

function manualFeatures(ctx: Ctx): Feature[] {
  const { draft, content, cls } = ctx;
  const out: Feature[] = [];
  const languages = [...knownLanguageIds(ctx), ...sel(draft, 'languages')].map(languageName);
  if (languages.length > 0) {
    out.push({ id: 'builder:languages', name: 'Idiomas', source: 'Outro', description: languages.join(', ') });
  }
  const extra = raceExtra(draft.raceId, draft.subraceId);
  const tools = [...(cls?.toolProf ?? []), ...extra.tools, ...sel(draft, 'race:tool'), ...sel(draft, 'background:tools'), ...sel(draft, 'background:replacement-tools')]
    .map(id => getItem(content, id)?.name ?? id);
  const bgTools = (ctx.background?.toolProfs ?? []).map(id => getItem(content, id)?.name ?? id);
  const allTools = [...new Set([...tools, ...bgTools])];
  if (allTools.length > 0) {
    out.push({ id: 'builder:tools', name: 'Proficiência com ferramentas', source: 'Outro', description: allTools.join(', ') });
  }
  for (const id of sel(draft, 'race:ancestry')) {
    const t = getTrait(content, id);
    if (t) out.push({ id: `builder:${id}`, name: t.name, source: 'Raça', description: t.description });
  }
  return out;
}

// base: ficha reservada pelo mestre (id, mundo, PIN, notas e avatar ficam) ou uma nova
export function materialize(ctx: Ctx, base?: Character): Character {
  const { draft, content } = ctx;
  // Sem ficha de base (prévia): id e datas fixos, para a avaliação ser determinística
  const seed = base ?? { ...createNewCharacter(''), id: `preview-${draft.draftId}`, createdAt: '', updatedAt: '' };
  const build = {
    ...defaultBuild(),
    classId: draft.classId, subclassId: draft.subclassId, raceId: draft.raceId, subraceId: draft.subraceId,
    backgroundId: draft.backgroundId,
    baseAbilities: draft.baseAbilities ? { ...draft.baseAbilities } : defaultBuild().baseAbilities,
    classSkills: [...sel(draft, 'class:skills')] as Skill5e[],
    raceAbilityChoices: [...sel(draft, 'race:abilities')] as Ability5e[],
    featureChoices: Object.fromEntries(
      Object.entries(draft.selections)
        .filter(([key]) => key.startsWith('feature:'))
        .map(([key, ids]) => [key.slice('feature:'.length), [...ids]]),
    ),
  };
  const skills = structuredClone(createNewCharacter('').skills);
  for (const s of [...sel(draft, 'race:skills'), ...sel(draft, 'background:skills'), ...sel(draft, 'background:replacement-skills')]) if (s in skills) skills[s as Skill5e].proficient = true;
  const { grants, gp } = equipmentGrants(draft, content);
  const blank = createNewCharacter('');
  const char: Character = {
    ...blank,
    id: seed.id, worldId: seed.worldId, pin: seed.pin, notes: seed.notes, avatarId: seed.avatarId,
    playerName: seed.playerName, createdAt: seed.createdAt, updatedAt: seed.updatedAt,
    personality: draft.story.personality.trim() || seed.personality,
    ideals: draft.story.ideals.trim() || seed.ideals,
    bonds: draft.story.bonds.trim() || seed.bonds,
    flaws: draft.story.flaws.trim() || seed.flaws,
    appearance: draft.story.appearance.trim() || seed.appearance,
    backstory: seed.backstory || draft.concept,
    alignment: ALIGNMENTS.find(a => sel(draft, 'details:alignment').includes(a.id))?.name ?? seed.alignment,
    name: draft.name.trim() || seed.name,
    level: 1, experience: 0,
    build, skills,
    inventory: buildInventory(content, grants),
    coins: { ...blank.coins, po: gp },
    spells: buildSpells(ctx),
    features: manualFeatures(ctx),
    attacks: [], classResources: [], overrides: {},
  };
  const out = applyBuild(char, content);
  return { ...out, hpCurrent: out.hpMax, hpTemp: 0, conditions: [], exhaustionLevel: 0, deathSaves: { successes: 0, failures: 0 } };
}
