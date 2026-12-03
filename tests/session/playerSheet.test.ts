import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPlayerSheet } from '../../src/session/playerSheet.ts';
import type { Character } from '../../src/types/character.ts';

function makeChar(): Character {
  return {
    id: 'c1', worldId: 'w1', playerName: 'Ana', pin: '1234', name: 'Aria',
    backstory: 'Órfã do porto', notes: 'SEGREDO DO MESTRE: ela é a herdeira',
    abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 13, cha: 14 },
    skills: { stealth: 'expertise' }, spellSlots: { 1: { max: 2, used: 1 } },
    createdAt: '2026-01-01', updatedAt: '2026-01-02',
  } as unknown as Character;
}

test('ficha do jogador não leva notas do mestre, PIN nem metadados internos', () => {
  const sheet = toPlayerSheet(makeChar());
  for (const key of ['notes', 'pin', 'worldId', 'createdAt', 'updatedAt']) {
    assert.ok(!(key in sheet), key);
  }
  assert.ok(!JSON.stringify(sheet).includes('SEGREDO'));
});

test('ficha do jogador mantém o que ele precisa consultar', () => {
  const sheet = toPlayerSheet(makeChar(), 'data:avatar');
  assert.equal(sheet.backstory, 'Órfã do porto');
  assert.deepEqual(sheet.abilities, makeChar().abilities);
  assert.deepEqual(sheet.skills, makeChar().skills);
  assert.deepEqual(sheet.spellSlots, makeChar().spellSlots);
  assert.equal(sheet.avatarDataUrl, 'data:avatar');
});

test('a ficha original não é alterada', () => {
  const char = makeChar();
  toPlayerSheet(char);
  assert.equal(char.notes, 'SEGREDO DO MESTRE: ela é a herdeira');
  assert.equal(char.pin, '1234');
});
