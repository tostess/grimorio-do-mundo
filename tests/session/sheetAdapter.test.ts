import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPlayerSheet } from '../../src/session/playerSheet.ts';
import { toEditableCharacter, fromEditableCharacter, applyEditorChange } from '../../src/session/sheetAdapter.ts';
import type { Character } from '../../src/types/character.ts';

function makeChar(): Character {
  return {
    id: 'c1', worldId: 'w1', playerName: 'Ana', pin: '1234', name: 'Aria', avatarId: 'av1',
    level: 3, hpMax: 20, hpCurrent: 15, hpTemp: 2, conditions: ['prone'], exhaustionLevel: 1,
    deathSaves: { successes: 1, failures: 0 },
    backstory: 'Órfã do porto', notes: 'SEGREDO DO MESTRE',
    abilities: { str: 10, dex: 16, con: 12, int: 10, wis: 13, cha: 14 },
    skills: { stealth: { proficient: true, expertise: false } },
    spellSlots: { 1: { max: 2, used: 1 } },
    spells: [{ id: 's1', name: 'Mísseis Mágicos', level: 1, prepared: true }],
    classResources: [{ id: 'r1', name: 'Fúria', current: 1, max: 2, rechargeOn: 'long', description: '' }],
    features: [], attacks: [],
    createdAt: '2026-01-01', updatedAt: '2026-01-02',
  } as unknown as Character;
}

test('ida e volta preserva a ficha do jogador', () => {
  const sheet = toPlayerSheet(makeChar(), 'data:avatar');
  const back = fromEditableCharacter(toEditableCharacter(sheet), sheet.avatarDataUrl);
  assert.deepEqual(back, sheet);
});

test('o personagem editável não tem segredos do mestre nem PIN', () => {
  const editable = toEditableCharacter(toPlayerSheet(makeChar()));
  assert.equal(editable.notes, '');
  assert.equal(editable.pin, undefined);
  assert.ok(!JSON.stringify(editable).includes('SEGREDO'));
});

test('a volta descarta notas, PIN, mundo e datas que o editor possa ter colocado', () => {
  const editable = { ...toEditableCharacter(toPlayerSheet(makeChar())), notes: 'x', pin: '9999', worldId: 'w', updatedAt: 'agora' };
  const sheet = fromEditableCharacter(editable);
  for (const key of ['notes', 'pin', 'worldId', 'createdAt', 'updatedAt']) assert.ok(!(key in sheet), key);
});

test('edição no personagem aparece na ficha de volta', () => {
  const sheet = toPlayerSheet(makeChar());
  const editable = toEditableCharacter(sheet);
  const back = fromEditableCharacter({ ...editable, name: 'Aria II', spellSlots: { ...editable.spellSlots, 1: { max: 2, used: 2 } } });
  assert.equal(back.name, 'Aria II');
  assert.equal(back.spellSlots[1].used, 2);
});

test('applyEditorChange mantém PV, condições, exaustão e salvaguardas da ficha base', () => {
  const base = toPlayerSheet(makeChar(), 'data:avatar');
  const edited: Character = {
    ...toEditableCharacter(base),
    name: 'Aria II',
    hpCurrent: 1, hpTemp: 99, conditions: [], exhaustionLevel: 6,
    deathSaves: { successes: 3, failures: 3 },
  };
  const out = applyEditorChange(base, edited);
  assert.equal(out.name, 'Aria II');
  assert.equal(out.hpCurrent, base.hpCurrent);
  assert.equal(out.hpTemp, base.hpTemp);
  assert.deepEqual(out.conditions, base.conditions);
  assert.equal(out.exhaustionLevel, base.exhaustionLevel);
  assert.deepEqual(out.deathSaves, base.deathSaves);
  assert.equal(out.avatarDataUrl, 'data:avatar');
});
