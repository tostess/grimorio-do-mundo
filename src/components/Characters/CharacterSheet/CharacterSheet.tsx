import { useState, useEffect } from 'react';
import {
  ABILITIES, ABILITY_LABELS, ABILITY_SHORT,
  SKILL_LIST, CONDITIONS, CONDITION_LABELS, CONDITION_DESCRIPTIONS,
  FEATURE_SOURCES, createBlankSpell,
  abilityMod, skillMod, savingThrowMod, formatMod, profBonus,
  type Character, type Attack, type Spell, type ClassResource, type Feature, type FeatureSource,
  type Ability5e, type Condition5e, type SpellSlotLevel,
} from '../../../types/character';
import { rollDice, rollModifier, type DiceResult } from '../../../utils/dice';
import { loadAvatars, type AvatarEntry } from '../../../utils/avatarStorage';
import { isValidPin, generatePin } from '../../../session/pin';
import { SHEET_RANGES } from '../../../session/sheetPolicy';
import { SpellCardView, SpellEditor } from '../SpellCard/SpellCard';
import { SpellCompendium } from '../SpellCompendium/SpellCompendium';
import styles from './CharacterSheet.module.css';

type SheetTab = 'basico' | 'combate' | 'pericias' | 'magias' | 'recursos' | 'notas';

const SHEET_TABS: { id: SheetTab; label: string; icon: string }[] = [
  { id: 'basico',    label: 'Básico',    icon: '👤' },
  { id: 'combate',   label: 'Combate',   icon: '⚔️' },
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

interface Props {
  character: Character;
  onChange: (char: Character) => void;
  onBack: () => void;
  // 'player': ficha do próprio jogador na sessão (sem PIN, avatar e notas do mestre; PV/condições só leitura)
  mode?: 'master' | 'player';
  backLabel?: string;
}

type Bounds = readonly [number, number];
interface SheetBounds {
  level: Bounds; ability: Bounds; ac: Bounds; hpMax: Bounds; speed: Bounds; prof: Bounds;
  xp: Bounds; spellDC: Bounds; spellAttack: Bounds; slots: Bounds; initiative: Bounds; resource: Bounds;
}

const INF = Number.POSITIVE_INFINITY;
// Mesmas faixas que o host aceita (sheetPolicy): um valor fora delas faz o host recusar a ficha inteira
const PLAYER_BOUNDS: SheetBounds = {
  level: SHEET_RANGES.level, ability: SHEET_RANGES.ability, ac: SHEET_RANGES.armorClass,
  hpMax: SHEET_RANGES.hpMax, speed: SHEET_RANGES.speed, prof: SHEET_RANGES.proficiencyBonus,
  xp: SHEET_RANGES.experience, spellDC: SHEET_RANGES.spellSaveDC, spellAttack: SHEET_RANGES.spellAttackBonus,
  slots: SHEET_RANGES.slot, initiative: SHEET_RANGES.initiative, resource: SHEET_RANGES.resource,
};
const MASTER_BOUNDS: SheetBounds = {
  level: [1, 20], ability: [1, 30], ac: [-INF, INF], hpMax: [1, INF], speed: [0, INF], prof: [2, INF],
  xp: [0, INF], spellDC: [-INF, INF], spellAttack: [-INF, INF], slots: [0, INF],
  initiative: [-INF, INF], resource: [0, INF],
};

function clamp(raw: string, [lo, hi]: Bounds, fallback: number): number {
  const n = parseInt(raw, 10);
  return Math.max(lo, Math.min(hi, Number.isNaN(n) ? fallback : n));
}

// min/max só quando finitos (o mestre não tem teto)
function limitAttrs([lo, hi]: Bounds): { min?: number; max?: number } {
  return { min: Number.isFinite(lo) ? lo : undefined, max: Number.isFinite(hi) ? hi : undefined };
}

interface TabProps {
  char: Character;
  update: (p: Partial<Character>) => void;
  player: boolean;
  bounds: SheetBounds;
}

export function CharacterSheet({ character: char, onChange, onBack, mode = 'master', backLabel = '← Personagens' }: Props) {
  const player = mode === 'player';
  const bounds = player ? PLAYER_BOUNDS : MASTER_BOUNDS;
  const [tab, setTab] = useState<SheetTab>('basico');
  const [diceInput, setDiceInput] = useState('');
  const [diceResult, setDiceResult] = useState<DiceResult | null>(null);

  function update(patch: Partial<Character>) {
    onChange({ ...char, ...patch, updatedAt: new Date().toISOString() });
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

  return (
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
        {tab === 'basico'   && <TabBasico char={char} update={update} player={player} bounds={bounds} />}
        {tab === 'combate'  && <TabCombate char={char} update={update} roll={roll} player={player} bounds={bounds} />}
        {tab === 'pericias' && <TabPericias char={char} update={update} roll={roll} player={player} bounds={bounds} />}
        {tab === 'magias'   && <TabMagias char={char} update={update} player={player} bounds={bounds} />}
        {tab === 'recursos' && <TabRecursos char={char} update={update} player={player} bounds={bounds} />}
        {tab === 'notas'    && <TabNotas char={char} update={update} player={player} bounds={bounds} />}
      </div>
    </div>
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

function TabBasico({ char, update, player, bounds }: TabProps) {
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

      <div className={styles.fieldGrid4}>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Raça</label>
          <input className={styles.fieldInput} value={char.race}
            onChange={e => update({ race: e.target.value })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Classe</label>
          <input className={styles.fieldInput} value={char.class}
            onChange={e => update({ class: e.target.value })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Subclasse</label>
          <input className={styles.fieldInput} value={char.subclass}
            onChange={e => update({ subclass: e.target.value })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Nível</label>
          <input className={styles.fieldInput} type="number" {...limitAttrs(bounds.level)}
            value={char.level}
            onChange={e => {
              const lv = clamp(e.target.value, bounds.level, 1);
              update({ level: lv, proficiencyBonus: profBonus(lv) });
            }} />
        </div>
      </div>

      <div className={styles.fieldGrid4}>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Background</label>
          <input className={styles.fieldInput} value={char.background}
            onChange={e => update({ background: e.target.value })} />
        </div>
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
          <input className={styles.fieldInput} type="number" {...limitAttrs(player ? bounds.prof : [2, 6])}
            value={char.proficiencyBonus}
            onChange={e => update({ proficiencyBonus: clamp(e.target.value, bounds.prof, 2) })} />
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

  function addAttack() {
    const atk: Attack = {
      id: Date.now().toString(36),
      name: 'Novo Ataque', bonus: '+0', damage: '1d6', damageType: '', range: '', notes: '',
    };
    update({ attacks: [...char.attacks, atk] });
  }

  function updateAttack(id: string, patch: Partial<Attack>) {
    update({ attacks: char.attacks.map(a => a.id === id ? { ...a, ...patch } : a) });
  }

  function removeAttack(id: string) {
    update({ attacks: char.attacks.filter(a => a.id !== id) });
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
          <input className={styles.fieldInput} type="number" {...limitAttrs(bounds.hpMax)}
            value={char.hpMax}
            onChange={e => update({ hpMax: clamp(e.target.value, bounds.hpMax, 1) })} />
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
          <input className={styles.fieldInput} type="number" {...limitAttrs(bounds.ac)}
            value={char.armorClass}
            onChange={e => update({ armorClass: clamp(e.target.value, bounds.ac, 0) })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Iniciativa</label>
          <div className={styles.rollableField}>
            <input className={styles.fieldInput} type="number" {...limitAttrs(bounds.initiative)}
              value={char.initiative}
              onChange={e => update({ initiative: clamp(e.target.value, bounds.initiative, 0) })} />
            <button className={styles.rollBtn} title="Rolar iniciativa"
              onClick={() => roll(`1d20${char.initiative >= 0 ? '+' : ''}${char.initiative}`)}>🎲</button>
          </div>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Velocidade (pés)</label>
          <input className={styles.fieldInput} type="number" {...limitAttrs(bounds.speed)}
            value={char.speed}
            onChange={e => update({ speed: clamp(e.target.value, bounds.speed, 0) })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Proficiência</label>
          <input className={styles.fieldInput} type="number" readOnly value={char.proficiencyBonus} />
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

      {/* Attacks */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h4 className={styles.sectionTitle}>Ataques</h4>
          <button className={styles.addBtn} onClick={addAttack}>+ Adicionar</button>
        </div>
        {char.attacks.length === 0
          ? <p className={styles.empty}>Nenhum ataque cadastrado.</p>
          : (
            <div className={styles.attackTable}>
              <div className={styles.attackHeader}>
                <span>Nome</span><span>Bônus</span><span>Dano</span><span>Tipo</span><span>Alcance</span><span></span>
              </div>
              {char.attacks.map(atk => (
                <div key={atk.id} className={styles.attackRow}>
                  <input className={styles.attackInput} placeholder="Nome" aria-label="Nome" value={atk.name}
                    onChange={e => updateAttack(atk.id, { name: e.target.value })} />
                  <div className={styles.rollableField}>
                    <input className={styles.attackInput} placeholder="Bônus" aria-label="Bônus" value={atk.bonus}
                      onChange={e => updateAttack(atk.id, { bonus: e.target.value })} />
                    <button className={styles.rollBtn} onClick={() => roll(`1d20${atk.bonus}`)}>🎲</button>
                  </div>
                  <div className={styles.rollableField}>
                    <input className={styles.attackInput} placeholder="Dano" aria-label="Dano" value={atk.damage}
                      onChange={e => updateAttack(atk.id, { damage: e.target.value })} />
                    <button className={styles.rollBtn} onClick={() => roll(atk.damage)}>🎲</button>
                  </div>
                  <input className={styles.attackInput} placeholder="Tipo" aria-label="Tipo" value={atk.damageType}
                    onChange={e => updateAttack(atk.id, { damageType: e.target.value })} />
                  <input className={styles.attackInput} placeholder="Alcance" aria-label="Alcance" value={atk.range}
                    onChange={e => updateAttack(atk.id, { range: e.target.value })} />
                  <button className={styles.deleteBtn} onClick={() => removeAttack(atk.id)}>✕</button>
                </div>
              ))}
            </div>
          )}
      </div>
    </div>
  );
}

// ── TabPericias ───────────────────────────────────────────────────────────────

function TabPericias({ char, update, roll, bounds }: TabProps & { roll: (n: string) => void }) {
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
              <input
                className={styles.abilityScore}
                type="number" {...limitAttrs(bounds.ability)}
                value={score}
                onChange={e => update({ abilities: { ...char.abilities, [ab]: clamp(e.target.value, bounds.ability, 10) } })}
              />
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
                <input type="checkbox" checked={char.savingThrows[ab]} onChange={() => toggleSave(ab)} />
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
                <input type="checkbox" title="Proficiência"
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
  function updateSlot(level: SpellSlotLevel, field: 'max' | 'used', raw: string) {
    const val = clamp(raw, bounds.slots, 0);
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
          <input className={styles.fieldInput} type="number" {...limitAttrs(bounds.spellDC)}
            value={char.spellSaveDC}
            onChange={e => update({ spellSaveDC: clamp(e.target.value, bounds.spellDC, 0) })} />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel}>Bônus de Ataque Mágico</label>
          <input className={styles.fieldInput} type="number" {...limitAttrs(bounds.spellAttack)}
            value={char.spellAttackBonus}
            onChange={e => update({ spellAttackBonus: clamp(e.target.value, bounds.spellAttack, 0) })} />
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
                <input className={styles.slotInput} type="number" {...limitAttrs(bounds.slots)}
                  value={sl.max} title="Total"
                  onChange={e => updateSlot(lv, 'max', e.target.value)} />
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

// ── TabRecursos ───────────────────────────────────────────────────────────────

const RECHARGE_LABELS = { short: 'Descanso Curto', long: 'Descanso Longo', dawn: 'Amanhecer', other: 'Outro' };

function TabRecursos({ char, update, bounds }: TabProps) {
  function addResource() {
    const r: ClassResource = {
      id: Date.now().toString(36),
      name: 'Novo Recurso', current: 1, max: 1, rechargeOn: 'long', description: '',
    };
    update({ classResources: [...char.classResources, r] });
  }

  function updateRes(id: string, patch: Partial<ClassResource>) {
    update({ classResources: char.classResources.map(r => r.id === id ? { ...r, ...patch } : r) });
  }

  function removeRes(id: string) {
    update({ classResources: char.classResources.filter(r => r.id !== id) });
  }

  function addFeature() {
    const f: Feature = {
      id: Date.now().toString(36), name: 'Nova característica', source: 'Classe', description: '',
    };
    update({ features: [...char.features, f] });
  }

  function updateFeature(id: string, patch: Partial<Feature>) {
    update({ features: char.features.map(f => f.id === id ? { ...f, ...patch } : f) });
  }

  function removeFeature(id: string) {
    update({ features: char.features.filter(f => f.id !== id) });
  }

  return (
    <div className={styles.tabBody}>
      <div className={styles.sectionHeader}>
        <h4 className={styles.sectionTitle}>Características e Talentos</h4>
        <button className={styles.addBtn} onClick={addFeature}>+ Adicionar</button>
      </div>
      {char.features.length === 0 && (
        <p className={styles.empty}>
          Nenhuma característica. Exemplos: Ataque Furtivo, Sentidos Élficos, Ator Habilidoso.
        </p>
      )}
      <div className={styles.resourceList}>
        {char.features.map(f => (
          <div key={f.id} className={styles.resourceCard}>
            <input className={styles.resourceName} value={f.name}
              onChange={e => updateFeature(f.id, { name: e.target.value })} />
            <select className={styles.resourceRecharge} value={f.source}
              onChange={e => updateFeature(f.id, { source: e.target.value as FeatureSource })}>
              {FEATURE_SOURCES.map(src => <option key={src} value={src}>{src}</option>)}
            </select>
            <button className={styles.deleteBtn} onClick={() => removeFeature(f.id)}>✕</button>
            <details className={styles.descDetails}>
              <summary>Descrição</summary>
              <textarea className={styles.textarea} rows={4} value={f.description}
                onChange={e => updateFeature(f.id, { description: e.target.value })} />
            </details>
          </div>
        ))}
      </div>

      <div className={styles.sectionHeader}>
        <h4 className={styles.sectionTitle}>Recursos de Classe</h4>
        <button className={styles.addBtn} onClick={addResource}>+ Adicionar</button>
      </div>
      {char.classResources.length === 0 && (
        <p className={styles.empty}>
          Nenhum recurso. Exemplos: Pontos de Ki, Inspiração Bárdica, Surto de Ação.
        </p>
      )}
      <div className={styles.resourceList}>
        {char.classResources.map(r => (
          <div key={r.id} className={styles.resourceCard}>
            <input className={styles.resourceName} value={r.name}
              onChange={e => updateRes(r.id, { name: e.target.value })} />
            <div className={styles.resourceControls}>
              <button className={styles.hpBtn} onClick={() => updateRes(r.id, { current: Math.max(0, r.current - 1) })}>−</button>
              <span className={styles.resourceVal}>{r.current}</span>
              <span className={styles.slotSep}>/</span>
              <input className={styles.resourceMax} type="number" {...limitAttrs(bounds.resource)}
                value={r.max}
                onChange={e => updateRes(r.id, { max: clamp(e.target.value, bounds.resource, 0) })} />
              <button className={styles.hpBtn} onClick={() => updateRes(r.id, { current: Math.min(r.max, r.current + 1) })}>+</button>
            </div>
            <select className={styles.resourceRecharge}
              value={r.rechargeOn}
              onChange={e => updateRes(r.id, { rechargeOn: e.target.value as ClassResource['rechargeOn'] })}>
              {Object.entries(RECHARGE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className={styles.deleteBtn} onClick={() => removeRes(r.id)}>✕</button>
            <details className={styles.descDetails}>
              <summary>Descrição</summary>
              <textarea className={styles.textarea} rows={3} value={r.description}
                onChange={e => updateRes(r.id, { description: e.target.value })} />
            </details>
          </div>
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
