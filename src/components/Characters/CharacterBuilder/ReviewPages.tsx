import { useState } from 'react';
import { ABILITIES, ABILITY_SHORT, abilityMod, formatMod, SKILL_LIST, type Spell } from '../../../types/character';
import { SpellName } from '../SpellCard/RitualMark';
import type { Content } from '../../../rules/content';
import type { EvaluateResult, Step } from '../../../domain/character-builder/contract';
import { startingItems } from '../../../domain/character-builder/engine';
import { parseDiceRoll } from '../../../session/dice';
import { Explain } from './OptionList';
import { STEP_LABELS } from './pages';
import styles from './CharacterBuilder.module.css';

function SpellList({ spells }: { spells: Spell[] }) {
  if (spells.length === 0) return <>—</>;
  return <>{spells.map((s, n) => (
    <span key={s.id}>{n > 0 && ', '}<SpellName name={s.name} ritual={s.ritual} />{s.prepared ? '' : ' (não preparada)'}</span>
  ))}</>;
}

const meters = (feet: number) => `${String(Math.round(feet * 0.3 * 10) / 10).replace('.', ',')} m`;

// Resumo recolhível com os números da prévia (todos vindos da calculadora da ficha)
export function PreviewSummary({ result }: { result: EvaluateResult }) {
  const p = result.preview;
  if (!p) return <p className={styles.muted}>Escolha uma classe para ver a prévia da ficha.</p>;
  return (
    <div className={styles.previewGrid}>
      <div className={styles.stat}><span>PV</span><strong>{p.hpMax}</strong></div>
      <div className={styles.stat}><span>CA</span><strong>{p.armorClass}</strong></div>
      <div className={styles.stat}><span>Iniciativa</span><strong>{formatMod(p.initiative)}</strong></div>
      <div className={styles.stat}><span>Deslocamento</span><strong>{meters(p.speed)}</strong></div>
      {p.spellSaveDC > 0 && <div className={styles.stat}><span>CD de magia</span><strong>{p.spellSaveDC}</strong></div>}
      {p.spellSaveDC > 0 && <div className={styles.stat}><span>Ataque mágico</span><strong>{formatMod(p.spellAttackBonus)}</strong></div>}
      {ABILITIES.map(ab => (
        <div key={ab} className={styles.stat}><span>{ABILITY_SHORT[ab]}</span><strong>{p.abilities[ab]}</strong><small>{formatMod(abilityMod(p.abilities[ab]))}</small></div>
      ))}
    </div>
  );
}

interface ReviewProps {
  result: EvaluateResult;
  content: Content;
  onGoTo: (step: Step, requirementId: string | null) => void;
}

export function ReviewPage({ result, content, onGoTo }: ReviewProps) {
  const p = result.preview;
  const errors = result.issues.filter(i => i.severity === 'error');
  const warnings = result.issues.filter(i => i.severity !== 'error');
  const skills = p ? SKILL_LIST.filter(s => p.skills[s.id]?.proficient).map(s => `${s.label}${p.skills[s.id].expertise ? ' (especialista)' : ''}`) : [];
  return (
    <div className={styles.page}>
      {errors.length > 0 ? (
        <div className={styles.pendingBox} role="status">
          <strong>Falta resolver ({errors.length})</strong>
          <ul>
            {errors.map((i, n) => (
              <li key={`${i.code}-${n}`}>
                <button type="button" className={styles.linkBtn} onClick={() => onGoTo(i.step, i.requirementId)}>
                  {STEP_LABELS[i.step]}: {i.message}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className={styles.okBox}>✓ Tudo escolhido. A ficha está pronta para nível 1.</p>}
      {warnings.length > 0 && (
        <div className={styles.hintBox}>
          <strong>Dicas e avisos (não bloqueiam)</strong>
          <ul>{warnings.map((i, n) => <li key={`${i.code}-${n}`}>{i.severity === 'warning' ? '⚠️' : '💡'} {i.message}{i.correction ? ` ${i.correction}` : ''}</li>)}</ul>
        </div>
      )}
      {p && (
        <>
          <h3 className={styles.h3}>{p.name || 'Sem nome'} — {[p.race, p.class, p.subclass].filter(Boolean).join(' · ')} · nível 1</h3>
          <PreviewSummary result={result} />
          {p.attacks.length > 0 && (
            <section>
              <h4 className={styles.h4}>Ataques</h4>
              <ul className={styles.plainList}>{p.attacks.map(a => <li key={a.id}>{a.name}: {a.bonus} para acertar, {a.damage} {a.damageType}</li>)}</ul>
            </section>
          )}
          <section>
            <h4 className={styles.h4}>Alinhamento e personalidade</h4>
            <p><strong>Alinhamento:</strong> {p.alignment || '—'}</p>
            {p.personality && <p><strong>Personalidade:</strong> {p.personality}</p>}
            {p.ideals && <p><strong>Ideais:</strong> {p.ideals}</p>}
            {p.bonds && <p><strong>Vínculos:</strong> {p.bonds}</p>}
            {p.flaws && <p><strong>Defeitos:</strong> {p.flaws}</p>}
            {p.appearance && <p><strong>Aparência:</strong> {p.appearance}</p>}
          </section>
          <section>
            <h4 className={styles.h4}>Perícias treinadas</h4>
            <p>{skills.join(', ') || '—'}</p>
          </section>
          {p.spells.length > 0 && (
            <section>
              <h4 className={styles.h4}>Magias</h4>
              <p><strong>Truques:</strong> <SpellList spells={p.spells.filter(s => s.level === 0)} /></p>
              <p><strong>1º círculo:</strong> <SpellList spells={p.spells.filter(s => s.level === 1)} /></p>
              <p><strong>Espaços de 1º círculo:</strong> {p.spellSlots[1].max}</p>
            </section>
          )}
          <section>
            <h4 className={styles.h4}>Equipamento inicial</h4>
            <ul className={styles.plainList}>
              {startingItems(result.draft, content).map((it, n) => <li key={n}>{it.qty > 1 ? `${it.qty}× ` : ''}{it.name}</li>)}
              {p.coins.po > 0 && <li>{p.coins.po} po</li>}
            </ul>
          </section>
        </>
      )}
      <section>
        <h4 className={styles.h4}>Automático (já vem com a escolha)</h4>
        <ul className={styles.gainList}>
          {result.automaticGains.map((g, n) => (
            <li key={`${g.ref.id}-${n}`}><strong>{g.ref.kind === 'spell' ? <SpellName name={g.name} ritual={content.spells.some(x => x.id === g.ref.id && x.ritual)} /> : g.name}</strong> <span className={styles.muted}>({g.from})</span><Explain {...g.explanation} /></li>
          ))}
        </ul>
      </section>
      {result.futureGains.length > 0 && (
        <section>
          <h4 className={styles.h4}>Liberado depois</h4>
          <ul className={styles.plainList}>
            {result.futureGains.map((g, n) => <li key={`${g.ref.id}-${n}`}>Nível {g.level}: {g.name}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

interface TrialRoll { label: string; text: string }

// Treino do primeiro turno: rolagens só nesta tela (nada vai para a mesa, nada é gasto)
export function FirstTurnPage({ result }: { result: EvaluateResult }) {
  const [log, setLog] = useState<TrialRoll[]>([]);
  const roll = (rolls: { label: string; notation: string }[]) => {
    const out = rolls.map(r => {
      const res = parseDiceRoll(r.notation);
      return { label: r.label, text: res ? `${res.breakdown}` : r.notation };
    });
    setLog(prev => [...out, ...prev].slice(0, 12));
  };
  if (!result.preview) return <p className={styles.muted}>Escolha uma classe para ensaiar.</p>;
  return (
    <div className={styles.page}>
      <p className={styles.lead}>No seu turno: mova-se e faça <strong>uma ação</strong>. Às vezes há também uma ação bônus. Toque para ensaiar — é só treino: nada vai para a mesa e nada é gasto.</p>
      <div className={styles.turnList}>
        {result.firstTurn.map((t, n) => (
          <div key={`${t.action}-${n}`} className={styles.turnCard}>
            <div className={styles.optHead}>
              <span className={styles.optName}>{t.label}</span>
              <span className={styles.badgeRef}>{({ move: 'Movimento', attack: 'Ação', cast: 'Ação', help: 'Ação', bonus: 'Ação bônus' } as const)[t.action]}</span>
            </div>
            <Explain {...t.explanation} />
            {t.rolls.length > 0 && (
              <button type="button" className={styles.secondaryBtn} disabled={!t.available} onClick={() => roll(t.rolls)}>🎲 Ensaiar</button>
            )}
          </div>
        ))}
      </div>
      {log.length > 0 && (
        <div className={styles.trialLog} aria-live="polite">
          <strong>Treino</strong>
          <ul>{log.map((l, n) => <li key={n}>{l.label}: {l.text}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
