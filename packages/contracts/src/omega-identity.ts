/** Canonical JSON for new Omega identities only. Never reinterpret a legacy digest. */
export function canonicalOmegaValue(value: unknown): string {
  const parents = new Set<object>();
  function encode(node: unknown): string {
    if (node === null || typeof node === 'boolean') return JSON.stringify(node);
    if (typeof node === 'number' && Number.isFinite(node)) return JSON.stringify(node);
    if (typeof node === 'string') return JSON.stringify(node.normalize('NFC'));
    if (!node || typeof node !== 'object' || parents.has(node)) throw Error('INVALID_OMEGA_IDENTITY');
    parents.add(node);
    try {
      if (Array.isArray(node)) {
        if (Object.keys(node).length !== node.length) throw Error('INVALID_OMEGA_ARRAY');
        return '[' + Array.from(node, encode).join(',') + ']';
      }
      const proto = Object.getPrototypeOf(node);
      if (proto !== null && proto !== Object.prototype) throw Error('INVALID_OMEGA_OBJECT');
      const fields = new Map<string,string>();
      for (const key of Reflect.ownKeys(node)) {
        if (typeof key !== 'string') throw Error('INVALID_OMEGA_KEY');
        const name = key.normalize('NFC');
        if (fields.has(name)) throw Error('DUPLICATE_OMEGA_KEY');
        const field = Object.getOwnPropertyDescriptor(node,key)!;
        if (!field.enumerable || !('value' in field)) throw Error('INVALID_OMEGA_FIELD');
        fields.set(name,encode(field.value));
      }
      return '{' + [...fields.keys()].sort().map(key => JSON.stringify(key)+':'+fields.get(key)).join(',') + '}';
    } finally { parents.delete(node); }
  }
  return encode(value);
}
