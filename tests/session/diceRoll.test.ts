import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidDiceRoll } from '../../src/session/diceRoll.ts';

const ok = { type: 'DICE_ROLL', peerId: 'p1', playerName: 'A', notation: '2d6+3', total: 11, rolls: [4, 4], breakdown: '2d6 [4, 4] + 3 = 11' };

test('rolagem bem formada é aceita', () => {
  assert.equal(isValidDiceRoll(ok), true);
  assert.equal(isValidDiceRoll({ ...ok, rolls: [] }), true);
  assert.equal(isValidDiceRoll({ ...ok, total: -2 }), true);
});

test('total que não é número finito é recusado', () => {
  assert.equal(isValidDiceRoll({ ...ok, total: {} }), false);
  assert.equal(isValidDiceRoll({ ...ok, total: '11' }), false);
  assert.equal(isValidDiceRoll({ ...ok, total: NaN }), false);
  assert.equal(isValidDiceRoll({ ...ok, total: Infinity }), false);
  assert.equal(isValidDiceRoll({ ...ok, total: null }), false);
});

test('notação e detalhe precisam ser texto', () => {
  assert.equal(isValidDiceRoll({ ...ok, notation: 1 }), false);
  assert.equal(isValidDiceRoll({ ...ok, notation: { a: 1 } }), false);
  assert.equal(isValidDiceRoll({ ...ok, breakdown: ['x'] }), false);
  assert.equal(isValidDiceRoll({ ...ok, breakdown: undefined }), false);
});

test('texto acima do limite é recusado, no limite é aceito', () => {
  assert.equal(isValidDiceRoll({ ...ok, notation: 'x'.repeat(200) }), true);
  assert.equal(isValidDiceRoll({ ...ok, notation: 'x'.repeat(201) }), false);
  assert.equal(isValidDiceRoll({ ...ok, breakdown: 'x'.repeat(2000) }), true);
  assert.equal(isValidDiceRoll({ ...ok, breakdown: 'x'.repeat(2001) }), false);
});

test('rolls precisa ser lista de números finitos', () => {
  assert.equal(isValidDiceRoll({ ...ok, rolls: 'abc' }), false);
  assert.equal(isValidDiceRoll({ ...ok, rolls: [1, '2'] }), false);
  assert.equal(isValidDiceRoll({ ...ok, rolls: [1, NaN] }), false);
  assert.equal(isValidDiceRoll({ ...ok, rolls: new Array(1001).fill(1) }), false);
  assert.equal(isValidDiceRoll({ ...ok, rolls: undefined }), false);
});

test('não-objetos são recusados', () => {
  assert.equal(isValidDiceRoll(null), false);
  assert.equal(isValidDiceRoll('DICE_ROLL'), false);
  assert.equal(isValidDiceRoll(undefined), false);
});
