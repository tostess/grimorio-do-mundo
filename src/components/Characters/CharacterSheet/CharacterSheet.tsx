import { useState, useEffect, useMemo, useRef } from 'react';
import {
  ABILITIES, ABILITY_LABELS, ABILITY_SHORT,
  SKILL_LIST, CONDITIONS, CONDITION_LABELS, CONDITION_DESCRIPTIONS,
  createBlankSpell,
  abilityMod, skillMod, savingThrowMod, formatMod, profBonus,
  type Character, type CharacterBuild, type Spell,
  type Ability5e, type Condition5e, type OverrideKey, type SpellSlotLevel,
} from '../../../types/character';
import { rollDice, rollModifier, type DiceResult } from '../../../utils/dice';
import { loadAvatars, type AvatarEntry } from '../../../utils/avatarStorage';
import { isValidPin, generatePin } from '../../../session/pin';
import { useContent, useContentStatus } from '../../../rules/useContent';
import type { Content } from '../../../rules/content';
import { sameJson } from '../../../session/sameJson';
import { applyBuild, computeDerived, readOverrideField } from '../../../rules/engine';
import { commitOverride, keep, overrideLabel, recalc, sheetAlerts } from '../../../rules/overrides';
import { migrateToBuild } from '../../../rules/migrate';
import { SpellCardView, SpellEditor } from '../SpellCard/SpellCard';
import { SpellCompendium } from '../SpellCompendium/SpellCompendium';
import { OverrideContext, OverrideField, overrideFieldId, type OverrideApi } from './OverrideField';
import { AdjustDialog, AlertsBanner } from './AlertsBanner';
import { BuildPanel } from './BuildPanel';
import { TabHabilidades } from './TabHabilidades';
import { AttackList } from './AttackList';
import { CONTENT_UNAVAILABLE, TabEquipamento } from './TabEquipamento';
import { clamp, limitAttrs, MASTER_BOUNDS, PLAYER_BOUNDS, type TabProps } from './sheetShared';
import styles from './CharacterSheet.module.css';

type SheetTab = 'basico' | 'combate' | 'equipamento' | 'pericias' | 'magias' | 'recursos' | 'notas';

const SHEET_TABS: { id: SheetTab; label: string; icon: string }[] = [
  { id: 'basico',    label: 'Básico',    icon: '👤' },
  { id: 'combate',   label: 'Combate',   icon: '⚔️' },
  { id: 'equipamento', label: 'Equipamento', icon: '🎒' },
  { id: 'pericias',  label: 'Perícias',  icon: '🎯' },
  { id: 'magias',    label: 'Magias',    icon: '✨' },
  { id: 'recursos',  label: 'Habilidades', icon: '⚡' },
  { id: 'notas',     label: 'Notas',     icon: '📝' },
];

const ALIGNMENTS = [
  'Leal e Bom', 'Neutro e Bom', 'Caótico e Bom',
  'Leal e Neutro', 'Neutro', 'Caótico e Neutro',
  'Leal e Mau', 'Neutro e Mau', 'Caótico e Mau',
];

// Aba onde fica o campo de cada chave de ajuste (a faixa de alertas leva até ele)
function tabForKey(key: OverrideKey): SheetTab {
  if (key.startsWith('ability:')) return 'basico';
  if (key.startsWith('slot:') || key === 'spellSaveDC' || key === 'spellAttackBonus') return 'magias';
  if (key.startsWith('resource:')) return 'recursos';
  return 'combate';
}

interface Props {
  character: Character;
  onChange: (char: Character) => void;
  onBack: () => void;
  // 'player': ficha do próprio jogador na sessão (sem PIN, avatar e notas do mestre; PV/condições só leitura)
  mode?: 'master' | 'player';
  backLabel?: string;
}

export function CharacterSheet({ character: char, onChange, onBack, mode = 'master', backLabel = '← Personagens' }: Props) {
  const player = mode === 'player';
  const bounds = player ? PLAYER_BOUNDS : MASTER_BOUNDS;
  const content = useContent();
  const [tab, setTab] = useState<SheetTab>('basico');
  const [diceInput, setDiceInput] = useState('');
  const [diceResult, setDiceResult] = useState<DiceResult | null>(null);
  const [adjustKey, setAdjustKey] = useState<OverrideKey | null>(null);
  const [focusKey, setFocusKey] = useState<OverrideKey | null>(null);

  const alerts = useMemo(() => (content ? sheetAlerts(char, content) : []), [char, content]);
  const alertMap = useMemo(() => new Map(alerts.map(a => [a.key, a])), [alerts]);

  function emit(next: Character) {
    onChange({ ...next, updatedAt: new Date().toISOString() });
  }

  // Toda mudança passa pela calculadora (quando a ficha tem escolhas e o conteúdo já carregou)
  function update(patch: Partial<Character>) {
    const next = { ...char, ...patch };
    emit(next.build && content ? applyBuild(next, content) : next);
  }

  function updateBuild(patch: Partial<CharacterBuild>) {
    if (!char.build) return;
    update({ build: { ...char.build, ...patch } });
  }

  const api: OverrideApi = {
    char,
    alerts: alertMap,
    locked: Boolean(char.build) && !content,
    commit: (key, value) => emit(commitOverride(char, key, value, content)),
    reset: key => resolve(key, 'recalc'),
    openAdjust: key => { if (content) setAdjustKey(key); },
  };

  function resolve(key: OverrideKey, action: 'recalc' | 'keep') {
    if (!content) return;
    emit(action === 'recalc' ? recalc(char, key, content) : keep(char, key, content));
  }

  function goTo(key: OverrideKey) {
    setTab(tabForKey(key));
    setFocusKey(key);
  }

  useEffect(() => {
    if (!focusKey) return;
    const el = document.getElementById(overrideFieldId(focusKey));
    setFocusKey(null);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // No celular, focar abriria o teclado: só destaca
    if (window.matchMedia('(pointer: fine)').matches) el.focus({ preventScroll: true });
    el.animate?.([{ boxShadow: '0 0 0 3px var(--red-light)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1500 });
  }, [focusKey, tab]);

  // Ao abrir (ou quando o conteúdo do livro chega/muda), recalcula uma vez: valores sem ajuste
  // ficariam velhos até a próxima edição. Só grava se algo mudou de fato.
  const recalcedFor = useRef<{ content: Content; id: string } | null>(null);
  useEffect(() => {
    if (!content || !char.build) return;
    const last = recalcedFor.current;
    if (last && last.content === content && last.id === char.id) return;
    recalcedFor.current = { content, id: char.id };
    const next = applyBuild(char, content);
    const { updatedAt: _a, ...before } = char;
    const { updatedAt: _b, ...after } = next;
    if (!sameJson(before, after)) emit(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao chegar o conteúdo ou trocar de ficha
  }, [content, char.id, char.build !== null]);

  function enableAutoCalc() {
    if (!content || char.build) return;
    emit(applyBuild(migrateToBuild(char, content), content));
  }

  function roll(notation?: string) {
    const n = (notation ?? diceInput).trim();
    if (!n) return;
    try {
      setDiceResult(rollDice(n));
      if (!notation) setDiceInput('');
    } catch { /* invalid notation */ }
  }

  const hpPercent = Math.max(0, Math.min(100, (char.hpCurrent / Math.max(1, char.hpMax)) * 100));
  const hpColor = hpPercent > 50 ? 'var(--green-light)' : hpPercent > 25 ? '#c9a84c' : 'var(--red-light)';
  const tabProps: TabProps = { char, update, player, bounds, content, updateBuild };
  const adjustAlert = adjustKey ? alertMap.get(adjustKey) : undefined;

  return (
    <OverrideContext.Provider value={api}>
    <div className={`${styles.sheet} ${player ? styles.sheetPlayer : ''}`}>
      {/* ── Header ── */}
      <div className={styles.sheetHeader}>
        <button className={styles.backBtn} onClick={onBack}>{backLabel}</button>
        <div className={styles.sheetIdentity}>
          <span className={styles.sheetName}>{char.name || 'Sem nome'}</span>
          <span className={styles.sheetSub}>
            {[char.race, char.class, char.subclass].filter(Boolean).join(' · ')}
            {char.level ? ` · Nível ${char.level}` : ''}
          </span>
        </div>
        <div className={styles.sheetHpBar}>
          <span className={styles.sheetHpText} style={{ color: hpColor }}>
            {char.hpCurrent}/{char.hpMax} HP
          </span>
          <div className={styles.sheetHpTrack}>
            <div className={styles.sheetHpFill} style={{ width: `${hpPercent}%`, background: hpColor }} />
          </div>
        </div>
      </div>

      {content && !char.build && (
        <div className={styles.legacyBanner} role="status">
          <span>Esta ficha ainda não usa o cálculo automático.</span>
          <button type="button" className={styles.legacyBtn} onClick={enableAutoCalc}>Ativar cálculo automático</button>
        </div>
      )}
      <AlertsBanner alerts={alerts} onGoTo={goTo}
        onRecalc={key => resolve(key, 'recalc')} onKeep={key => resolve(key, 'keep')} />

      {/* ── Dice roller strip ── */}
      <div className={styles.diceStrip}>
        <input
          className={styles.diceInput}
          value={diceInput}
          onChange={e => setDiceInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && roll()}
          placeholder="1d20+5, 4d6kh3…"
        />
        <button className={styles.diceBtn} onClick={() => roll()}>🎲 Rolar</button>
        {diceResult && (
          <span className={styles.diceResult}>
            <strong>{diceResult.total}</strong>
            <span className={styles.diceBreakdown}>{diceResult.breakdown}</span>
          </span>
        )}
      </div>

      {/* ── Tab bar ── */}
      <div className={styles.tabBar}>
        {SHEET_TABS.map(t => (
          <button
            key={t.id}
            className={`${styles.tabBtn} ${tab === t.id ? styles.tabActive : ''}`}
            onClick={() => setTab(t.id)}
          >
            <span className={styles.tabIcon}>{t.icon}</span>
            <span className={styles.tabLabel}>{t.label}</span>
          </button>
        ))}
      </div>

      {/* ── Tab content ── */}
      <div className={styles.tabContent}>
        {tab === 'basico'   && <TabBasico {...tabProps} />}
        {tab === 'combate'  && <TabCombate {...tabProps} roll={roll} />}
        {tab === 'equipamento' && <TabEquipamento {...tabProps} />}
        {tab === 'pericias' && <TabPericias {...tabProps} roll={roll} />}
        {tab === 'magias'   && <TabMagias {...tabProps} />}
        {tab === 'recursos' && <TabHabilidades {...tabProps} />}
        {tab === 'notas'    && <TabNotas {...tabProps} />}
      </div>

      {adjustKey && content && (
        <AdjustDialog
          label={adjustAlert?.label ?? overrideLabel(adjustKey, char)}
          auto={adjustAlert?.auto ?? computeDerived(char, content).values[adjustKey]}
          current={adjustAlert?.current ?? readOverrideField(char, adjustKey)}
          onRecalc={() => resolve(adjustKey, 'recalc')}
          onKeep={() => resolve(adjustKey, 'keep')}
          onClose={() => setAdjustKey(null)} />
      )}
    </div>
    </OverrideContext.Provider>
  );
}

// ── TabBasico ─────────────────────────────────────────────────────────────────

function AvatarPicker({ avatarId, onPick }: { avatarId?: string; onPick: (id: string | undefined) => void }) {
  const [avatars, setAvatars] = useState<AvatarEntry[]>([]);
  const [open, setOpen] = useState(false);
  const current = avatars.find(a => a.id === avatarId);

  useEffect(() => { loadAvatars().then(setAvatars); }, []);

  return (
    <div className={styles.avatarPicker}>
      <div className={styles.avatarPreview} onClick={() => setOpen(o => !o)}>
        {current
          ? <img src={current.dataUrl} alt={current.name} className={styles.avatarImg} />
          : <span className={styles.avatarInitial}>👤</span>}
        <span className={styles.avatarChangeHint}>Trocar</span>
      </div>
      {open && (
        <div className={styles.avatarDropdown}>
          <div className={styles.avatarGrid}>
            {avatars.map(a => (
              <div
                key={a.id}
                className={`${styles.avatarOption} ${a.id === avatarId ? styles.avatarSelected : ''}`}
                onClick={() => { onPick(a.id); setOpen(false); }}
              >
                <img src={a.dataUrl} alt={a.name} />
              </div>
            ))}
            {avatarId && (
              <div className={styles.avatarOption} onClick={() => { onPick(undefined); setOpen(false); }}>
                <span className={styles.avatarRemove}>✕</span>
              </div>
            )}
            {avatars.length === 0 && (
              <p className={styles.avatarEmpty}>Adicione avatares na aba Avatares.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Rascunho local: 1–3 dígitos ficam só na tela até completar 4 (um PIN parcial nunca é gravado)
function PinField({ pin, onChange }: { pin?: string; onChange: (pin: string | undefined) => void }) {
  const [draft, setDraft] = useState(pin ?? '');
  useEffect(() => { setDraft(pin ?? ''); }, [pin]);

  function handle(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 4);
    setDraft(digits);
    if (digits === '') onChange(undefined);
    else if (isValidPin(digits)) onChange(digits);
  }

  const partial = draft.length > 0 && !isValidPin(draft);
  return (
    <>
      <div className={styles.pinRow}>
        <input className={`${styles.fieldInput} ${styles.pinInput}`} value={draft}
          inputMode="numeric" maxLength={4} placeholder="0000" aria-label="PIN de 4 números"
          onChange={e => handle(e.target.value)} />
        <button type="button" className="btn btn-sm" onClick={() => handle(generatePin())}>🎲 Gerar</button>
      </div>
      {partial
        ? <span className={styles.pinWarn}>O PIN precisa de 4 números</span>
        : <span className={styles.pinHint}>Com PIN, o personagem aparece para os jogadores escolherem na sessão.</span>}
    </>
  );
}

// Texto livre antigo de classe/raça/… : só aparece quando não há escolha e o texto existe
function legacyText(choice: string | null, text: string): boolean {
  return !choice && text.trim() !== '';
}

function TabBasico({ char, update, updateBuild, player, bounds, content }: TabProps) {
  const build = char.build;
  const contentState = useContentStatus(content);
  const interactive = Boolean(build && content);
  const show = {
    race: !interactive || legacyText(build?.raceId ?? null, char.race),
    cls: !interactive || legacyText(build?.classId ?? null, char.class),
    subclass: !interactive || legacyText(build?.subclassId ?? null, char.subclass),
    background: !interactive || legacyText(build?.backgroundId ?? null, char.background),
  };
  const textLabel = (label: string) => (interactive ? `${label} (texto antigo)` : label);

  return (
    <div className={styles.tabBody}>
      <div className={styles.basicTop}>
        {!player && <AvatarPicker avatarId={char.avatarId} onPick={id => update({ avatarId: id })} />}
        <div className={styles.basicNames}>
          <label className={styles.fieldLabel}>Nome do Personagem</label>
          <input className={styles.fieldInput} value={char.name}
            onChange={e => update({ name: e.target.value })} />
          <label className={styles.fieldLabel}>Jogador</label>
          <input className={styles.fieldInput} value={char.playerName} readOnly={player}
            onChange={e => update({ playerName: e.target.value })} placeholder="Nome do jogador" />
          {!player && (
            <>
              <label className={styles.fieldLabel}>PIN de entrada na sessão</label>
              <PinField pin={char.pin} onChange={pin => update({ pin })} />
            </>
          )}
        </div>
      </div>

      {build && !content && (
        <p className={styles.loadingContent}>{contentState === 'unavailable' ? CONTENT_UNAVAILABLE : 'Carregando conteúdo do livro…'}</p>
      )}
      {build && content && (
        <BuildPanel char={char} build={build} content={content} update={update} updateBuild={updateBuild}
          bounds={{ level: bounds.level, ability: bounds.ability }} />
      )}

      {(show.race || show.cls || show.subclass || !interactive) && (
        <div className={styles.fieldGrid4}>
          {show.race && (
            <div className={styles.field}>
              <label className={styles.fieldLabel}>{textLabel('Raça')}</label>
              <input className={styles.fieldInput} value={char.race}
                onChange={e => update({ race: e.target.value })} />
            </div>
          )}
          {show.cls && (
            <div className={styles.field}>
              <label className={styles.fieldLabel}>{textLabel('Classe')}</label>
              <input className={styles.fieldInput} value={char.class}
                onChange={e => update({ class: e.target.value })} />
            </div>
          )}
          {show.subclass && (
            <div className={styles.field}>
              <label className={styles.fieldLabel}>{textLabel('Subclasse')}</label>
              <input className={styles.fieldInput} value={char.subclass}
                onChange={e => update({ subclass: e.target.value })} />
            </div>
          )}
          {!interactive && (
            <div className={styles.field}>
              <label className={styles.fieldLabel}>Nível</label>
              <input className={styles.fieldInput} type="number" {...limitAttrs(bounds.level)}
                value={char.level}
                onChange={e => {
                  const lv = clamp(e.target.value, bounds.level, 1);
                  // Sem escolhas, o bônus segue o nível como antes; com escolhas, a calculadora cuida
                  update(build ? { level: lv } : { level: lv, proficiencyBonus: profBonus(lv) });
                }} />
            </div>
          )}
        </div>
      )}

      <div className={styles.fieldGrid4}>
        {show.background && (
          <div className={styles.field}>
            <label className={styles.fieldLabel}>{textLabel('Background')}</label>
            <input className={styles.fieldInput} value={char.background}
              onChange={e => update({ background: e.target.value })} />
          </div>
        )}
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Alinhamento</label>
          <select className={styles.fieldInput} value={char.alignment}
            onChange={e => update({ alignment: e.target.value })}>
            <option value="">—</option>
            {ALIGNMENTS.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Experiência</label>
          <input className={styles.fieldInput} type="number" {...limitAttrs(bounds.xp)}
            value={char.experience}
            onChange={e => update({ experience: clamp(e.target.value, bounds.xp, 0) })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Bônus de Proficiência</label>
          <OverrideField k="proficiencyBonus" label="Bônus de proficiência" bounds={bounds.prof} />
        </div>
      </div>

      <div className={styles.inspirationRow}>
        <label className={styles.checkLabel}>
          <input type="checkbox" checked={char.inspiration}
            onChange={e => update({ inspiration: e.target.checked })} />
          ✨ Inspiração
        </label>
      </div>
    </div>
  );
}

// ── TabCombate ────────────────────────────────────────────────────────────────

function TabCombate({ char, update, roll, player, bounds }: TabProps & { roll: (n: string) => void }) {
  function adjustHp(delta: number) {
    update({ hpCurrent: Math.max(0, Math.min(char.hpMax + char.hpTemp, char.hpCurrent + delta)) });
  }

  function toggleCondition(c: Condition5e) {
    const has = char.conditions.includes(c);
    update({ conditions: has ? char.conditions.filter(x => x !== c) : [...char.conditions, c] });
  }

  return (
    <div className={styles.tabBody}>
      {/* HP section */}
      <div className={styles.hpSection}>
        <div className={styles.hpBlock}>
          <label className={styles.fieldLabel}>HP Atual</label>
          <input className={`${styles.fieldInput} ${styles.hpInput}`} type="number" min={0}
            value={char.hpCurrent} readOnly={player}
            onChange={e => update({ hpCurrent: Math.max(0, parseInt(e.target.value) || 0) })} />
          {!player && (
            <div className={styles.hpBtns}>
              {[-10, -5, -1, +1, +5, +10].map(d => (
                <button key={d} className={`${styles.hpBtn} ${d < 0 ? styles.hpBtnDmg : styles.hpBtnHeal}`}
                  onClick={() => adjustHp(d)}>
                  {d > 0 ? `+${d}` : d}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={styles.hpBlock}>
          <label className={styles.fieldLabel}>HP Máximo</label>
          <OverrideField k="hpMax" label="PV máximo" bounds={bounds.hpMax} />
        </div>
        <div className={styles.hpBlock}>
          <label className={styles.fieldLabel}>HP Temporário</label>
          <input className={styles.fieldInput} type="number" min={0}
            value={char.hpTemp} readOnly={player}
            onChange={e => update({ hpTemp: Math.max(0, parseInt(e.target.value) || 0) })} />
        </div>
      </div>

      {/* Combat stats */}
      <div className={styles.fieldGrid4}>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Classe de Armadura</label>
          <OverrideField k="armorClass" label="CA" bounds={bounds.ac} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Iniciativa</label>
          <div className={styles.rollableField}>
            <OverrideField k="initiative" label="Iniciativa" bounds={bounds.initiative} className={styles.grow} />
            <button className={styles.rollBtn} title="Rolar iniciativa"
              onClick={() => roll(`1d20${char.initiative >= 0 ? '+' : ''}${char.initiative}`)}>🎲</button>
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Velocidade (pés)</label>
          <OverrideField k="speed" label="Deslocamento" bounds={bounds.speed} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Proficiência</label>
          <OverrideField k="proficiencyBonus" label="Bônus de proficiência" bounds={bounds.prof} />
        </div>
      </div>

      {/* Death saves */}
      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>Salvaguardas da Morte</h4>
        <div className={styles.deathSaves}>
          <div className={styles.dsRow}>
            <span>✅ Sucessos</span>
            {[0, 1, 2].map(i => (
              <input key={i} type="checkbox" disabled={player}
                checked={char.deathSaves.successes > i}
                onChange={e => update({ deathSaves: { ...char.deathSaves, successes: e.target.checked ? i + 1 : i } })} />
            ))}
          </div>
          <div className={styles.dsRow}>
            <span>❌ Falhas</span>
            {[0, 1, 2].map(i => (
              <input key={i} type="checkbox" disabled={player}
                checked={char.deathSaves.failures > i}
                onChange={e => update({ deathSaves: { ...char.deathSaves, failures: e.target.checked ? i + 1 : i } })} />
            ))}
          </div>
        </div>
      </div>

      {/* Conditions */}
      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>Condições</h4>
        <div className={styles.conditionGrid}>
          {CONDITIONS.map(c => (
            <label
              key={c}
              className={`${styles.conditionChip} ${char.conditions.includes(c) ? styles.conditionActive : ''}`}
              title={CONDITION_DESCRIPTIONS[c]}
            >
              <input type="checkbox" disabled={player} checked={char.conditions.includes(c)} onChange={() => toggleCondition(c)} />
              {CONDITION_LABELS[c]}
            </label>
          ))}
        </div>
        {char.conditions.includes('exhaustion') && (
          <div className={styles.exhaustionRow}>
            <label className={styles.fieldLabel}>Nível de Exaustão</label>
            <input className={styles.fieldInput} type="number" min={0} max={6} readOnly={player}
              value={char.exhaustionLevel}
              onChange={e => update({ exhaustionLevel: Math.max(0, Math.min(6, parseInt(e.target.value) || 0)) })} />
          </div>
        )}
      </div>

      <AttackList char={char} update={update} roll={roll} />
    </div>
  );
}

// ── TabPericias ───────────────────────────────────────────────────────────────

const AUTO_PROF_TITLE = 'Ganha pela classe, raça ou antecedente';

function TabPericias({ char, update, roll, bounds }: TabProps & { roll: (n: string) => void }) {
  // Marcadas pela calculadora: só ela mexe (somem ao trocar a escolha que as deu)
  const autoSaves = new Set(char.build?.autoProfs.saves ?? []);
  const autoSkills = new Set(char.build?.autoProfs.skills ?? []);

  function toggleSave(ab: Ability5e) {
    update({ savingThrows: { ...char.savingThrows, [ab]: !char.savingThrows[ab] } });
  }

  function toggleProf(id: string) {
    const cur = char.skills[id as keyof typeof char.skills];
    const next = cur.proficient
      ? { proficient: false, expertise: false }
      : { proficient: true, expertise: false };
    update({ skills: { ...char.skills, [id]: next } });
  }

  function toggleExpertise(id: string) {
    const cur = char.skills[id as keyof typeof char.skills];
    if (!cur.proficient) return;
    update({ skills: { ...char.skills, [id]: { ...cur, expertise: !cur.expertise } } });
  }

  return (
    <div className={styles.tabBody}>
      {/* Ability scores */}
      <div className={styles.abilityRow}>
        {ABILITIES.map(ab => {
          const score = char.abilities[ab];
          const mod = abilityMod(score);
          return (
            <div key={ab} className={styles.abilityBox}>
              <span className={styles.abilityLabel}>{ABILITY_SHORT[ab]}</span>
              <button className={styles.abilityMod} onClick={() => roll(rollModifier(mod).notation)}>
                {formatMod(mod)}
              </button>
              <OverrideField k={`ability:${ab}`} label={ABILITY_LABELS[ab]} bounds={bounds.ability}
                compact className={styles.abilityScoreField} />
              <span className={styles.abilityName}>{ABILITY_LABELS[ab]}</span>
            </div>
          );
        })}
      </div>

      {/* Saving throws */}
      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>Salvaguardas</h4>
        <div className={styles.saveGrid}>
          {ABILITIES.map(ab => {
            const mod = savingThrowMod(char, ab);
            return (
              <label key={ab} className={styles.saveRow}>
                <input type="checkbox" checked={char.savingThrows[ab]} onChange={() => toggleSave(ab)}
                  disabled={autoSaves.has(ab)} title={autoSaves.has(ab) ? AUTO_PROF_TITLE : undefined} />
                <span className={styles.saveVal}>{formatMod(mod)}</span>
                <span>{ABILITY_LABELS[ab]}</span>
                <button className={styles.rollBtnSm} onClick={() => roll(`1d20${mod >= 0 ? '+' : ''}${mod}`)}>🎲</button>
              </label>
            );
          })}
        </div>
      </div>

      {/* Skills */}
      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>Perícias</h4>
        <div className={styles.skillList}>
          {SKILL_LIST.map(sk => {
            const entry = char.skills[sk.id];
            const mod = skillMod(char, sk.id);
            return (
              <div key={sk.id} className={styles.skillRow}>
                <input type="checkbox" title={autoSkills.has(sk.id) ? AUTO_PROF_TITLE : 'Proficiência'}
                  disabled={autoSkills.has(sk.id)}
                  checked={entry.proficient} onChange={() => toggleProf(sk.id)} />
                <input type="checkbox" title="Expertise (requer proficiência)"
                  checked={entry.expertise} disabled={!entry.proficient}
                  onChange={() => toggleExpertise(sk.id)} />
                <span className={styles.skillMod}>{formatMod(mod)}</span>
                <span className={styles.skillName}>{sk.label}</span>
                <span className={styles.skillAbility}>{ABILITY_SHORT[sk.ability]}</span>
                <button className={styles.rollBtnSm} onClick={() => roll(`1d20${mod >= 0 ? '+' : ''}${mod}`)}>🎲</button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── TabMagias ─────────────────────────────────────────────────────────────────

function TabMagias({ char, update, bounds }: TabProps) {
  function updateSlot(level: SpellSlotLevel, field: 'used', raw: string) {
    const val = Math.min(clamp(raw, bounds.slots, 0), char.spellSlots[level].max);
    update({
      spellSlots: {
        ...char.spellSlots,
        [level]: { ...char.spellSlots[level], [field]: val },
      },
    });
  }

  // por id da magia: cartão de leitura aberto ou editor aberto no lugar dele
  const [openSpells, setOpenSpells] = useState<Record<string, 'card' | 'edit'>>({});

  function setSpellView(id: string, view: 'card' | 'edit' | null) {
    setOpenSpells(prev => {
      const next = { ...prev };
      if (view) next[id] = view; else delete next[id];
      return next;
    });
  }

  const [compendiumOpen, setCompendiumOpen] = useState(false);

  function addBlankSpell() {
    const sp = createBlankSpell();
    update({ spells: [...char.spells, sp] });
    setSpellView(sp.id, 'edit');
    setCompendiumOpen(false);
  }

  function updateSpell(id: string, patch: Partial<Spell>) {
    update({ spells: char.spells.map(s => s.id === id ? { ...s, ...patch } : s) });
  }

  function removeSpell(id: string) {
    update({ spells: char.spells.filter(s => s.id !== id) });
    setSpellView(id, null);
  }

  const spellLevels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
  const spellsByLevel = spellLevels.map(lv => ({
    lv,
    spells: char.spells.filter(s => s.level === lv),
  })).filter(g => g.spells.length > 0);

  return (
    <div className={styles.tabBody}>
      {/* Spellcasting info */}
      <div className={styles.fieldGrid4}>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Habilidade de Conjuração</label>
          <select className={styles.fieldInput}
            value={char.spellcastingAbility}
            onChange={e => update({ spellcastingAbility: e.target.value as Ability5e | '' })}>
            <option value="">—</option>
            {ABILITIES.map(ab => <option key={ab} value={ab}>{ABILITY_LABELS[ab]}</option>)}
          </select>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>CD de Resistência</label>
          <OverrideField k="spellSaveDC" label="CD de magia" bounds={bounds.spellDC} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Bônus de Ataque Mágico</label>
          <OverrideField k="spellAttackBonus" label="Ataque mágico" bounds={bounds.spellAttack} />
        </div>
      </div>

      {/* Spell slots */}
      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>Espaços de Magia</h4>
        <div className={styles.slotsGrid}>
          {([1,2,3,4,5,6,7,8,9] as SpellSlotLevel[]).map(lv => {
            const sl = char.spellSlots[lv];
            return (
              <div key={lv} className={styles.slotBlock}>
                <span className={styles.slotLabel}>{lv}º</span>
                <input className={styles.slotInput} type="number" {...limitAttrs(bounds.slots)}
                  value={sl.used} title="Usados"
                  onChange={e => updateSlot(lv, 'used', e.target.value)} />
                <span className={styles.slotSep}>/</span>
                <OverrideField k={`slot:${lv}`} label={`Espaços de ${lv}º círculo`} bounds={bounds.slots}
                  compact className={styles.slotMaxField} />
              </div>
            );
          })}
        </div>
      </div>

      {/* Spells list */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h4 className={styles.sectionTitle}>Lista de Magias</h4>
          <button className={styles.addBtn} onClick={() => setCompendiumOpen(true)}>+ Adicionar</button>
        </div>
        {compendiumOpen && (
          <SpellCompendium owned={char.spells}
            onAdd={sp => update({ spells: [...char.spells, sp] })}
            onAddBlank={addBlankSpell}
            onClose={() => setCompendiumOpen(false)} />
        )}
        {char.spells.length === 0 && <p className={styles.empty}>Nenhuma magia cadastrada.</p>}
        {spellsByLevel.map(({ lv, spells }) => (
          spells.length === 0 ? null : (
            <div key={lv} className={styles.spellGroup}>
              <h5 className={styles.spellGroupTitle}>{lv === 0 ? 'Truques' : `${lv}º Círculo`}</h5>
              {spells.map(sp => {
                const view = openSpells[sp.id];
                return (
                  <div key={sp.id} className={styles.spellItem}>
                    <div className={styles.spellRow}>
                      <label className={styles.checkLabel} title="Preparada">
                        <input type="checkbox" checked={sp.prepared}
                          onChange={e => updateSpell(sp.id, { prepared: e.target.checked })} />
                      </label>
                      <button type="button" className={styles.spellNameBtn}
                        aria-expanded={view === 'card'}
                        onClick={() => setSpellView(sp.id, view === 'card' ? null : 'card')}>
                        {sp.name || 'Sem nome'}
                      </button>
                      {sp.concentration && <span className={styles.spellSeal} title="Concentração">C</span>}
                      {sp.ritual && <span className={styles.spellSeal} title="Ritual">R</span>}
                      <button type="button" className={styles.iconBtn} title="Editar magia"
                        aria-label={`Editar ${sp.name}`}
                        onClick={() => setSpellView(sp.id, view === 'edit' ? null : 'edit')}>✏️</button>
                    </div>
                    {view === 'card' && <SpellCardView spell={sp} />}
                    {view === 'edit' && (
                      <SpellEditor spell={sp}
                        onChange={patch => updateSpell(sp.id, patch)}
                        onDelete={() => {
                          if (window.confirm(`Excluir a magia "${sp.name}"?`)) removeSpell(sp.id);
                        }} />
                    )}
                  </div>
                );
              })}
            </div>
          )
        ))}
      </div>
    </div>
  );
}

// ── TabNotas ──────────────────────────────────────────────────────────────────

function TabNotas({ char, update, player }: TabProps) {
  return (
    <div className={styles.tabBody}>
      <div className={styles.notesGrid}>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Traços de Personalidade</label>
          <textarea className={styles.textarea} rows={3} value={char.personality}
            onChange={e => update({ personality: e.target.value })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Ideais</label>
          <textarea className={styles.textarea} rows={3} value={char.ideals}
            onChange={e => update({ ideals: e.target.value })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Laços</label>
          <textarea className={styles.textarea} rows={3} value={char.bonds}
            onChange={e => update({ bonds: e.target.value })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Fraquezas</label>
          <textarea className={styles.textarea} rows={3} value={char.flaws}
            onChange={e => update({ flaws: e.target.value })} />
        </div>
      </div>
      <div className={styles.field}>
        <label className={styles.fieldLabel}>Aparência</label>
        <textarea className={styles.textarea} rows={3} value={char.appearance}
          onChange={e => update({ appearance: e.target.value })} />
      </div>
      <div className={styles.field}>
        <label className={styles.fieldLabel}>História / Backstory</label>
        <textarea className={styles.textarea} rows={6} value={char.backstory}
          onChange={e => update({ backstory: e.target.value })} />
      </div>
      {!player && (
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Notas do Mestre</label>
          <textarea className={styles.textarea} rows={4} value={char.notes}
            onChange={e => update({ notes: e.target.value })} />
        </div>
      )}
    </div>
  );
}
