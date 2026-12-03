import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeBuilderChoice, createPolicy, evaluateBuilder, finalizeBuilder, sanitizeDraft } from '../../../src/domain/character-builder/engine.ts';
import { abilityPriorities, rankRaces, rankSubraces } from '../../../src/domain/character-builder/ranking.ts';
import { suggestedAbilities } from '../../../src/domain/character-builder/engine.ts';
import { srdContent } from '../srdContent.ts';
import { fighterDraft } from '../fixtures.ts';

const content = srdContent();
const policy = createPolicy('standard_array');

test('prioridades de atributo seguem a sugestão da classe (15 → 14 → 13)', () => {
  assert.deepEqual(abilityPriorities('fighter'), ['str', 'con', 'wis']);
  assert.deepEqual(abilityPriorities('wizard'), ['int', 'dex', 'con']);
  for (const id of ['barbarian', 'bard', 'cleric', 'druid', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock']) {
    const pr = abilityPriorities(id);
    const s = suggestedAbilities(id)!;
    assert.equal(pr.length, 3, id);
    assert.deepEqual(pr.map(ab => s[ab]), [15, 14, 13], id);
  }
  assert.deepEqual(abilityPriorities(null), []);
});

test('medalhas de raça: ouro, prata e bronze, sem empate de posição', () => {
  const r = rankRaces(content, 'fighter');
  assert.deepEqual(r.map(x => x.rank), [1, 2, 3]);
  // Meio-Orc (+2 FOR, +1 CON) é a melhor soma para guerreiro no SRD
  assert.equal(r[0].ref.id, 'half-orc');
  assert.match(r[0].reasons[0], /\+2 FOR \(1ª prioridade\)/);
  assert.equal(new Set(r.map(x => x.ref.id)).size, 3);
});

test('mago: +2 no atributo principal vence +2 no secundário (Gnomo antes do Elfo)', () => {
  const r = rankRaces(content, 'wizard');
  assert.equal(r.length, 3);
  assert.equal(r[0].ref.id, 'gnome');
  assert.match(r[0].reasons[0], /\+2 INT/);
});

test('sem classe: sem medalhas', () => {
  assert.deepEqual(rankRaces(content, null), []);
  assert.deepEqual(rankSubraces(content, null, 'dwarf'), []);
});

test('sub-raças também ganham medalha', () => {
  const r = rankSubraces(content, 'fighter', 'dwarf');
  assert.ok(r.length >= 1);
  assert.equal(r[0].rank, 1);
});

test('avaliação devolve as medalhas da classe escolhida', () => {
  const r = evaluateBuilder({ requestId: '1', draft: fighterDraft(), policy }, content);
  assert.equal(r.raceRanking.length, 3);
  assert.equal(r.raceRanking[0].ref.kind, 'race');
});

test('alinhamento é obrigatório e vai para a ficha', () => {
  const d = fighterDraft();
  delete d.selections['details:alignment'];
  const r = evaluateBuilder({ requestId: '1', draft: d, policy }, content);
  assert.equal(r.canSubmit, false);
  assert.ok(r.issues.some(i => i.requirementId === 'details:alignment' && i.severity === 'error'));
  const ok = finalizeBuilder(fighterDraft(), policy, content);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.character.alignment, 'Leal e Bom');
});

test('personalidade e aparência são opcionais e vão para a ficha', () => {
  let r = evaluateBuilder({ requestId: '1', draft: fighterDraft(), policy }, content);
  r = changeBuilderChoice(r.draft, { kind: 'story', field: 'flaws', value: 'Não resiste a uma aposta' }, policy, content);
  assert.equal(r.canSubmit, true);
  const ok = finalizeBuilder(r.draft, policy, content);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.character.flaws, 'Não resiste a uma aposta');
});

test('rascunho antigo sem "story" é aceito com textos vazios', () => {
  const old = { ...fighterDraft() } as Record<string, unknown>;
  delete old.story;
  const d = sanitizeDraft(old);
  assert.deepEqual(d.story, { personality: '', ideals: '', bonds: '', flaws: '', appearance: '' });
  const big = sanitizeDraft({ ...fighterDraft(), story: { personality: 'x'.repeat(5000), ideals: 3 } });
  assert.equal(big.story.personality.length, 1000);
  assert.equal(big.story.ideals, '');
});
