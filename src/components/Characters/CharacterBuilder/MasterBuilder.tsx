import { useMemo, useState } from 'react';
import { createNewCharacter, type Character } from '../../../types/character';
import type { AbilityMethod, BuilderDraft } from '../../../domain/character-builder/contract';
import { createPolicy, finalizeBuilder } from '../../../domain/character-builder/engine';
import { clearBuilder, loadBuilder, masterScope, saveBuilder } from '../../../domain/character-builder/draftStore';
import { methodOfDraft } from '../../../domain/character-builder/reserve';
import { useContent } from '../../../rules/useContent';
import { Dialog } from '../CharacterSheet/Dialog';
import { CharacterBuilder, type SubmitState } from './CharacterBuilder';
import styles from './CharacterBuilder.module.css';

const METHOD_LABEL: Record<AbilityMethod, string> = {
  standard_array: 'Conjunto padrão (15, 14, 13, 12, 10, 8) — mais simples',
  point_buy: 'Compra de pontos (27 pontos) — mais liberdade',
};

export function MethodPicker({ value, onChange }: { value: AbilityMethod; onChange: (m: AbilityMethod) => void }) {
  return (
    <fieldset className={styles.page} style={{ border: 'none', padding: 0, margin: 0 }}>
      <legend className={styles.compareLabel}>Atributos (regra da mesa)</legend>
      {(Object.keys(METHOD_LABEL) as AbilityMethod[]).map(m => (
        <label key={m} className={`${styles.option} ${value === m ? styles.optionOn : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="radio" name="ability-method" checked={value === m} onChange={() => onChange(m)} />
          <span>{METHOD_LABEL[m]}</span>
        </label>
      ))}
      <p className={styles.muted}>Regras: D&D 5e (2014), SRD 5.1, nível 1, equipamento inicial em pacotes.</p>
    </fieldset>
  );
}

interface NewMenuProps {
  worldId: string;
  onGuide: (method: AbilityMethod, resume: boolean) => void;
  onManual: () => void;
  onReserve: (method: AbilityMethod) => void;
  onClose: () => void;
}

export function NewCharacterMenu({ worldId, onGuide, onManual, onReserve, onClose }: NewMenuProps) {
  const [method, setMethod] = useState<AbilityMethod>('standard_array');
  const saved = useMemo(() => loadBuilder(localStorage, masterScope(worldId)), [worldId]);
  return (
    <Dialog title="Nova ficha" onClose={onClose}>
      <div className={styles.page}>
        {saved && (
          <button type="button" className={styles.primaryBtn} onClick={() => onGuide(methodOfDraft(saved.draft), true)}>
            ↻ Continuar o rascunho do guia{saved.draft.name ? ` (${saved.draft.name})` : ''}
          </button>
        )}
        <button type="button" className={saved ? styles.secondaryBtn : styles.primaryBtn} onClick={() => onGuide(method, false)}>
          🧭 Criar com guia{saved ? ' (começar de novo)' : ''}
        </button>
        <p className={styles.muted}>Passo a passo para quem nunca jogou: recomenda classe, explica cada escolha e calcula a ficha de nível 1.</p>
        <button type="button" className={styles.secondaryBtn} onClick={onManual}>✍️ Criar manualmente</button>
        <p className={styles.muted}>Ficha em branco no editor livre, como antes.</p>
        <button type="button" className={styles.secondaryBtn} onClick={() => onReserve(method)}>📱 Reservar para o jogador criar no celular</button>
        <p className={styles.muted}>Cria uma ficha vazia com PIN. Na sessão, o jogador escolhe "Personagem a criar", digita o PIN e monta o personagem pelo guia; você recebe a ficha pronta.</p>
        <MethodPicker value={method} onChange={setMethod} />
      </div>
    </Dialog>
  );
}

interface MasterBuilderProps {
  worldId: string;
  method: AbilityMethod;
  resume: boolean;
  onCreated: (char: Character) => Promise<void>;
  onManual: () => void;
  onExit: () => void;
}

export function MasterBuilder({ worldId, method, resume, onCreated, onManual, onExit }: MasterBuilderProps) {
  const content = useContent();
  const scope = masterScope(worldId);
  const policy = useMemo(() => createPolicy(method), [method]);
  const [initial] = useState(() => {
    if (!resume) { clearBuilder(localStorage, scope); return null; }
    return loadBuilder(localStorage, scope)?.draft ?? null;
  });
  const [draftId] = useState(() => initial?.draftId ?? `master_${Date.now().toString(36)}`);
  const [submit, setSubmit] = useState<SubmitState>({ status: 'idle' });

  async function handleSubmit(draft: BuilderDraft) {
    if (!content) return;
    const base = createNewCharacter(worldId);
    const res = finalizeBuilder(draft, policy, content, base);
    if (!res.ok) { setSubmit({ status: 'rejected', messages: res.issues.map(i => i.message) }); return; }
    setSubmit({ status: 'sending' });
    const char: Character = {
      ...res.character,
      creation: { status: 'complete', guided: true, policy, submissionId: null, completedAt: new Date().toISOString() },
    };
    try {
      await onCreated(char);
      clearBuilder(localStorage, scope);
    } catch (err) {
      console.error(err);
      setSubmit({ status: 'rejected', messages: ['Não foi possível gravar a ficha. O rascunho continua salvo; tente de novo.'] });
    }
  }

  return (
    <CharacterBuilder
      mode="master"
      content={content}
      policy={policy}
      initialDraft={initial}
      draftId={draftId}
      onDraft={draft => saveBuilder(localStorage, scope, { draft, submission: null })}
      onSubmit={draft => { void handleSubmit(draft); }}
      submit={submit}
      onManual={onManual}
      onExit={onExit}
    />
  );
}
