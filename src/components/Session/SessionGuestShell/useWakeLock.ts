import { useCallback, useEffect, useRef, useState } from 'react';

const PREF_KEY = 'grimorio_wake_lock';

// Mantém a tela acesa durante a sessão (navegadores sem a API apenas ignoram).
// O sistema solta o bloqueio quando a página some; ele é pedido de novo ao voltar.
export function useWakeLock(active: boolean): { supported: boolean; enabled: boolean; toggle: () => void } {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [enabled, setEnabled] = useState(() => localStorage.getItem(PREF_KEY) !== 'off');
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    if (!supported || !enabled || !active) return;
    let cancelled = false;

    const request = async () => {
      if (document.visibilityState !== 'visible' || sentinelRef.current) return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) { void sentinel.release(); return; }
        sentinelRef.current = sentinel;
        sentinel.addEventListener('release', () => { sentinelRef.current = null; });
      } catch {
        // Economia de bateria ou permissão negada: segue sem manter a tela acesa
      }
    };

    void request();
    document.addEventListener('visibilitychange', request);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', request);
      void sentinelRef.current?.release();
      sentinelRef.current = null;
    };
  }, [supported, enabled, active]);

  const toggle = useCallback(() => {
    setEnabled(prev => {
      localStorage.setItem(PREF_KEY, prev ? 'off' : 'on');
      return !prev;
    });
  }, []);

  return { supported, enabled, toggle };
}
