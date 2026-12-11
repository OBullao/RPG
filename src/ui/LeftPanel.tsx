import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isFormula } from '../core/dice'
import { dispatch, intent } from '../core/net'
import { GM } from '../core/reducer'
import { sign, uid } from '../core/rules'
import { setSession, toast, useSession } from '../core/store'
import type { LogEntry, Roll } from '../core/types'
import { Field, Sigil } from './ui'

export default memo(function LeftPanel() {
  return (
    <>
      <Initiative />
      <div className="px-3">
        <Sigil variant={2} />
      </div>
      <Log />
      <Roller />
    </>
  )
})

function Initiative() {
  const init = useSession((s) => s.campaign!.initiative)
  const isGm = useSession((s) => s.me === GM)
  const [open, setOpen] = useState(true)
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const set = (patch: Partial<typeof init>) => dispatch({ type: 'init/set', initiative: { ...init, ...patch } })
  const next = (dir: 1 | -1) => {
    const n = init.entries.length
    if (!n) return
    let turn = init.turn + dir, round = init.round
    if (turn >= n) (turn = 0), round++
    if (turn < 0) (turn = n - 1), (round = Math.max(1, round - 1))
    set({ turn, round })
  }
  const add = () => {
    const v = Number(value)
    if (!name.trim() || !Number.isFinite(v)) return toast('Digite nome e valor da iniciativa.')
    const active = init.entries[init.turn]?.id
    const entries = [...init.entries, { id: uid('i_'), name: name.trim(), value: v }].sort((a, b) => b.value - a.value)
    set({ entries, turn: Math.max(0, entries.findIndex((e) => e.id === active)) })
    setName('')
    setValue('')
  }
  const edit = (id: string, v: number) => {
    const active = init.entries[init.turn]?.id
    const entries = init.entries.map((e) => (e.id === id ? { ...e, value: v } : e)).sort((a, b) => b.value - a.value)
    set({ entries, turn: Math.max(0, entries.findIndex((e) => e.id === active)) })
  }
  const remove = (id: string) => {
    const idx = init.entries.findIndex((e) => e.id === id)
    const entries = init.entries.filter((e) => e.id !== id)
    set({ entries, turn: Math.min(Math.max(0, idx < init.turn ? init.turn - 1 : init.turn), Math.max(0, entries.length - 1)) })
  }

  return (
    <section className="p-3 shrink-0">
      <div className="flex items-center gap-2">
        <button className="flex-1 text-left flex items-baseline gap-2" onClick={() => setOpen(!open)} aria-expanded={open}>
          <h2 className="text-lg">Iniciativa</h2>
          {init.entries.length > 0 && <span className="text-sm text-cinza num">rodada {init.round}</span>}
        </button>
        {isGm && init.entries.length > 0 && (
          <>
            <button className="btn min-h-7 px-2 text-sm" onClick={() => next(-1)} aria-label="Turno anterior">‹</button>
            <button className="btn btn-lamp min-h-7 text-sm" onClick={() => next(1)}>Próximo turno</button>
          </>
        )}
      </div>
      {open && (
        <div className="mt-2">
          {init.entries.length === 0 ? (
            <p className="text-sm text-cinza">Sem combate. Role Iniciativa na ficha{isGm ? ', ou adicione aqui' : ''}.</p>
          ) : (
            <ol className="flex flex-col gap-1 max-h-56 overflow-y-auto pr-1">
              {init.entries.map((e, i) => (
                <li
                  key={e.id}
                  className={`flex items-center gap-2 border border-ferro px-2 min-h-8 transition-opacity ${i === init.turn ? 'lit bg-pedra' : 'opacity-60 bg-abismo'}`}
                  aria-current={i === init.turn ? 'true' : undefined}
                >
                  {isGm ? (
                    <Field numeric value={e.value} onCommit={(v) => edit(e.id, v)} className="num w-10 bg-transparent text-right font-bold" aria-label={`Iniciativa de ${e.name}`} />
                  ) : (
                    <span className="num w-10 text-right font-bold">{e.value}</span>
                  )}
                  <span className="flex-1 truncate">{e.name}</span>
                  {isGm && (
                    <button className="text-cinza hover:text-seiva-claro px-1" onClick={() => remove(e.id)} aria-label={`Tirar ${e.name}`}>×</button>
                  )}
                </li>
              ))}
            </ol>
          )}
          {isGm && (
            <div className="flex gap-1 mt-2">
              <input className="field min-h-8 flex-1" placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
              <input className="field min-h-8 w-16 num px-1.5" placeholder="Valor" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
              <button className="btn min-h-8" onClick={add}>Pôr</button>
              {init.entries.length > 0 && (
                <button className="btn min-h-8 btn-danger" onClick={() => set({ entries: [], turn: 0, round: 1 })}>Encerrar</button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function Log() {
  const log = useSession((s) => s.campaign!.log)
  const box = useRef<HTMLDivElement>(null)
  const seen = useRef<Set<string> | null>(null)
  seen.current ??= new Set(log.map((e) => e.id)) // o que já existia ao abrir não anima
  const nearBottom = useRef(true)
  useLayoutEffect(() => {
    const el = box.current
    if (el && nearBottom.current) el.scrollTop = el.scrollHeight
  }, [log.length])
  return (
    <div
      ref={box}
      className="flex-1 min-h-0 overflow-y-auto px-3 py-2 flex flex-col gap-2"
      onScroll={(e) => {
        const el = e.currentTarget
        nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
      }}
      aria-live="polite"
      aria-label="Rolagens e mensagens"
    >
      {log.length === 0 && <p className="text-sm text-cinza">As rolagens e mensagens da mesa aparecem aqui.</p>}
      {log.map((e) =>
        e.kind === 'roll' && e.roll ? <RollItem key={e.id} e={e} fresh={!seen.current!.has(e.id)} /> : e.kind === 'system' ? <SystemItem key={e.id} e={e} /> : <ChatItem key={e.id} e={e} />,
      )}
    </div>
  )
}

function ChatItem({ e }: { e: LogEntry }) {
  const toName = useSession((s) => (e.to ? (e.to === GM ? 'Mestre' : s.campaign?.players[e.to]?.name ?? 'jogador') : ''))
  return (
    <p className={`text-sm break-words ${e.to ? 'secret-chat' : 'px-1'}`}>
      <span className={e.authorId === GM ? 'text-lamparina font-bold' : 'font-bold'}>{e.author}</span>
      {e.to && <span className="text-lodo-claro text-xs"> em segredo para {toName}</span>} <span className="text-osso/90">{e.text}</span>
    </p>
  )
}

/** Poder usado ou magia lançada: uma linha, com o texto da ficha para abrir. */
function SystemItem({ e }: { e: LogEntry }) {
  return (
    <div className={`chronicle-note sys-entry ${e.hidden ? 'is-veiled' : e.text?.startsWith('Errou') ? 'is-miss' : e.text?.startsWith('Acertou') ? 'is-hit' : ''}`}>
      {e.detail ? (
        <details>
          <summary className="cursor-pointer italic">
            {e.text} {e.hidden && <span className="text-lodo-claro text-xs not-italic">Oculta</span>}
          </summary>
          <p className="whitespace-pre-wrap text-cinza mt-1">{e.detail}</p>
        </details>
      ) : (
        <p className="italic">
          {e.text} {e.hidden && <span className="text-lodo-claro text-xs not-italic">Oculta</span>}
        </p>
      )}
    </div>
  )
}

function RollItem({ e, fresh }: { e: LogEntry; fresh: boolean }) {
  const r = e.roll!
  const [rolling, setRolling] = useState(fresh && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [shown, setShown] = useState(r.total)
  useEffect(() => {
    if (!rolling) return
    const spin = setInterval(() => setShown(Math.floor(Math.random() * Math.max(20, Math.abs(r.total) * 1.5)) + 1), 55)
    const stop = setTimeout(() => {
      clearInterval(spin)
      setShown(r.total)
      setRolling(false)
    }, 650)
    return () => (clearInterval(spin), clearTimeout(stop))
  }, [rolling, r.total])
  const crit = !rolling && (e.crit || r.nat === 20)
  const fail = !rolling && r.nat === 1
  return (
    <article className={`chronicle px-2.5 py-2 ${crit && fresh ? 'flare' : crit ? 'lit' : ''} ${e.hidden ? 'hidden-roll' : ''}`}>
      <header className="flex items-baseline gap-2 text-sm">
        <span className={e.authorId === GM ? 'text-lamparina font-bold' : 'font-bold'}>{e.author}</span>
        {e.label && <span className="text-cinza truncate">{e.label}</span>}
        {e.hidden && <span className="ml-auto text-lodo-claro text-xs">Oculta</span>}
      </header>
      <div className="flex items-end gap-3">
        <div className="flex-1 min-w-0 text-sm">
          <div className="text-cinza num">{r.formula}</div>
          <Faces r={r} hide={rolling} />
        </div>
        <div className={`num font-bold text-3xl leading-none px-1 ${fail ? 'stain text-seiva-claro' : crit ? 'text-critico' : ''}`} aria-label={`Total ${r.total}`}>
          {shown}
        </div>
      </div>
      {crit && <p className="text-xs text-critico mt-1">{e.crit ? `Crítico (${r.nat} natural)` : '20 natural'}</p>}
      {fail && <p className="text-xs text-seiva-claro mt-1">1 natural</p>}
    </article>
  )
}

function Faces({ r, hide }: { r: Roll; hide: boolean }) {
  return (
    <div className="flex flex-wrap gap-1 mt-0.5 num">
      {r.terms.map((t, i) =>
        t.kind === 'num' ? (
          <span key={i} className="text-cinza">{sign(t.sign * t.value)}</span>
        ) : (
          t.rolls.map((v, j) => (
            <span
              key={`${i}-${j}`}
              className={`inline-block min-w-6 text-center border px-1 ${t.kept[j] ? 'border-ferro-claro' : 'border-ferro text-ferro-claro line-through'} ${t.sides === 20 && t.kept[j] && v === 20 ? 'text-critico border-critico' : ''}`}
              title={`d${t.sides}`}
            >
              {hide ? '·' : t.sign < 0 ? -v : v}
            </span>
          ))
        ),
      )}
    </div>
  )
}

/** Dado poliédrico de osso gravado. Faces em 40 × 40. */
const DIE: Record<number, { face: string; facets: string; y: number }> = {
  4: { face: 'M20 3 L37 34 H3 Z', facets: 'M20 3 L20 24 M3 34 L20 24 L37 34', y: 29 },
  6: { face: 'M5 5 H35 V35 H5 Z', facets: 'M5 5 L10 10 M35 5 L30 10 M5 35 L10 30 M35 35 L30 30 M10 10 H30 V30 H10 Z', y: 25 },
  8: { face: 'M20 2 L37 20 L20 38 L3 20 Z', facets: 'M3 20 H37 M20 2 L12 20 L20 38 L28 20 Z', y: 25 },
  10: { face: 'M20 2 L37 16 L20 38 L3 16 Z', facets: 'M3 16 L20 22 L37 16 M20 22 V38', y: 19 },
  12: { face: 'M20 2 L37 14 L31 36 H9 L3 14 Z', facets: 'M20 8 L31 16 L27 30 H13 L9 16 Z M20 2 V8 M37 14 L31 16 M31 36 L27 30 M9 36 L13 30 M3 14 L9 16', y: 24 },
  20: { face: 'M20 1 L37 10.5 V29.5 L20 39 L3 29.5 V10.5 Z', facets: 'M20 9 L31 28 H9 Z M20 1 V9 M3 10.5 L20 9 L37 10.5 M3 10.5 L9 28 M37 10.5 L31 28 M3 29.5 L9 28 M37 29.5 L31 28 M20 39 L9 28 M20 39 L31 28', y: 25 },
  100: { face: 'M20 2 L37 16 L20 38 L3 16 Z', facets: 'M3 16 L20 22 L37 16 M20 22 V38', y: 19 },
}

function DieButton({ sides, onRoll, disabled }: { sides: number; onRoll: () => void; disabled: boolean }) {
  const d = DIE[sides]
  const small = sides >= 10
  return (
    <button className="die" onClick={onRoll} disabled={disabled} aria-label={`Rolar 1d${sides}`} title={sides === 100 ? 'd100 (d%)' : `d${sides}`}>
      <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
        <path d={d.face} className="die-face" />
        <path d={d.facets} className="die-facets" />
        <path d={d.face} className="die-edge" />
        <text x="20" y={d.y} textAnchor="middle" className={`die-num ${small ? 'die-num-sm' : ''}`}>
          {sides === 100 ? '%' : sides}
        </text>
      </svg>
    </button>
  )
}

function Roller() {
  const isGm = useSession((s) => s.me === GM)
  const allowHidden = useSession((s) => s.me === GM || !!s.campaign?.perms.hiddenRolls)
  const hidden = useSession((s) => s.hidden)
  const me = useSession((s) => s.me)
  const players = useSession((s) => s.campaign?.players)
  const [text, setText] = useState('')
  const [to, setTo] = useState('')
  const targets = [...(isGm ? [] : [[GM, 'o Mestre']]), ...Object.values(players ?? {}).filter((p) => p.id !== me).map((p) => [p.id, p.name])]
  const rollF = (formula: string) => intent({ type: 'roll', formula })
  const submit = () => {
    const t = text.trim()
    if (!t) return
    if (isFormula(t)) rollF(t)
    else intent({ type: 'chat', text: t, to: to || undefined })
    setText('')
  }
  return (
    <div className={`roller shrink-0 ${hidden && allowHidden ? 'roller-veiled' : ''}`}>
      <div className="grid grid-cols-7 gap-1 mb-2.5">
        {[4, 6, 8, 10, 12, 20, 100].map((d) => (
          <DieButton key={d} sides={d} onRoll={() => rollF(`1d${d}`)} disabled={false} />
        ))}
      </div>
      <form className="flex gap-1.5" onSubmit={(e) => (e.preventDefault(), submit())}>
        <input className="field iron-field" placeholder={to ? 'Mensagem secreta' : 'Mensagem ou fórmula (1d20+5)'} value={text} onChange={(e) => setText(e.target.value)} aria-label="Mensagem ou fórmula de dados" />
        <button className="btn btn-lamp min-w-[4.5rem]">{!to && isFormula(text.trim()) ? 'Rolar' : 'Enviar'}</button>
      </form>
      {targets.length > 0 && (
        <label className="flex items-center gap-1.5 text-sm text-cinza mt-1.5">
          Mensagem para
          <select className={`field min-h-7 py-0 w-auto flex-1 ${to ? 'text-lodo-claro' : ''}`} value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">todos</option>
            {targets.map(([id, name]) => (
              <option key={id} value={id}>
                só {name} (secreta)
              </option>
            ))}
          </select>
        </label>
      )}
      {allowHidden && (
        <label className="flex items-center gap-1.5 text-sm text-cinza mt-1.5">
          <input type="checkbox" checked={hidden} onChange={(e) => setSession({ hidden: e.target.checked })} />
          {isGm ? 'Rolagens ocultas (só você vê), também as da ficha' : 'Só o Mestre vê o resultado (também da ficha)'}
        </label>
      )}
    </div>
  )
}
