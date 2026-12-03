import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './Dialog.module.css';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  // 'sheet': lista com busca (tela cheia no celular); 'small': janela de decisão
  size?: 'sheet' | 'small';
}

// Janela da ficha (seletor, ajuste, subir de nível). Portal no body, acima do editor do jogador.
// Esc fecha e não chega ao editor (que também fecha com Esc); o foco volta a quem abriu.
export function Dialog({ title, onClose, children, footer, size = 'sheet' }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pressStartedOnOverlay = useRef(false);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };
    // Captura: roda antes do Esc do editor do jogador, que respeita o defaultPrevented
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      opener?.focus();
    };
  }, []);

  return createPortal(
    <div
      className={`${styles.overlay} ${size === 'small' ? styles.overlaySmall : ''}`}
      onPointerDown={e => { pressStartedOnOverlay.current = e.target === e.currentTarget; }}
      onClick={e => {
        const started = pressStartedOnOverlay.current;
        pressStartedOnOverlay.current = false;
        if (started && e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`${styles.panel} ${size === 'small' ? styles.panelSmall : ''}`}
        role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.header}>
          <span className={styles.title}>{title}</span>
          <button ref={closeRef} type="button" className={styles.closeBtn} onClick={onClose} aria-label="Fechar">✕</button>
        </div>
        <div className={styles.body}>{children}</div>
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
