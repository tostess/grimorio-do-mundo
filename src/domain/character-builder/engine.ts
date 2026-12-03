import { backgroundProblems } from '../../rules/backgroundCreation.ts';
// Motor do guia de criação (nível 1). Determinístico e puro: mesma entrada, mesmo resultado.
// Fonte única dos números: a calculadora da ficha (applyBuild/computeDerived), chamada via materialize.
import {
  ABILITIES, ABILITY_LABELS, ABILITY_SHORT, abilityMod, formatMod, SKILL_LIST,
  createNewCharacter, defaultBuild,
  type Ability5e, type Character, type CharacterAbilities,
} from '../../types/character.ts';
import {
  getBackground, getClass, getFeature, getItem, getRace, getSubclass, getSubrace, getTrait, type Content,
} from '../../rules/content.ts';
import { computeDerived } from '../../rules/engine.ts';
import { spellCastRolls } from '../../session/spellCast.ts';
import {
  POINT_BUY_BUDGET, POINT_BUY_COST, POINT_BUY_MAX, POINT_BUY_MIN, STANDARD_ARRAY,
} from '../../data/character-builder/abilityMethods.ts';
import { BACKGROUND_GUIDE, CLASS_GUIDE, GOALS, RACE_GUIDE } from '../../data/character-builder/guide.ts';
import { raceExtra, subclassExtra } from '../../data/character-builder/raceExtras.ts';
import { rankRaces, rankSubraces } from './ranking.ts';
import {
  BUILDER_SCHEMA_VERSION, EMPTY_STORY, STEPS,
  type BuilderChange, type BuilderChoiceChange, type BuilderDraft, type BuilderIssue, type BuilderOption,
  type ChoiceRequirement, type Comparison, type EvaluateResult, type FinalizeResult, type FirstTurnEntry,
  type FutureGain, type Gain, type Impact, type Recommendation, type TablePolicy,
} from './contract.ts';
import { backgroundCoverage, catalogVersion, classCoverage, isSrd, LIBRARY_SOURCE } from './catalog.ts';
import { materialize, equipmentGrants } from './materialize.ts';
import { brief, buildRequirements, ex, fixedSkills, opt, skillLabel, type Ctx } from './requirements.ts';

export { createPolicy, catalogVersion, parsePolicy } from './catalog.ts';

const MAX_NAME = 80;
const MAX_CONCEPT = 600;
const MAX_STORY = 1000;
const STORY_FIELDS = ['personality', 'ideals', 'bonds', 'flaws', 'appearance'] as const;

export function newDraft(policy: TablePolicy, content: Content, draftId: string): BuilderDraft {
  return {
    schemaVersion: BUILDER_SCHEMA_VERSION, draftId, revision: 0, ruleset: 'dnd5e-2014',
    policyVersion: policy.policyVersion, catalogVersion: catalogVersion(content), currentStep: 'idea',
    name: '', goal: null, concept: '', classId: null, subclassId: null, raceId: null, subraceId: null,
    backgroundId: null, baseAbilities: null, selections: {}, parked: {}, story: { ...EMPTY_STORY },
  };
}

// ── Contexto ──────────────────────────────────────────────────────────────────

function finalAbilities(draft: BuilderDraft, content: Content): CharacterAbilities | null {
  if (!draft.baseAbilities) return null;
  const char = createNewCharacter('');
  char.build = {
    ...defaultBuild(), raceId: draft.raceId, subraceId: draft.subraceId, baseAbilities: { ...draft.baseAbilities },
    raceAbilityChoices: (draft.selections['race:abilities'] ?? []) as Ability5e[],
  };
  return computeDerived(char, content).abilities;
}

function makeCtx(draft: BuilderDraft, content: Content): Ctx {
  const cls = getClass(content, draft.classId);
  const subRaw = getSubclass(content, draft.subclassId);
  const race = getRace(content, draft.raceId);
  const subraceRaw = getSubrace(content, draft.subraceId);
  return {
    draft, content, cls,
    sub: subRaw && subRaw.classId === cls?.id ? subRaw : undefined,
    race,
    subrace: subraceRaw && subraceRaw.raceId === race?.id ? subraceRaw : undefined,
    background: getBackground(content, draft.backgroundId),
    abilities: finalAbilities(draft, content),
  };
}

// ── Reconciliação: escolhas inválidas saem do rascunho efetivo e ficam guardadas ──

function addChange(changes: Map<string, BuilderChange>, id: string, removed: string[], restored: string[], kept: string[], reason: string) {
  const prev = changes.get(id);
  if (prev) {
    prev.removedIds = [...new Set([...prev.removedIds, ...removed])].filter(x => !restored.includes(x));
    prev.restoredIds = [...new Set([...prev.restoredIds, ...restored])].filter(x => !removed.includes(x));
    prev.keptIds = kept;
    return;
  }
  changes.set(id, { requirementId: id, keptIds: kept, removedIds: removed, restoredIds: restored, reason });
}

const unique = (xs: string[]) => [...new Set(xs)];

function reconcile(input: BuilderDraft, content: Content): { draft: BuilderDraft; ctx: Ctx; requirements: ChoiceRequirement[]; changes: BuilderChange[] } {
  let draft: BuilderDraft = { ...input, selections: { ...input.selections }, parked: { ...input.parked } };
  const changes = new Map<string, BuilderChange>();
  let ctx = makeCtx(draft, content);
  let requirements = buildRequirements(ctx);
  for (let round = 0; round < 6; round++) {
    let changed = false;
    const reqIds = new Set(requirements.map(r => r.id));

    // Subclasse e sub-raça vivem em campos próprios do rascunho
    for (const [reqId, field] of [['class:subclass', 'subclassId'], ['race:subrace', 'subraceId']] as const) {
      const r = requirements.find(x => x.id === reqId);
      const current = draft[field];
      const valid = new Set(r ? r.options.filter(o => o.available).map(o => o.ref.id) : []);
      if (current && !valid.has(current)) {
        draft = { ...draft, [field]: null, parked: { ...draft.parked, [reqId]: unique([...(draft.parked[reqId] ?? []), current]) } };
        addChange(changes, reqId, [current], [], [], r ? 'Não vale com a escolha atual.' : 'Não existe com a escolha atual; fica guardada se você voltar.');
        changed = true;
      } else if (!current && r) {
        const back = (draft.parked[reqId] ?? []).find(id => valid.has(id));
        if (back) {
          draft = { ...draft, [field]: back, parked: { ...draft.parked, [reqId]: (draft.parked[reqId] ?? []).filter(x => x !== back) } };
          addChange(changes, reqId, [], [back], [back], 'Escolha anterior voltou a valer.');
          changed = true;
        }
      }
    }

    for (const r of requirements) {
      if (r.id === 'class:subclass' || r.id === 'race:subrace') continue;
      const valid = new Set(r.options.filter(o => o.available).map(o => o.ref.id));
      const cur = unique(draft.selections[r.id] ?? []);
      const keep = cur.filter(id => valid.has(id));
      const removed = cur.filter(id => !valid.has(id));
      const parked = draft.parked[r.id] ?? [];
      const room = Math.max(0, r.max - keep.length);
      const restored = parked.filter(id => valid.has(id) && !keep.includes(id)).slice(0, room);
      if (removed.length === 0 && restored.length === 0) continue;
      const next = [...keep, ...restored];
      draft = {
        ...draft,
        selections: { ...draft.selections, [r.id]: next },
        parked: { ...draft.parked, [r.id]: unique([...parked.filter(id => !restored.includes(id)), ...removed]) },
      };
      addChange(changes, r.id, removed, restored, next,
        removed.length > 0 ? 'Deixou de valer com as escolhas atuais (guardada para se você voltar).' : 'Escolha anterior voltou a valer.');
      changed = true;
    }

    // Escolhas de requisitos que não existem mais (ex.: magias depois de trocar mago por guerreiro)
    for (const [key, ids] of Object.entries(draft.selections)) {
      if (reqIds.has(key)) continue;
      const selections = { ...draft.selections };
      delete selections[key];
      draft = { ...draft, selections };
      if (ids.length > 0) {
        draft = { ...draft, parked: { ...draft.parked, [key]: unique([...(draft.parked[key] ?? []), ...ids]) } };
        addChange(changes, key, ids, [], [], 'Esta escolha não existe com as escolhas atuais; fica guardada se você voltar.');
      }
      changed = true;
    }

    for (const [key, ids] of Object.entries(draft.parked)) {
      if (ids.length === 0) {
        const parkedNext = { ...draft.parked };
        delete parkedNext[key];
        draft = { ...draft, parked: parkedNext };
      }
    }

    if (!changed) break;
    ctx = makeCtx(draft, content);
    requirements = buildRequirements(ctx);
  }
  for (const r of requirements) {
    if (r.id === 'class:subclass') r.selectedIds = draft.subclassId ? [draft.subclassId] : [];
    else if (r.id === 'race:subrace') r.selectedIds = draft.subraceId ? [draft.subraceId] : [];
    else r.selectedIds = [...(draft.selections[r.id] ?? [])];
    const n = r.selectedIds.length;
    r.status = n > r.max ? 'invalid' : n < r.min ? 'missing' : 'complete';
  }
  return { draft, ctx, requirements, changes: [...changes.values()].filter(c => c.removedIds.length + c.restoredIds.length > 0) };
}

// ── Atributos ─────────────────────────────────────────────────────────────────

export function pointBuyCost(base: CharacterAbilities): number | null {
  let total = 0;
  for (const ab of ABILITIES) {
    const v = base[ab];
    if (!Number.isInteger(v) || v < POINT_BUY_MIN || v > POINT_BUY_MAX) return null;
    total += POINT_BUY_COST[v];
  }
  return total;
}

function abilityIssues(draft: BuilderDraft, policy: TablePolicy): BuilderIssue[] {
  const base = draft.baseAbilities;
  const issue = (code: string, severity: BuilderIssue['severity'], message: string, correction: string | null = null): BuilderIssue =>
    ({ code, severity, step: 'abilities', requirementId: null, message, correction });
  if (!base) return [issue('abilities:missing', 'error', 'Distribua os atributos.', 'Use "Sugerir pela classe" para começar.')];
  if (ABILITIES.some(ab => !Number.isInteger(base[ab]))) return [issue('abilities:invalid', 'error', 'Atributo com valor inválido.')];
  // 0 = ainda sem valor (distribuição pela metade)
  const empty = ABILITIES.filter(ab => base[ab] === 0);
  if (empty.length > 0) return [issue('abilities:incomplete', 'error', `Falta dar valor a: ${empty.map(ab => ABILITY_LABELS[ab]).join(', ')}.`)];
  if (policy.abilityMethod === 'standard_array') {
    const sorted = ABILITIES.map(ab => base[ab]).sort((a, b) => b - a);
    if (sorted.join(',') !== [...STANDARD_ARRAY].join(',')) {
      return [issue('abilities:standard-array', 'error', 'Use cada valor do conjunto padrão (15, 14, 13, 12, 10, 8) exatamente uma vez.')];
    }
    return [];
  }
  const cost = pointBuyCost(base);
  if (cost === null) return [issue('abilities:point-buy-range', 'error', `Na compra de pontos cada atributo vai de ${POINT_BUY_MIN} a ${POINT_BUY_MAX} (antes da raça).`)];
  if (cost > POINT_BUY_BUDGET) return [issue('abilities:point-buy-over', 'error', `Você gastou ${cost} de ${POINT_BUY_BUDGET} pontos.`, 'Baixe algum atributo.')];
  if (cost < POINT_BUY_BUDGET) return [issue('abilities:point-buy-left', 'hint', `Sobram ${POINT_BUY_BUDGET - cost} pontos para gastar.`)];
  return [];
}

// ── Avaliação ─────────────────────────────────────────────────────────────────

function classOptions(content: Content): BuilderOption[] {
  return content.classes.map(cls => {
    const g = CLASS_GUIDE[cls.id];
    const coverage = classCoverage(cls);
    const o = opt('class', cls.id, cls.name, ex(g?.summary ?? `Dado de vida d${cls.hitDie}.`, g ? `${g.strengths.join('. ')}.` : ''), {
      srd: isSrd(cls), available: coverage === 'validated',
      reasons: coverage === 'validated' ? [] : isSrd(cls) ? ['O guia ainda não tem dados de nível 1 desta classe.'] : undefined,
    });
    o.coverage = coverage;
    return o;
  });
}

function raceOptions(content: Content): BuilderOption[] {
  return content.races.map(r => {
    const g = RACE_GUIDE[r.id];
    return opt('race', r.id, r.name, ex(g?.short ?? r.description.slice(0, 200), g ? `${g.good} ${g.watch}` : r.description), { srd: isSrd(r) });
  });
}

function subraceOptions(ctx: Ctx): BuilderOption[] {
  if (!ctx.race) return [];
  return ctx.race.subraceIds
    .map(id => ctx.content.subraces.find(s => s.id === id))
    .filter(s => s !== undefined)
    .map(s => opt('subrace', s!.id, s!.name, ex(s!.description.slice(0, 200), s!.description), { srd: isSrd(s) }));
}

function subclassOptions(ctx: Ctx): BuilderOption[] {
  if (!ctx.cls) return [];
  return ctx.cls.subclassIds
    .map(id => ctx.content.subclasses.find(s => s.id === id))
    .filter(s => s !== undefined)
    .map(s => opt('subclass', s!.id, s!.name, ex(s!.description.slice(0, 200), s!.description), { srd: isSrd(s) }));
}

function backgroundOptions(content: Content, policy: TablePolicy): BuilderOption[] {
  return content.backgrounds.map(b => {
    const coverage = backgroundCoverage(content, b.id);
    const skills = b.skillProfs.map(skillLabel).join(' e ');
    const reasons = backgroundProblems(content, b);
    if (!policy.allowedSources.includes(isSrd(b) ? 'srd-5.1' : LIBRARY_SOURCE)) reasons.push('A regra desta mesa não permite esta fonte. Peça ao mestre uma reserva com a Biblioteca liberada.');
    const o = opt('background', b.id, b.name, ex(BACKGROUND_GUIDE[b.id] ?? `Perícias: ${skills}.`, `${b.featureName}: ${b.featureDescription}`), {
      srd: isSrd(b), available: coverage === 'validated' && reasons.length === 0, reasons,
    });
    o.coverage = coverage;
    return o;
  });
}

function words(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

function recommend(draft: BuilderDraft, options: BuilderOption[]): Recommendation[] {
  const concept = words(draft.concept);
  const scored = options.filter(o => o.available).map(o => {
    const g = CLASS_GUIDE[o.ref.id];
    const reasons: string[] = [];
    let score = 0;
    if (g && draft.goal) {
      const s = g.goals[draft.goal] ?? 0;
      score += s;
      const goal = GOALS.find(x => x.id === draft.goal);
      if (s >= 6 && goal && draft.goal !== 'unsure') reasons.push(`Bom para "${goal.label.toLowerCase()}".${g.strengths[0] ? ` Destaque: ${lowerFirst(g.strengths[0].replace(/\.$/, ''))}.` : ''}`);
    }
    const hits = g ? g.keywords.filter(k => concept.includes(words(k))) : [];
    if (hits.length > 0) {
      score += 4 * hits.length;
      reasons.push(`Combina com o que você escreveu: "${hits.slice(0, 2).join('", "')}".`);
    }
    if (g && g.complexity === 'simples' && draft.goal === 'unsure') reasons.push('Simples para começar: poucas regras para lembrar no turno.');
    if (g && reasons.length > 0) reasons.push(`Complexidade ${g.complexity}.`);
    return { o, score, reasons };
  }).filter(x => x.score > 0);
  scored.sort((a, b) => b.score - a.score || a.o.ref.id.localeCompare(b.o.ref.id));
  return scored.slice(0, 3).map((x, i) => ({ ref: x.o.ref, rank: i + 1, reasons: x.reasons.length ? x.reasons : [`Complexidade ${CLASS_GUIDE[x.o.ref.id]?.complexity ?? 'média'}.`] }));
}

function comparisons(options: BuilderOption[]): Comparison[] {
  return options.filter(o => CLASS_GUIDE[o.ref.id]).map(o => {
    const g = CLASS_GUIDE[o.ref.id];
    return { ref: o.ref, name: o.name, strengths: g.strengths, management: g.management, typicalTurn: g.typicalTurn, whenOther: g.whenOther };
  });
}

function gains(ctx: Ctx): { automatic: Gain[]; future: FutureGain[] } {
  const { content, cls, sub, race, subrace, background } = ctx;
  const automatic: Gain[] = [];
  const push = (kind: Gain['ref']['kind'], id: string, name: string, from: string, short: string, detail = '') =>
    automatic.push({ ref: { kind, id }, name, from, explanation: ex(short, detail) });
  if (cls) {
    push('class', cls.id, `Salvaguardas: ${cls.savingThrows.map(a => ABILITY_LABELS[a]).join(' e ')}`, cls.name, 'Você soma +2 nessas resistências.');
    const armor = cls.armorProf.map(a => ({ light: 'leves', medium: 'médias', heavy: 'pesadas', shield: 'escudos' } as Record<string, string>)[a] ?? a);
    push('class', `${cls.id}:armor`, armor.length ? `Armaduras: ${armor.join(', ')}` : 'Sem armaduras', cls.name, 'O que você pode vestir sem penalidade.');
    for (const fid of cls.levels.find(l => l.level === 1)?.featureIds ?? []) {
      const f = getFeature(content, fid);
      if (f) push('feature', f.id, f.name, cls.name, brief(f.description), f.description);
    }
  }
  if (sub) {
    for (const fid of sub.levels.find(l => l.level === 1)?.featureIds ?? []) {
      const f = getFeature(content, fid);
      if (f) push('feature', f.id, f.name, sub.name, brief(f.description), f.description);
    }
    for (const sid of subclassExtra(sub.id).alwaysPrepared) {
      const s = content.spells.find(x => x.id === sid);
      if (s) push('spell', sid, s.name, sub.name, 'Sempre preparada; não conta no limite.');
    }
  }
  for (const tid of [...(race?.traitIds ?? []), ...(subrace?.traitIds ?? [])]) {
    const t = getTrait(content, tid);
    if (t) push('trait', t.id, t.name, subrace && subrace.traitIds.includes(tid) ? subrace.name : race!.name, brief(t.description), t.description);
  }
  for (const sid of raceExtra(race?.id ?? null, subrace?.id ?? null).cantrips) {
    const s = content.spells.find(x => x.id === sid);
    if (s) push('spell', sid, s.name, race?.name ?? '', 'Truque concedido pela raça.');
  }
  for (const s of fixedSkills(ctx)) push('skill', s, skillLabel(s), background?.skillProfs.includes(s) ? background.name : race?.name ?? '', 'Perícia treinada automaticamente.');
  if (background?.featureName) push('background', background.id, background.featureName, background.name, brief(background.featureDescription), background.featureDescription);

  const future: FutureGain[] = [];
  if (cls) {
    for (const l of cls.levels.filter(x => x.level >= 2 && x.level <= 4)) {
      for (const fid of l.featureIds) {
        const f = getFeature(content, fid);
        if (f) future.push({ ref: { kind: 'feature', id: f.id }, name: f.name, level: l.level, explanation: ex(brief(f.description)) });
      }
      if (l.asi) future.push({ ref: { kind: 'feature', id: `asi-${l.level}` }, name: 'Aumento de atributo ou talento', level: l.level, explanation: ex('+2 em um atributo, +1 em dois, ou um talento.') });
    }
    const subLevel = Math.min(...content.subclasses.filter(s => s.classId === cls.id).flatMap(s => s.levels.map(l => l.level)), 99);
    if (subLevel > 1 && subLevel < 99) future.push({ ref: { kind: 'subclass', id: cls.id }, name: 'Escolha de subclasse', level: subLevel, explanation: ex('Especialização da classe, liberada depois.') });
  }
  future.sort((a, b) => a.level - b.level);
  return { automatic, future };
}

function hints(ctx: Ctx, preview: Character | null): BuilderIssue[] {
  const out: BuilderIssue[] = [];
  const { cls, abilities, content } = ctx;
  if (cls && abilities) {
    const g = CLASS_GUIDE[cls.id];
    const key = g?.keyAbilities[0];
    if (key && abilityMod(abilities[key]) < 2) {
      out.push({
        code: 'hint:key-ability', severity: 'hint', step: 'abilities', requirementId: null,
        message: `${ABILITY_LABELS[key]} é o atributo mais importante para ${cls.name} e está com ${formatMod(abilityMod(abilities[key]))}.`,
        correction: `Coloque o 15 em ${ABILITY_SHORT[key]} (é uma dica, não uma regra).`,
      });
    }
  }
  if (preview) {
    const equipped = preview.inventory.filter(i => i.equipped).map(i => getItem(content, i.itemId)).filter(i => i !== undefined);
    const hasShield = equipped.some(i => i!.armor?.group === 'shield');
    const twoHanded = equipped.find(i => i!.weapon?.properties.includes('two-handed'));
    if (hasShield && twoHanded) {
      out.push({
        code: 'warning:hands', severity: 'warning', step: 'equipment', requirementId: null,
        message: `${twoHanded.name} precisa das duas mãos, e o escudo ocupa uma.`,
        correction: 'No combate, use uma arma de uma mão com o escudo, ou guarde o escudo para usar a arma de duas mãos.',
      });
    }
    for (const it of equipped) {
      const armor = it!.armor;
      if (armor && armor.strMin > 0 && preview.abilities.str < armor.strMin) {
        out.push({
          code: 'warning:armor-strength', severity: 'warning', step: 'equipment', requirementId: null,
          message: `${it!.name} exige Força ${armor.strMin}; com Força ${preview.abilities.str} seu deslocamento cai 3 m.`,
          correction: 'Escolha outra armadura do pacote ou aumente a Força.',
        });
      }
    }
  }
  return out;
}

function firstTurn(preview: Character | null): FirstTurnEntry[] {
  if (!preview) return [];
  const meters = String(Math.round(preview.speed * 0.3 * 10) / 10).replace('.', ',');
  const out: FirstTurnEntry[] = [{
    action: 'move', label: `Mover até ${meters} m`, available: true, rolls: [],
    explanation: ex('Você pode andar antes e depois da ação, somando até o seu deslocamento.', '', ['acao']),
  }];
  for (const a of preview.attacks.slice(0, 3)) {
    out.push({
      action: 'attack', label: `Atacar com ${a.name}`, available: true,
      rolls: [{ label: `${a.name} — ataque`, notation: `1d20${a.bonus}` }, ...(a.damage ? [{ label: `${a.name} — dano`, notation: a.damage }] : [])],
      explanation: ex(`Role 1d20${a.bonus}. Se o total igualar ou passar a CA do alvo, role ${a.damage} de dano ${a.damageType}.`, a.notes, ['ca', 'acao']),
    });
  }
  const spellCtx = {
    level: 1, spellAttackBonus: preview.spellAttackBonus, spellSaveDC: preview.spellSaveDC,
    spellMod: preview.spellcastingAbility ? abilityMod(preview.abilities[preview.spellcastingAbility]) : 0,
  };
  for (const s of preview.spells.filter(x => x.level === 0 && (x.attack !== 'none' || x.save || x.damage)).slice(0, 2)) {
    const plan = spellCastRolls(s, 0, spellCtx);
    out.push({
      action: 'cast', label: `Conjurar ${s.name} (truque)`, available: true, rolls: plan.rolls,
      explanation: ex(`${plan.announce}. Truque não gasta espaço de magia.`, s.description, ['truque', 'acao']),
    });
  }
  const leveled = preview.spells.filter(x => x.level === 1 && x.prepared);
  if (leveled.length > 0) {
    out.push({
      action: 'cast', label: `Conjurar magia de 1º círculo (${leveled.slice(0, 3).map(x => x.name).join(', ')}…)`, available: preview.spellSlots[1].max > 0,
      rolls: [], explanation: ex(`Gasta 1 dos seus ${preview.spellSlots[1].max} espaço(s). No treino nada é gasto.`, '', ['espaco']),
    });
  }
  const bonus: Record<string, string> = {
    'second-wind': 'Retomar o Fôlego (ação bônus): recupera 1d10 + 1 PV, uma vez por descanso curto.',
    rage: 'Fúria (ação bônus): mais dano e resistência a dano físico.',
    bardic: 'Inspiração de Bardo (ação bônus): um aliado ganha um d6 para somar a um teste.',
  };
  for (const r of preview.classResources) {
    if (r.autoId && bonus[r.autoId]) {
      out.push({
        action: 'bonus', label: r.name, available: true,
        rolls: r.autoId === 'second-wind' ? [{ label: 'Retomar o Fôlego — cura', notation: '1d10+1' }] : [],
        explanation: ex(bonus[r.autoId], '', ['acao']),
      });
    }
  }
  out.push({
    action: 'help', label: 'Ajudar um aliado', available: true, rolls: [],
    explanation: ex('Um aliado ganha vantagem no próximo teste ou ataque.', 'Só vale se a situação permitir: para ajudar num ataque, o inimigo precisa estar a até 1,5 m de você.', ['vantagem', 'acao']),
  });
  return out;
}

function requirementIssues(reqs: ChoiceRequirement[]): BuilderIssue[] {
  return reqs.flatMap((r): BuilderIssue[] => {
    if (r.status === 'missing') {
      const left = r.min - r.selectedIds.length;
      return [{ code: 'requirement:missing', severity: 'error', step: r.step, requirementId: r.id,
        message: `${r.title}: falta escolher ${left}.`, correction: null }];
    }
    if (r.status === 'invalid') {
      return [{ code: 'requirement:too-many', severity: 'error', step: r.step, requirementId: r.id,
        message: `${r.title}: o máximo agora é ${r.max} (você tem ${r.selectedIds.length}).`, correction: `Desmarque ${r.selectedIds.length - r.max}.` }];
    }
    if (r.id === 'spells:prepared' && r.selectedIds.length < r.max) {
      return [{ code: 'hint:prepare-more', severity: 'hint', step: r.step, requirementId: r.id,
        message: `Você pode preparar mais ${r.max - r.selectedIds.length} magia(s).`, correction: null }];
    }
    return [];
  });
}

export function evaluateBuilder(
  request: { requestId: string; draft: BuilderDraft; policy: TablePolicy },
  content: Content,
): EvaluateResult {
  const { policy } = request;
  const input = sanitizeDraft(request.draft);
  const { draft: reconciled, ctx, requirements, changes } = reconcile(input, content);
  const draft = { ...reconciled, policyVersion: policy.policyVersion, catalogVersion: catalogVersion(content) };
  const cOptions = classOptions(content);
  const preview = ctx.cls ? materialize({ ...ctx, draft }) : null;
  const issues: BuilderIssue[] = [];
  const top = (code: string, step: BuilderIssue['step'], message: string) =>
    issues.push({ code, severity: 'error', step, requirementId: null, message, correction: null });
  if (!policy.creationAllowed) top('policy:closed', 'idea', 'O mestre ainda não liberou a criação desta ficha.');
  if (!draft.name.trim()) top('name:missing', 'idea', 'Dê um nome ao personagem.');
  if (!draft.classId) top('class:missing', 'class', 'Escolha uma classe.');
  else if (!cOptions.find(o => o.ref.id === draft.classId)?.available) top('class:unavailable', 'class', 'Esta classe não pode ser concluída pelo guia.');
  if (!draft.raceId) top('race:missing', 'ancestry', 'Escolha uma raça.');
  else if (!isSrd(ctx.race)) top('race:unavailable', 'ancestry', 'Esta raça é só referência no guia.');
  const bOptions = backgroundOptions(content, policy);
  if (!draft.backgroundId) top('background:missing', 'background', 'Escolha um antecedente.');
  else if (!bOptions.find(o => o.ref.id === draft.backgroundId)?.available) top('background:unavailable', 'background', bOptions.find(o => o.ref.id === draft.backgroundId)?.reasons.join(' ') || 'Antecedente não encontrado na Biblioteca.');
  issues.push(...abilityIssues(draft, policy), ...requirementIssues(requirements), ...hints(ctx, preview));
  const g = gains(ctx);
  const hasError = issues.some(i => i.severity === 'error');
  return {
    schemaVersion: 1, requestId: request.requestId, evaluatedRevision: draft.revision,
    policyVersion: policy.policyVersion, catalogVersion: draft.catalogVersion,
    status: !policy.creationAllowed ? 'unavailable' : hasError ? 'incomplete' : 'ready',
    draft,
    classOptions: cOptions, subclassOptions: subclassOptions(ctx), raceOptions: raceOptions(content),
    subraceOptions: subraceOptions(ctx), backgroundOptions: bOptions,
    requirements, automaticGains: g.automatic, futureGains: g.future,
    recommendations: recommend(draft, cOptions), comparisons: comparisons(cOptions),
    raceRanking: rankRaces(content, draft.classId), subraceRanking: rankSubraces(content, draft.classId, draft.raceId),
    issues, changes, preview, impacts: [], firstTurn: firstTurn(preview),
    canSubmit: !hasError && policy.creationAllowed,
  };
}

// ── Mudanças ──────────────────────────────────────────────────────────────────

const IMPACT_FIELDS: { field: string; label: string; read: (c: Character) => number | string | null }[] = [
  { field: 'hpMax', label: 'PV máximo', read: c => c.hpMax },
  { field: 'armorClass', label: 'CA', read: c => c.armorClass },
  { field: 'initiative', label: 'Iniciativa', read: c => formatMod(c.initiative) },
  { field: 'speed', label: 'Deslocamento (pés)', read: c => c.speed },
  { field: 'spellSaveDC', label: 'CD de magia', read: c => c.spellSaveDC || null },
  { field: 'spellAttackBonus', label: 'Ataque mágico', read: c => (c.spellSaveDC ? formatMod(c.spellAttackBonus) : null) },
  ...ABILITIES.map(ab => ({ field: `ability:${ab}`, label: ABILITY_LABELS[ab], read: (c: Character) => c.abilities[ab] })),
  { field: 'attack', label: 'Primeiro ataque', read: c => (c.attacks[0] ? `${c.attacks[0].name} ${c.attacks[0].bonus} · ${c.attacks[0].damage}` : null) },
];

function impacts(before: Character | null, after: Character | null): Impact[] {
  if (!before || !after) return [];
  return IMPACT_FIELDS
    .map(f => ({ field: f.field, label: f.label, before: f.read(before), after: f.read(after) }))
    .filter(i => i.before !== i.after);
}

function cleanText(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

function cleanId(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= 100 ? v : null;
}

function cleanStory(v: unknown): BuilderDraft['story'] {
  const o = (typeof v === 'object' && v !== null && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const t = (f: typeof STORY_FIELDS[number]) => cleanText(o[f], MAX_STORY);
  return { personality: t('personality'), ideals: t('ideals'), bonds: t('bonds'), flaws: t('flaws'), appearance: t('appearance') };
}

// Rascunho vindo de armazenamento ou rede: só o formato conhecido entra (nada de números derivados)
export function sanitizeDraft(raw: unknown): BuilderDraft {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const ids = (v: unknown): string[] => (Array.isArray(v) ? unique(v.filter((x): x is string => typeof x === 'string' && x.length <= 100)).slice(0, 40) : []);
  const record = (v: unknown): Record<string, string[]> => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>).slice(0, 80)) if (k.length <= 120) out[k] = ids(val);
    return out;
  };
  let base: CharacterAbilities | null = null;
  if (typeof r.baseAbilities === 'object' && r.baseAbilities !== null) {
    const b = r.baseAbilities as Record<string, unknown>;
    if (ABILITIES.every(ab => typeof b[ab] === 'number' && Number.isInteger(b[ab]) && (b[ab] as number) >= 0 && (b[ab] as number) <= 30)) {
      base = Object.fromEntries(ABILITIES.map(ab => [ab, b[ab] as number])) as CharacterAbilities;
    }
  }
  const goal = ['protect', 'magic', 'investigate', 'social', 'unsure'].includes(r.goal as string) ? r.goal as BuilderDraft['goal'] : null;
  return {
    schemaVersion: 1,
    draftId: cleanId(r.draftId) ?? 'draft',
    revision: typeof r.revision === 'number' && Number.isInteger(r.revision) && r.revision >= 0 ? r.revision : 0,
    ruleset: 'dnd5e-2014',
    policyVersion: cleanText(r.policyVersion, 200),
    catalogVersion: cleanText(r.catalogVersion, 200),
    currentStep: STEPS.includes(r.currentStep as typeof STEPS[number]) ? r.currentStep as BuilderDraft['currentStep'] : 'idea',
    name: cleanText(r.name, MAX_NAME),
    goal,
    concept: cleanText(r.concept, MAX_CONCEPT),
    classId: cleanId(r.classId), subclassId: cleanId(r.subclassId),
    raceId: cleanId(r.raceId), subraceId: cleanId(r.subraceId), backgroundId: cleanId(r.backgroundId),
    baseAbilities: base,
    selections: record(r.selections),
    parked: record(r.parked),
    story: cleanStory(r.story),
  };
}

function apply(draft: BuilderDraft, change: BuilderChoiceChange): BuilderDraft {
  switch (change.kind) {
    case 'name': return { ...draft, name: cleanText(change.value, MAX_NAME) };
    case 'concept': return { ...draft, concept: cleanText(change.value, MAX_CONCEPT) };
    case 'goal': return { ...draft, goal: change.value };
    case 'class': return { ...draft, classId: change.id };
    case 'subclass': return { ...draft, subclassId: change.id };
    case 'race': return { ...draft, raceId: change.id };
    case 'subrace': return { ...draft, subraceId: change.id };
    case 'background': return { ...draft, backgroundId: change.id };
    case 'abilities': return { ...draft, baseAbilities: change.value ? { ...change.value } : null };
    case 'step': return { ...draft, currentStep: change.value };
    case 'story':
      return STORY_FIELDS.includes(change.field) ? { ...draft, story: { ...draft.story, [change.field]: cleanText(change.value, MAX_STORY) } } : draft;
    case 'select': {
      // Escolha ativa do jogador: o que estava guardado para este requisito deixa de voltar sozinho
      const parked = { ...draft.parked };
      const selections = { ...draft.selections };
      const prefix = `${change.requirementId}:`;
      if (change.requirementId.startsWith('equipment:') && (draft.selections[change.requirementId] ?? []).join() !== change.ids.join()) {
        for (const key of new Set([...Object.keys(selections), ...Object.keys(parked)])) {
          if (key.startsWith(prefix)) { delete selections[key]; delete parked[key]; }
        }
      }
      delete parked[change.requirementId];
      return { ...draft, selections: { ...selections, [change.requirementId]: unique(change.ids) }, parked };
    }
  }
}

export function changeBuilderChoice(
  draft: BuilderDraft, change: BuilderChoiceChange, policy: TablePolicy, content: Content, requestId = 'change',
): EvaluateResult {
  const before = evaluateBuilder({ requestId, draft, policy }, content);
  const next = apply(before.draft, change);
  const result = evaluateBuilder({ requestId, draft: { ...next, revision: before.draft.revision + 1 }, policy }, content);
  return { ...result, impacts: impacts(before.preview, result.preview) };
}

// Sugestão de atributos pela classe (sempre válida no conjunto padrão e na compra de pontos)
export function suggestedAbilities(classId: string | null): CharacterAbilities | null {
  return classId && CLASS_GUIDE[classId] ? { ...CLASS_GUIDE[classId].suggested } : null;
}

export function finalizeBuilder(draft: BuilderDraft, policy: TablePolicy, content: Content, base?: Character): FinalizeResult {
  const result = evaluateBuilder({ requestId: 'finalize', draft, policy }, content);
  if (!result.canSubmit) return { ok: false, issues: result.issues.filter(i => i.severity === 'error'), result };
  const ctx = makeCtx(result.draft, content);
  const character = materialize(ctx, base);
  return { ok: true, character, result };
}

// Para a tela de revisão: itens do equipamento inicial com nome
export function startingItems(draft: BuilderDraft, content: Content, includedOnly = false): { name: string; qty: number }[] {
  return equipmentGrants(draft, content, !includedOnly).grants.map(g => ({ name: getItem(content, g.itemId)?.name ?? g.itemId, qty: g.qty }));
}

export const SKILL_NAMES = Object.fromEntries(SKILL_LIST.map(s => [s.id, s.label]));
