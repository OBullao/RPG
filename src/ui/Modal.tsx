import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Janela no centro da tela, em laje de pedra com luz de lanterna. Esc ou o véu fecham;
 * o foco entra na janela e volta para onde estava ao fechar.
 */
export function Modal({ title, sub, onClose, children, footer, size = 'md' }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' }) {
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus], button:not(:disabled), input, select')
    ;(first ?? box.current)?.focus()
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') (e.stopPropagation(), onClose())
      if (e.key !== 'Tab' || !box.current) return
      // o Tab gira dentro da janela
      const all = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea, [tabindex="0"]')]
      if (!all.length) return
      const [a, z] = [all[0], all[all.length - 1]]
      if (e.shiftKey && document.activeElement === a) (e.preventDefault(), z.focus())
      else if (!e.shiftKey && document.activeElement === z) (e.preventDefault(), a.focus())
    }
    window.addEventListener('keydown', k, true)
    return () => (window.removeEventListener('keydown', k, true), back?.focus?.())
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="modal-veil" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className={`modal-slab levelup-in ${size === 'sm' ? 'max-w-[380px]' : 'max-w-[520px]'}`} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <header className="modal-head">
          <h2 id={id} className="text-xl leading-tight">{title}</h2>
          {sub && <div className="text-sm text-cinza mt-1">{sub}</div>}
          <button className="modal-x" onClick={onClose} aria-label="Fechar">
            <svg viewBox="0 0 12 12" className="w-3.5 h-3.5" aria-hidden="true">
              <path d="M2 2 L10 10 M10 2 L2 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" fill="none" />
            </svg>
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  )
}
