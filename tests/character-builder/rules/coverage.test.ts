import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPolicy, finalizeBuilder, newDraft, suggestedAbilities } from '../../../src/domain/character-builder/engine.ts';
import { sheetAlerts } from '../../../src/rules/overrides.ts';
import { srdContent } from '../srdContent.ts';
import { autoComplete } from '../autoComplete.ts';

const content = srdContent();
const policy = createPolicy('standard_array');

test('todas as 12 classes × 9 raças do SRD concluem o nível 1 pelo guia, sem alerta na ficha', () => {
  let count = 0;
  for (const cls of content.classes) {
    for (const race of content.races) {
      const draft = {
        ...newDraft(policy, content, `${cls.id}-${race.id}`), name: 'Teste',
        classId: cls.id, raceId: race.id, backgroundId: 'acolyte', baseAbilities: suggestedAbilities(cls.id),
      };
      const r = autoComplete(draft);
      const errs = r.issues.filter(i => i.severity === 'error');
      assert.deepEqual(errs, [], `${cls.id}/${race.id}: ${errs.map(e => e.message).join('; ')}`);
      const fin = finalizeBuilder(r.draft, policy, content);
      assert.equal(fin.ok, true, `${cls.id}/${race.id}`);
      if (!fin.ok) continue;
      assert.equal(fin.character.level, 1);
      assert.ok(fin.character.hpMax > 0);
      assert.deepEqual(sheetAlerts(fin.character, content), [], `${cls.id}/${race.id}`);
      assert.ok(fin.character.inventory.length > 0, `${cls.id}/${race.id} sem equipamento`);
      for (const it of fin.character.inventory) assert.ok(content.items.some(i => i.id === it.itemId && i.category !== 'magic'));
      count++;
    }
  }
  assert.equal(count, 108);
});
