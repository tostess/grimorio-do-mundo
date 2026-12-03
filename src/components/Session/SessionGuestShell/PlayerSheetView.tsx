import { useEffect, useMemo, useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import {
  ABILITIES, ABILITY_LABELS, ABILITY_SHORT, SKILL_LIST, CONDITION_LABELS, CONDITION_DESCRIPTIONS,
  abilityMod, formatMod, createBlankSpell, type Ability5e, type Skill5e, type SpellSlotLevel, type Spell, type Condition5e,
  type Attack, type Character, type OverrideKey,
} from '../../../types/character';
import type { PlayerSheet } from '../../../session/playerSheet';
import { spellCastRolls, freeSlotLevels } from '../../../session/spellCast';
import { SHEET_LOCKED_NOTICE } from '../../../session/sheetSync';
import { SpellCardView } from '../../Characters/SpellCard/SpellCard';
import { SpellName } from '../../Characters/SpellCard/RitualMark';
import { AlertsBanner } from '../../Characters/CharacterSheet/AlertsBanner';
import { CONTENT_UNAVAILABLE } from '../../Characters/CharacterSheet/TabEquipamento';
import { useContent, useContentStatus } from '../../../rules/useContent';
import { getItem } from '../../../rules/content';
import { applyBuild } from '../../../rules/engine';
import { keep, recalc, sheetAlerts } from '../../../rules/overrides';
import {
  canEquip, decreaseQty, equipmentWarnings, formatKg, inventoryWeightKg, itemCategoryLabel, itemSummary, setEquipped,
} from '../../../rules/inventory';
import { toEditableCharacter, applyEditorChange } from '../../../session/sheetAdapter';
import { initials, CollapsibleSection, DiceRoller } from './parts';
import { SheetEditor } from './SheetEditor';
import { useIsMobile } from './useIsMobile';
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
  const { session, rollDice, sendPlayerAction, editMySheet, dismissSheetNotice, sheetSaving } = useSessionStore();
  const summary = session.myCharacter;
  const sheet = session.mySheet && summary && session.mySheet.id === summary.id ? session.mySheet : null;
  const unlocked = session.mySheetUnlocked;
  const isMobile = useIsMobile();
  const [editing, setEditing] = useState(false);
  const [everSaved, setEverSaved] = useState(false);
  const [openSpell, setOpenSpell] = useState<string | null>(null);
  const [casting, setCasting] = useState<string | null>(null);
  const [castLevel, setCastLevel] = useState(1);
  const [castRitual, setCastRitual] = useState(false);
  const content = useContent();
  const contentState = useContentStatus(content);
  const editable = useMemo(() => (sheet ? toEditableCharacter(sheet) : null), [sheet]);
  const alerts = useMemo(() => (editable && content ? sheetAlerts(editable, content) : []), [editable, content]);

  // O mestre travou a ficha com o editor aberto: fecha e avisa. O store só avisa quando descarta uma edição;
  // sem nada perdido, o editor sumiria sem explicação
  const [lockedWhileEditing, setLockedWhileEditing] = useState(false);
  useEffect(() => {
    if (!unlocked && editing) { setEditing(false); setLockedWhileEditing(true); }
  }, [unlocked, editing]);
  useEffect(() => { if (sheetSaving) setEverSaved(true); }, [sheetSaving]);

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

  const editorOpen = editing && unlocked && !!sheet;
  const editor = sheet && (
    <SheetEditor sheet={sheet} onClose={() => setEditing(false)}
      live={{ hpCurrent, hpTemp: summary.hpTemp, conditions: conditions as Condition5e[] }} />
  );
  if (editorOpen && isMobile) return <div className={`${shell.characterPanel} ${styles.editingPanel}`}>{editor}</div>;

  const rollCheck = (label: string, mod: number) => rollDice(`1d20${formatMod(mod)}`, label);

  // Bônus não numérico (ex: "FOR+prof") não vira dado; dano vazio ou inválido não rola.
  // O anúncio no Log não leva números — eles aparecem em Rolagens.
  function rollAttack(attack: Pick<Attack, 'name' | 'bonus' | 'damage'>) {
    sendPlayerAction(`usou ${attack.name}`);
    rollDice(`1d20${signedBonus(attack.bonus)}`, `${attack.name} — ataque`);
    if (attack.damage.trim()) rollDice(attack.damage.trim(), `${attack.name} — dano`);
  }

  const announceUse = (name: string) => sendPlayerAction(`usou ${name}`);

  // Edição pela ficha (vale travada para equipar e gastar item): a calculadora roda aqui quando o conteúdo
  // está pronto, para CA e ataques mudarem na hora; o host recalcula de novo ao gravar
  function editChar(fn: (c: Character) => Character) {
    if (!sheet || !editable) return;
    const next = fn(editable);
    editMySheet(applyEditorChange(sheet, content && next.build ? applyBuild(next, content) : next));
  }

  function resolveAlert(key: OverrideKey, action: 'recalc' | 'keep') {
    if (!content) return;
    editChar(c => (action === 'recalc' ? recalc(c, key, content) : keep(c, key, content)));
  }

  // A cópia local já recalculada (ao equipar) vale mais que o resumo do mestre, que chega depois
  const attacks = sheet?.attacks ?? summary.attacks;
  const armorClass = sheet?.armorClass ?? summary.armorClass;
  const inventory = sheet?.inventory ?? [];
  const warnings = editable ? equipmentWarnings(editable, content) : [];

  const spells = sheet?.spells ?? summary.spells.map(s => ({
    ...createBlankSpell(), ...s, castingTime: '', components: '', duration: '', concentration: false, ritual: false,
  }));
  const features = sheet?.features ?? [];
  const resources = sheet
    ? sheet.classResources
    : summary.classResources.map(r => ({ ...r, rechargeOn: 'other' as const, description: '' }));
  // Contadores e "preparada" valem com a ficha travada: o host aceita só esses campos
  function toggleSlotPip(level: SpellSlotLevel, pip: number) {
    if (!sheet) return;
    const { max, used } = sheet.spellSlots[level];
    const free = max - used;
    const nextUsed = pip < free ? used + 1 : used - 1;
    editMySheet({
      ...sheet,
      spellSlots: { ...sheet.spellSlots, [level]: { max, used: Math.max(0, Math.min(max, nextUsed)) } },
    });
  }

  function stepResource(id: string, delta: number) {
    if (!sheet) return;
    editMySheet({
      ...sheet,
      classResources: sheet.classResources.map(r =>
        r.id === id ? { ...r, current: Math.max(0, Math.min(r.max, r.current + delta)) } : r),
    });
  }

  function togglePrepared(id: string, prepared: boolean) {
    if (!sheet) return;
    editMySheet({ ...sheet, spells: sheet.spells.map(s => (s.id === id ? { ...s, prepared } : s)) });
  }

  function performCast(spell: Spell, chosenLevel: number, asRitual: boolean) {
    if (!sheet) return;
    let level = chosenLevel;
    // O círculo escolhido pode ter esvaziado depois que o seletor abriu (toque em pip, mestre): reavalia agora
    if (spell.level > 0 && !asRitual) {
      const free = freeSlotLevels(spell.level, sheet.spellSlots);
      if (!free.includes(level)) {
        const fallback = free.find(l => l >= spell.level);
        if (fallback === undefined) { setCasting(null); return; }
        level = fallback;
      }
    }
    const plan = spellCastRolls(spell, level, {
      level: sheet.level,
      spellAttackBonus: sheet.spellAttackBonus,
      spellSaveDC: sheet.spellSaveDC,
      spellMod: sheet.spellcastingAbility ? abilityMod(sheet.abilities[sheet.spellcastingAbility]) : 0,
    }, { asRitual });
    if (spell.level > 0 && !asRitual) {
      const slot = sheet.spellSlots[level as SpellSlotLevel];
      editMySheet({
        ...sheet,
        spellSlots: { ...sheet.spellSlots, [level]: { ...slot, used: slot.used + 1 } },
      });
    }
    sendPlayerAction(plan.announce);
    for (const r of plan.rolls) rollDice(r.notation, r.label);
    setCasting(null);
  }

  function startCast(spell: Spell) {
    if (!sheet) return;
    if (spell.level === 0) { performCast(spell, 0, false); return; }
    if (casting === spell.id) { setCasting(null); return; }
    const free = freeSlotLevels(spell.level, sheet.spellSlots);
    setCastLevel(free[0] ?? spell.level);
    setCastRitual(false);
    setCasting(spell.id);
  }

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

      {sheet && (
        <>
          <div className={`${styles.lockBar} ${unlocked ? styles.lockOpen : ''}`}>
            <span className={styles.lockState}>{unlocked ? '🔓 Edição liberada' : '🔒 Travada pelo mestre'}</span>
            {everSaved && <span className={styles.saveState} role="status">{sheetSaving ? 'Salvando…' : 'Salvo'}</span>}
            {unlocked && (
              <button type="button" className={`btn btn-sm ${styles.editBtn}`} onClick={() => { setLockedWhileEditing(false); setEditing(true); }}>
                ✏️ Editar ficha
              </button>
            )}
          </div>
          {lockedWhileEditing && session.sheetNotice !== SHEET_LOCKED_NOTICE && (
            <div className={styles.notice} role="status">
              <span>{SHEET_LOCKED_NOTICE}</span>
              <button type="button" className={styles.noticeClose} aria-label="Fechar aviso" onClick={() => setLockedWhileEditing(false)}>✕</button>
            </div>
          )}
          {session.sheetNotice && (
            <div className={styles.notice} role="status">
              <span>{session.sheetNotice}</span>
              <button type="button" className={styles.noticeClose} aria-label="Fechar aviso" onClick={dismissSheetNotice}>✕</button>
            </div>
          )}
          <AlertsBanner alerts={alerts} readOnly={!unlocked || !content}
            onGoTo={() => { setLockedWhileEditing(false); setEditing(true); }}
            onRecalc={key => resolveAlert(key, 'recalc')} onKeep={key => resolveAlert(key, 'keep')} />
          {editorOpen && !isMobile && editor}
        </>
      )}

      <div className={shell.hpBlock}>
        <div className={shell.hpText}>{hpCurrent}/{hpMax} PV{summary.hpTemp ? ` (+${summary.hpTemp} temp.)` : ''}</div>
        <div className={shell.hpBar}><span style={{ width: `${hpPercent}%` }} /></div>
      </div>

      <section className={shell.statGrid}>
        <div><span>CA</span><strong>{armorClass}</strong></div>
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
        {attacks.length === 0 ? <p className={shell.muted}>Nenhum ataque cadastrado.</p> : (
          <div className={shell.rows}>
            {attacks.map(attack => (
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

      {sheet && (
        <CollapsibleSection title="🎒 Equipamento">
          {warnings.length > 0 && (
            <ul className={styles.warnings} role="status">
              {warnings.map(w => <li key={w}>⚠️ {w}</li>)}
            </ul>
          )}
          {contentState === 'unavailable' && <p className={styles.unavailable} role="status">{CONTENT_UNAVAILABLE}</p>}
          {inventory.length === 0 ? <p className={shell.muted}>Nenhum item.</p> : (
            <div className={shell.rows}>
              {inventory.map(entry => {
                const item = content ? getItem(content, entry.itemId) : undefined;
                const equippable = item ? canEquip(item) : !content && entry.itemId !== null;
                const meta = [item ? itemCategoryLabel(item.category) : '', item ? itemSummary(item) : '',
                  entry.attuned ? '🔗 sintonizado' : ''].filter(Boolean).join(' · ');
                return (
                  <div key={entry.id} className={`${shell.row} ${styles.equipRow}`}>
                    <div className={shell.rowInfo}>
                      <strong>{entry.equipped ? '✓ ' : ''}{entry.name}</strong>
                      {meta && <span>{meta}</span>}
                      {entry.notes.trim() && <span>{entry.notes}</span>}
                    </div>
                    <div className={styles.stepper}>
                      <button type="button" className={`btn btn-sm ${styles.actionBtn}`} aria-label={`Gastar um(a) ${entry.name}`}
                        disabled={entry.qty <= 0} onClick={() => editChar(c => decreaseQty(c, entry.id))}>−</button>
                      <span className={styles.stepValue} aria-live="polite">{entry.qty}</span>
                    </div>
                    {equippable && (
                      <button type="button" className={`btn btn-sm ${styles.equipBtn} ${entry.equipped ? styles.equipOn : ''}`}
                        aria-pressed={entry.equipped}
                        onClick={() => editChar(c => setEquipped(c, entry.id, !entry.equipped, content))}>
                        {entry.equipped ? '✓ Equipado' : 'Equipar'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <p className={styles.equipTotals}>
            Peso total: {formatKg(inventoryWeightKg(inventory, content))}
            {' · '}{(['pc', 'pp', 'pe', 'po', 'pl'] as const).map(k => `${sheet.coins[k]} ${k}`).join(' · ')}
          </p>
        </CollapsibleSection>
      )}

      {(spells.length > 0 || slots.length > 0) && (
        <CollapsibleSection title="✨ Magias">
          {sheet?.spellcastingAbility && (
            <p className={styles.spellMeta}>
              {ABILITY_LABELS[sheet.spellcastingAbility]} · CD {sheet.spellSaveDC} · ataque {formatMod(sheet.spellAttackBonus)}
            </p>
          )}
          {slots.length > 0 && sheet && (
            <div className={styles.slots}>
              {slots.map(l => {
                const { max, used } = sheet.spellSlots[l];
                const free = Math.max(0, max - used);
                return (
                  <div key={l} className={styles.slot} role="group" aria-label={`Espaços de ${l}º círculo: ${free} de ${max} livres`}>
                    <span className={styles.slotLevel}>{l}º</span>
                    <span className={styles.pips}>
                      {Array.from({ length: max }, (_, i) => (
                        <button key={i} type="button" className={`${styles.pip} ${i < free ? styles.pipFree : styles.pipUsed}`}
                          aria-pressed={i >= free}
                          aria-label={i < free ? `Gastar espaço de ${l}º círculo` : `Recuperar espaço de ${l}º círculo`}
                          onClick={() => toggleSlotPip(l, i)} />
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {spellLevels.map(level => (
            <div key={level} className={styles.spellGroup}>
              <h4 className={styles.spellLevel}>{level === 0 ? 'Truques' : `Nível ${level}`}</h4>
              <div className={shell.rows}>
                {spells.filter(s => s.level === level).map(spell => {
                  const free = sheet ? freeSlotLevels(spell.level, sheet.spellSlots) : [];
                  const choosing = casting === spell.id;
                  return (
                    <div key={spell.id} className={styles.spellItem}>
                      <div className={shell.row}>
                        {level > 0 && (
                          <input type="checkbox" className={styles.preparedBox} checked={spell.prepared}
                            disabled={!sheet} title="Preparada" aria-label={`${spell.name} preparada`}
                            onChange={e => togglePrepared(spell.id, e.target.checked)} />
                        )}
                        <button type="button" className={styles.spellName} aria-expanded={openSpell === spell.id}
                          onClick={() => setOpenSpell(openSpell === spell.id ? null : spell.id)}>
                          <strong><SpellName name={spell.name} ritual={spell.ritual} />{spell.concentration ? ' ©' : ''}</strong>
                          <span>{spell.school}</span>
                        </button>
                        {sheet && (
                          <button type="button" className={`btn btn-sm ${styles.castBtn}`} aria-expanded={choosing}
                            onClick={() => startCast(spell)}>▶ Conjurar</button>
                        )}
                      </div>
                      {choosing && (
                        <div className={styles.castPanel}>
                          <label className={styles.castField}>
                            <span>Círculo</span>
                            <select value={castLevel} disabled={castRitual || free.length === 0}
                              onChange={e => setCastLevel(Number(e.target.value))}>
                              {free.length === 0 && <option value={spell.level}>{spell.level}º</option>}
                              {free.map(l => <option key={l} value={l}>{l}º círculo</option>)}
                            </select>
                          </label>
                          {spell.ritual && (
                            <label className={styles.castRitual}>
                              <input type="checkbox" checked={castRitual} onChange={e => setCastRitual(e.target.checked)} />
                              Como ritual (sem gastar espaço)
                            </label>
                          )}
                          <button type="button" className="btn btn-sm btn-primary"
                            disabled={!castRitual && free.length === 0}
                            onClick={() => performCast(spell, castRitual ? spell.level : castLevel, castRitual)}>
                            {!castRitual && free.length === 0 ? 'Sem espaços livres' : 'Conjurar'}
                          </button>
                        </div>
                      )}
                      {openSpell === spell.id && <SpellCardView spell={spell} />}
                    </div>
                  );
                })}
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
                    </summary>
                    <p className={styles.itemText}>{resource.description}</p>
                  </details>
                ) : (
                  <div className={shell.rowInfo}>
                    <strong>{resource.name}</strong>
                  </div>
                )}
                <div className={styles.stepper}>
                  <button type="button" className={`btn btn-sm ${styles.actionBtn}`} aria-label={`Diminuir ${resource.name}`}
                    disabled={!sheet || resource.current <= 0} onClick={() => stepResource(resource.id, -1)}>−</button>
                  <span className={styles.stepValue} aria-live="polite">{resource.current}/{resource.max}</span>
                  <button type="button" className={`btn btn-sm ${styles.actionBtn}`} aria-label={`Aumentar ${resource.name}`}
                    disabled={!sheet || resource.current >= resource.max} onClick={() => stepResource(resource.id, 1)}>+</button>
                </div>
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
