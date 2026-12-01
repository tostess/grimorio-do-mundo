export interface DeviceInfo {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  coarsePointer: boolean;
  hoverNone: boolean;
}

// iPad no modo "site para computador" se apresenta como Mac, mas é o único Mac com toque.
export function isPlayerDevice(d: DeviceInfo): boolean {
  if (/Android|iPhone|iPad|iPod/i.test(d.userAgent)) return true;
  if (d.platform === 'MacIntel' && d.maxTouchPoints > 1) return true;
  return d.coarsePointer && d.hoverNone;
}

let cachedPlayerMode: boolean | null = null;

// Lê o navegador só na primeira chamada (nunca na carga do módulo) e fixa o resultado:
// o modo não pode mudar no meio da sessão, mesmo que o aparelho gire ou ganhe um mouse.
export function isPlayerMode(): boolean {
  if (cachedPlayerMode === null) {
    cachedPlayerMode = isPlayerDevice({
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      maxTouchPoints: navigator.maxTouchPoints,
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      hoverNone: window.matchMedia('(hover: none)').matches,
    });
  }
  return cachedPlayerMode;
}

// No celular o sessionStorage some quando o navegador descarta a aba; localStorage mantém a entrada.
export function guestStorage(): Storage {
  return isPlayerMode() ? localStorage : sessionStorage;
}
