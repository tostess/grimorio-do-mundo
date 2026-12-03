import { useState } from 'react';
import { useSessionStore } from '../../../store/sessionContext';
import type { Character } from '../../../types/character';
import { isValidPin } from '../../../session/pin';
import styles from './NotebooksPanel.module.css';

function formatTime(iso: string): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

// Só leitura: o caderno é do jogador; o mestre acompanha ao vivo
export function NotebooksPanel({ characters }: { characters: Character[] }) {
  const { session } = useSessionStore();
  const { notebooks, peers } = session;
  const listed = characters
    .filter(c => isValidPin(c.pin) || (notebooks[c.id]?.text ?? '').trim() !== '')
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const current = listed.find(c => c.id === selectedId) ?? listed[0] ?? null;
  const entry = current ? notebooks[current.id] : undefined;
  const isOnline = (id: string) => peers.some(p => p.connected && p.characterId === id);

  if (listed.length === 0) {
    return (
      <p className={styles.empty}>
        Nenhum caderno ainda. Os personagens com PIN aparecem aqui assim que os jogadores escreverem.
      </p>
    );
  }

  return (
    <div className={styles.panel}>
      <ul className={styles.list} aria-label="Personagens">
        {listed.map(c => {
          const nb = notebooks[c.id];
          return (
            <li key={c.id}>
              <button
                className={`${styles.item} ${current?.id === c.id ? styles.itemActive : ''}`}
                onClick={() => setSelectedId(c.id)}
                aria-current={current?.id === c.id}
              >
                <span className={styles.itemName}>
                  {isOnline(c.id) && <span className={styles.onlineDot} title="Conectado agora" />}
                  {c.name}
                </span>
                <span className={styles.itemMeta}>
                  {nb?.text.trim() ? `${nb.text.length.toLocaleString('pt-BR')} caracteres` : 'vazio'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {current && (
        <section className={styles.reader} aria-label={`Caderno de ${current.name}`}>
          <header className={styles.readerHead}>
            <h3 className={styles.readerTitle}>📝 {current.name}</h3>
            <span className={styles.readerMeta}>
              {isOnline(current.id) ? '● conectado' : 'desconectado'}
              {entry ? ` · atualizado às ${formatTime(entry.updatedAt)}` : ''}
            </span>
          </header>
          {entry?.text.trim()
            ? <div className={styles.readerText}>{entry.text}</div>
            : <p className={styles.empty}>Nada escrito ainda.</p>}
        </section>
      )}
    </div>
  );
}
