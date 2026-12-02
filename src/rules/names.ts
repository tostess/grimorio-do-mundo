// Casamento de nomes digitados com nomes do conteúdo: sem acento, sem caixa, hífen = espaço,
// e aceitando a forma feminina ("Paladina" ↔ "Paladino", "Anã da Colina" ↔ "Anão da Colina").

export function normalizeName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function feminine(word: string): string {
  if (word === 'monge') return 'monja';
  if (word.endsWith('ao')) return word.slice(0, -2) + 'a';
  if (word.endsWith('o')) return word.slice(0, -1) + 'a';
  return word;
}

// Forma normal + femininas trocando a primeira palavra, a última ou as duas
function nameVariants(name: string): Set<string> {
  const words = normalizeName(name).split(' ');
  const out = new Set<string>([words.join(' ')]);
  const last = words.length - 1;
  const swap = (first: boolean, end: boolean) =>
    words.map((w, i) => ((first && i === 0) || (end && i === last) ? feminine(w) : w)).join(' ');
  out.add(swap(true, false));
  out.add(swap(false, true));
  out.add(swap(true, true));
  return out;
}

export function nameMatches(text: string, name: string): boolean {
  const typed = normalizeName(text);
  return typed !== '' && nameVariants(name).has(typed);
}
