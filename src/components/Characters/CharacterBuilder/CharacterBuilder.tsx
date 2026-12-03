import { startingItems } from '../../../domain/character-builder/engine';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Content } from '../../../rules/content';
import type {
  BuilderDraft, EvaluateResult, Step, TablePolicy,
} from '../../../domain/character-builder/contract';
import { GOALS, STORY_PROMPTS } from '../../../data/character-builder/guide';
import type { Ranking, StoryField } from '../../../domain/character-builder/contract';
import { abilityPriorities } from '../../../domain/character-builder/ranking';
import { Dialog } from '../CharacterSheet/Dialog';
import { AbilitiesPage } from './AbilitiesPage';
import { Explain, OptionList, type Medal } from './OptionList';
import { buildPages, resolvePageIndex, stepProgress, type Page } from './pages';
import { FirstTurnPage, PreviewSummary, ReviewPage } from './ReviewPages';
import { useBuilder, type LastChange } from './useBuilder';
import styles from './CharacterBuilder.module.css';

export type SubmitState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'offline' }
  | { status: 'saved'; message: string }
  | { status: 'rejected'; messages: string[] };

interface Props {
  mode: 'master' | 'player';
  content: Content | null;
  policy: TablePolicy | null;
  initialDraft: BuilderDraft | null;
  draftId: string;
  onDraft: (draft: BuilderDraft) => void;
  onSubmit: (draft: BuilderDraft) => void;
  submit: SubmitState;
  // Sair para o editor livre (mestre) — o rascunho fica salvo
  onManual?: () => void;
  onExit?: () => void;
  unavailableText?: string;
}

const toMedals = (rs: Ranking[]): Record<string, Medal> =>
  Object.fromEntries(rs.map(r => [r.ref.id, { rank: r.rank, reason: r.reasons.join(' ') }]));

const STORY_LABELS: Record<StoryField, string> = {
  personality: 'Traços de personalidade', ideals: 'Ideais', bonds: 'Vínculos', flaws: 'Defeitos', appearance: 'Aparência',
};
const STORY_HELP: Record<StoryField, string> = {
  personality: 'Como o herói age e fala no dia a dia.',
  ideals: 'No que ele acredita; o que o move.',
  bonds: 'Pessoas, lugares ou promessas que importam para ele.',
  flaws: 'Um ponto fraco que rende boas cenas.',
  appearance: 'Como os outros o veem.',
};

function ChangeNotice({ last, onDismiss }: { last: LastChange; onDismiss: () => void }) {
  const removed = last.changes.filter(c => c.removedIds.length > 0);
  const restored = last.changes.filter(c => c.restoredIds.length > 0);
  if (removed.length + restored.length + last.impacts.length === 0) return null;
  const name = (id: string) => last.names[id] ?? id;
  return (
    <div className={styles.changeBox} role="status">
      {last.impacts.length > 0 && (
        <p><strong>Efeito na ficha:</strong> {last.impacts.slice(0, 6).map(i => `${i.label} ${i.before ?? '—'} → ${i.after ?? '—'}`).join(' · ')}</p>
      )}
      {removed.length > 0 && (
        <p><strong>Escolhas que deixaram de valer</strong> (guardadas; voltam se você desfizer a troca):{' '}
          {removed.map(c => c.removedIds.map(name).join(', ')).join('; ')}. Elas aparecem como pendências.</p>
      )}
      {restored.length > 0 && <p><strong>Voltaram:</strong> {restored.map(c => c.restoredIds.map(name).join(', ')).join('; ')}.</p>}
      <button type="button" className={styles.linkBtn} onClick={onDismiss}>Entendi</button>
    </div>
  );
}

function CompareDialog({ result, onClose, onPick }: { result: EvaluateResult; onClose: () => void; onPick: (id: string) => void }) {
  const recIds = result.recommendations.map(r => r.ref.id);
  const all = result.comparisons;
  const [a, setA] = useState(recIds[0] ?? all[0]?.ref.id ?? '');
  const [b, setB] = useState(recIds[1] ?? all[1]?.ref.id ?? '');
  const cols = [a, b].map(id => all.find(c => c.ref.id === id)).filter(c => c !== undefined);
  return (
    <Dialog title="Comparar duas classes" onClose={onClose}>
      <div className={styles.compareSelects}>
        {[{ v: a, set: setA }, { v: b, set: setB }].map((s, n) => (
          <select key={n} className={styles.select} value={s.v} onChange={e => s.set(e.target.value)} aria-label={`Classe ${n + 1}`}>
            {all.map(c => <option key={c.ref.id} value={c.ref.id}>{c.name}</option>)}
          </select>
        ))}
      </div>
      <div className={styles.compareGrid}>
        {cols.map(c => (
          <div key={c!.ref.id} className={styles.compareCol}>
            <h4 className={styles.h4}>{c!.name}</h4>
            <p className={styles.compareLabel}>Pontos fortes</p>
            <ul className={styles.plainList}>{c!.strengths.map(s => <li key={s}>{s}</li>)}</ul>
            <p className={styles.compareLabel}>O que você gerencia</p>
            <ul className={styles.plainList}>{c!.management.map(s => <li key={s}>{s}</li>)}</ul>
            <p className={styles.compareLabel}>Turno típico</p>
            <ul className={styles.plainList}>{c!.typicalTurn.map(s => <li key={s}>{s}</li>)}</ul>
            <p className={styles.muted}>{c!.whenOther}</p>
            <button type="button" className={styles.primaryBtn} onClick={() => { onPick(c!.ref.id); onClose(); }}>Escolher {c!.name}</button>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

export function CharacterBuilder(props: Props) {
  const { mode, content, policy, submit, onSubmit, onManual, onExit } = props;
  const { result, change, lastChange, dismissChange, status } = useBuilder({
    content, policy, initialDraft: props.initialDraft, draftId: props.draftId, onDraft: props.onDraft,
  });
  const pages = useMemo<Page[]>(() => (result ? buildPages(result) : []), [result]);
  const [pageKey, setPageKey] = useState<string>(() => props.initialDraft ? `step:${props.initialDraft.currentStep}` : 'goal');
  const [showSummary, setShowSummary] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [confirmManual, setConfirmManual] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  const index = result ? resolvePageIndex(pages, pageKey, result.draft.currentStep) : 0;
  const page = pages[index];

  useEffect(() => {
    if (!page || !result) return;
    if (page.key !== pageKey) setPageKey(page.key);
    if (result.draft.currentStep !== page.step) change({ kind: 'step', value: page.step });
  }, [page, pageKey, result, change]);

  const go = (i: number) => {
    const next = pages[Math.max(0, Math.min(pages.length - 1, i))];
    if (!next) return;
    setPageKey(next.key);
    dismissChange();
    topRef.current?.scrollIntoView({ block: 'start' });
  };
  const goTo = (step: Step, requirementId: string | null) => {
    const i = pages.findIndex(p => (requirementId ? p.requirementId === requirementId : p.step === step));
    if (i >= 0) go(i);
  };

  if (status === 'no-policy') return <div className={styles.shell}><p className={styles.muted}>{props.unavailableText ?? 'O mestre ainda não definiu as regras desta criação.'}</p></div>;
  if (status === 'loading' || !result || !page || !content || !policy) {
    return <div className={styles.shell}><p className={styles.muted}>{props.unavailableText ?? 'Carregando o livro de regras… Seu rascunho está guardado neste aparelho.'}</p></div>;
  }

  const d = result.draft;
  const recommended = Object.fromEntries(result.recommendations.map(r => [r.ref.id, r.reasons.join(' ')]));
  const req = page.requirementId ? result.requirements.find(r => r.id === page.requirementId) : undefined;
  const haveSkills = result.automaticGains.filter(g => g.ref.kind === 'skill');
  const spellLookup = (id: string) => content.spells.find(s => s.id === id);
  const abilityMedals: Record<string, Medal> = Object.fromEntries(
    abilityPriorities(d.classId)
      .filter(ab => req?.options.some(o => o.ref.id === ab && o.available))
      .slice(0, 3)
      .map((ab, i) => [ab, { rank: (i + 1) as 1 | 2 | 3, reason: 'Atributo importante para a sua classe.' }]),
  );
  const isLast = index === pages.length - 1;
  const sending = submit.status === 'sending';
  const submitLabel = mode === 'master' ? 'Criar ficha' : 'Enviar ao mestre';

  let body: JSX.Element;
  switch (page.kind) {
    case 'goal':
      body = (
        <div className={styles.page}>
          <p className={styles.lead}>Não precisa saber as regras. Escolha o que parece mais divertido — dá para mudar depois.</p>
          <div className={styles.optionList} role="radiogroup" aria-label="Objetivo">
            {GOALS.map(g => (
              <button key={g.id} type="button" role="radio" aria-checked={d.goal === g.id}
                className={`${styles.option} ${d.goal === g.id ? styles.optionOn : ''}`}
                onClick={() => change({ kind: 'goal', value: g.id })}>
                <span className={styles.optName}>{g.label}</span>
                <span className={styles.optShort}>{g.hint}</span>
              </button>
            ))}
          </div>
        </div>
      );
      break;
    case 'name':
      body = (
        <div className={styles.page}>
          <label className={styles.field}>
            <span>Nome do personagem</span>
            <input className={styles.input} value={d.name} maxLength={80} placeholder="Ex.: Brann, a Muralha"
              onChange={e => change({ kind: 'name', value: e.target.value })} />
          </label>
          <label className={styles.field}>
            <span>Como você imagina o herói? (opcional)</span>
            <textarea className={styles.textarea} value={d.concept} maxLength={600} rows={4}
              placeholder="Ex.: uma curandeira que fugiu do templo e protege os amigos"
              onChange={e => change({ kind: 'concept', value: e.target.value })} />
          </label>
          <p className={styles.muted}>O texto só ajuda nas sugestões de classe (por palavras como "espada", "magia", "cura"). Também vira a história na ficha.</p>
        </div>
      );
      break;
    case 'class':
      body = (
        <div className={styles.page}>
          {result.recommendations.length > 0
            ? <p className={styles.lead}>Pelo que você contou, estas combinam com você. Toque em "Detalhes" ou compare antes de decidir.</p>
            : <p className={styles.lead}>Escolha uma classe. Volte ao começo e conte o que quer fazer para ver recomendações.</p>}
          {result.recommendations.length === 1 && <p className={styles.muted}>Só uma classe combinou bem; veja todas para mais opções.</p>}
          <button type="button" className={styles.secondaryBtn} onClick={() => setComparing(true)}>⚖️ Comparar duas classes</button>
          <OptionList label="Classes" options={result.classOptions} selected={d.classId ? [d.classId] : []} max={1}
            recommended={recommended} collapseToRecommended={result.recommendations.length > 0}
            onChange={ids => change({ kind: 'class', id: ids[0] ?? null })} />
        </div>
      );
      break;
    case 'race':
      body = (
        <div className={styles.page}>
          <p className={styles.lead}>A raça dá bônus de atributo e traços. Nenhuma é errada: escolha pela história que quer contar.</p>
          {result.raceRanking.length > 0 && (
            <p className={styles.muted}>As medalhas de ouro, prata e bronze marcam as raças cujos bônus mais ajudam nos atributos importantes de {result.preview?.class ?? 'sua classe'}.</p>
          )}
          <OptionList label="Raças" options={result.raceOptions} selected={d.raceId ? [d.raceId] : []} max={1}
            medals={toMedals(result.raceRanking)}
            onChange={ids => change({ kind: 'race', id: ids[0] ?? null })} />
        </div>
      );
      break;
    case 'background':
      body = (
        <div className={styles.page}>
          <p className={styles.lead}>O antecedente é o que você fazia antes da aventura: dá perícias, idiomas e um pouco de equipamento.</p>
          {result.backgroundOptions.length <= 1 && (
            <p className={styles.muted}>O SRD 5.1 traz só o Acólito. O mestre pode cadastrar ou importar antecedentes na Biblioteca; os compatíveis com as regras de 2014 e com dados completos podem ser usados aqui.</p>
          )}
          <OptionList label="Antecedentes" options={result.backgroundOptions} selected={d.backgroundId ? [d.backgroundId] : []} max={1}
            onChange={ids => change({ kind: 'background', id: ids[0] ?? null })} />
        </div>
      );
      break;
    case 'abilities':
      body = <AbilitiesPage result={result} policy={policy} onChange={value => change({ kind: 'abilities', value })} />;
      break;
    case 'story':
      body = (
        <div className={styles.page}>
          <p className={styles.lead}>Opcional: algumas frases ajudam a interpretar o herói na mesa. Tudo vai para a ficha e pode ser mudado depois.</p>
          {(Object.keys(STORY_LABELS) as StoryField[]).map(f => (
            <label key={f} className={styles.field}>
              <span>{STORY_LABELS[f]} <small>— {STORY_HELP[f]}</small></span>
              <textarea className={styles.textarea} rows={2} maxLength={1000} value={d.story[f]} placeholder={STORY_PROMPTS[f]}
                onChange={e => change({ kind: 'story', field: f, value: e.target.value })} />
            </label>
          ))}
        </div>
      );
      break;
    case 'review':
      body = <ReviewPage result={result} content={content} onGoTo={goTo} />;
      break;
    case 'first_turn':
      body = <FirstTurnPage result={result} />;
      break;
    default:
      body = req ? (
        <div className={styles.page}>
          <Explain {...req.explanation} />
          {req.step === 'equipment' && (
            <p className={styles.hintBox}><strong>Inclusos nos pacotes atuais:</strong>{' '}
              {startingItems(d, content, true).map((i, n) => <span key={n}>{n > 0 ? ', ' : ''}{i.qty}× {i.name}</span>)}
            </p>
          )}
          {req.step === 'skills' && haveSkills.length > 0 && (
            <p className={`${styles.hintBox} ${styles.skillsHave}`}>
              <strong>Perícias que você já tem:</strong> {haveSkills.map(g => `${g.name} (${g.from})`).join(', ')}.
            </p>
          )}
          {req.status === 'invalid' && <p className={styles.issueError}>Máximo {req.max}: desmarque {req.selectedIds.length - req.max}.</p>}
          <OptionList key={req.id} label={req.title} options={req.options} selected={req.selectedIds} max={Math.max(req.max, req.selectedIds.length)}
            searchable={req.options.length > 12}
            medals={req.id === 'race:subrace' ? toMedals(result.subraceRanking) : req.id === 'race:abilities' ? abilityMedals : undefined}
            spellLookup={req.step === 'spells' ? spellLookup : undefined}
            onChange={ids => change(req.id === 'class:subclass' ? { kind: 'subclass', id: ids[0] ?? null }
              : req.id === 'race:subrace' ? { kind: 'subrace', id: ids[0] ?? null }
              : { kind: 'select', requirementId: req.id, ids })} />
        </div>
      ) : <p className={styles.muted}>Esta escolha não existe mais.</p>;
  }

  const progress = stepProgress(pages);
  const pendingHere = page.state === 'pending';

  return (
    <div className={styles.shell} ref={topRef}>
      <header className={styles.header}>
        <div className={styles.headerRow}>
          <span className={styles.brand}>🧭 Criar personagem</span>
          {onExit && <button type="button" className={styles.linkBtn} onClick={onExit}>Sair</button>}
        </div>
        <ol className={styles.progress} aria-label="Etapas">
          {progress.map(s => (
            <li key={s.step} className={`${styles.progressItem} ${s.step === page.step ? styles.progressNow : ''} ${s.done ? styles.progressDone : ''}`}>
              <button type="button" className={styles.progressBtn} onClick={() => goTo(s.step, null)}
                aria-current={s.step === page.step ? 'step' : undefined} title={s.label}>
                {s.done ? '✓' : '•'} <span className={styles.progressLabel}>{s.label}</span>
              </button>
            </li>
          ))}
        </ol>
        <h2 className={styles.pageTitle}>{page.title}</h2>
        <p className={styles.pageMeta}>
          {pendingHere ? 'Obrigatório' : page.state === 'optional' ? 'Opcional' : 'Feito'} · tela {index + 1} de {pages.length}
        </p>
      </header>

      <main className={styles.main}>{body}</main>

      <div className={styles.summaryBar}>
        <button type="button" className={styles.linkBtn} aria-expanded={showSummary} onClick={() => setShowSummary(s => !s)}>
          {showSummary ? '▾ Esconder resumo' : '▸ Resumo da ficha'}
        </button>
        {showSummary && <PreviewSummary result={result} />}
      </div>

      {submit.status === 'rejected' && (
        <div className={styles.pendingBox} role="alert">
          <strong>O mestre não aceitou o envio.</strong> Seu rascunho continua salvo.
          <ul>{submit.messages.map((m, n) => <li key={n}>{m}</li>)}</ul>
        </div>
      )}
      {submit.status === 'offline' && <p className={styles.hintBox} role="status">Sem conexão com o mestre. Seu rascunho está salvo neste aparelho; envie quando reconectar.</p>}
      {submit.status === 'sending' && <p className={styles.hintBox} role="status">Enviando… aguardando o mestre confirmar a gravação.</p>}

      <footer className={styles.footer}>
        {lastChange && <div className={styles.footerNotice}><ChangeNotice last={lastChange} onDismiss={dismissChange} /></div>}
        <button type="button" className={styles.secondaryBtn} disabled={index === 0} onClick={() => go(index - 1)}>← Voltar</button>
        {page.kind === 'review' || isLast ? (
          <button type="button" className={styles.primaryBtn} disabled={!result.canSubmit || sending || submit.status === 'offline'}
            onClick={() => onSubmit(result.draft)}>
            {sending ? 'Enviando…' : submitLabel}
          </button>
        ) : null}
        {!isLast && (
          <button type="button" className={page.kind === 'review' ? styles.secondaryBtn : styles.primaryBtn} onClick={() => go(index + 1)}>
            {page.kind === 'review' ? 'Ensaiar turno →' : 'Próximo →'}
          </button>
        )}
      </footer>
      {onManual && (
        <p className={styles.manualRow}>
          <button type="button" className={styles.linkBtn} onClick={() => setConfirmManual(true)}>Prefiro criar manualmente</button>
        </p>
      )}

      {comparing && <CompareDialog result={result} onClose={() => setComparing(false)} onPick={id => change({ kind: 'class', id })} />}
      {confirmManual && onManual && (
        <Dialog title="Criar manualmente?" size="small" onClose={() => setConfirmManual(false)}
          footer={<>
            <button type="button" className={styles.secondaryBtn} onClick={() => setConfirmManual(false)}>Continuar no guia</button>
            <button type="button" className={styles.primaryBtn} onClick={() => { setConfirmManual(false); onManual(); }}>Abrir a ficha manual</button>
          </>}>
          <p>Abre uma ficha em branco no editor livre. Este rascunho do guia continua salvo para você voltar depois.</p>
        </Dialog>
      )}
    </div>
  );
}
