import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBuilder, finalizeBuilder, createPolicy } from '../../../src/domain/character-builder/engine.ts';
import { srdContent } from '../srdContent.ts';
import { fighterDraft, wizardDraft } from '../fixtures.ts';

const content = srdContent();
const policy = createPolicy('standard_array');

test('exemplo A: guerreiro humano nível 1 fica pronto com os números do contrato', () => {
  const r = evaluateBuilder({ requestId: 'a', draft: fighterDraft(), policy }, content);
  assert.deepEqual(r.issues.filter(i => i.severity === 'error'), []);
  assert.equal(r.status, 'ready');
  assert.equal(r.canSubmit, true);
  const p = r.preview!;
  assert.equal(p.level, 1);
  assert.equal(p.hpMax, 12);
  assert.equal(p.armorClass, 19);
  assert.equal(p.proficiencyBonus, 2);
  assert.deepEqual(p.abilities, { str: 16, dex: 13, con: 15, int: 9, wis: 14, cha: 11 });
  assert.equal(p.initiative, 1);
  assert.equal(p.speed, 30);
  const sword = p.attacks.find(a => a.name === 'Espada Longa')!;
  assert.equal(sword.bonus, '+5');
  assert.equal(sword.damage, '1d8+3');
  assert.equal(r.recommendations[0].ref.id, 'fighter');
  assert.ok(r.recommendations.some(x => x.ref.id === 'paladin'));
  assert.ok(r.firstTurn.some(t => t.action === 'attack' && t.rolls[0].notation === '1d20+5'));
  assert.ok(r.firstTurn.some(t => t.action === 'help'));
});

test('exemplo B: mago humano nível 1 — truques, grimório e preparadas são contagens diferentes', () => {
  const r = evaluateBuilder({ requestId: 'b', draft: wizardDraft(), policy }, content);
  assert.deepEqual(r.issues.filter(i => i.severity === 'error'), []);
  const p = r.preview!;
  assert.equal(p.hpMax, 8);
  assert.equal(p.armorClass, 12);
  assert.equal(p.initiative, 2);
  assert.equal(p.spellSaveDC, 13);
  assert.equal(p.spellAttackBonus, 5);
  assert.deepEqual(p.abilities, { str: 9, dex: 15, con: 14, int: 16, wis: 13, cha: 11 });
  assert.equal(p.spellSlots[1].max, 2);
  assert.equal(p.spells.filter(s => s.level === 0).length, 3);
  assert.equal(p.spells.filter(s => s.level === 1).length, 6);
  assert.equal(p.spells.filter(s => s.level === 1 && s.prepared).length, 4);
  // Armadura Arcana não é conjurada sozinha: CA continua 12
  assert.equal(r.requirements.find(x => x.id === 'spells:prepared')!.max, 4);
  const fireBolt = r.firstTurn.find(t => t.label.includes('Raio de Fogo'))!;
  assert.deepEqual(fireBolt.rolls.map(x => x.notation), ['1d20+5', '1d10']);
});

test('finalizeBuilder monta a ficha sem números vindos do rascunho e preserva a ficha reservada', () => {
  const reserved = { ...finalizeBuilder(fighterDraft(), policy, content).result.preview!, id: 'res-1', worldId: 'w1', pin: '4321', notes: 'segredo do mestre' };
  const fin = finalizeBuilder(wizardDraft(), policy, content, reserved);
  assert.equal(fin.ok, true);
  if (!fin.ok) return;
  assert.equal(fin.character.id, 'res-1');
  assert.equal(fin.character.worldId, 'w1');
  assert.equal(fin.character.pin, '4321');
  assert.equal(fin.character.notes, 'segredo do mestre');
  assert.equal(fin.character.name, 'Ilsa');
  assert.equal(fin.character.hpCurrent, 8);
  assert.equal(fin.character.class, 'Mago');
  assert.ok(fin.character.inventory.some(i => i.itemId === 'spellbook'));
  assert.ok(fin.character.inventory.some(i => i.itemId === 'crystal'));
  assert.equal(fin.character.coins.po, 15);
});

test('o resultado é determinístico', () => {
  const a = evaluateBuilder({ requestId: 'x', draft: wizardDraft(), policy }, content);
  const b = evaluateBuilder({ requestId: 'x', draft: wizardDraft(), policy }, content);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
});
