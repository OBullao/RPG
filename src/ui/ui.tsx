import { useEffect, useRef, useState, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { useSession } from '../core/store'

/** Campo que só grava ao sair dele ou apertar Enter (evita mandar cada letra pela rede). */
export function Field({
  value, onCommit, numeric, className = 'field', ...rest
}: { value: string | number | undefined; onCommit: (v: any) => void; numeric?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value'>) {
  const [v, setV] = useState(String(value ?? ''))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setV(String(value ?? ''))
  }, [value])
  const commit = () => {
    if (numeric) {
      const n = Number(v.replace(',', '.'))
      if (Number.isFinite(n) && n !== value) onCommit(n)
      else setV(String(value ?? ''))
    } else if (v !== value) onCommit(v)
  }
  return (
    <input
      {...rest}
      className={className}
      inputMode={numeric ? 'decimal' : rest.inputMode}
      value={v}
      onFocus={() => (focused.current = true)}
      onBlur={() => {
        focused.current = false
        commit()
      }}
      onChange={(e) => setV(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

/** Texto longo que só grava ao sair do campo. */
export function TextArea({
  value, onCommit, className = 'field', ...rest
}: { value: string; onCommit: (v: string) => void } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value'>) {
  const [v, setV] = useState(value)
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setV(value)
  }, [value])
  return (
    <textarea
      {...rest}
      className={className}
      value={v}
      onFocus={() => (focused.current = true)}
      onBlur={() => {
        focused.current = false
        if (v !== value) onCommit(v)
      }}
      onChange={(e) => setV(e.target.value)}
    />
  )
}

/** Divisor com um símbolo arcano inventado, como se gravado na pedra. */
export function Sigil({ variant = 0, className = 'text-ferro-claro' }: { variant?: number; className?: string }) {
  const marks = [
    // triângulo que não fecha direito
    'M6 11 L12 2 L18 11 Z M9 11 L12 6.5 L15 11 M12 2 L12 6.5',
    // olho em eclipse: círculos fora de centro, cortados por uma reta
    'M12 2 a4.5 4.5 0 1 0 0.01 0 M13.6 4.4 a2 2 0 1 0 0.01 0 M5 9.5 L19 3.5',
    // quadrados girados com um canto faltando
    'M12 1.5 L17.5 7 L12 12.5 L6.5 7 M12 4.5 L14.5 7 L12 9.5 L9.5 7 Z M6.5 7 L9 4.5',
  ]
  return (
    <svg className={`block w-full h-3.5 ${className}`} viewBox="0 0 240 14" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 7 H100 M140 7 H240" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <g transform="translate(108 0)">
        <path d={marks[variant % marks.length]} stroke="currentColor" strokeWidth="1.1" fill="none" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  )
}

export function Toasts() {
  const toasts = useSession((s) => s.toasts)
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="frame px-4 py-2 text-sm max-w-md">
          {t.text}
        </div>
      ))}
    </div>
  )
}

/** Carrega uma imagem (data URL) para o Konva desenhar. */
const cache = new Map<string, HTMLImageElement>()
export function useImage(src?: string) {
  const [img, setImg] = useState<HTMLImageElement | undefined>(() => (src ? cache.get(src) : undefined))
  useEffect(() => {
    if (!src) return setImg(undefined)
    const hit = cache.get(src)
    if (hit?.complete) return setImg(hit)
    const el = hit ?? new Image()
    cache.set(src, el)
    const done = () => setImg(el)
    el.addEventListener('load', done, { once: true })
    if (!hit) el.src = src
    return () => el.removeEventListener('load', done)
  }, [src])
  return img
}
