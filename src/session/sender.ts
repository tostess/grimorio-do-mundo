import type { PeerInfo } from '../types/session';

// Host: o remetente de chat/dado/ação é quem está na conexão — nunca o peerId/nome escritos na mensagem
export function stampSender<T extends { peerId: string; playerName: string }>(msg: T, peer: PeerInfo | undefined): T | null {
  if (!peer) return null;
  return { ...msg, peerId: peer.peerId, playerName: peer.playerName };
}
