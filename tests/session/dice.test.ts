import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDiceRoll, buildNotation, formatNotation } from '../../src/session/dice.ts';

// RNG fixo: devolve os valores na ordem, ignorando o número de faces
function seq(...values: number[]): (sides: number) => number {
  let i = 0;
  return () => {
    if (i >= values.length) throw new Error('seq esgotada');
    return values[i++];
  };
}

test('1d20+5 com rand 14 → total 19', () => {
  const r = parseDiceRoll('1d20+5', seq(14))!;
  assert.equal(r.total, 19); assert.deepEqual(r.rolls, [14]); assert.equal(r.modifier, 5);
  assert.equal(r.notation, '1d20+5');
});
test('d8 sem quantidade vale 1d8', () => assert.equal(parseDiceRoll('d8', seq(3))!.total, 3));
test('várias parcelas: 2d6+1d8-1d4+3', () => {
  const r = parseDiceRoll('2d6 + 1d8 - 1d4 + 3', seq(4, 5, 5, 2))!;
  assert.equal(r.total, 4 + 5 + 5 - 2 + 3);
  assert.equal(r.breakdown, '2d6 [4, 5] + 1d8 [5] - 1d4 [2] + 3 = 15');
  assert.equal(r.notation, '2d6+1d8-1d4+3');
});
test('vantagem 2d20kh1 mantém o maior', () => {
  const r = parseDiceRoll('2d20kh1', seq(3, 17))!;
  assert.equal(r.total, 17); assert.deepEqual(r.rolls, [17]);
  assert.equal(r.breakdown, '2d20kh1 [17, ✗3] = 17');
});
test('desvantagem 2d20kl1+2 mantém o menor', () => assert.equal(parseDiceRoll('2d20kl1+2', seq(3, 17))!.total, 5));
test('modificador negativo: 2d6-1', () => assert.equal(parseDiceRoll('2d6-1', seq(1, 1))!.total, 1));
test('exemplo do breakdown: 2d6+1d8+3', () =>
  assert.equal(parseDiceRoll('2d6+1d8+3', seq(4, 5, 5))!.breakdown, '2d6 [4, 5] + 1d8 [5] + 3 = 17'));
test('maiúsculas e espaços são normalizados', () =>
  assert.equal(parseDiceRoll(' 1D20 + 5 ', seq(1))!.notation, '1d20+5'));
test('primeira parcela pode ter sinal', () => assert.equal(parseDiceRoll('-2+1d4', seq(3))!.total, 1));
test('só constante é aceita', () => assert.equal(parseDiceRoll('5')!.total, 5));
test('100 dados é o limite', () => assert.ok(parseDiceRoll('100d6', () => 1)));
for (const bad of ['', 'd', '1d1', '101d6', '2d6++3', 'abc', '3d6kh4', '1d20+x', 'd10001', '0d6', '2d6kh0',
  '60d6+60d6', '1d20+1234567', '1d20+99999999999999999999', Array(21).fill('1').join('+')])
  test(`inválida: ${JSON.stringify(bad)}`, () => assert.equal(parseDiceRoll(bad), null));
test('20 parcelas é aceito', () => assert.ok(parseDiceRoll(Array(20).fill('1').join('+'))));

test('buildNotation ordena por dado e soma bônus', () =>
  assert.equal(buildNotation({ 8: 1, 6: 2 }, 3, 'normal'), '2d6+1d8+3'));
test('buildNotation bônus negativo', () => assert.equal(buildNotation({ 20: 1 }, -2, 'normal'), '1d20-2'));
test('buildNotation vantagem com 1d20', () => assert.equal(buildNotation({ 20: 1, 6: 1 }, 0, 'advantage'), '1d6+2d20kh1'));
test('buildNotation desvantagem com 1d20', () => assert.equal(buildNotation({ 20: 1 }, 1, 'disadvantage'), '2d20kl1+1'));
test('buildNotation ignora vantagem quando d20 ≠ 1', () => assert.equal(buildNotation({ 20: 2 }, 0, 'advantage'), '2d20'));
test('buildNotation sem dados → null', () => assert.equal(buildNotation({ 6: 0 }, 5, 'normal'), null));
test('toda notação do buildNotation é aceita pelo parseDiceRoll', () =>
  assert.ok(parseDiceRoll(buildNotation({ 4: 20, 100: 20, 20: 1 }, -7, 'advantage')!)));
test('formatNotation põe espaços', () => assert.equal(formatNotation('2d6+1d8-3'), '2d6 + 1d8 - 3'));
test('formatNotation com sinal inicial', () => assert.equal(formatNotation('-1d4+2'), '-1d4 + 2'));
test('constante de 6 dígitos é aceita', () => assert.equal(parseDiceRoll('999999')!.total, 999999));
