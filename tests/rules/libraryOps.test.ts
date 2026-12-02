import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyContent } from '../../src/rules/content.ts';
import {
  newCustomId, removeEntry, saveRace, saveSimple, saveSubclass, saveSubrace,
  subclassToDraft, raceToDraft,
} from '../../src/rules/libraryOps.ts';
import { parseContentLibrary } from '../../src/session/contentLibrary.ts';

const sub = (extra = {}) => ({
  id: 'custom:s1', classId: 'fighter', name: ' Sentinela ', description: 'd',
  abilities: [
    { id: 'custom:f2', level: 7, name: 'Postura', description: 'b' },
    { id: 'custom:f1', level: 3, name: 'Olhar', description: 'a' },
    { id: 'custom:f3', level: 3, name: '   ', description: 'vazia' },
  ], ...extra,
});

test('newCustomId: prefixo custom: e ids diferentes', () => {
  const a = newCustomId();
  assert.match(a, /^custom:[0-9a-f-]{16,}$/);
  assert.notEqual(a, newCustomId());
});

test('saveSubclass cria a subclasse e as habilidades por nível, ignorando habilidade sem nome', () => {
  const lib = saveSubclass(emptyContent(), sub());
  assert.equal(lib.subclasses[0].name, 'Sentinela');
  assert.deepEqual(lib.subclasses[0].levels, [{ level: 3, featureIds: ['custom:f1'] }, { level: 7, featureIds: ['custom:f2'] }]);
  assert.equal(lib.features.length, 2);
  assert.ok(lib.features.every(f => f.subclassId === 'custom:s1' && f.classId === 'fighter' && f.kind === 'custom'));
  assert.ok(parseContentLibrary(JSON.parse(JSON.stringify(lib))), 'a biblioteca gerada passa na validação');
});

test('saveSubclass editando: habilidade removida do formulário some', () => {
  let lib = saveSubclass(emptyContent(), sub());
  lib = saveSubclass(lib, sub({ abilities: [{ id: 'custom:f1', level: 3, name: 'Olhar 2', description: '' }] }));
  assert.equal(lib.subclasses.length, 1);
  assert.deepEqual(lib.features.map(f => f.name), ['Olhar 2']);
});

test('subclassToDraft devolve as habilidades por nível', () => {
  const lib = saveSubclass(emptyContent(), sub());
  const d = subclassToDraft(lib, lib.subclasses[0]);
  assert.deepEqual(d.abilities.map(a => a.level), [3, 7]);
});

test('removeEntry da subclasse leva as habilidades', () => {
  const lib = removeEntry(saveSubclass(emptyContent(), sub()), 'subclasses', 'custom:s1');
  assert.equal(lib.subclasses.length + lib.features.length, 0);
});

const race = (extra = {}) => ({
  id: 'custom:r1', name: 'Vhalethiano', description: '', size: 'Médio', speed: 30,
  abilityBonuses: { con: 2 }, languages: ['Comum'], skillProfs: [], weaponProf: [],
  traits: [{ id: 'custom:t1', name: 'Pele de Cinza', description: 'x' }], ...extra,
});

test('saveRace cria os traços e eles sobrevivem à validação', () => {
  const lib = saveRace(emptyContent(), race());
  assert.deepEqual(lib.races[0].traitIds, ['custom:t1']);
  assert.equal(lib.traits[0].name, 'Pele de Cinza');
  assert.ok(parseContentLibrary(JSON.parse(JSON.stringify(lib))));
  assert.equal(raceToDraft(lib, lib.races[0]).traits[0].name, 'Pele de Cinza');
});

test('saveRace editando: traço retirado some, o resto da biblioteca fica', () => {
  let lib = saveSimple(emptyContent(), 'feats', { kind: 'custom', id: 'custom:ft', name: 'F', prerequisite: '', description: '' });
  lib = saveRace(lib, race());
  lib = saveRace(lib, race({ traits: [] }));
  assert.equal(lib.traits.length, 0);
  assert.equal(lib.feats.length, 1);
  assert.equal(lib.races.length, 1);
});

test('subraça: salvar e excluir a raça leva a sub-raça e os traços', () => {
  let lib = saveRace(emptyContent(), race());
  lib = saveSubrace(lib, {
    id: 'custom:sr1', raceId: 'custom:r1', name: 'Cinzento', description: '', abilityBonuses: { wis: 1 },
    traits: [{ id: 'custom:t2', name: 'Olhar', description: '' }],
  });
  assert.equal(lib.traits.length, 2);
  lib = removeEntry(lib, 'races', 'custom:r1');
  assert.equal(lib.races.length + lib.subraces.length + lib.traits.length, 0);
});

test('excluir só a sub-raça preserva a raça e os traços dela', () => {
  let lib = saveRace(emptyContent(), race());
  lib = saveSubrace(lib, { id: 'custom:sr1', raceId: 'custom:r1', name: 'C', description: '', abilityBonuses: {}, traits: [{ id: 'custom:t2', name: 'O', description: '' }] });
  lib = removeEntry(lib, 'subraces', 'custom:sr1');
  assert.deepEqual(lib.traits.map(t => t.id), ['custom:t1']);
  assert.equal(lib.races.length, 1);
});

test('saveSimple substitui pelo id; removeEntry remove', () => {
  const feat = { kind: 'custom' as const, id: 'custom:ft', name: 'A', prerequisite: '', description: '' };
  let lib = saveSimple(emptyContent(), 'feats', feat);
  lib = saveSimple(lib, 'feats', { ...feat, name: 'B' });
  assert.deepEqual(lib.feats.map(f => f.name), ['B']);
  assert.equal(removeEntry(lib, 'feats', 'custom:ft').feats.length, 0);
});
