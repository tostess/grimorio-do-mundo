import {
  ABILITIES, ABILITY_LABELS, ABILITY_SHORT, abilityMod, formatMod,
  type Ability5e, type CharacterAbilities,
} from '../../../types/character';
import type { EvaluateResult, TablePolicy } from '../../../domain/character-builder/contract';
import { pointBuyCost, suggestedAbilities } from '../../../domain/character-builder/engine';
import {
  POINT_BUY_BUDGET, POINT_BUY_MAX, POINT_BUY_MIN, STANDARD_ARRAY,
} from '../../../data/character-builder/abilityMethods';
import { ABILITY_EXPLAIN } from '../../../data/character-builder/guide';
import { abilityPriorities } from '../../../domain/character-builder/ranking';
import { MedalBadge } from './OptionList';
import styles from './CharacterBuilder.module.css';

interface Props {
  result: EvaluateResult;
  policy: TablePolicy;
  onChange: (value: CharacterAbilities | null) => void;
}

const EMPTY_POINT_BUY: CharacterAbilities = { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 };

export function AbilitiesPage({ result, policy, onChange }: Props) {
  const base = result.draft.baseAbilities;
  const final = result.preview?.abilities ?? null;
  const priorities = abilityPriorities(result.draft.classId);
  const className = result.preview?.class ?? '';
  const suggestion = suggestedAbilities(result.draft.classId);
  const isArray = policy.abilityMethod === 'standard_array';
  const errors = result.issues.filter(i => i.step === 'abilities' && i.requirementId === null);

  const used = base ? ABILITIES.map(ab => base[ab]) : [];

  function setArrayValue(ab: Ability5e, raw: string) {
    const value = Number(raw);
    const current: CharacterAbilities = base ?? { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    const next = { ...current, [ab]: value };
    // Valor já usado em outro atributo: troca os dois (o conjunto continua válido)
    const other = ABILITIES.find(x => x !== ab && current[x] === value && value !== 0);
    if (other) next[other] = current[ab];
    onChange(next);
  }

  function bump(ab: Ability5e, delta: number) {
    const current = base ?? EMPTY_POINT_BUY;
    const v = Math.min(POINT_BUY_MAX, Math.max(POINT_BUY_MIN, current[ab] + delta));
    onChange({ ...current, [ab]: v });
  }

  const spent = base && !isArray ? pointBuyCost(base) : null;

  return (
    <div className={styles.page}>
      <p className={styles.lead}>
        {isArray
          ? 'Distribua os valores 15, 14, 13, 12, 10 e 8 — cada um uma vez. A raça soma bônus depois.'
          : `Compra de pontos: cada atributo começa em 8 e você tem ${POINT_BUY_BUDGET} pontos. Valores altos custam mais.`}
      </p>
      <p className={styles.muted}>Método definido pela mesa. {isArray ? 'Compra de pontos' : 'Conjunto padrão'} e rolagem de dados não estão disponíveis nesta mesa.</p>
      {priorities.length > 0 && (
        <div className={styles.hintBox}>
          <strong>Onde colocar os valores altos{className ? ` (${className})` : ''}:</strong>
          <div className={styles.priorityRow}>
            {priorities.map((ab, i) => (
              <MedalBadge key={ab} rank={(i + 1) as 1 | 2 | 3} text={`${i + 1}ª ${ABILITY_LABELS[ab]}`} />
            ))}
          </div>
          <p className={styles.muted}>
            {isArray
              ? `Coloque o 15 em ${ABILITY_SHORT[priorities[0]]}, o 14 em ${ABILITY_SHORT[priorities[1]]} e o 13 em ${ABILITY_SHORT[priorities[2]]}.`
              : `Gaste mais pontos em ${ABILITY_SHORT[priorities[0]]}, depois ${ABILITY_SHORT[priorities[1]]} e ${ABILITY_SHORT[priorities[2]]}.`}
            {' '}Ou toque em "Sugerir pela classe" para preencher tudo de uma vez.
          </p>
        </div>
      )}
      {suggestion && (
        <button type="button" className={styles.secondaryBtn} onClick={() => onChange(suggestion)}>
          ✨ Sugerir pela classe
        </button>
      )}
      {!isArray && <p className={styles.counter}>Pontos gastos: {spent ?? '—'} de {POINT_BUY_BUDGET}</p>}
      <div className={styles.abilityGrid}>
        {ABILITIES.map(ab => {
          const value = base?.[ab] ?? 0;
          const total = final?.[ab] ?? null;
          const bonus = total !== null && base ? total - base[ab] : 0;
          const prio = priorities.indexOf(ab);
          return (
            <div key={ab} className={`${styles.abilityRow} ${prio >= 0 ? styles.abilityKey : ''}`}>
              <div className={styles.abilityName}>
                <strong>{ABILITY_SHORT[ab]}</strong> <span className={styles.abilityLabel}>{ABILITY_LABELS[ab]}</span>
                {prio >= 0 && <> <MedalBadge rank={(prio + 1) as 1 | 2 | 3} text={`${prio + 1}ª prioridade`} /></>}
                <p className={styles.optShort}>{ABILITY_EXPLAIN[ab]}</p>
              </div>
              <div className={styles.abilityControls}>
                {isArray ? (
                  <select className={styles.select} value={value || ''} aria-label={`Valor de ${ABILITY_LABELS[ab]}`}
                    onChange={e => setArrayValue(ab, e.target.value)}>
                    <option value="">—</option>
                    {STANDARD_ARRAY.map(v => (
                      <option key={v} value={v}>{v}{used.includes(v) && value !== v ? ' (troca)' : ''}</option>
                    ))}
                  </select>
                ) : (
                  <div className={styles.stepper}>
                    <button type="button" className={styles.stepBtn} aria-label={`Diminuir ${ABILITY_LABELS[ab]}`} onClick={() => bump(ab, -1)}>−</button>
                    <span className={styles.stepValue}>{base?.[ab] ?? 8}</span>
                    <button type="button" className={styles.stepBtn} aria-label={`Aumentar ${ABILITY_LABELS[ab]}`} onClick={() => bump(ab, 1)}>+</button>
                  </div>
                )}
                <span className={styles.abilityFinal} aria-label={`Total de ${ABILITY_LABELS[ab]}`}>
                  {total !== null ? <>{bonus > 0 && <small>+{bonus} raça → </small>}<strong>{total}</strong> ({formatMod(abilityMod(total))})</> : '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {errors.map(i => (
        <p key={i.code} className={i.severity === 'error' ? styles.issueError : styles.issueHint}>{i.message}{i.correction ? ` ${i.correction}` : ''}</p>
      ))}
    </div>
  );
}
