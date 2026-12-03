import { useEffect, useMemo, useState } from 'react';
import {
  ABILITIES, ABILITY_LABELS, ABILITY_SHORT, abilityMod, formatMod,
  type Ability5e, type AsiChoice, type Character, type CharacterBuild, type Skill5e,
} from '../../../types/character';
import {
  getBackground, getClass, getFeat, getRace, getSubclass, getSubrace, type Content,
} from '../../../rules/content';
import { computeDerived, raceAbilityChoiceRule } from '../../../rules/engine';
import { asiLevels, levelUpSummary, subclassLevel } from '../../../rules/progression';
import { OverrideField, type Bounds } from './OverrideField';
import { Picker } from './Picker';
import { Dialog } from './Dialog';
import {
  backgroundItem, classItem, featItem, formatBonuses, raceItem, skillLabel, subclassItem, subraceItem,
} from './pickerItems';
import styles from './BuildPanel.module.css';

interface Props {
  char: Character;
  build: CharacterBuild;
  content: Content;
  update: (p: Partial<Character>) => void;
  updateBuild: (p: Partial<CharacterBuild>) => void;
  bounds: { level: Bounds; ability: Bounds };
}

type PickerKind = 'class' | 'subclass' | 'race' | 'subrace' | 'background' | { feat: string };

function clamp(raw: string, [lo, hi]: Bounds, fallback: number): number {
  const n = parseInt(raw, 10);
  return Math.max(lo, Math.min(hi, Number.isNaN(n) ? fallback : n));
}

function ChoiceButton({ label, value, custom, placeholder, onClick }: {
  label: string; value?: string; custom?: boolean; placeholder: string; onClick: () => void;
}) {
  return (
    <div className={styles.choice}>
      <span className={styles.label}>{label}</span>
      <button type="button" className={`${styles.choiceBtn} ${value ? '' : styles.choiceEmpty}`} onClick={onClick}>
        <span className={styles.choiceName}>{value ?? placeholder}</span>
        {custom && <span className={styles.customSeal}>Próprio</span>}
        <span className={styles.chevron} aria-hidden>▾</span>
      </button>
    </div>
  );
}

// Escolhas que alimentam a calculadora: classe, subclasse, nível, raça, sub-raça, antecedente,
// perícias da classe, atributos-base e aumentos de atributo.
export function BuildPanel({ char, build, content, update, updateBuild, bounds }: Props) {
  const [picker, setPicker] = useState<PickerKind | null>(null);
  const [levelUp, setLevelUp] = useState(false);

  const cls = getClass(content, build.classId);
  const subclass = getSubclass(content, build.subclassId);
  const race = getRace(content, build.raceId);
  const subrace = getSubrace(content, build.subraceId);
  const background = getBackground(content, build.backgroundId);
  const subLvl = subclassLevel(content, cls?.id);
  const raceRule = raceAbilityChoiceRule(race);
  const derived = useMemo(() => computeDerived(char, content), [char, content]);

  function pickClass(id: string | null) {
    const next = getClass(content, id);
    const keepAsi = new Set(asiLevels(next, 20).map(String));
    updateBuild({
      classId: id,
      subclassId: subclass && subclass.classId === id ? build.subclassId : null,
      classSkills: [],
      asi: Object.fromEntries(Object.entries(build.asi).filter(([lvl]) => keepAsi.has(lvl))),
    });
  }

  function pickRace(id: string | null) {
    const next = getRace(content, id);
    updateBuild({
      raceId: id,
      subraceId: subrace && subrace.raceId === id ? build.subraceId : null,
      raceAbilityChoices: raceAbilityChoiceRule(next) ? build.raceAbilityChoices : [],
    });
  }

  function setAsi(level: number, choice: AsiChoice | null) {
    const asi = { ...build.asi };
    if (choice) asi[String(level)] = choice; else delete asi[String(level)];
    updateBuild({ asi });
  }

  // Perícias que já vêm da raça/antecedente não contam na escolha da classe
  const fromOthers = new Set<Skill5e>([...(race?.skillProfs ?? []), ...(background?.skillProfs ?? [])]);
  const classSkills = build.classSkills;

  function toggleClassSkill(s: Skill5e) {
    if (!cls) return;
    if (classSkills.includes(s)) updateBuild({ classSkills: classSkills.filter(x => x !== s) });
    else if (classSkills.length < cls.skillChoices.choose) updateBuild({ classSkills: [...classSkills, s] });
  }

  const showSubclass = subLvl !== null && (char.level >= subLvl || Boolean(build.subclassId));
  const asiList = asiLevels(cls, char.level);

  return (
    <>
      <div className={styles.grid}>
        <ChoiceButton label="Classe" value={cls?.name} custom={cls?.kind === 'custom'}
          placeholder="Escolher classe" onClick={() => setPicker('class')} />
        {showSubclass && (
          <ChoiceButton label="Subclasse" value={subclass?.classId === cls?.id ? subclass?.name : undefined}
            custom={subclass?.kind === 'custom'} placeholder="Escolher subclasse" onClick={() => setPicker('subclass')} />
        )}
        {!showSubclass && subLvl !== null && (
          <div className={styles.choice}>
            <span className={styles.label}>Subclasse</span>
            <span className={styles.hint}>A partir do nível {subLvl}</span>
          </div>
        )}
        <div className={`${styles.choice} ${styles.levelChoice}`}>
          <span className={styles.label}>Nível</span>
          <div className={styles.levelRow}>
            <input className={styles.input} type="number" min={bounds.level[0]} max={bounds.level[1]}
              aria-label="Nível" value={char.level}
              onChange={e => update({ level: clamp(e.target.value, bounds.level, char.level) })} />
            <button type="button" className={styles.levelUpBtn} disabled={char.level >= 20}
              onClick={() => setLevelUp(true)}>⬆ Subir de nível</button>
          </div>
        </div>
        <ChoiceButton label="Raça" value={race?.name} custom={race?.kind === 'custom'}
          placeholder="Escolher raça" onClick={() => setPicker('race')} />
        {race && race.subraceIds.length > 0 && (
          <ChoiceButton label="Sub-raça" value={subrace?.raceId === race.id ? subrace?.name : undefined}
            custom={subrace?.kind === 'custom'} placeholder="Escolher sub-raça" onClick={() => setPicker('subrace')} />
        )}
        <ChoiceButton label="Antecedente" value={background?.name} custom={background?.kind === 'custom'}
          placeholder="Escolher antecedente" onClick={() => setPicker('background')} />
      </div>

      {raceRule && (
        <div className={styles.section}>
          <span className={styles.label}>{race?.name}: +{raceRule.amount} em dois atributos à escolha</span>
          <div className={styles.inlineRow}>
            {[0, 1].map(i => {
              const other = build.raceAbilityChoices[1 - i];
              return (
                <select key={i} className={styles.input} aria-label={`Atributo ${i + 1} do bônus racial`}
                  value={build.raceAbilityChoices[i] ?? ''}
                  onChange={e => {
                    const next = [...build.raceAbilityChoices];
                    next[i] = e.target.value as Ability5e;
                    updateBuild({ raceAbilityChoices: next.filter((x): x is Ability5e => Boolean(x)) });
                  }}>
                  <option value="">—</option>
                  {ABILITIES.filter(ab => !raceRule.exclude.includes(ab) && ab !== other).map(ab => (
                    <option key={ab} value={ab}>{ABILITY_LABELS[ab]}</option>
                  ))}
                </select>
              );
            })}
          </div>
        </div>
      )}

      {cls && (
        <div className={styles.section}>
          <span className={styles.label}>
            Perícias da classe ({classSkills.length}/{cls.skillChoices.choose})
          </span>
          <div className={styles.chips}>
            {cls.skillChoices.from.map(s => {
              const on = classSkills.includes(s);
              const other = fromOthers.has(s) && !on;
              const full = !on && classSkills.length >= cls.skillChoices.choose;
              return (
                <button key={s} type="button" aria-pressed={on} disabled={other || full}
                  title={other ? 'Já vem da raça ou do antecedente' : undefined}
                  className={`${styles.chip} ${on ? styles.chipOn : ''}`} onClick={() => toggleClassSkill(s)}>
                  {on ? '✓ ' : ''}{skillLabel(s)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className={styles.section}>
        <span className={styles.sectionTitle}>Atributos</span>
        <div className={styles.abilityTable} role="table" aria-label="Atributos">
          <div className={styles.abilityHead} role="row">
            <span role="columnheader">Atr.</span><span role="columnheader">Base</span>
            <span role="columnheader">Raça</span><span role="columnheader">Aum.</span>
            <span role="columnheader">Total</span><span role="columnheader">Mod</span>
          </div>
          {ABILITIES.map(ab => {
            const racial = (race?.abilityBonuses[ab] ?? 0)
              + (subrace && subrace.raceId === race?.id ? subrace.abilityBonuses[ab] ?? 0 : 0)
              + (raceRule && build.raceAbilityChoices.includes(ab) ? raceRule.amount : 0);
            const asi = derived.abilities[ab] - build.baseAbilities[ab] - racial;
            return (
              <div key={ab} className={styles.abilityRow} role="row">
                <span className={styles.abilityName} title={ABILITY_LABELS[ab]}>{ABILITY_SHORT[ab]}</span>
                <input className={`${styles.input} ${styles.baseInput}`} type="number"
                  min={bounds.ability[0]} max={bounds.ability[1]}
                  aria-label={`${ABILITY_LABELS[ab]} (base)`} value={build.baseAbilities[ab]}
                  onChange={e => updateBuild({
                    baseAbilities: { ...build.baseAbilities, [ab]: clamp(e.target.value, bounds.ability, build.baseAbilities[ab]) },
                  })} />
                <span className={styles.bonus}>{racial ? formatMod(racial) : '—'}</span>
                <span className={styles.bonus}>{asi ? formatMod(asi) : '—'}</span>
                <OverrideField k={`ability:${ab}`} label={ABILITY_LABELS[ab]} bounds={bounds.ability} compact />
                <span className={styles.mod}>{formatMod(abilityMod(char.abilities[ab]))}</span>
              </div>
            );
          })}
        </div>
      </div>

      {asiList.length > 0 && (
        <div className={styles.section}>
          <span className={styles.sectionTitle}>Aumento no Valor de Atributo</span>
          {asiList.map(lvl => (
            <AsiRow key={lvl} level={lvl} choice={build.asi[String(lvl)]} content={content}
              onChange={c => setAsi(lvl, c)} onPickFeat={() => setPicker({ feat: String(lvl) })} />
          ))}
        </div>
      )}

      {picker === 'class' && (
        <Picker title="Classe" items={content.classes.map(c => classItem(content, c))}
          selected={build.classId ? [build.classId] : []} noneLabel="Tirar a classe"
          onConfirm={ids => pickClass(ids[0] ?? null)} onClose={() => setPicker(null)} />
      )}
      {picker === 'subclass' && cls && (
        <Picker title={`Subclasse de ${cls.name}`}
          items={content.subclasses.filter(s => s.classId === cls.id).map(s => subclassItem(content, s))}
          selected={build.subclassId ? [build.subclassId] : []} noneLabel="Tirar a subclasse"
          onConfirm={ids => updateBuild({ subclassId: ids[0] ?? null })} onClose={() => setPicker(null)} />
      )}
      {picker === 'race' && (
        <Picker title="Raça" items={content.races.map(r => raceItem(content, r))}
          selected={build.raceId ? [build.raceId] : []} noneLabel="Tirar a raça"
          onConfirm={ids => pickRace(ids[0] ?? null)} onClose={() => setPicker(null)} />
      )}
      {picker === 'subrace' && race && (
        <Picker title={`Sub-raça de ${race.name}`}
          items={race.subraceIds.map(id => getSubrace(content, id)).filter(s => s !== undefined)
            .map(s => subraceItem(content, s))}
          selected={build.subraceId ? [build.subraceId] : []} noneLabel="Tirar a sub-raça"
          onConfirm={ids => updateBuild({ subraceId: ids[0] ?? null })} onClose={() => setPicker(null)} />
      )}
      {picker === 'background' && (
        <Picker title="Antecedente" items={content.backgrounds.map(backgroundItem)}
          selected={build.backgroundId ? [build.backgroundId] : []} noneLabel="Tirar o antecedente"
          onConfirm={ids => updateBuild({ backgroundId: ids[0] ?? null })} onClose={() => setPicker(null)} />
      )}
      {picker !== null && typeof picker === 'object' && (
        <Picker title={`Talento (nível ${picker.feat})`} items={content.feats.map(featItem)}
          selected={(() => {
            const c = build.asi[picker.feat];
            return c && c.kind === 'feat' ? [c.featId] : [];
          })()}
          onConfirm={ids => { if (ids[0]) setAsi(Number(picker.feat), { kind: 'feat', featId: ids[0] }); }}
          onClose={() => setPicker(null)} />
      )}
      {levelUp && (
        <LevelUpDialog char={char} content={content} onClose={() => setLevelUp(false)}
          onApply={to => update({ level: to })} />
      )}
    </>
  );
}

type AsiMode = '' | 'plus2' | 'split' | 'feat';

function modeOf(choice: AsiChoice | undefined): AsiMode {
  if (!choice || typeof choice !== 'object') return '';
  if (choice.kind === 'feat') return 'feat';
  const values = Object.values(choice.bonuses ?? {});
  if (values.some(v => v === 2)) return 'plus2';
  return values.length > 0 ? 'split' : '';
}

function AsiRow({ level, choice, content, onChange, onPickFeat }: {
  level: number; choice: AsiChoice | undefined; content: Content;
  onChange: (c: AsiChoice | null) => void; onPickFeat: () => void;
}) {
  const [mode, setMode] = useState<AsiMode>(() => modeOf(choice));
  // Escolha trocada por fora (outro aparelho, desfazer): o modo acompanha
  useEffect(() => { const m = modeOf(choice); if (m) setMode(m); }, [choice]);
  const bonuses = choice?.kind === 'asi' ? choice.bonuses : {};
  const picked = ABILITIES.filter(ab => (bonuses[ab] ?? 0) > 0);
  const feat = choice?.kind === 'feat' ? getFeat(content, choice.featId) : undefined;

  function changeMode(m: AsiMode) {
    setMode(m);
    if (m === '') onChange(null);
    else if (m === 'feat') { if (choice?.kind !== 'feat') onChange(null); onPickFeat(); }
    else if (m === 'plus2' && picked[0]) onChange({ kind: 'asi', bonuses: { [picked[0]]: 2 } });
    else if (m === 'split') onChange(picked.length > 0 ? { kind: 'asi', bonuses: Object.fromEntries(picked.slice(0, 2).map(ab => [ab, 1])) } : null);
    else onChange(null);
  }

  function setSplit(i: number, ab: Ability5e | '') {
    const next = [...picked.slice(0, 2)];
    if (ab) next[i] = ab; else next.splice(i, 1);
    const unique = [...new Set(next.filter(Boolean))];
    onChange(unique.length > 0 ? { kind: 'asi', bonuses: Object.fromEntries(unique.map(a => [a, 1])) } : null);
  }

  return (
    <div className={styles.asiRow}>
      <span className={styles.asiLevel}>Nível {level}</span>
      <select className={styles.input} aria-label={`Aumento do nível ${level}`} value={mode}
        onChange={e => changeMode(e.target.value as AsiMode)}>
        <option value="">Não escolhido</option>
        <option value="plus2">+2 em um atributo</option>
        <option value="split">+1 em dois atributos</option>
        <option value="feat">Talento</option>
      </select>
      {mode === 'plus2' && (
        <select className={styles.input} aria-label={`Atributo +2 do nível ${level}`} value={picked[0] ?? ''}
          onChange={e => onChange(e.target.value ? { kind: 'asi', bonuses: { [e.target.value]: 2 } } : null)}>
          <option value="">—</option>
          {ABILITIES.map(ab => <option key={ab} value={ab}>{ABILITY_LABELS[ab]}</option>)}
        </select>
      )}
      {mode === 'split' && [0, 1].map(i => (
        <select key={i} className={styles.input} aria-label={`Atributo +1 (${i + 1}) do nível ${level}`}
          value={picked[i] ?? ''} onChange={e => setSplit(i, e.target.value as Ability5e | '')}>
          <option value="">—</option>
          {ABILITIES.filter(ab => ab !== picked[1 - i]).map(ab => <option key={ab} value={ab}>{ABILITY_LABELS[ab]}</option>)}
        </select>
      ))}
      {mode === 'feat' && (
        <button type="button" className={styles.choiceBtn} onClick={onPickFeat}>
          <span className={styles.choiceName}>{feat?.name ?? 'Escolher talento'}</span>
          {feat?.kind === 'custom' && <span className={styles.customSeal}>Próprio</span>}
          <span className={styles.chevron} aria-hidden>▾</span>
        </button>
      )}
      {mode !== '' && mode !== 'feat' && picked.length > 0 && (
        <span className={styles.hint}>{formatBonuses(bonuses)}</span>
      )}
    </div>
  );
}

function LevelUpDialog({ char, content, onClose, onApply }: {
  char: Character; content: Content; onClose: () => void; onApply: (to: number) => void;
}) {
  const s = useMemo(() => levelUpSummary(char, content), [char, content]);
  const nothing = !s.hpMax && !s.proficiencyBonus && s.newFeatures.length === 0 && s.slots.length === 0
    && s.resources.length === 0 && !s.asi && !s.subclass;
  return (
    <Dialog title={`Subir para o nível ${s.to}`} size="small" onClose={onClose}
      footer={(
        <>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>Cancelar</button>
          <button type="button" className={styles.primaryBtn} onClick={() => { onApply(s.to); onClose(); }}>
            Subir para o nível {s.to}
          </button>
        </>
      )}>
      <p className={styles.summaryIntro}>No nível {s.to} você ganha:</p>
      <ul className={styles.summary}>
        {s.hpMax && <li>PV máximo: {s.hpMax.from} → <strong>{s.hpMax.to}</strong></li>}
        {s.proficiencyBonus && (
          <li>Bônus de proficiência: {formatMod(s.proficiencyBonus.from)} → <strong>{formatMod(s.proficiencyBonus.to)}</strong></li>
        )}
        {s.newFeatures.length > 0 && <li>Habilidades novas: <strong>{s.newFeatures.join(', ')}</strong></li>}
        {s.slots.map(sl => (
          <li key={sl.level}>Espaços de {sl.level}º círculo: {sl.from} → <strong>{sl.to}</strong></li>
        ))}
        {s.resources.map(r => <li key={r.name}>{r.name}: {r.from} → <strong>{r.to}</strong></li>)}
        {s.asi && <li>Aumento no Valor de Atributo: +2 em um, +1 em dois ou um talento (em Atributos)</li>}
        {s.subclass && <li>Escolha da subclasse</li>}
        {nothing && <li>Nada muda nos valores calculados.</li>}
      </ul>
    </Dialog>
  );
}
