// Diferença mínima entre duas versões do estado, para mandar só o que mudou a cada jogador.
// Patch: [caminho, valor] grava; [caminho] apaga. Partes iguais por referência são puladas (estado imutável).
export type Path = (string | number)[]
export type Patch = [Path] | [Path, unknown]

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

export function diff(a: unknown, b: unknown, path: Path = [], out: Patch[] = []): Patch[] {
  if (a === b) return out
  if (b === undefined) {
    out.push([path])
    return out
  }
  const arr = Array.isArray(b)
  // lista de números (polígono do cone, ponto de parede): manda inteira, é bem menor que um patch por número
  if (arr && Array.isArray(a) && (b as unknown[]).length > 0 && typeof (b as unknown[])[0] !== 'object') {
    const x = a as unknown[], y = b as unknown[]
    if (x.length !== y.length || y.some((v, i) => v !== x[i])) out.push([path, b])
    return out
  }
  // tipos diferentes, ou lista que encolheu: troca inteiro (raro: limpar névoa, iniciativa)
  if (!isObj(a) || !isObj(b) || Array.isArray(a) !== arr || (arr && (b as unknown as unknown[]).length < (a as unknown as unknown[]).length)) {
    out.push([path, b])
    return out
  }
  for (const k of Object.keys(b)) {
    const bv = b[k]
    if (bv === undefined) {
      if (a[k] !== undefined) out.push([[...path, k]])
      continue
    }
    diff(a[k], bv, [...path, arr ? Number(k) : k], out)
  }
  if (!arr) for (const k of Object.keys(a)) if (!(k in b) && a[k] !== undefined) out.push([[...path, k]])
  return out
}

export function applyPatches<T>(root: T, patches: Patch[]): T {
  let r: unknown = root
  for (const p of patches) r = setIn(r, p[0], p.length === 2, p[1])
  return r as T
}

function setIn(obj: unknown, path: Path, set: boolean, v: unknown): unknown {
  if (!path.length) return set ? v : undefined
  const [k, ...rest] = path
  const base = (Array.isArray(obj) ? [...obj] : { ...(obj as object) }) as Record<string | number, unknown>
  if (!set && !rest.length) delete base[k]
  else base[k] = setIn(base[k], rest, set, v)
  return base
}
