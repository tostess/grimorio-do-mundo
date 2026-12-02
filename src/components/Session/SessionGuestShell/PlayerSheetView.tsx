import { useSessionStore } from '../../../store/sessionContext';
import {
  ABILITIES, ABILITY_LABELS, ABILITY_SHORT, SKILL_LIST, CONDITION_LABELS, CONDITION_DESCRIPTIONS,
  abilityMod, formatMod, createBlankSpell, type Ability5e, type Skill5e, type SpellSlotLevel,
} from '../../../types/character';
import type { AssignedCharacter } from '../../../types/session';
import type { PlayerSheet } from '../../../session/playerSheet';
import { initials, CollapsibleSection, DiceRoller } from './parts';
import shell from './SessionGuestShell.module.css';
import styles from './PlayerSheetView.module.css';

const SLOT_LEVELS: SpellSlotLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

// "+5" -> "+5"; "5" -> "+5" (garante sinal para virar notação de dado válida)
function signedBonus(bonus: string): string {
  const trimmed = bonus.trim();
  return /^[+-]/.test(trimmed) ? trimmed : `+${trimmed}`;
}

// Mesma regra de skillMod/savingThrowMod, sobre a ficha do jogador (que não é um Character completo)
function skillBonus(sheet: PlayerSheet, skill: Skill5e, ability: Ability5e): number {
  const base = abilityMod(sheet.abilities[ability]);
  const entry = sheet.skills[skill];
  if (entry?.expertise) return base + sheet.proficiencyBonus * 2;
  if (entry?.proficient) return base + sheet.proficiencyBonus;
  return base;
}

function saveBonus(sheet: PlayerSheet, ability: Ability5e): number {
  const base = abilityMod(sheet.abilities[ability]);
  return sheet.savingThrows[ability] ? base + sheet.proficiencyBonus : base;
}

export function PlayerSheetView() {
  const { session, rollDice, sendPlayerAction } = useSessionStore();
  const summary = session.myCharacter;
  const sheet = session.mySheet && summary && session.mySheet.id === summary.id ? session.mySheet : null;

  if (!summary) {
    return (
      <div className={shell.characterPanel}>
        <div className={shell.emptyState}>
          <h2>Ficha</h2>
          <p>Sua ficha aparece aqui assim que você entra com um personagem.</p>
        </div>
      </div>
    );
  }

  // HP e condições vêm do estado ao vivo (o mestre altera durante o jogo), nunca da cópia estática
  const combatEntry = session.combat.entries.find(e => e.characterId === summary.id);
  const hpCurrent = combatEntry?.hp ?? summary.hpCurrent;
  const hpMax = combatEntry?.hpMax ?? summary.hpMax;
  const conditions = combatEntry?.conditions ?? summary.conditions;
  const hpPercent = hpMax > 0 ? Math.max(0, Math.min(100, (hpCurrent / hpMax) * 100)) : 0;
  const avatar = sheet?.avatarDataUrl ?? summary.avatarDataUrl;

  const rollCheck = (label: string, mod: number) => rollDice(`1d20${formatMod(mod)}`, label);

  // Bônus não numérico (ex: "FOR+prof") não vira dado; dano vazio ou inválido não rola.
  // O anúncio no Log não leva números — eles aparecem em Rolagens.
  function rollAttack(attack: AssignedCharacter['attacks'][number]) {
    sendPlayerAction(`usou ${attack.name}`);
    rollDice(`1d20${signedBonus(attack.bonus)}`, `${attack.name} — ataque`);
    if (attack.damage.trim()) rollDice(attack.damage.trim(), `${attack.name} — dano`);
  }

  const announceUse = (name: string) => sendPlayerAction(`usou ${name}`);

  const spells = sheet?.spells ?? summary.spells.map(s => ({
    ...createBlankSpell(), ...s, castingTime: '', components: '', duration: '', concentration: false, ritual: false,
  }));
  const features = sheet?.features ?? [];
  const resources = summary.classResources.map(r => ({
    ...r, description: sheet?.classResources.find(sr => sr.id === r.id)?.description ?? '',
  }));
  const spellLevels = [...new Set(spells.map(s => s.level))].sort((a, b) => a - b);
  const slots = sheet ? SLOT_LEVELS.filter(l => sheet.spellSlots[l]?.max > 0) : [];
  const traits = sheet
    ? ([
        ['Personalidade', sheet.personality], ['Ideais', sheet.ideals], ['Vínculos', sheet.bonds],
        ['Defeitos', sheet.flaws], ['Aparência', sheet.appearance], ['História', sheet.backstory],
      ] as const).filter(([, v]) => v.trim())
    : [];

  return (
    <div className={shell.characterPanel}>
      <section className={shell.charHero}>
        <div className={shell.portraitLg}>
          {avatar ? <img src={avatar} alt={summary.name} className={shell.portraitImg} /> : <span>{initials(summary.name)}</span>}
        </div>
        <div className={shell.heroInfo}>
          <h2>{summary.name}</h2>
          <p>
            {[summary.race, summary.class, summary.subclass].filter(Boolean).join(' · ')}
            {summary.level ? ` · Nível ${summary.level}` : ''}
          </p>
          {sheet && (sheet.background || sheet.alignment) && (
            <p>{[sheet.background, sheet.alignment].filter(Boolean).join(' · ')}</p>
          )}
        </div>
      </section>

      <div className={shell.hpBlock}>
        <div className={shell.hpText}>{hpCurrent}/{hpMax} PV{summary.hpTemp ? ` (+${summary.hpTemp} temp.)` : ''}</div>
        <div className={shell.hpBar}><span style={{ width: `${hpPercent}%` }} /></div>
      </div>

      <section className={shell.statGrid}>
        <div><span>CA</span><strong>{summary.armorClass}</strong></div>
        <button type="button" title="Rolar iniciativa" onClick={() => rollCheck('Iniciativa', summary.initiative)}>
          <span>Iniciativa</span><strong>{formatMod(summary.initiative)}</strong>
        </button>
        <div><span>Velocidade</span><strong>{summary.speed} ft</strong></div>
        <div><span>Proficiência</span><strong>{sheet ? formatMod(sheet.proficiencyBonus) : '—'}</strong></div>
      </section>

      {conditions.length > 0 && (
        <section className={shell.panel}>
          <h3>Condições</h3>
          <div className={shell.badges}>
            {conditions.map(c => (
              <span key={c} title={CONDITION_DESCRIPTIONS[c as keyof typeof CONDITION_DESCRIPTIONS] ?? ''}>
                {CONDITION_LABELS[c as keyof typeof CONDITION_LABELS] ?? c}
              </span>
            ))}
          </div>
        </section>
      )}

      {sheet && (
        <CollapsibleSection title="💪 Atributos">
          <div className={styles.abilityGrid}>
            {ABILITIES.map(ab => {
              const mod = abilityMod(sheet.abilities[ab]);
              return (
                <button key={ab} className={styles.ability} onClick={() => rollCheck(`Teste de ${ABILITY_LABELS[ab]}`, mod)}
                  title={`Rolar teste de ${ABILITY_LABELS[ab]}`}>
                  <span className={styles.abilityShort}>{ABILITY_SHORT[ab]}</span>
                  <strong className={styles.abilityMod}>{formatMod(mod)}</strong>
                  <span className={styles.abilityScore}>{sheet.abilities[ab]}</span>
                </button>
              );
            })}
          </div>
        </CollapsibleSection>
      )}

      {sheet && (
        <CollapsibleSection title="🎯 Salvaguardas e Perícias" defaultCollapsed>
          <ul className={styles.skillList}>
            {ABILITIES.map(ab => (
              <li key={`save-${ab}`}>
                <button className={styles.skillRow} onClick={() => rollCheck(`Resistência de ${ABILITY_LABELS[ab]}`, saveBonus(sheet, ab))}>
                  <span className={sheet.savingThrows[ab] ? styles.profOn : styles.profOff} aria-label={sheet.savingThrows[ab] ? 'proficiente' : 'sem proficiência'} />
                  <span className={styles.skillName}>Resistência · {ABILITY_LABELS[ab]}</span>
                  <strong>{formatMod(saveBonus(sheet, ab))}</strong>
                </button>
              </li>
            ))}
            {SKILL_LIST.map(sk => {
              const entry = sheet.skills[sk.id];
              const bonus = skillBonus(sheet, sk.id, sk.ability);
              return (
                <li key={sk.id}>
                  <button className={styles.skillRow} onClick={() => rollCheck(sk.label, bonus)}>
                    <span className={entry?.expertise ? styles.profExpert : entry?.proficient ? styles.profOn : styles.profOff}
                      aria-label={entry?.expertise ? 'especialista' : entry?.proficient ? 'proficiente' : 'sem proficiência'} />
                    <span className={styles.skillName}>{sk.label} <small>({ABILITY_SHORT[sk.ability]})</small></span>
                    <strong>{formatMod(bonus)}</strong>
                  </button>
                </li>
              );
            })}
          </ul>
        </CollapsibleSection>
      )}

      <CollapsibleSection title="⚔️ Ataques">
        {summary.attacks.length === 0 ? <p className={shell.muted}>Nenhum ataque cadastrado.</p> : (
          <div className={shell.rows}>
            {summary.attacks.map(attack => (
              <div key={attack.id} className={shell.row}>
                <div className={shell.rowInfo}>
                  <strong>{attack.name}</strong>
                  <span>{attack.bonus} · {attack.damage} {attack.damageType}{attack.range ? ` · ${attack.range}` : ''}</span>
                </div>
                <button className={`btn btn-sm ${styles.actionBtn}`} title="Rolar e anunciar" onClick={() => rollAttack(attack)}>⚔️</button>
              </div>
            ))}
          </div>
        )}
      </CollapsibleSection>

      {(spells.length > 0 || slots.length > 0) && (
        <CollapsibleSection title="✨ Magias">
          {sheet?.spellcastingAbility && (
            <p className={styles.spellMeta}>
              {ABILITY_LABELS[sheet.spellcastingAbility]} · CD {sheet.spellSaveDC} · ataque {formatMod(sheet.spellAttackBonus)}
            </p>
          )}
          {slots.length > 0 && (
            <div className={styles.slots}>
              {slots.map(l => {
                const { max, used } = sheet!.spellSlots[l];
                return (
                  <span key={l} className={styles.slot} title={`${max - used} de ${max} espaços de nível ${l} disponíveis`}>
                    {l}º <span className={styles.pips}>{'●'.repeat(Math.max(0, max - used))}{'○'.repeat(Math.min(max, used))}</span>
                  </span>
                );
              })}
            </div>
          )}
          {spellLevels.map(level => (
            <div key={level} className={styles.spellGroup}>
              <h4 className={styles.spellLevel}>{level === 0 ? 'Truques' : `Nível ${level}`}</h4>
              <div className={shell.rows}>
                {spells.filter(s => s.level === level).map(spell => (
                  <div key={spell.id} className={shell.row}>
                    <div className={shell.rowInfo}>
                      <strong>{spell.name}{spell.concentration ? ' ©' : ''}{spell.ritual ? ' ®' : ''}</strong>
                      <span>{[spell.school, spell.prepared || level === 0 ? 'preparada' : 'não preparada'].filter(Boolean).join(' · ')}</span>
                    </div>
                    {(spell.prepared || level === 0) && (
                      <button className={`btn btn-sm ${styles.actionBtn}`} title="Anunciar uso" onClick={() => announceUse(spell.name)}>✨</button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CollapsibleSection>
      )}

      <CollapsibleSection title="🧩 Habilidades e Talentos">
        {features.length === 0 ? <p className={shell.muted}>Nenhuma habilidade cadastrada.</p> : (
          <div className={shell.rows}>
            {features.map(feature => (
              <details key={feature.id} className={styles.itemDetails}>
                <summary>
                  <strong>{feature.name}</strong>
                  <span className={styles.itemSource}>{feature.source}</span>
                </summary>
                {feature.description.trim() && <p className={styles.itemText}>{feature.description}</p>}
              </details>
            ))}
          </div>
        )}
      </CollapsibleSection>

      <CollapsibleSection title="🔧 Recursos">
        {resources.length === 0 ? <p className={shell.muted}>Nenhum recurso cadastrado.</p> : (
          <div className={shell.rows}>
            {resources.map(resource => (
              <div key={resource.id} className={shell.row}>
                {resource.description.trim() ? (
                  <details className={`${styles.itemDetails} ${styles.itemGrow}`}>
                    <summary>
                      <strong>{resource.name}</strong>
                      <span className={styles.itemSource}>{resource.current}/{resource.max}</span>
                    </summary>
                    <p className={styles.itemText}>{resource.description}</p>
                  </details>
                ) : (
                  <div className={shell.rowInfo}>
                    <strong>{resource.name}</strong>
                    <span>{resource.current}/{resource.max}</span>
                  </div>
                )}
                <button className={`btn btn-sm ${styles.actionBtn}`} title="Anunciar uso" onClick={() => announceUse(resource.name)}>🔧</button>
              </div>
            ))}
          </div>
        )}
      </CollapsibleSection>

      {traits.length > 0 && (
        <CollapsibleSection title="📜 Personagem" defaultCollapsed>
          <dl className={styles.traits}>
            {traits.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </CollapsibleSection>
      )}

      <CollapsibleSection title="🎲 Dados" defaultCollapsed>
        <DiceRoller />
      </CollapsibleSection>
    </div>
  );
}
