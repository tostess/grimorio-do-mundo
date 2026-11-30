export const MAX_RECONNECT_ATTEMPTS = 5;
export const RECONNECT_DELAY_MS = 2000;

export type ReconnectAction = 'stop' | 'wait-visible' | 'retry' | 'give-up';

// Com a página oculta (tela bloqueada, outro app) os timers congelam: tentar ali só gastaria as
// tentativas antes de o jogador voltar. Espera ficar visível e recomeça a contagem.
export function nextReconnectAction(s: { intentional: boolean; hidden: boolean; attempts: number }): ReconnectAction {
  if (s.intentional) return 'stop';
  if (s.hidden) return 'wait-visible';
  return s.attempts >= MAX_RECONNECT_ATTEMPTS ? 'give-up' : 'retry';
}

// O PeerJS nem sempre avisa quando o outro lado some (página fechada, rede caída): o guest manda
// PING periódico, o host responde PONG, e quem ficar sem notícias além do limite trata como queda
export const HEARTBEAT_INTERVAL_MS = 4_000;
export const HEARTBEAT_TIMEOUT_MS = 12_000;

export function isConnectionStale(lastHeardAt: number, now: number): boolean {
  return now - lastHeardAt > HEARTBEAT_TIMEOUT_MS;
}
