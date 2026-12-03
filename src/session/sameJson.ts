type Rec = Record<string, unknown>;

function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (typeof v === 'object' && v !== null) {
    const src = v as Rec;
    const out: Rec = {};
    for (const k of Object.keys(src).sort()) if (src[k] !== undefined) out[k] = stable(src[k]);
    return out;
  }
  return v;
}

// Igualdade de dados JSON sem depender da ordem das chaves (undefined conta como ausente)
export function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(stable(a)) === JSON.stringify(stable(b));
}
