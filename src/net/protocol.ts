import type { SessionSnapshot, PeerInfo, CombatState, MapBreadcrumbItem, RosterEntry, JoinRejectReason } from '../types/session';
import type { BattleMapRecord } from '../types/map';
import type { PlayerSheet } from '../session/playerSheet';
import type { ContentData } from '../rules/content';

export type SessionMessage =
  // Entrada por personagem + PIN (Fase 15): guest pede a lista, escolhe e manda o PIN; o host valida
  | { type: 'ROSTER_REQUEST' }
  // Pulso de vida (Fase 15): o PeerJS nem sempre emite 'close' quando o outro lado some
  | { type: 'PING' }
  | { type: 'PONG' }
  // Caderno do jogador (Fase 15): só entre o dono e o host — nunca em broadcast nem no snapshot
  | { type: 'NOTEBOOK'; characterId: string; text: string; updatedAt: string | null }
  | { type: 'NOTEBOOK_SAVE'; text: string; rev: number }
  | { type: 'NOTEBOOK_SAVED'; rev: number; updatedAt: string }
  // Ficha completa (sem notas do mestre) — só para o dono: ao entrar e sempre que mudar no PC.
  // version: contador do host por ficha; o SHEET_UPDATE diz em qual versão a edição se baseou
  // avatarOmitted: a imagem do avatar não veio (só vai na entrada ou quando muda) — o dono mantém a que tem.
  // reason 'refused': resposta a um SHEET_UPDATE recusado por dados inválidos
  | { type: 'MY_SHEET'; sheet: PlayerSheet; version: number; avatarOmitted?: boolean; reason?: 'refused' }
  // Biblioteca de conteúdo próprio do mestre (host → todos os guests): ao entrar e a cada mudança.
  // O guest valida (parseContentLibrary) e mantém a anterior se vier malformada
  | { type: 'CONTENT_LIBRARY'; data: ContentData | null }
  // Edição da ficha pelo dono (jogador → host); o host aplica a política do cadeado
  | { type: 'SHEET_UPDATE'; sheet: PlayerSheet; baseVersion: number; rev: number }
  | { type: 'SHEET_SAVED'; rev: number; version: number }
  // Criação guiada (jogador → host): só escolhas; o host recalcula a ficha e grava numa vez.
  // submissionId torna o reenvio idempotente (a confirmação pode se perder numa queda)
  | { type: 'BUILDER_SUBMIT'; schemaVersion: number; submissionId: string; draft: unknown; policyVersion: string; catalogVersion: string }
  | { type: 'BUILDER_SAVED'; submissionId: string }
  | { type: 'BUILDER_REJECTED'; submissionId: string; reason: string; messages: string[] }
  // Criação iniciada pelo jogador antes do JOIN: resposta privada, seguida do JOIN com PIN.
  | { type: 'BUILDER_START'; requestId: string; pin: string }
  | { type: 'BUILDER_STARTED'; requestId: string; characterId: string }
  | { type: 'BUILDER_START_REJECTED'; requestId: string; message: string }
  // Cadeado da ficha (host → dono): liberada = o jogador edita tudo menos os campos do mestre
  | { type: 'SHEET_LOCK'; unlocked: boolean }
  | { type: 'ROSTER'; characters: RosterEntry[] }
  | { type: 'JOIN_REQUEST'; peerId: string; characterId: string; pin: string; deviceId: string }
  | { type: 'JOIN_ACCEPTED'; peerId: string; snapshot: SessionSnapshot }
  | { type: 'JOIN_REJECTED'; reason: JoinRejectReason; attemptsLeft?: number; retryInSec?: number }
  | { type: 'STATE_SYNC'; snapshot: SessionSnapshot }
  | { type: 'PEER_JOINED'; peer: PeerInfo }
  | { type: 'PEER_LEFT'; peerId: string }
  | { type: 'PLAYER_READY'; peerId: string; ready: boolean }
  | { type: 'ASSIGN_CHARACTER'; peerId: string; characterId: string | null; character: SessionSnapshot['assignedCharacters'][string] | null }
  | { type: 'DICE_ROLL'; peerId: string; playerName: string; notation: string; total: number; rolls: number[]; breakdown: string; label?: string }
  | { type: 'PLAYER_INTENT'; peerId: string; intent: { kind: string; payload: unknown } }
  | { type: 'HP_UPDATE'; targetId: string; hp: number }
  | { type: 'CONDITION_CHANGE'; targetId: string; conditions: string[] }
  // AUDIO_CUE: cue leve (Jeito 1). sources: URLs para faixas bundled (guest pode tocar via URL); omitir para faixas IDB (guest carrega do seu IDB local)
  | { type: 'AUDIO_CUE'; trackId: string; action: 'play' | 'stop' | 'volume'; volume?: number; loop?: boolean; sources?: string[] }
  // Distribuição de asset importado (Opção A — chunking ~64 KB base64)
  | { type: 'AUDIO_ASSET_BEGIN'; assetId: string; label: string; kind: 'ambient' | 'sfx'; mime: string; totalBytes: number; totalChunks: number }
  | { type: 'AUDIO_ASSET_CHUNK'; assetId: string; index: number; data: string /* base64 */ }
  | { type: 'AUDIO_ASSET_END'; assetId: string }
  | { type: 'AUDIO_ASSET_ACK'; assetId: string; received: number /* chunks confirmados */ }
  | { type: 'TOKEN_MOVE'; tokenId: string; x: number; y: number }
  | { type: 'FOG_UPDATE'; revealed: Array<{ x: number; y: number }> }
  // Combate por turnos: o host manda o estado inteiro a cada mudança; o jogador só envia a própria rolagem
  | { type: 'COMBAT_STATE'; combat: CombatState }
  | { type: 'INITIATIVE_ROLL'; total: number }
  | { type: 'CHAT_MESSAGE'; peerId: string; playerName: string; text: string }
  // Anúncio de ação de jogo (ataque/magia/recurso) — vai para o log de interações, não para o chat
  | { type: 'PLAYER_ACTION'; peerId: string; playerName: string; text: string }
  // Transporte de imagem de mapa via chunking ~64 KB (usado pelo grid de batalha).
  // Fase 9.5: MAP_SHARE e PLAYER_PIN_* foram aposentados — o grid substituiu o
  // compartilhamento de mapa da sessão; apenas o transporte MAP_IMAGE_* permanece.
  | { type: 'MAP_IMAGE_BEGIN'; imageRefId: string; mime: string; totalBytes: number; totalChunks: number }
  | { type: 'MAP_IMAGE_CHUNK'; imageRefId: string; index: number; data: string /* base64 */ }
  | { type: 'MAP_IMAGE_END'; imageRefId: string }
  | { type: 'MAP_IMAGE_ACK'; imageRefId: string }
  // Grid de batalha (Fase 9) — estado completo do mapa ativo (null = grid desativado).
  // TOKEN_MOVE e FOG_UPDATE (acima) fazem as atualizações leves; imagem viaja via MAP_IMAGE_*
  // breadcrumb (Fase 13): cadeia de ancestrais (id+nome) computada pelo host — payload leve
  | { type: 'BATTLE_MAP_SHARE'; battle: BattleMapRecord | null; breadcrumb: MapBreadcrumbItem[] };
