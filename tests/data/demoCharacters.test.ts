import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ContentData, ContentItem } from '../../src/rules/content.ts';
import { buildContent, emptyContent } from '../../src/rules/content.ts';
import { sheetAlerts } from '../../src/rules/overrides.ts';
import { applyBuild } from '../../src/rules/engine.ts';
import { normalizeName } from '../../src/rules/names.ts';
import { createDemoCharacters } from '../../src/data/demoCharacters.ts';

type Core = Omit<ContentData, 'items' | 'spells'>;
const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../../src/data/srd/${name}`, import.meta.url), 'utf8')) as T;
const core = read<Core>('srdCore.json');
const items = read<{ items: ContentItem[] }>('srdItems.json').items;
const kind = <T extends object>(list: T[]) => list.map(x => ({ ...x, kind: 'srd' as const }));
const content = buildContent({
  ...emptyContent(),
  classes: kind(core.classes), subclasses: kind(core.subclasses), features: kind(core.features),
  races: kind(core.races), subraces: kind(core.subraces), traits: kind(core.traits),
  backgrounds: kind(core.backgrounds), feats: kind(core.feats), items: kind(items),
}, emptyContent());

const all = createDemoCharacters([], content);
const pcs = all.filter(c => c.id.startsWith('vhaleth-pc-'));

test('os 5 PCs do demo têm build do SRD, nível 5 e itens do catálogo', () => {
  assert.equal(pcs.length, 5);
  for (const pc of pcs) {
    assert.equal(pc.level, 5, pc.name);
    assert.ok(pc.build && pc.build.classId, `${pc.name} sem classe no build`);
    assert.ok(pc.inventory.length > 0, `${pc.name} sem inventário`);
    for (const it of pc.inventory) assert.ok(it.itemId && items.some(i => i.id === it.itemId), `${pc.name}: ${it.itemId}`);
    assert.ok(pc.inventory.some(i => i.equipped), `${pc.name} sem nada equipado`);
  }
});

test('os PCs calculados com o SRD real não têm alertas', () => {
  for (const pc of pcs) assert.deepEqual(sheetAlerts(pc, content), [], pc.name);
});

test('recalcular não muda nada: a ficha gravada já é a calculada', () => {
  for (const pc of pcs) assert.deepEqual(applyBuild(pc, content), pc, pc.name);
});

test('arma equipada aparece uma vez: sem ataque manual repetido nem ataque automático duplicado', () => {
  for (const pc of pcs) {
    const names = pc.attacks.map(a => normalizeName(a.name));
    assert.equal(new Set(names).size, names.length, `${pc.name}: ${names.join(', ')}`);
    const equippedWeapons = pc.inventory.filter(i => i.equipped && items.find(x => x.id === i.itemId)?.weapon);
    const auto = pc.attacks.filter(a => a.source?.startsWith('item:'));
    assert.equal(auto.length, equippedWeapons.length, pc.name);
    for (const w of equippedWeapons) {
      const manual = pc.attacks.filter(a => !a.source && normalizeName(a.name) === normalizeName(w.name));
      assert.equal(manual.length, 0, `${pc.name}: ataque manual repete ${w.name}`);
    }
  }
});

test('os números do PC coincidem com a calculadora, e só a Ladina tem ajuste (conjura pela subclasse)', () => {
  for (const pc of pcs) {
    const keys = Object.keys(pc.overrides);
    if (pc.id === 'vhaleth-pc-lyanea') assert.deepEqual(keys.sort(), ['slot:1', 'spellAttackBonus', 'spellSaveDC']);
    else assert.deepEqual(keys, [], pc.name);
  }
});

test('sem conteúdo as fichas continuam abrindo (só o texto, sem cálculo)', () => {
  const plain = createDemoCharacters([]);
  assert.equal(plain.length, 8);
  assert.ok(plain.filter(c => c.build).length >= 5);
});
