import type { Attack, Character } from '../../../types/character';
import { attackUserNotes } from '../../../rules/engine';
import { OverrideField } from './OverrideField';
import styles from './CharacterSheet.module.css';
import own from './AttackList.module.css';

interface Props {
  char: Character;
  update: (p: Partial<Character>) => void;
  roll: (notation: string) => void;
}

function isAuto(a: Attack): boolean {
  return typeof a.source === 'string' && a.source.startsWith('item:');
}

// Ataques: os automáticos (arma equipada) têm bônus e dano calculados (✎/❗) e só as notas livres;
// os manuais seguem editáveis como antes.
export function AttackList({ char, update, roll }: Props) {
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
            {char.attacks.map(atk => {
              if (isAuto(atk)) {
                const invId = atk.source!.slice('item:'.length);
                const userNotes = attackUserNotes(atk.notes);
                const autoNote = atk.notes.slice(0, atk.notes.length - userNotes.length).trim();
                return (
                  <div key={atk.id} className={`${styles.attackRow} ${own.autoRow}`}>
                    <span className={own.autoName} title="Ataque da arma equipada">⚔ {atk.name}</span>
                    <div className={styles.rollableField}>
                      <OverrideField k={`attack:${invId}:bonus`} kind="text" label={`Bônus de ataque (${atk.name})`} className={own.grow} />
                      <button className={styles.rollBtn} aria-label={`Rolar ataque de ${atk.name}`}
                        onClick={() => roll(`1d20${atk.bonus}`)}>🎲</button>
                    </div>
                    <div className={styles.rollableField}>
                      <OverrideField k={`attack:${invId}:damage`} kind="text" label={`Dano (${atk.name})`} className={own.grow} />
                      <button className={styles.rollBtn} aria-label={`Rolar dano de ${atk.name}`}
                        onClick={() => roll(atk.damage)}>🎲</button>
                    </div>
                    <span className={own.autoText}>{atk.damageType}</span>
                    <span className={own.autoText}>{atk.range}</span>
                    <span />
                    <div className={own.notesRow}>
                      {autoNote && <span className={own.autoNote}>{autoNote}</span>}
                      <input className={styles.attackInput} placeholder="Notas" aria-label={`Notas (${atk.name})`}
                        value={userNotes} maxLength={2000}
                        onChange={e => updateAttack(atk.id, { notes: [autoNote, e.target.value].filter(Boolean).join('\n') })} />
                    </div>
                  </div>
                );
              }
              return (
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
                  <button className={styles.deleteBtn} aria-label={`Excluir ${atk.name}`} onClick={() => removeAttack(atk.id)}>✕</button>
                </div>
              );
            })}
          </div>
        )}
    </div>
  );
}
