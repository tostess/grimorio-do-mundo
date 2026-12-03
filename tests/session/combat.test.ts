import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  IDLE_COMBAT, normalizeCombat, setupCombat, endAdvantage, recordInitiative, setInitiative,
  rollNpcInitiatives, canBegin, beginRounds, nextTurn, moveEntry, removeEntry, addLateEntry,
  isDown, isValidInitiative, sideOf,
} from '../../src/session/combat.ts';
import type { CombatState, InitiativeEntry } from '../../src/types/session.ts';

function e(id: string, patch: Partial<InitiativeEntry> = {}): InitiativeEntry {
  return {
    id, name: id.toUpperCase(), initiative: null, initBonus: 0, hp: 10, hpMax: 10, ac: 12,
    isNPC: false, conditions: [], peerId: id, ...patch,
  };
}
const npc = (id: string, patch: Partial<InitiativeEntry> = {}) => e(id, { isNPC: true, peerId: undefined, ...patch });

function running(entries: InitiativeEntry[], currentTurnIndex = 0, round = 1): CombatState {
  return { active: true, phase: 'running', advantageSide: null, round, currentTurnIndex, entries };
}

test('setupCombat com lado vai para advantage, sem lado vai para rolling; iniciativas zeradas', () => {
  const a = setupCombat([e('a', { initiative: 15 }), npc('g')], 'players');
  assert.equal(a.phase, 'advantage');
  assert.equal(a.active, true);
  assert.equal(a.advantageSide, 'players');
  assert.equal(a.round, 0);
  assert.ok(a.entries.every(x => x.initiative === null));
  const b = setupCombat([e('a')], null);
  assert.equal(b.phase, 'rolling');
  assert.equal(b.advantageSide, null);
});

test('setupCombat sem participantes não inicia', () => {
  assert.deepEqual(setupCombat([], null), IDLE_COMBAT);
});

test('endAdvantage só sai de advantage', () => {
  const a = endAdvantage(setupCombat([e('a')], 'enemies'));
  assert.equal(a.phase, 'rolling');
  assert.equal(a.advantageSide, null);
  const r = running([e('a', { initiative: 3 })]);
  assert.equal(endAdvantage(r), r);
});

test('recordInitiative aceita uma vez, só em rolling, só valor válido', () => {
  const s = setupCombat([e('a'), e('b')], null);
  const s1 = recordInitiative(s, 'a', 14);
  assert.equal(s1.entries[0].initiative, 14);
  assert.equal(recordInitiative(s1, 'a', 20), s1, 'repetido é descartado');
  assert.equal(recordInitiative(s1, 'zz', 5), s1, 'entrada inexistente');
  assert.equal(recordInitiative(s1, 'b', 61), s1, 'fora da faixa');
  assert.equal(recordInitiative(s1, 'b', 2.5), s1, 'não inteiro');
  const adv = setupCombat([e('a')], 'players');
  assert.equal(recordInitiative(adv, 'a', 10), adv, 'fora da fase');
});

test('setInitiative do mestre sobrescreve e aceita null', () => {
  const s = recordInitiative(setupCombat([e('a')], null), 'a', 14);
  assert.equal(setInitiative(s, 'a', 3).entries[0].initiative, 3);
  assert.equal(setInitiative(s, 'a', null).entries[0].initiative, null);
  assert.equal(setInitiative(s, 'a', 99), s);
  assert.equal(setInitiative(IDLE_COMBAT, 'a', 3), IDLE_COMBAT);
});

test('rollNpcInitiatives rola d20 + bônus só para NPC sem valor', () => {
  let s = setupCombat([e('a'), npc('g', { initBonus: 2 }), npc('h', { initBonus: -1 })], null);
  s = setInitiative(s, 'h', 7);
  const r = rollNpcInitiatives(s, () => 10);
  assert.equal(r.entries[0].initiative, null);
  assert.equal(r.entries[1].initiative, 12);
  assert.equal(r.entries[2].initiative, 7);
});

test('canBegin exige todos com valor', () => {
  let s = setupCombat([e('a'), npc('g')], null);
  assert.equal(canBegin(s), false);
  s = recordInitiative(s, 'a', 4);
  s = rollNpcInitiatives(s, () => 5);
  assert.equal(canBegin(s), true);
});

test('beginRounds ordena com desempate: total, bônus, jogador antes de NPC, nome', () => {
  let s = setupCombat([
    npc('goblin', { initBonus: 2 }), e('bia', { initBonus: 1 }), e('ana', { initBonus: 1 }),
    npc('orc', { initBonus: 1 }), e('caio', { initBonus: 3 }),
  ], null);
  for (const [id, v] of [['goblin', 15], ['bia', 15], ['ana', 15], ['orc', 15], ['caio', 18]] as const) {
    s = setInitiative(s, id, v);
  }
  const r = beginRounds(s);
  assert.equal(r.phase, 'running');
  assert.equal(r.round, 1);
  assert.equal(r.currentTurnIndex, 0);
  assert.deepEqual(r.entries.map(x => x.id), ['caio', 'goblin', 'ana', 'bia', 'orc']);
});

test('beginRounds não começa com iniciativa faltando', () => {
  const s = setupCombat([e('a')], null);
  assert.equal(beginRounds(s), s);
});

test('nextTurn avança, vira rodada e pula NPC caído mas não jogador caído', () => {
  const s = running([e('a', { initiative: 20 }), npc('g', { initiative: 15, hp: 0 }), e('b', { initiative: 10, hp: 0 })]);
  const t1 = nextTurn(s);
  assert.equal(t1.currentTurnIndex, 2, 'pula o goblin caído');
  const t2 = nextTurn(t1);
  assert.equal(t2.currentTurnIndex, 0);
  assert.equal(t2.round, 2);
});

test('nextTurn com todos os NPCs caídos não trava', () => {
  const s = running([npc('g', { initiative: 15, hp: 0 }), npc('h', { initiative: 10, hp: 0 })]);
  const t = nextTurn(s);
  assert.equal(t.currentTurnIndex, 1);
  assert.equal(nextTurn(t).round, 2);
});

test('moveEntry mantém a vez em quem estava', () => {
  const s = running([e('a'), e('b'), e('c')], 1);
  const m = moveEntry(s, 'c', 0);
  assert.deepEqual(m.entries.map(x => x.id), ['c', 'a', 'b']);
  assert.equal(m.entries[m.currentTurnIndex].id, 'b');
  const m2 = moveEntry(s, 'b', 2);
  assert.equal(m2.entries[m2.currentTurnIndex].id, 'b');
  assert.equal(moveEntry(s, 'zz', 0), s);
});

test('removeEntry de quem está na vez passa a vez ao seguinte', () => {
  const s = running([e('a'), e('b'), e('c')], 1);
  const r = removeEntry(s, 'b');
  assert.deepEqual(r.entries.map(x => x.id), ['a', 'c']);
  assert.equal(r.entries[r.currentTurnIndex].id, 'c');
  const last = removeEntry(running([e('a'), e('b'), e('c')], 2), 'c');
  assert.equal(last.currentTurnIndex, 0, 'último sai: volta ao início');
  const before = removeEntry(running([e('a'), e('b'), e('c')], 2), 'a');
  assert.equal(before.entries[before.currentTurnIndex].id, 'c', 'remover antes da vez mantém quem joga');
});

test('removeEntry do último participante encerra o combate', () => {
  assert.deepEqual(removeEntry(running([e('a')]), 'a'), IDLE_COMBAT);
});

test('addLateEntry: em running entra no fim sem iniciativa; antes, como participante normal', () => {
  const r = addLateEntry(running([e('a', { initiative: 9 })]), e('z', { initiative: 18 }));
  assert.deepEqual(r.entries.map(x => x.id), ['a', 'z']);
  assert.equal(r.entries[1].initiative, null);
  const rolling = addLateEntry(setupCombat([e('a')], null), e('z'));
  assert.equal(rolling.entries.length, 2);
  assert.equal(addLateEntry(r, e('z')), r, 'duplicado ignorado');
  assert.equal(addLateEntry(IDLE_COMBAT, e('z')), IDLE_COMBAT);
});

test('isDown, isValidInitiative e sideOf', () => {
  assert.equal(isDown(e('a', { hp: 0 })), true);
  assert.equal(isDown(e('a', { hp: 1 })), false);
  assert.equal(isValidInitiative(-20), true);
  assert.equal(isValidInitiative(60), true);
  assert.equal(isValidInitiative(-21), false);
  assert.equal(isValidInitiative('5'), false);
  assert.equal(isValidInitiative(NaN), false);
  assert.equal(sideOf(npc('g')), 'enemies');
  assert.equal(sideOf(e('a')), 'players');
});

test('normalizeCombat converte estado antigo e rejeita lixo', () => {
  const old = { active: true, round: 2, currentTurnIndex: 1, entries: [{ id: 'a', name: 'A', initiative: 12, hp: 5, hpMax: 9, ac: 13, isNPC: false, conditions: [] }] };
  const n = normalizeCombat(old);
  assert.equal(n.phase, 'running');
  assert.equal(n.advantageSide, null);
  assert.equal(n.entries[0].initBonus, 0);
  assert.equal(n.entries[0].initiative, 12);
  assert.deepEqual(normalizeCombat(null), IDLE_COMBAT);
  assert.deepEqual(normalizeCombat({ active: false }), IDLE_COMBAT);
  const idx = normalizeCombat({ ...old, currentTurnIndex: 9 });
  assert.equal(idx.currentTurnIndex, 0);
});

test('playerEntry usa a ficha e cai em padrões sem ficha', async () => {
  const { playerEntry } = await import('../../src/session/combat.ts');
  const p = playerEntry('peer1', 'Ana', { id: 'c1', name: 'Alaric', hpCurrent: 30, hpMax: 44, armorClass: 18, initiative: 2, conditions: ['prone'] });
  assert.equal(p.id, 'peer1');
  assert.equal(p.characterId, 'c1');
  assert.equal(p.name, 'Alaric');
  assert.equal(p.initBonus, 2);
  assert.equal(p.hp, 30);
  assert.equal(p.ac, 18);
  assert.equal(p.initiative, null);
  const q = playerEntry('peer2', 'Bia', null);
  assert.equal(q.name, 'Bia');
  assert.equal(q.hp, 10);
});
