import {
  ABILITIES, ABILITY_LABELS, SPELL_SCHOOLS,
  type Spell, type SpellAttack, type Ability5e,
} from '../../../types/character';
import { SpellName } from './RitualMark';
import styles from './SpellCard.module.css';

const ATTACK_LABELS: Record<SpellAttack, string> = {
  none: 'Nenhum', melee: 'Corpo a corpo', ranged: 'À distância',
};

const COMPONENT_LETTERS = ['V', 'S', 'M'] as const;

export function spellLevelLabel(spell: Pick<Spell, 'level' | 'school'>): string {
  return spell.level === 0 ? `Truque de ${spell.school}` : `${spell.level}º círculo · ${spell.school}`;
}

function paragraphs(text: string): string[] {
  return text.split(/\n+/).map(p => p.trim()).filter(Boolean);
}

// ── Leitura ───────────────────────────────────────────────────────────────────

// Subtítulo do bloco: "1º círculo, Evocação (ritual)" ou "Truque de Evocação"
export function spellStatLine(spell: Pick<Spell, 'level' | 'school' | 'ritual'>): string {
  const base = spell.level === 0 ? `Truque de ${spell.school}` : `${spell.level}º círculo, ${spell.school}`;
  return spell.ritual ? `${base} (ritual)` : base;
}

function durationText(spell: Spell): string {
  const d = spell.duration.trim();
  if (!spell.concentration || /concentra/i.test(d)) return d;
  return d ? `Concentração, ${d.charAt(0).toLowerCase()}${d.slice(1)}` : 'Concentração';
}

// Bloco no formato clássico de referência de magias: nome, círculo/escola, propriedades, texto
export function SpellCardView({ spell }: { spell: Spell }) {
  const props: [string, string][] = [
    ['Tempo de Conjuração', spell.castingTime],
    ['Alcance', spell.range],
    ['Alvo/Área', spell.target],
    ['Componentes', spell.components + (spell.material ? ` (${spell.material})` : '')],
    ['Duração', durationText(spell)],
  ];
  const mechanics = [
    spell.attack === 'none' ? '' : `Ataque ${ATTACK_LABELS[spell.attack].toLowerCase()}`,
    [spell.damage, spell.damageType].filter(Boolean).join(' ') ? `Dano ${[spell.damage, spell.damageType].filter(Boolean).join(' ')}` : '',
    spell.save ? `Resistência de ${ABILITY_LABELS[spell.save]}${spell.saveEffect ? ` (${spell.saveEffect})` : ''}` : '',
    spell.healing ? `Cura ${spell.healing}` : '',
  ].filter(Boolean);

  return (
    <article className={styles.card} aria-label={`Magia ${spell.name}`}>
      <h5 className={styles.title}><SpellName name={spell.name} ritual={spell.ritual} /></h5>
      <p className={styles.subtitle}>{spellStatLine(spell)}</p>
      <hr className={styles.rule} />
      <div className={styles.props}>
        {props.filter(([, v]) => v.trim() !== '').map(([label, value]) => (
          <p key={label} className={styles.prop}><strong>{label}:</strong> {value}</p>
        ))}
      </div>
      <hr className={styles.rule} />
      {paragraphs(spell.description).map((p, i) => <p key={i} className={styles.text}>{p}</p>)}
      {spell.higherLevels.trim() !== '' && (
        <p className={styles.text}><strong><em>Em Níveis Superiores.</em></strong> {spell.higherLevels}</p>
      )}
      {spell.classes.length > 0 && <p className={styles.classes}><strong>Classes:</strong> {spell.classes.join(', ')}</p>}
      {mechanics.length > 0 && <p className={styles.mechanics}>Rolagens no app: {mechanics.join(' · ')}</p>}
    </article>
  );
}

// ── Formulário ────────────────────────────────────────────────────────────────

interface EditorProps {
  spell: Spell;
  onChange: (patch: Partial<Spell>) => void;
  onDelete: () => void;
}

export function SpellEditor({ spell, onChange, onDelete }: EditorProps) {
  const hasLetter = (l: string) => new RegExp(`\\b${l}\\b`).test(spell.components);

  function toggleComponent(letter: typeof COMPONENT_LETTERS[number], on: boolean) {
    const active = COMPONENT_LETTERS.filter(l => (l === letter ? on : hasLetter(l)));
    onChange({ components: active.join(', '), ...(letter === 'M' && !on ? { material: '' } : {}) });
  }

  return (
    <div className={styles.editor}>
      <fieldset className={styles.group}>
        <legend>Básico</legend>
        <div className={styles.grid}>
          <label className={`${styles.field} ${styles.wide}`}>
            <span>Nome</span>
            <input value={spell.name} maxLength={200} onChange={e => onChange({ name: e.target.value })} />
          </label>
          <label className={styles.field}>
            <span>Círculo</span>
            <select value={spell.level} onChange={e => onChange({ level: parseInt(e.target.value, 10) })}>
              {Array.from({ length: 10 }, (_, lv) => (
                <option key={lv} value={lv}>{lv === 0 ? 'Truque' : `${lv}º`}</option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>Escola</span>
            <select value={spell.school} onChange={e => onChange({ school: e.target.value })}>
              {!(SPELL_SCHOOLS as readonly string[]).includes(spell.school) && (
                <option value={spell.school}>{spell.school}</option>
              )}
              {SPELL_SCHOOLS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>
        <div className={styles.checks}>
          <label><input type="checkbox" checked={spell.ritual}
            onChange={e => onChange({ ritual: e.target.checked })} /> Ritual</label>
          <label><input type="checkbox" checked={spell.prepared}
            onChange={e => onChange({ prepared: e.target.checked })} /> Preparada</label>
        </div>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Conjuração</legend>
        <div className={styles.grid}>
          <label className={styles.field}>
            <span>Tempo de conjuração</span>
            <input value={spell.castingTime} onChange={e => onChange({ castingTime: e.target.value })} />
          </label>
          <label className={styles.field}>
            <span>Alcance</span>
            <input value={spell.range} onChange={e => onChange({ range: e.target.value })} />
          </label>
          <label className={`${styles.field} ${styles.wide}`}>
            <span>Alvo/Área</span>
            <input value={spell.target} onChange={e => onChange({ target: e.target.value })} />
          </label>
        </div>
        <div className={styles.checks}>
          <span className={styles.inlineLabel}>Componentes</span>
          {COMPONENT_LETTERS.map(l => (
            <label key={l}><input type="checkbox" checked={hasLetter(l)}
              onChange={e => toggleComponent(l, e.target.checked)} /> {l}</label>
          ))}
        </div>
        {hasLetter('M') && (
          <label className={styles.field}>
            <span>Material</span>
            <input value={spell.material} onChange={e => onChange({ material: e.target.value })} />
          </label>
        )}
        <div className={styles.grid}>
          <label className={styles.field}>
            <span>Duração</span>
            <input value={spell.duration} onChange={e => onChange({ duration: e.target.value })} />
          </label>
          <div className={styles.checks}>
            <label><input type="checkbox" checked={spell.concentration}
              onChange={e => onChange({ concentration: e.target.checked })} /> Concentração</label>
          </div>
        </div>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Efeito</legend>
        <div className={styles.grid}>
          <label className={styles.field}>
            <span>Ataque</span>
            <select value={spell.attack} onChange={e => onChange({ attack: e.target.value as SpellAttack })}>
              {(Object.keys(ATTACK_LABELS) as SpellAttack[]).map(a => (
                <option key={a} value={a}>{ATTACK_LABELS[a]}</option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>Dano</span>
            <input value={spell.damage} placeholder="ex.: 8d6" onChange={e => onChange({ damage: e.target.value })} />
          </label>
          <label className={styles.field}>
            <span>Tipo de dano</span>
            <input value={spell.damageType} placeholder="ex.: fogo" onChange={e => onChange({ damageType: e.target.value })} />
          </label>
          <label className={styles.field}>
            <span>Dado por círculo acima</span>
            <input value={spell.higherLevelDice} placeholder="ex.: 1d6"
              onChange={e => onChange({ higherLevelDice: e.target.value })} />
          </label>
          <label className={styles.field}>
            <span>Resistência</span>
            <select value={spell.save} onChange={e => onChange({ save: e.target.value as Ability5e | '' })}>
              <option value="">—</option>
              {ABILITIES.map(ab => <option key={ab} value={ab}>{ABILITY_LABELS[ab]}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span>Efeito da resistência</span>
            <input value={spell.saveEffect} placeholder="ex.: metade do dano"
              onChange={e => onChange({ saveEffect: e.target.value })} />
          </label>
          <label className={styles.field}>
            <span>Cura</span>
            <input value={spell.healing} placeholder="ex.: 1d8" onChange={e => onChange({ healing: e.target.value })} />
          </label>
        </div>
        <div className={styles.checks}>
          <label><input type="checkbox" checked={spell.cantripScaling}
            onChange={e => onChange({ cantripScaling: e.target.checked })} /> Escala de truque (níveis 5, 11, 17)</label>
          <label><input type="checkbox" checked={spell.addModifier}
            onChange={e => onChange({ addModifier: e.target.checked })} /> Somar modificador de conjuração</label>
        </div>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Texto</legend>
        <label className={styles.field}>
          <span>Descrição</span>
          <textarea rows={5} value={spell.description} maxLength={10000} onChange={e => onChange({ description: e.target.value })} />
        </label>
        <label className={styles.field}>
          <span>Em níveis superiores</span>
          <textarea rows={3} value={spell.higherLevels} maxLength={10000} onChange={e => onChange({ higherLevels: e.target.value })} />
        </label>
      </fieldset>

      <button type="button" className={styles.deleteBtn} onClick={onDelete}>Excluir magia</button>
    </div>
  );
}
