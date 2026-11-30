import { NOTEBOOK_MAX_CHARS } from '../../../session/notebook';
import { useNotebookDraft } from './useNotebookDraft';
import styles from './NotebookPanel.module.css';

const STATUS_TEXT = {
  saved: '✓ Salvo',
  saving: 'Salvando…',
  offline: 'Sem conexão — salvo neste aparelho',
} as const;

export function NotebookPanel({ fill = false }: { fill?: boolean }) {
  const { text, setText, status, ready } = useNotebookDraft();

  if (!ready) {
    return <p className={styles.empty}>O caderno aparece quando você entra com um personagem.</p>;
  }

  return (
    <div className={`${styles.wrap} ${fill ? styles.fill : ''}`}>
      <textarea
        className={styles.area}
        value={text}
        onChange={e => setText(e.target.value)}
        maxLength={NOTEBOOK_MAX_CHARS}
        placeholder="Suas anotações: pistas, nomes, planos… O mestre também consegue ler."
        aria-label="Caderno de anotações"
      />
      <div className={styles.footer}>
        <span className={status === 'offline' ? styles.statusWarn : styles.status} role="status">{STATUS_TEXT[status]}</span>
        <span className={styles.count}>{text.length.toLocaleString('pt-BR')} / 50.000</span>
      </div>
    </div>
  );
}
