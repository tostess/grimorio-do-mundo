import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPlayerSheetUpdate, playerSheetDiffers } from '../../src/session/sheetPolicy.ts';
import { toPlayerSheet } from '../../src/session/playerSheet.ts';
import { createDefaultCharacter, createBlankSpell, type Character } from '../../src/types/character.ts';

const NOW = new Date('2026-12-01T12:00:00.000Z');

function stored(): Character {
  const c = createDefaultCharacter('w1');
  return {
    ...c,
    id: 'c1',
    name: 'Brenna',
    pin: '4444',
    notes: 'segredo do mestre',
    avatarId: 'av1',
    hpCurrent: 7,
    hpTemp: 2,
    conditions: ['poisoned'],
    exhaustionLevel: 1,
    deathSaves: { successes: 1, failures: 2 },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    spellSlots: { ...c.spellSlots, 1: { max: 3, used: 0 }, 2: { max: 2, used: 1 } },
    spells: [{ ...createBlankSpell(), id: 's1', name: 'Mísseis Mágicos', prepared: false }],
    classResources: [{ id: 'r1', name: 'Fúria', current: 1, max: 3, rechargeOn: 'long', description: '' }],
  };
}

// O que o celular manda: a ficha do jogador, alterada
function incoming(char: Character, patch: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...structuredClone(toPlayerSheet(char)), ...patch };
}

test('travada: ignora nome e magias novas, aplica used, current e prepared', () => {
  const s = stored();
  const inc = incoming(s, {
    name: 'Outro Nome',
    spells: [
      { ...s.spells[0], prepared: true, name: 'Renomeada' },
      { ...createBlankSpell(), id: 's2', name: 'Magia nova' },
    ],
    spellSlots: { ...s.spellSlots, 1: { max: 9, used: 2 }, 2: { max: 2, used: 2 } },
    classResources: [{ ...s.classResources[0], current: 0, max: 10, name: 'X' }],
  });
  const out = applyPlayerSheetUpdate(s, inc, false, NOW);
  assert.ok(out);
  assert.equal(out.name, 'Brenna');
  assert.equal(out.spells.length, 1);
  assert.equal(out.spells[0].name, 'Mísseis Mágicos');
  assert.equal(out.spells[0].prepared, true);
  assert.equal(out.spellSlots[1].used, 2);
  assert.equal(out.spellSlots[1].max, 3);
  assert.equal(out.spellSlots[2].used, 2);
  assert.equal(out.classResources[0].current, 0);
  assert.equal(out.classResources[0].max, 3);
  assert.equal(out.classResources[0].name, 'Fúria');
  assert.equal(out.updatedAt, NOW.toISOString());
});

test('travada: used e current são limitados ao máximo guardado', () => {
  const s = stored();
  const inc = incoming(s, {
    spellSlots: { ...s.spellSlots, 1: { max: 9, used: 9 } },
    classResources: [{ ...s.classResources[0], current: 8 }],
  });
  const out = applyPlayerSheetUpdate(s, inc, false, NOW);
  assert.ok(out);
  assert.equal(out.spellSlots[1].used, 3);
  assert.equal(out.classResources[0].current, 3);
});

test('travada: recurso casado por id, não por posição', () => {
  const s = stored();
  s.classResources.push({ id: 'r2', name: 'Inspiração', current: 2, max: 2, rechargeOn: 'short', description: '' });
  const inc = incoming(s, {
    classResources: [
      { ...s.classResources[1], current: 0 },
      { ...s.classResources[0], current: 1 },
    ],
  });
  const out = applyPlayerSheetUpdate(s, inc, false, NOW);
  assert.ok(out);
  assert.equal(out.classResources[0].id, 'r1');
  assert.equal(out.classResources[0].current, 1);
  assert.equal(out.classResources[1].current, 0);
});

test('liberada: aplica nome, magias e características', () => {
  const s = stored();
  const inc = incoming(s, {
    name: 'Brenna Vel',
    level: 5,
    spells: [{ ...createBlankSpell(), id: 's9', name: 'Bola de Fogo', level: 3 }],
    features: [{ id: 'f1', name: 'Fúria Implacável', source: 'Classe', description: 'Não cai.' }],
  });
  const out = applyPlayerSheetUpdate(s, inc, true, NOW);
  assert.ok(out);
  assert.equal(out.name, 'Brenna Vel');
  assert.equal(out.level, 5);
  assert.deepEqual(out.spells.map(sp => sp.id), ['s9']);
  assert.equal(out.features[0].name, 'Fúria Implacável');
});

test('campos protegidos nunca mudam, mesmo vindo na mensagem', () => {
  const s = stored();
  const inc = incoming(s, {
    id: 'outro', worldId: 'w2', pin: '0000', notes: 'hack', avatarId: 'av2',
    playerName: 'X', createdAt: '2000-01-01T00:00:00.000Z',
    hpCurrent: 999, hpTemp: 50, conditions: [], exhaustionLevel: 0,
    deathSaves: { successes: 3, failures: 0 },
  });
  for (const unlocked of [false, true]) {
    const out = applyPlayerSheetUpdate(s, inc, unlocked, NOW);
    assert.ok(out);
    assert.equal(out.id, 'c1');
    assert.equal(out.worldId, 'w1');
    assert.equal(out.pin, '4444');
    assert.equal(out.notes, 'segredo do mestre');
    assert.equal(out.avatarId, 'av1');
    assert.equal(out.playerName, s.playerName);
    assert.equal(out.createdAt, s.createdAt);
    assert.equal(out.hpCurrent, 7);
    assert.equal(out.hpTemp, 2);
    assert.deepEqual(out.conditions, ['poisoned']);
    assert.equal(out.exhaustionLevel, 1);
    assert.deepEqual(out.deathSaves, { successes: 1, failures: 2 });
  }
});

test('incoming que não é objeto é recusado', () => {
  for (const bad of [null, 3, 'x', [], undefined]) {
    assert.equal(applyPlayerSheetUpdate(stored(), bad, true, NOW), null);
  }
});

test('301 magias é recusado; 300 passa', () => {
  const s = stored();
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...createBlankSpell(), id: `s${i}` }));
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { spells: many(301) }), true, NOW), null);
  assert.ok(applyPlayerSheetUpdate(s, incoming(s, { spells: many(300) }), true, NOW));
  // vale também com a ficha travada: a mensagem inteira é validada
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { spells: many(301) }), false, NOW), null);
});

// Decisão: texto longo demais é cortado (não recusado); tipo errado é recusado.
test('nome com 201 caracteres é cortado em 200', () => {
  const s = stored();
  const out = applyPlayerSheetUpdate(s, incoming(s, { name: 'a'.repeat(201) }), true, NOW);
  assert.ok(out);
  assert.equal(out.name.length, 200);
});

test('descrição longa é cortada em 10.000', () => {
  const s = stored();
  const out = applyPlayerSheetUpdate(s, incoming(s, { backstory: 'b'.repeat(10_001) }), true, NOW);
  assert.ok(out);
  assert.equal(out.backstory.length, 10_000);
});

test('tipo errado é recusado', () => {
  const s = stored();
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { name: 42 }), true, NOW), null);
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { spells: 'x' }), true, NOW), null);
  // travada: tipo errado num caminho aplicado (magia guardada, casada por id)
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { spells: [{ ...s.spells[0], prepared: 'sim' }] }), false, NOW), null);
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { spellSlots: { 1: { used: '2' } } }), false, NOW), null);
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { spells: [{ ...createBlankSpell(), attack: 'magic' }] }), true, NOW), null);
});

test('números não finitos ou fora da faixa são recusados', () => {
  const s = stored();
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { level: Infinity }), true, NOW), null);
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { level: NaN }), true, NOW), null);
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { level: 21 }), true, NOW), null);
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { abilities: { ...s.abilities, str: 31 } }), true, NOW), null);
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { armorClass: 51 }), true, NOW), null);
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { spellAttackBonus: -21 }), true, NOW), null);
  assert.equal(
    applyPlayerSheetUpdate(s, incoming(s, { spellSlots: { ...s.spellSlots, 1: { max: 3, used: Infinity } } }), false, NOW),
    null,
  );
});

test('magia no formato antigo é normalizada', () => {
  const s = stored();
  const old = { id: 's7', name: 'Luz', level: 0, school: 'Evocação', prepared: true, description: 'Brilha.' };
  const out = applyPlayerSheetUpdate(s, incoming(s, { spells: [old] }), true, NOW);
  assert.ok(out);
  const sp = out.spells[0];
  assert.equal(sp.name, 'Luz');
  assert.equal(sp.attack, 'none');
  assert.equal(sp.save, '');
  assert.deepEqual(sp.classes, []);
  assert.equal(sp.healing, '');
});

test('playerSheetDiffers: igual quando a política não mexeu, diferente quando corrigiu', () => {
  const s = stored();
  const same = incoming(s, { spells: [{ ...s.spells[0], prepared: true }] });
  const out = applyPlayerSheetUpdate(s, same, false, NOW);
  assert.ok(out);
  assert.equal(playerSheetDiffers(out, same), false);
  const renamed = incoming(s, { name: 'Outro' });
  const out2 = applyPlayerSheetUpdate(s, renamed, false, NOW);
  assert.ok(out2);
  assert.equal(playerSheetDiffers(out2, renamed), true);
});

test('liberada: objetos parciais mesclam com a ficha guardada', () => {
  const s = stored();
  s.skills.stealth = { proficient: true, expertise: true };
  const inc = incoming(s, {
    spellSlots: { 1: { used: 1 } },
    skills: { stealth: { proficient: false } },
    abilities: { str: 16 },
  });
  const out = applyPlayerSheetUpdate(s, inc, true, NOW);
  assert.ok(out);
  assert.deepEqual(out.spellSlots[1], { max: 3, used: 1 });
  assert.deepEqual(out.skills.stealth, { proficient: false, expertise: true });
  assert.equal(out.abilities.str, 16);
  assert.equal(out.abilities.dex, s.abilities.dex);
});

test('liberada: espaço gasto não passa do total novo', () => {
  const s = stored();
  const inc = incoming(s, { spellSlots: { ...s.spellSlots, 2: { max: 1, used: 2 } } });
  const out = applyPlayerSheetUpdate(s, inc, true, NOW);
  assert.ok(out);
  assert.deepEqual(out.spellSlots[2], { max: 1, used: 1 });
});

// Valor fora da faixa gravado pelo próprio mestre não pode travar o jogador para sempre
test('travada: CA 51 guardada não impede gastar espaço', () => {
  const s = { ...stored(), armorClass: 51 };
  const out = applyPlayerSheetUpdate(s, incoming(s, { spellSlots: { ...s.spellSlots, 1: { max: 3, used: 1 } } }), false, NOW);
  assert.ok(out);
  assert.equal(out.spellSlots[1].used, 1);
  assert.equal(out.armorClass, 51);
});

test('travada: só os caminhos aplicados são validados', () => {
  const s = stored();
  const out = applyPlayerSheetUpdate(s, incoming(s, { name: 42, level: 99, spells: [{ ...s.spells[0], prepared: true }] }), false, NOW);
  assert.ok(out);
  assert.equal(out.spells[0].prepared, true);
  assert.equal(out.name, 'Brenna');
});

test('liberada: valor igual ao guardado passa sem checar faixa', () => {
  const s = {
    ...stored(),
    armorClass: 51,
    initiative: -25,
    spellSlots: { ...stored().spellSlots, 3: { max: 25, used: 0 } },
    classResources: [{ id: 'r1', name: 'Fúria', current: 1, max: 1500, rechargeOn: 'long' as const, description: '' }],
  };
  const out = applyPlayerSheetUpdate(s, incoming(s, { name: 'Brenna Vel' }), true, NOW);
  assert.ok(out);
  assert.equal(out.name, 'Brenna Vel');
  assert.equal(out.armorClass, 51);
  assert.equal(out.initiative, -25);
  assert.equal(out.spellSlots[3].max, 25);
  assert.equal(out.classResources[0].max, 1500);
});

test('liberada: mudar a CA para 51 é recusado', () => {
  const s = stored();
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { armorClass: 51 }), true, NOW), null);
});

test('números não inteiros são recusados', () => {
  const s = stored();
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { level: 2.5 }), true, NOW), null);
  assert.equal(applyPlayerSheetUpdate(s, incoming(s, { abilities: { ...s.abilities, str: 15.5 } }), true, NOW), null);
  assert.equal(
    applyPlayerSheetUpdate(s, incoming(s, { classResources: [{ ...s.classResources[0], current: 1.5 }] }), true, NOW),
    null,
  );
  // travada: espaço gasto e recurso atual também são inteiros
  assert.equal(
    applyPlayerSheetUpdate(s, incoming(s, { spellSlots: { ...s.spellSlots, 1: { max: 3, used: 1.5 } } }), false, NOW),
    null,
  );
  assert.equal(
    applyPlayerSheetUpdate(s, incoming(s, { classResources: [{ ...s.classResources[0], current: 0.5 }] }), false, NOW),
    null,
  );
});

test('liberada: ataques incompletos são completados e ganham id', () => {
  const s = stored();
  const out = applyPlayerSheetUpdate(s, incoming(s, { attacks: [{ id: 'a1', name: 'Espada' }, { name: 'Sem id' }] }), true, NOW);
  assert.ok(out);
  assert.equal(out.attacks.length, 2);
  assert.deepEqual(out.attacks[0], { id: 'a1', name: 'Espada', bonus: '', damage: '', damageType: '', range: '', notes: '' });
  assert.equal(typeof out.attacks[1].id, 'string');
  assert.ok(out.attacks[1].id.length > 0);
  assert.equal(out.attacks[1].name, 'Sem id');
  assert.equal(out.attacks[1].bonus, '');
});

test('ataques guardados fora do formato são normalizados (não objeto sai, id vira texto)', () => {
  const s = { ...stored(), attacks: [42, null, { name: 'Adaga', id: 7 }] as unknown as Character['attacks'] };
  const out = applyPlayerSheetUpdate(s, incoming(stored(), { spellSlots: { 1: { used: 1 } } }), false, NOW);
  assert.ok(out);
  assert.equal(out.attacks.length, 1);
  assert.equal(out.attacks[0].name, 'Adaga');
  assert.equal(typeof out.attacks[0].id, 'string');
  assert.equal(out.attacks[0].damage, '');
});

// O celular mostra PV/condições do estado ao vivo; a cópia dele desses campos fica velha de propósito
test('playerSheetDiffers ignora PV, condições, exaustão e salvaguardas contra a morte', () => {
  const s = stored();
  const sent = incoming(s, {
    spells: [{ ...s.spells[0], prepared: true }],
    hpCurrent: 20, hpTemp: 0, conditions: [], exhaustionLevel: 0, deathSaves: { successes: 0, failures: 0 },
  });
  const out = applyPlayerSheetUpdate(s, sent, false, NOW);
  assert.ok(out);
  assert.equal(out.hpCurrent, 7);
  assert.equal(playerSheetDiffers(out, sent), false);
});
