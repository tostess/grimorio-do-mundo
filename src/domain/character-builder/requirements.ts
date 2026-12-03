import { backgroundEquipment } from '../../rules/backgroundCreation.ts';
// Requisitos de escolha do nível 1: quais existem, quantos escolher e entre quais opções.
// Dependem do rascunho (classe, raça, antecedente, atributos e das próprias escolhas).
import {
  ABILITIES, ABILITY_LABELS, SKILL_LIST, abilityMod,
  type CharacterAbilities, type Skill5e, type Spell,
} from '../../types/character.ts';
import {
  getFeature, getItem, getTrait,
  type Content, type ContentBackground, type ContentClass, type ContentRace, type ContentSubclass, type ContentSubrace,
} from '../../rules/content.ts';
import { raceAbilityChoiceRule } from '../../rules/engine.ts';
import { LANGUAGES, languageIdFromName } from '../../data/character-builder/languages.ts';
import { ALIGNMENTS } from '../../data/character-builder/guide.ts';
import { CLASS_EXTRA_LANGUAGES, raceExtra, subclassExtra } from '../../data/character-builder/raceExtras.ts';
import { CLASS_EQUIPMENT, type PackageOption, type Pick } from '../../data/character-builder/startingEquipment.ts';
import type { BuilderDraft, BuilderOption, ChoiceRequirement, ContentRefKind, Explanation, Step } from './contract.ts';
import { classSpells, isSrd, itemsForPick, SRD_SOURCE } from './catalog.ts';

export interface Ctx {
  draft: BuilderDraft;
  content: Content;
  cls: ContentClass | undefined;
  sub: ContentSubclass | undefined;
  race: ContentRace | undefined;
  subrace: ContentSubrace | undefined;
  background: ContentBackground | undefined;
  // Atributos finais (base + raça), calculados pela calculadora da ficha
  abilities: CharacterAbilities | null;
}

// Resumo de uma descrição longa: corta no fim de palavra e marca com reticências
export function brief(text: string, max = 160): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:.]+$/, '')}…`;
}

export const ex = (short: string, detail = '', termIds: string[] = []): Explanation => ({ short, detail, termIds });

export function opt(
  kind: ContentRefKind, id: string, name: string, explanation: Explanation,
  extra: { srd?: boolean; available?: boolean; reasons?: string[]; sourceRef?: string } = {},
): BuilderOption {
  const srd = extra.srd ?? true;
  const available = extra.available ?? srd;
  const reasons = extra.reasons ?? (srd ? [] : ['Conteúdo próprio do mestre: aparece como referência, mas o guia ainda não o valida.']);
  return {
    ref: { kind, id }, name, sourceId: srd ? SRD_SOURCE : 'biblioteca-do-mestre', ruleset: 'dnd5e-2014',
    sourceRef: extra.sourceRef ?? (srd ? 'SRD 5.1' : 'Biblioteca do mestre'),
    coverage: srd ? 'validated' : 'reference_only', available, reasons, explanation,
  };
}

const SKILL_LABEL = new Map(SKILL_LIST.map(s => [s.id, s.label]));
export const skillLabel = (id: string) => SKILL_LABEL.get(id as Skill5e) ?? id;

function skillOption(id: Skill5e): BuilderOption {
  const def = SKILL_LIST.find(s => s.id === id)!;
  return opt('skill', id, def.label, ex(`Usa ${ABILITY_LABELS[def.ability]}.`, '', ['pericia']));
}

function sel(draft: BuilderDraft, id: string): string[] {
  return draft.selections[id] ?? [];
}

function req(
  id: string, step: Step, title: string, min: number, max: number, options: BuilderOption[],
  draft: BuilderDraft, explanation: Explanation,
): ChoiceRequirement {
  return { id, step, title, min, max, options, selectedIds: [...sel(draft, id)], status: 'missing', explanation };
}

// Perícias que vêm prontas (raça e antecedente): não podem ser escolhidas de novo
export function fixedSkills(ctx: Ctx): Skill5e[] {
  return [...new Set([...(ctx.race?.skillProfs ?? []), ...(ctx.background?.skillProfs ?? [])])];
}

export function knownLanguageIds(ctx: Ctx): string[] {
  return (ctx.race?.languages ?? []).map(languageIdFromName).filter((x): x is string => x !== null);
}

export function hasArmorProf(ctx: Ctx, group: string): boolean {
  return (ctx.cls?.armorProf ?? []).includes(group) || subclassExtra(ctx.sub?.id ?? null).armorProf.includes(group);
}

export function hasWeaponProf(ctx: Ctx, itemId: string): boolean {
  const item = getItem(ctx.content, itemId);
  const profs = [...(ctx.cls?.weaponProf ?? []), ...(ctx.race?.weaponProf ?? [])];
  return profs.includes(itemId) || (item?.weapon ? profs.includes(item.weapon.group) : false);
}

export function spellMod(ctx: Ctx): number | null {
  const ab = ctx.cls?.spellcastingAbility;
  if (!ab || !ctx.abilities) return null;
  return abilityMod(ctx.abilities[ab]);
}

// Magias preparadas no 1º nível: modificador do atributo + nível, no mínimo 1
export function preparedCount(ctx: Ctx): number {
  const mod = spellMod(ctx);
  return Math.max(1, (mod ?? 0) + 1);
}

export const PREPARES_FROM_LIST = new Set(['cleric', 'druid']);
export const WIZARD_SPELLBOOK = 6;

function spellOption(s: Spell): BuilderOption {
  const bits = [s.castingTime, s.range, s.damage ? `${s.damage} ${s.damageType}`.trim() : '', s.healing ? `cura ${s.healing}` : '']
    .filter(Boolean).join(' · ');
  return opt('spell', s.id, s.name, ex(bits || s.school, s.description, s.level === 0 ? ['truque'] : ['espaco']), { srd: isSrd(s) });
}

function packageOptionAvailable(ctx: Ctx, o: PackageOption): { ok: boolean; reason: string | null } {
  if (o.requires?.armor && !hasArmorProf(ctx, o.requires.armor)) {
    return { ok: false, reason: 'Exige proficiência em armadura pesada (Clérigo do Domínio da Vida tem).' };
  }
  if (o.requires?.weapon && !hasWeaponProf(ctx, o.requires.weapon)) {
    return { ok: false, reason: 'Exige proficiência com esta arma (anões têm, por exemplo).' };
  }
  return { ok: true, reason: null };
}

function itemNames(ctx: Ctx, o: PackageOption): string {
  const parts = o.items.map(g => {
    const name = getItem(ctx.content, g.itemId)?.name ?? g.itemId;
    return g.qty > 1 ? `${g.qty}× ${name}` : name;
  });
  return [...parts, ...o.picks.map(p => `${p.label} (à escolha)`)].join(', ');
}

function pickRequirement(ctx: Ctx, id: string, p: Pick, step: Step): ChoiceRequirement {
  const options = itemsForPick(ctx.content, p.filter).map(item => {
    const w = item.weapon;
    const detail = w ? `${w.damage} ${w.damageType}${w.properties.length ? ` · ${w.properties.join(', ')}` : ''}` : brief(item.description);
    const prof = item.weapon ? hasWeaponProf(ctx, item.id) : true;
    return opt('item', item.id, item.name, ex(detail), {
      available: prof, reasons: prof ? [] : ['Você não tem proficiência com esta arma.'],
    });
  });
  return req(id, step, p.label, 1, 1, options, ctx.draft, ex('Escolha um item da lista.'));
}

export function buildRequirements(ctx: Ctx): ChoiceRequirement[] {
  const { draft, content, cls, race, subrace, background } = ctx;
  const out: ChoiceRequirement[] = [];

  // ── Classe: subclasse do 1º nível e opções de habilidades do 1º nível
  if (cls) {
    const subs = cls.subclassIds
      .map(id => content.subclasses.find(s => s.id === id))
      .filter((s): s is ContentSubclass => s !== undefined);
    const atLevel1 = subs.some(s => s.levels.some(l => l.level === 1));
    if (atLevel1) {
      const options = subs.map(s => opt('subclass', s.id, s.name, ex(s.description.slice(0, 220), s.description), { srd: isSrd(s) }));
      const r = req('class:subclass', 'class', 'Subclasse', 1, 1, options, draft,
        ex('Esta classe escolhe a especialização já no 1º nível.', 'Clérigos escolhem um domínio, feiticeiros uma origem e bruxos um patrono logo no começo.'));
      r.selectedIds = draft.subclassId ? [draft.subclassId] : [];
      out.push(r);
    }
    const level1 = [
      ...(cls.levels.find(l => l.level === 1)?.featureIds ?? []),
      ...(ctx.sub?.levels.find(l => l.level === 1)?.featureIds ?? []),
    ];
    for (const fid of level1) {
      const f = getFeature(content, fid);
      if (!f?.options) continue;
      const isExpertise = fid.includes('expertise');
      let items = f.options.items;
      if (isExpertise) {
        const prof = new Set<string>([...fixedSkills(ctx), ...sel(draft, 'class:skills'), ...sel(draft, 'race:skills'), ...sel(draft, 'background:skills'), ...sel(draft, 'background:replacement-skills')]);
        items = items.filter(o => prof.has(o.id) || (o.id === 'thieves-tools' && (cls.toolProf.includes('thieves-tools'))));
      }
      const options = items.map(o => opt('option', o.id, o.name, ex(o.description.slice(0, 220), o.description)));
      out.push(req(`feature:${fid}`, isExpertise ? 'skills' : 'class', f.name, f.options.choose, f.options.choose, options, draft,
        ex(isExpertise
          ? 'Dobra o bônus de proficiência em duas perícias que você já treinou.'
          : f.description.slice(0, 200), f.description)));
    }
  }

  // ── Raça
  if (race && race.subraceIds.length > 0) {
    const options = race.subraceIds
      .map(id => content.subraces.find(s => s.id === id))
      .filter((s): s is ContentSubrace => s !== undefined)
      .map(s => opt('subrace', s.id, s.name, ex(s.description.slice(0, 220), s.description), { srd: isSrd(s) }));
    const r = req('race:subrace', 'ancestry', 'Sub-raça', 1, 1, options, draft, ex('Variação da raça com um bônus a mais.'));
    r.selectedIds = draft.subraceId ? [draft.subraceId] : [];
    out.push(r);
  }
  const extra = raceExtra(race?.id ?? null, subrace?.id ?? null);
  if (extra.ancestryTraits.length > 0) {
    const options = extra.ancestryTraits.map(id => {
      const t = getTrait(content, id);
      return opt('trait', id, t?.name.replace(/^.*\((.*)\)$/, '$1') ?? id, ex('Define o tipo de dano do sopro e da resistência.', t?.description ?? ''));
    });
    out.push(req('race:ancestry', 'ancestry', 'Ancestral dracônico', 1, 1, options, draft,
      ex('Escolha a cor do dragão: ela define o elemento do seu sopro e a sua resistência.')));
  }
  const abilityRule = raceAbilityChoiceRule(race);
  if (abilityRule) {
    const options = ABILITIES.filter(ab => !abilityRule.exclude.includes(ab))
      .map(ab => opt('ability', ab, ABILITY_LABELS[ab], ex(`+${abilityRule.amount} em ${ABILITY_LABELS[ab]}.`)));
    out.push(req('race:abilities', 'abilities', `+${abilityRule.amount} em ${abilityRule.count} atributos`,
      abilityRule.count, abilityRule.count, options, draft, ex('Sua raça dá +1 em dois atributos à sua escolha (fora o Carisma).')));
  }

  // ── Perícias e idiomas
  const fixed = fixedSkills(ctx);
  if (cls) {
    const options = cls.skillChoices.from.map(s => {
      const o = skillOption(s);
      if (fixed.includes(s)) {
        o.available = false;
        o.reasons = ['Você já recebe esta perícia da raça ou do antecedente.'];
      }
      return o;
    });
    out.push(req('class:skills', 'skills', `Perícias de ${cls.name}`, cls.skillChoices.choose, cls.skillChoices.choose, options, draft,
      ex(`Escolha ${cls.skillChoices.choose} perícias da lista da classe.`, 'Perícia treinada soma o bônus de proficiência (+2) no teste.', ['pericia', 'proficiencia'])));
  }
  if (extra.skillChoices > 0) {
    const classPicked = sel(draft, 'class:skills');
    const options = SKILL_LIST.map(s => {
      const o = skillOption(s.id);
      if (fixed.includes(s.id) || classPicked.includes(s.id)) {
        o.available = false;
        o.reasons = ['Você já tem esta perícia.'];
      }
      return o;
    });
    out.push(req('race:skills', 'skills', 'Perícias da raça', extra.skillChoices, extra.skillChoices, options, draft,
      ex('Sua raça permite treinar perícias à sua escolha.', '', ['pericia'])));
  }
  if (extra.toolChoices.length > 0) {
    const options = extra.toolChoices.map(id => opt('tool', id, getItem(content, id)?.name ?? id, ex('Proficiência com estas ferramentas de artesão.')));
    out.push(req('race:tool', 'skills', 'Ferramenta de artesão', 1, 1, options, draft, ex('Seu povo ensinou um ofício.')));
  }
  // Duplicata entre raça e antecedente dá uma perícia substituta (2014).
  const overlaps = background?.skillProfs.filter(id => race?.skillProfs.includes(id)).length ?? 0;
  const skillGroups = [
    { id: 'background:skills', choose: background?.creation?.skillChoices?.choose ?? 0, from: background?.creation?.skillChoices?.from ?? [] },
    { id: 'background:replacement-skills', choose: overlaps, from: SKILL_LIST.map(s => s.id) },
  ];
  for (const group of skillGroups.filter(g => g.choose > 0)) {
    const occupied = new Set([...fixed, ...sel(draft, 'class:skills'), ...sel(draft, 'race:skills'),
      ...skillGroups.slice(0, skillGroups.indexOf(group)).flatMap(g => sel(draft, g.id))]);
    const from = group.from;
    const options = from.map(id => {
      const o = skillOption(id);
      if (occupied.has(id)) { o.available = false; o.reasons = ['Você já recebe esta perícia.']; }
      return o;
    });
    out.push(req(group.id, 'skills', group.id === 'background:skills' ? 'Perícias do antecedente' : 'Substituir perícia repetida', group.choose, group.choose, options, draft,
      ex('Escolha as perícias do antecedente e substitua as que já vieram da raça.')));
  }
  const toolKey = (id: string) => content.items.find(i => i.id === id || i.name.toLocaleLowerCase('pt-BR') === id.toLocaleLowerCase('pt-BR'))?.id ?? id.toLocaleLowerCase('pt-BR');
  const otherTools = new Set([...(cls?.toolProf ?? []), ...extra.tools, ...sel(draft, 'race:tool')].map(toolKey));
  const toolOverlap = background?.toolProfs.filter(id => otherTools.has(toolKey(id))).length ?? 0;
  const toolGroups = [
    { id: 'background:tools', choose: background?.creation?.toolChoices?.choose ?? 0, from: background?.creation?.toolChoices?.from ?? [] },
    { id: 'background:replacement-tools', choose: toolOverlap, from: content.items.filter(i => i.category === 'tool').map(i => i.id) },
  ];
  for (const group of toolGroups.filter(g => g.choose > 0)) {
    const from = group.from;
    const occupied = new Set([...otherTools, ...(background?.toolProfs ?? []).map(toolKey),
      ...toolGroups.slice(0, toolGroups.indexOf(group)).flatMap(g => sel(draft, g.id)).map(toolKey)]);
    const options = from.map(id => opt('tool', id, getItem(content, id)?.name ?? id, ex('Proficiência com esta ferramenta.'), {
      available: !occupied.has(toolKey(id)), reasons: occupied.has(toolKey(id)) ? ['Você já recebe esta ferramenta.'] : [],
    }));
    out.push(req(group.id, 'skills', group.id === 'background:tools' ? 'Ferramentas do antecedente' : 'Substituir ferramenta repetida', group.choose, group.choose, options, draft,
      ex('Escolha ferramentas distintas; uma proficiência repetida pode ser substituída.')));
  }
  const langCount = extra.extraLanguages + (background?.languages ?? 0) + (cls ? CLASS_EXTRA_LANGUAGES[cls.id] ?? 0 : 0);
  if (langCount > 0) {
    const known = knownLanguageIds(ctx);
    const options = LANGUAGES.map(l => {
      const o = opt('language', l.id, l.name, ex(l.exotic ? 'Idioma exótico.' : 'Idioma comum entre os povos.'));
      if (known.includes(l.id)) { o.available = false; o.reasons = ['Você já fala este idioma.']; }
      return o;
    });
    out.push(req('languages', 'skills', 'Idiomas', langCount, langCount, options, draft,
      ex(`Você aprende ${langCount} idioma(s) a mais.`, 'Raça, antecedente e algumas classes dão idiomas extras.')));
  }

  // ── Equipamento inicial (pacotes)
  if (cls) {
    const eq = CLASS_EQUIPMENT[cls.id];
    for (const choice of eq?.choices ?? []) {
      const id = `equipment:${choice.id}`;
      const options = choice.options.map(o => {
        const avail = packageOptionAvailable(ctx, o);
        return opt('package', o.id, o.label, ex(itemNames(ctx, o)), { available: avail.ok, reasons: avail.reason ? [avail.reason] : [] });
      });
      out.push(req(id, 'equipment', choice.label, 1, 1, options, draft, ex('Seu equipamento inicial vem de pacotes da classe.')));
      const chosen = choice.options.find(o => sel(draft, id).includes(o.id));
      for (const p of chosen?.picks ?? []) out.push(pickRequirement(ctx, `${id}:${chosen!.id}:${p.id}`, p, 'equipment'));
    }
    for (const p of eq?.fixedPicks ?? []) out.push(pickRequirement(ctx, `equipment:fixed:${p.id}`, p, 'equipment'));
  }
  if (background) {
    for (const choice of backgroundEquipment(background)?.choices ?? []) {
      const id = `equipment:bg:${choice.id}`;
      const options = choice.options.map(o => opt('package', o.id, o.label, ex(itemNames(ctx, o))));
      out.push(req(id, 'equipment', choice.label, 1, 1, options, draft, ex('Equipamento do antecedente.')));
      const chosen = choice.options.find(o => sel(draft, id).includes(o.id));
      for (const p of chosen?.picks ?? []) out.push(pickRequirement(ctx, `${id}:${chosen!.id}:${p.id}`, p, 'equipment'));
    }
    for (const p of backgroundEquipment(background)?.fixedPicks ?? []) {
      out.push(pickRequirement(ctx, `equipment:bg:${p.id}`, p, 'equipment'));
    }
  }

  // ── Magias
  if (cls) {
    const lvl1 = cls.levels.find(l => l.level === 1);
    const cantrips = lvl1?.cantripsKnown ?? 0;
    if (cantrips > 0) {
      out.push(req('spells:cantrips', 'spells', 'Truques', cantrips, cantrips, classSpells(content, cls.id, 0).map(spellOption), draft,
        ex(`Escolha ${cantrips} truques: magias que você usa à vontade.`, '', ['truque'])));
    }
    const sx = subclassExtra(ctx.sub?.id ?? null);
    if (cls.id === 'wizard') {
      out.push(req('spells:spellbook', 'spells', 'Grimório (magias de 1º círculo)', WIZARD_SPELLBOOK, WIZARD_SPELLBOOK,
        classSpells(content, cls.id, 1).map(spellOption), draft,
        ex('Seu grimório começa com 6 magias de 1º círculo.', 'O grimório guarda as magias que você sabe. Todo dia você prepara algumas delas.', ['espaco'])));
      const book = new Set(sel(draft, 'spells:spellbook'));
      const n = preparedCount(ctx);
      const options = classSpells(content, cls.id, 1).filter(s => book.has(s.id)).map(spellOption);
      out.push(req('spells:prepared', 'spells', 'Magias preparadas hoje', 1, n, options, draft,
        ex(`Prepare até ${n} magias do seu grimório.`, 'Inteligência + nível (mínimo 1). Você pode trocar depois de um descanso longo.', ['preparada'])));
    } else if (PREPARES_FROM_LIST.has(cls.id)) {
      const n = preparedCount(ctx);
      const always = new Set(sx.alwaysPrepared);
      const options = classSpells(content, cls.id, 1).filter(s => !always.has(s.id)).map(spellOption);
      out.push(req('spells:prepared', 'spells', 'Magias preparadas hoje', 1, n, options, draft,
        ex(`Prepare até ${n} magias da lista da classe.`, 'Sabedoria + nível (mínimo 1). A lista inteira fica disponível: você troca as preparadas depois de um descanso longo.', ['preparada'])));
    } else if ((lvl1?.spellsKnown ?? 0) > 0) {
      const n = lvl1!.spellsKnown!;
      const base = classSpells(content, cls.id, 1);
      const expanded = sx.expandedSpells
        .map(id => content.spells.find(s => s.id === id))
        .filter((s): s is Spell => s !== undefined && !base.some(b => b.id === s.id));
      out.push(req('spells:known', 'spells', 'Magias conhecidas (1º círculo)', n, n, [...base, ...expanded].map(spellOption), draft,
        ex(`Escolha ${n} magias de 1º círculo. Elas ficam sempre prontas.`, 'Você troca uma delas quando sobe de nível.', ['espaco'])));
    }
  }
  if (extra.cantripFromClass) {
    const classPicked = new Set(sel(draft, 'spells:cantrips'));
    const options = classSpells(content, extra.cantripFromClass, 0).map(s => {
      const o = spellOption(s);
      if (classPicked.has(s.id)) { o.available = false; o.reasons = ['Você já escolheu este truque na classe.']; }
      return o;
    });
    out.push(req('race:cantrip', 'spells', 'Truque da raça (lista de mago)', 1, 1, options, draft,
      ex('Seu sangue élfico dá um truque de mago. Ele usa Inteligência.', '', ['truque'])));
  }

  // ── Detalhes: alinhamento (uma escolha, sempre)
  out.push(req('details:alignment', 'details', 'Alinhamento', 1, 1,
    ALIGNMENTS.map(a => opt('option', a.id, a.name, ex(a.short))), draft,
    ex('A bússola moral do herói: como ele costuma agir.', 'Não é uma prisão: serve de guia para interpretar. Personagens mudam com a história. Na dúvida, Neutro ou um dos "Bons" combinam com a maioria das mesas.')));

  return out;
}
