import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidPin, generatePin, createPinGuard } from '../../src/session/pin.ts';

test('isValidPin aceita exatamente 4 dígitos', () => {
  assert.equal(isValidPin('1234'), true);
  assert.equal(isValidPin('0000'), true);
  for (const bad of ['123', '12345', ' 1234', '12a4', 1234, undefined]) {
    assert.equal(isValidPin(bad), false, String(bad));
  }
});

test('generatePin preenche com zeros à esquerda', () => {
  assert.equal(generatePin(() => 0), '0000');
  assert.equal(generatePin(() => 0.9999), '9999');
  assert.equal(generatePin(() => 0.0042), '0042');
  for (let i = 0; i < 50; i++) assert.equal(isValidPin(generatePin()), true);
});

test('guarda bloqueia por 30s no quinto erro e depois recomeça a contagem', () => {
  const g = createPinGuard();
  for (const left of [4, 3, 2, 1]) {
    assert.deepEqual(g.fail('a', 0), { attemptsLeft: left });
    assert.equal(g.status('a', 0).locked, false);
  }
  assert.deepEqual(g.fail('a', 0), { attemptsLeft: 0, retryInSec: 30 });
  assert.deepEqual(g.status('a', 1_000), { locked: true, retryInSec: 29 });
  assert.equal(g.status('a', 30_000).locked, false);
  assert.equal(g.fail('a', 30_000).attemptsLeft, 4);
});

test('acerto zera a contagem e personagens não se afetam', () => {
  const g = createPinGuard();
  g.fail('a', 0); g.fail('a', 0); g.fail('a', 0);
  g.succeed('a');
  assert.equal(g.fail('a', 0).attemptsLeft, 4);
  assert.equal(g.fail('b', 0).attemptsLeft, 4);
});
