// Ficha interativa: ajustes do motor pedidos pela Tarefa 4 (alertas, Meio-elfo, proficiências
// automáticas, Estilo de Luta Defesa, notas de ataques automáticos) e regras de progressão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBuild, attackUserNotes, computeDerived } from '../../src/rules/engine.ts';
import { commitOverride, normalizeOverrideText, setOverride, sheetAlerts } from '../../src/rules/overrides.ts';
import { asiLevels, levelUpSummary, subclassLevel } from '../../src/rules/progression.ts';
import { getClass } from '../../src/rules/content.ts';
import { createDefaultCharacter, createNewCharacter, defaultBuild } from '../../src/types/character.ts';
import { normalizeCharacter } from '../../src/session/normalizeCharacter.ts';
import { abilities, fixtureContent, inv, makeChar } from './fixtures.ts';

const content = fixtureContent();

test('alerta não aparece quando o cálculo novo é igual ao valor ajustado', () => {
  const fighter = applyBuild(makeChar({ classId: 'fighter', baseAbilities: abilities({ con: 14 }) }, { level: 1 }), content);
  // PV 12 no nível 1; ajusta para 20 (cálculo reconhecido = 12)
  const adjusted = setOverride(fighter, 'hpMax', 20, content);
  assert.equal(adjusted.hpMax, 20);
  // CON 14 → 30: PV automático passa a ser 20, igual ao valor ajustado
  const stronger = applyBuild({ ...adjusted, build: { ...adjusted.build!, baseAbilities: abilities({ con: 30 }) } }, content);
  assert.equal(computeDerived(stronger, content).values.hpMax, 20);
  assert.deepEqual(sheetAlerts(stronger, content), []);
});

test('Meio-elfo: +1 em dois atributos escolhidos (no máximo dois, sem repetir nem Carisma)', () => {
  const base = makeChar({ raceId: 'half-elf', raceAbilityChoices: ['dex', 'con'] });
  const d = computeDerived(base, content);
  assert.equal(d.abilities.cha, 12);
  assert.equal(d.abilities.dex, 11);
  assert.equal(d.abilities.con, 11);
  assert.equal(d.abilities.str, 10);

  const tooMany = computeDerived(makeChar({ raceId: 'half-elf', raceAbilityChoices: ['dex', 'dex', 'cha', 'con', 'wis'] }), content);
  assert.equal(tooMany.abilities.dex, 11);
  assert.equal(tooMany.abilities.cha, 12);
  assert.equal(tooMany.abilities.con, 11);
  assert.equal(tooMany.abilities.wis, 10);

  // Outra raça ignora as escolhas
  const human = computeDerived(makeChar({ raceId: 'elf', raceAbilityChoices: ['con', 'wis'] }), content);
  assert.equal(human.abilities.con, 10);

  // Lista malformada não quebra
  const bad = makeChar({ raceId: 'half-elf' });
  (bad.build as unknown as Record<string, unknown>).raceAbilityChoices = 'dex';
  assert.equal(computeDerived(bad, content).abilities.dex, 10);
});

test('proficiências automáticas: trocar a classe desmarca as ganhas, mantém as manuais', () => {
  const base = makeChar({ classId: 'fighter', classSkills: ['athletics', 'perception'] });
  base.savingThrows = { ...base.savingThrows, wis: true, con: true };
  base.skills = { ...base.skills, stealth: { proficient: true, expertise: false } };
  const fighter = applyBuild(base, content);
  assert.equal(fighter.savingThrows.str, true);
  assert.equal(fighter.savingThrows.con, true);
  assert.equal(fighter.skills.athletics.proficient, true);
  // CON já estava marcada à mão: não vira automática
  assert.deepEqual(fighter.build!.autoProfs, { saves: ['str'], skills: ['athletics', 'perception'], expertise: [] });

  const wizard = applyBuild({ ...fighter, build: { ...fighter.build!, classId: 'wizard' } }, content);
  assert.equal(wizard.savingThrows.str, false);
  assert.equal(wizard.savingThrows.con, true);
  assert.equal(wizard.savingThrows.wis, true);
  assert.equal(wizard.savingThrows.int, true);
  // Perícias da classe antiga somem (não estão na lista do Mago) e são desmarcadas
  assert.equal(wizard.skills.athletics.proficient, false);
  assert.equal(wizard.skills.perception.proficient, false);
  assert.equal(wizard.skills.stealth.proficient, true);
  assert.deepEqual(wizard.build!.classSkills, []);
  assert.deepEqual(wizard.build!.autoProfs, { saves: ['int'], skills: [], expertise: [] });
  assert.deepEqual(applyBuild(wizard, content), wizard);
});

test('proficiências automáticas: trocar raça e antecedente desmarca as que deixaram de vir', () => {
  const elf = applyBuild(makeChar({ raceId: 'elf', backgroundId: 'acolyte' }), content);
  assert.equal(elf.skills.perception.proficient, true);
  assert.equal(elf.skills.insight.proficient, true);
  const human = applyBuild({ ...elf, build: { ...elf.build!, raceId: 'human', backgroundId: null } }, content);
  assert.equal(human.skills.perception.proficient, false);
  assert.equal(human.skills.insight.proficient, false);
  assert.equal(human.skills.religion.proficient, false);
});

test('Estilo de Luta Defesa: +1 na CA só com armadura', () => {
  const withArmor = makeChar({ classId: 'fighter', featureChoices: { 'fighting-style': ['fighting-style-defense'] } },
    { inventory: [inv('a', 'chain-mail')] });
  assert.equal(computeDerived(withArmor, content).values.armorClass, 17);
  const noArmor = makeChar({ classId: 'fighter', featureChoices: { 'fighting-style': ['fighting-style-defense'] } },
    { inventory: [inv('s', 'shield')] });
  assert.equal(computeDerived(noArmor, content).values.armorClass, 12);
  const dueling = makeChar({ classId: 'fighter', featureChoices: { 'fighting-style': ['fighting-style-dueling'] } },
    { inventory: [inv('a', 'chain-mail')] });
  assert.equal(computeDerived(dueling, content).values.armorClass, 16);
  // Escolha numa habilidade que o personagem não tem não conta
  const wizard = makeChar({ classId: 'wizard', featureChoices: { 'fighting-style': ['fighting-style-defense'] } },
    { inventory: [inv('a', 'chain-mail')] });
  assert.equal(computeDerived(wizard, content).values.armorClass, 16);
});

test('ataque automático guarda as notas do usuário entre recálculos', () => {
  const first = applyBuild(makeChar({ classId: 'fighter', baseAbilities: abilities({ str: 16 }) },
    { inventory: [inv('inv1', 'longsword')] }), content);
  const atk = first.attacks[0];
  assert.equal(atk.notes, 'Versátil (duas mãos): 1d10+3');
  assert.equal(attackUserNotes(atk.notes), '');
  const written = { ...first, attacks: [{ ...atk, notes: `${atk.notes}\nGuardada na bainha` }] };
  const stronger = applyBuild({ ...written, build: { ...written.build!, baseAbilities: abilities({ str: 18 }) } }, content);
  assert.equal(stronger.attacks[0].notes, 'Versátil (duas mãos): 1d10+4\nGuardada na bainha');
  assert.equal(attackUserNotes(stronger.attacks[0].notes), 'Guardada na bainha');
  assert.deepEqual(applyBuild(stronger, content), stronger);

  const dagger = applyBuild(makeChar({ classId: 'fighter' }, { inventory: [inv('d', 'dagger')] }), content);
  const noted = applyBuild({ ...dagger, attacks: [{ ...dagger.attacks[0], notes: 'Envenenada' }] }, content);
  assert.equal(noted.attacks[0].notes, 'Envenenada');
});

test('commitOverride: valor igual ao cálculo tira o ajuste; diferente ajusta; sem build só grava', () => {
  const fighter = applyBuild(makeChar({ classId: 'fighter', baseAbilities: abilities({ con: 14 }) }), content);
  const adjusted = commitOverride(fighter, 'hpMax', 15, content);
  assert.equal(adjusted.hpMax, 15);
  assert.ok('hpMax' in adjusted.overrides);
  const back = commitOverride(adjusted, 'hpMax', 12, content);
  assert.equal(back.hpMax, 12);
  assert.equal('hpMax' in back.overrides, false);
  // Igual ao cálculo sem ajuste anterior: nada de ✎
  assert.equal('armorClass' in commitOverride(fighter, 'armorClass', 10, content).overrides, false);

  const legacy = createDefaultCharacter('w1');
  const out = commitOverride(legacy, 'armorClass', 17, content);
  assert.equal(out.armorClass, 17);
  assert.deepEqual(out.overrides, {});
  // Conteúdo ainda não carregado: também só grava
  const noContent = commitOverride(fighter, 'armorClass', 14, null);
  assert.equal(noContent.armorClass, 14);
  assert.deepEqual(noContent.overrides, {});
});

test('nível da subclasse: primeiro nível de subclasse da classe no conteúdo', () => {
  assert.equal(subclassLevel(content, 'fighter'), 3);
  assert.equal(subclassLevel(content, 'sorcerer'), 1);
  // Mago: subclasse sem níveis cadastrados → padrão 3
  assert.equal(subclassLevel(content, 'wizard'), 3);
  // Sem subclasses
  assert.equal(subclassLevel(content, 'barbarian'), null);
  assert.equal(subclassLevel(content, 'sumiu'), null);
});

test('níveis de aumento de atributo até o nível atual', () => {
  assert.deepEqual(asiLevels(getClass(content, 'fighter'), 8), [4, 6, 8]);
  assert.deepEqual(asiLevels(getClass(content, 'wizard'), 3), []);
  assert.deepEqual(asiLevels(undefined, 20), []);
});

test('resumo de subir de nível: PV, proficiência, habilidades, espaços, recursos, aumento e subclasse', () => {
  const fighter = applyBuild(makeChar({ classId: 'fighter', baseAbilities: abilities({ con: 14 }) }, { level: 2 }), content);
  const s = levelUpSummary(fighter, content);
  assert.equal(s.from, 2);
  assert.equal(s.to, 3);
  assert.deepEqual(s.hpMax, { from: 20, to: 28 });
  assert.equal(s.proficiencyBonus, null);
  assert.deepEqual(s.newFeatures, []);
  assert.equal(s.subclass, true);
  assert.equal(s.asi, false);

  const at3 = applyBuild({ ...fighter, level: 3, build: { ...fighter.build!, subclassId: 'champion' } }, content);
  const s4 = levelUpSummary(at3, content);
  assert.equal(s4.asi, true);
  assert.equal(s4.subclass, false);
  assert.deepEqual(s4.proficiencyBonus, null);
  const s5 = levelUpSummary({ ...at3, level: 4 }, content);
  assert.deepEqual(s5.proficiencyBonus, { from: 2, to: 3 });
  assert.deepEqual(s5.newFeatures, ['Ataque Extra']);

  const wizard = applyBuild(makeChar({ classId: 'wizard' }, { level: 2 }), content);
  const w = levelUpSummary(wizard, content);
  assert.deepEqual(w.slots, [{ level: 1, from: 3, to: 4 }, { level: 2, from: 0, to: 2 }]);

  const barb = applyBuild(makeChar({ classId: 'barbarian' }, { level: 2 }), content);
  assert.deepEqual(levelUpSummary(barb, content).resources, [{ name: 'Fúria', from: 2, to: 3 }]);

  const max = levelUpSummary({ ...fighter, level: 20 }, content);
  assert.equal(max.to, 20);
});

test('padrões do build: escolhas do Meio-elfo e proficiências automáticas', () => {
  assert.deepEqual(defaultBuild().raceAbilityChoices, []);
  assert.deepEqual(defaultBuild().autoProfs, { saves: [], skills: [], expertise: [] });
  const raw = createDefaultCharacter('w1') as unknown as Record<string, unknown>;
  raw.build = { classId: 'fighter', raceAbilityChoices: 'x', autoProfs: { saves: 'str' } };
  const c = normalizeCharacter(raw);
  assert.deepEqual(c.build?.raceAbilityChoices, []);
  assert.deepEqual(c.build?.autoProfs, { saves: [], skills: [], expertise: [] });
  const ok = normalizeCharacter({ ...createDefaultCharacter('w1'), build: { ...defaultBuild(), raceAbilityChoices: ['dex'] } });
  assert.deepEqual(ok.build?.raceAbilityChoices, ['dex']);
  // Personagem novo já nasce com escolhas vazias (calculadora ligada)
  const fresh = createNewCharacter('w1');
  assert.deepEqual(fresh.build, defaultBuild());
  assert.equal(createDefaultCharacter('w1').build, null);
});

test('Especialização escolhida marca expertise (só em perícia proficiente) e é desfeita ao trocar', () => {
  const base = makeChar({
    classId: 'rogue', classSkills: ['stealth', 'acrobatics'],
    featureChoices: { 'rogue-expertise-1': ['stealth', 'perception', 'thieves-tools'] },
  });
  base.skills = { ...base.skills, insight: { proficient: true, expertise: true } };
  const rogue = applyBuild(base, content);
  assert.deepEqual(rogue.skills.stealth, { proficient: true, expertise: true });
  // Percepção sem proficiência: não ganha expertise; ferramenta não é perícia
  assert.deepEqual(rogue.skills.perception, { proficient: false, expertise: false });
  assert.deepEqual(rogue.build!.autoProfs.expertise, ['stealth']);
  assert.deepEqual(applyBuild(rogue, content), rogue);

  const swapped = applyBuild({ ...rogue, build: { ...rogue.build!, featureChoices: { 'rogue-expertise-1': ['acrobatics'] } } }, content);
  assert.deepEqual(swapped.skills.stealth, { proficient: true, expertise: false });
  assert.deepEqual(swapped.skills.acrobatics, { proficient: true, expertise: true });
  // Expertise manual fica
  assert.deepEqual(swapped.skills.insight, { proficient: true, expertise: true });
  assert.deepEqual(swapped.build!.autoProfs.expertise, ['acrobatics']);
});

test('Estilo de Luta Arquearia (+2 no ataque à distância) e Duelismo (+2 no dano com uma mão)', () => {
  const style = (id: string) => ({ classId: 'fighter', baseAbilities: abilities({ str: 16, dex: 14 }), featureChoices: { 'fighting-style': [id] } });
  const arch = applyBuild(makeChar(style('fighting-style-archery'),
    { inventory: [inv('bow', 'longbow'), inv('sw', 'longsword')] }), content);
  assert.equal(arch.attacks.find(a => a.source === 'item:bow')?.bonus, '+6');
  assert.equal(arch.attacks.find(a => a.source === 'item:sw')?.bonus, '+5');
  assert.equal(arch.attacks.find(a => a.source === 'item:bow')?.damage, '1d8+2');

  const duel = applyBuild(makeChar(style('fighting-style-dueling'),
    { inventory: [inv('sw', 'longsword'), inv('bow', 'longbow')] }), content);
  const sword = duel.attacks.find(a => a.source === 'item:sw')!;
  assert.equal(sword.bonus, '+5');
  assert.equal(sword.damage, '1d8+5');
  // Duas mãos (versátil) não ganha
  assert.equal(sword.versatileDamage, '1d10+3');
  // Distância e arma de duas mãos não ganham
  assert.equal(duel.attacks.find(a => a.source === 'item:bow')?.damage, '1d8+2');
});

test('texto digitado em ajuste de ataque: bônus vira número com sinal; vazio volta ao automático', () => {
  assert.deepEqual(normalizeOverrideText('attack:x:bonus', '7'), { kind: 'value', value: '+7' });
  assert.deepEqual(normalizeOverrideText('attack:x:bonus', ' +07 '), { kind: 'value', value: '+7' });
  assert.deepEqual(normalizeOverrideText('attack:x:bonus', '-1'), { kind: 'value', value: '-1' });
  assert.deepEqual(normalizeOverrideText('attack:x:bonus', ''), { kind: 'reset' });
  assert.deepEqual(normalizeOverrideText('attack:x:bonus', 'abc'), { kind: 'invalid' });
  assert.deepEqual(normalizeOverrideText('attack:x:bonus', '+5+2'), { kind: 'invalid' });
  assert.deepEqual(normalizeOverrideText('attack:x:damage', ' 1d8+5 '), { kind: 'value', value: '1d8+5' });
  assert.deepEqual(normalizeOverrideText('attack:x:damage', '  '), { kind: 'reset' });
});
