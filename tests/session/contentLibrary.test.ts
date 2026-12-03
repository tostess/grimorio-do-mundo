import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyContent, type ContentData } from '../../src/rules/content.ts';
import { createBlankSpell } from '../../src/types/character.ts';
import {
  parseContentLibrary, validateLibraryChange, InvalidLibraryError, MAX_TEXT_LEN, diffLibrary, libraryToRows, rowsToLibrary, isEmptyLibrary,
} from '../../src/session/contentLibrary.ts';

const feature = { kind: 'custom', id: 'custom:f1', name: 'Olhar de Aço', description: 'x', level: 3, classId: 'fighter', subclassId: 'custom:s1', options: null };
const sample = (): ContentData => ({
  ...emptyContent(),
  subclasses: [{ kind: 'custom', id: 'custom:s1', classId: 'fighter', name: 'Sentinela', description: 'd', levels: [{ level: 3, featureIds: ['custom:f1'] }] }],
  features: [feature as ContentData['features'][number]],
  races: [{ kind: 'custom', id: 'custom:r1', name: 'Vhalethiano', speed: 30, size: 'Médio', abilityBonuses: { con: 2 }, traitIds: ['custom:t1'], languages: ['Comum'], description: '', subraceIds: [], skillProfs: ['stealth'], weaponProf: [] }],
  subraces: [{ kind: 'custom', id: 'custom:sr1', raceId: 'custom:r1', name: 'Cinzento', description: '', abilityBonuses: { wis: 1 }, traitIds: [] }],
  traits: [{ kind: 'custom', id: 'custom:t1', name: 'Pele de Cinza', description: 'x' }],
  backgrounds: [{ kind: 'custom', id: 'custom:b1', name: 'Cinzeiro', description: '', skillProfs: ['insight'], toolProfs: [], languages: 1, featureName: 'F', featureDescription: 'D' }],
  feats: [{ kind: 'custom', id: 'custom:ft1', name: 'Sorte', prerequisite: '', description: 'x' }],
  items: [{
    kind: 'custom', id: 'custom:i1', name: 'Lâmina', category: 'weapon', subcategory: 'Espada', weightKg: 1.5,
    cost: { qty: 10, unit: 'po' }, description: '',
    weapon: { group: 'martial', range: 'melee', damage: '1d8', damageType: 'cortante', versatileDamage: '1d10', rangeNormal: null, rangeLong: null, properties: ['versatile'] },
    magic: { rarity: 'raro', attunement: true, type: 'arma' },
  }],
  spells: [{ ...createBlankSpell(), id: 'custom:sp1', name: 'Pulso', kind: 'custom' } as ContentData['spells'][number]],
});

test('biblioteca bem formada é aceita e fica com kind custom', () => {
  const out = parseContentLibrary(JSON.parse(JSON.stringify(sample())));
  assert.ok(out);
  assert.equal(out.subclasses[0].name, 'Sentinela');
  assert.equal(out.items[0].weapon?.damage, '1d8');
  assert.equal((out.spells[0] as unknown as { kind: string }).kind, 'custom');
});

test('kind vindo da rede é sobrescrito: nunca "srd"', () => {
  const raw = JSON.parse(JSON.stringify(sample()));
  raw.feats[0].kind = 'srd';
  assert.equal((parseContentLibrary(raw)!.feats[0] as { kind: string }).kind, 'custom');
});

test('biblioteca vazia é aceita; lista ausente vira vazia', () => {
  assert.ok(parseContentLibrary(emptyContent()));
  const partial = parseContentLibrary({ feats: [] });
  assert.ok(partial);
  assert.deepEqual(partial.items, []);
});

test('malformado é recusado', () => {
  for (const bad of [null, undefined, 3, 'x', [], { feats: 'x' }, { feats: [null] }, { feats: [{}] }]) {
    assert.equal(parseContentLibrary(bad), null, JSON.stringify(bad));
  }
});

test('campo com tipo errado derruba a biblioteca inteira', () => {
  const cases: ((d: any) => void)[] = [
    d => { d.feats[0].description = 5; },
    d => { d.feats[0].name = ''; },
    d => { d.items[0].category = 'arma'; },
    d => { d.items[0].weightKg = 'pesado'; },
    d => { d.items[0].weapon.properties = 'x'; },
    d => { d.races[0].speed = Infinity; },
    d => { d.races[0].abilityBonuses = { luck: 2 }; },
    d => { d.races[0].abilityBonuses = { con: 'x' }; },
    d => { d.races[0].skillProfs = ['voar']; },
    d => { d.subclasses[0].levels = [{ level: 'x', featureIds: [] }]; },
    d => { d.subclasses[0].levels = [{ level: 3, featureIds: [1] }]; },
    d => { d.features[0].options = { choose: 1, items: [{ id: 1 }] }; },
    d => { d.backgrounds[0].languages = 'dois'; },
    d => { d.spells[0].level = 12; },
    d => { d.spells[0].damage = 3; },
    d => { d.spells[0].classes = 'mago'; },
    d => { d.items[0].id = 'x'.repeat(500); },
  ];
  for (const mutate of cases) {
    const raw = JSON.parse(JSON.stringify(sample()));
    mutate(raw);
    assert.equal(parseContentLibrary(raw), null, String(mutate));
  }
});

test('lista grande demais é recusada', () => {
  const raw = JSON.parse(JSON.stringify(sample()));
  raw.feats = Array.from({ length: 501 }, (_, i) => ({ kind: 'custom', id: `custom:${i}`, name: 'F', prerequisite: '', description: '' }));
  assert.equal(parseContentLibrary(raw), null);
});

test('classes enviadas são ignoradas (a biblioteca não tem classes)', () => {
  const raw = { ...sample(), classes: [{ id: 'x' }] };
  assert.deepEqual(parseContentLibrary(raw)!.classes, []);
});

test('linhas do banco: ida e volta', () => {
  const lib = sample();
  const rows = libraryToRows(lib);
  assert.equal(rows.length, 9);
  const back = rowsToLibrary(rows.map(r => ({ kind: r.kind, data_json: JSON.stringify(r.entry) })));
  assert.deepEqual(back, lib);
});

test('linha corrompida ou de tipo desconhecido é ignorada', () => {
  const back = rowsToLibrary([
    { kind: 'feats', data_json: '{nao-json' },
    { kind: 'classes', data_json: JSON.stringify({ id: 'x' }) },
    { kind: 'feats', data_json: JSON.stringify({ id: 'custom:ruim', name: 'X' }) },
    { kind: 'feats', data_json: JSON.stringify(sample().feats[0]) },
  ]);
  assert.equal(back.feats.length, 1);
  assert.deepEqual(back.classes, []);
});

test('diffLibrary: acrescenta, altera e remove só o que mudou', () => {
  const prev = sample();
  const next = sample();
  next.feats = [{ ...next.feats[0], description: 'novo' }, { kind: 'custom', id: 'custom:ft2', name: 'Outro', prerequisite: '', description: '' }];
  next.traits = [];
  const d = diffLibrary(prev, next);
  assert.deepEqual(d.upserts.map(u => `${u.kind}:${u.entry.id}`).sort(), ['feats:custom:ft1', 'feats:custom:ft2']);
  assert.deepEqual(d.deletes, [{ kind: 'traits', id: 'custom:t1' }]);
});

test('diffLibrary sem mudança não faz nada', () => {
  const d = diffLibrary(sample(), sample());
  assert.equal(d.upserts.length + d.deletes.length, 0);
});

test('isEmptyLibrary', () => {
  assert.equal(isEmptyLibrary(emptyContent()), true);
  assert.equal(isEmptyLibrary(sample()), false);
});

test('validateLibraryChange devolve a biblioteca normalizada', () => {
  const next = validateLibraryChange(emptyContent(), l => ({
    ...l, feats: [{ kind: 'custom', id: 'custom:a', name: 'A', prerequisite: '', description: '' }],
  }));
  assert.equal(next.feats.length, 1);
});

test('validateLibraryChange lança InvalidLibraryError quando o resultado não passa', () => {
  const tooBig = (l: ContentData): ContentData => ({
    ...l, feats: [{ kind: 'custom', id: 'custom:a', name: 'A', prerequisite: '', description: 'x'.repeat(MAX_TEXT_LEN + 1) }],
  });
  assert.throws(() => validateLibraryChange(emptyContent(), tooBig), InvalidLibraryError);
  const noName = (l: ContentData): ContentData => ({
    ...l, feats: [{ kind: 'custom', id: 'custom:a', name: '', prerequisite: '', description: '' }],
  });
  assert.throws(() => validateLibraryChange(emptyContent(), noName), InvalidLibraryError);
});
