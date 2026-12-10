import { useState } from 'react'
import { dispatch, intent } from '../core/net'
import { ALL, canMove } from '../core/reducer'
import { CONDITIONS, sign, skillBonus, tokenBars, uid } from '../core/rules'
import { useSession } from '../core/store'
import type { Id, Token } from '../core/types'
import { mapApi, viewCenter } from './MapView'
import { torchOf } from '../core/vision'
import { Field } from './ui'
import { useEditCampaign } from './useMap'

const COND = Object.fromEntries(CONDITIONS.map((k) => [k.name, k]))
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'

/**
 * Barra de baixo do Mestre: todos os inimigos do mapa (tokens que nenhum jogador controla).
 * Procurar, selecionar, centralizar, mexer no PV, ver condições, esconder/mostrar e remover.
 */
export default function EnemyBar({ selected, onSelect, group, onGroup, gmLayer }: { selected: Id | null; onSelect: (id: Id | null) => void; group: Id[]; onGroup: (ids: Id[]) => void; gmLayer: boolean }) {
  const c = useEditCampaign()
  const [beast, setBeast] = useState('')
  const [qty, setQty] = useState(3)
  const beasts = Object.values(c.bestiary ?? {}).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  /** Põe N cópias do monstro guardado no meio da tela, lado a lado, numeradas depois das que já existem. */
  const place = () => {
    const b = c.bestiary?.[beast]
    if (!b) return
    const n = Math.max(1, Math.min(30, Math.round(qty) || 1))
    const esc = b.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const used = Object.values(c.tokens).map((t) => Number(new RegExp(`^${esc} (\\d+)$`).exec(t.name)?.[1] ?? 0))
    let next = Math.max(0, ...used) + 1
    const step = b.token.size * c.scene.grid.size * 1.1
    const cols = Math.ceil(Math.sqrt(n))
    const mid = viewCenter()
    const ids: Id[] = []
    for (let i = 0; i < n; i++) {
      const id = uid('t_')
      ids.push(id)
      const x = Math.round(mid.x + ((i % cols) - (cols - 1) / 2) * step)
      const y = Math.round(mid.y + (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * step)
      dispatch({ type: 'token/upsert', token: { ...b.token, id, name: `${b.name} ${next++}`, x, y, controlledBy: [], layer: gmLayer ? 'gm' : b.token.layer } })
    }
    onGroup(ids)
  }
  const assets = useSession((s) => s.assets)
  const [open, setOpen] = useState(true)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'nome' | 'pv'>('nome')
  const activeId = c.initiative.entries[c.initiative.turn]?.tokenId
  const all = Object.values(c.tokens).filter((t) => !canMove(c, ALL, t))
  const list = all
    .filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => {
      if (sort === 'nome') return a.name.localeCompare(b.name, 'pt-BR', { numeric: true })
      const pa = tokenBars(c, a), pb = tokenBars(c, b)
      return pa.pv / (pa.pvMax || 1) - pb.pv / (pb.pvMax || 1)
    })
  const hiddenCount = list.filter((t) => t.layer === 'gm').length

  const setPv = (t: Token, pv: number) => {
    const ch = t.characterId ? c.characters[t.characterId] : undefined
    if (ch) dispatch({ type: 'char/patch', id: ch.id, patch: { pv } })
    else dispatch({ type: 'token/patch', id: t.id, patch: { bars: { ...t.bars, pv } } })
  }
  const pick = (t: Token, e?: { shiftKey: boolean }) => {
    if (e?.shiftKey) {
      const base = group.length ? group : selected ? [selected] : []
      return onGroup(base.includes(t.id) ? base.filter((x) => x !== t.id) : [...base, t.id])
    }
    onSelect(t.id)
    mapApi.current?.focus(t.x, t.y)
  }
  const rollAll = () =>
    list.forEach((t) => {
      const ch = t.characterId ? c.characters[t.characterId] : undefined
      intent({ type: 'roll', formula: `1d20${sign(ch ? skillBonus(ch, 'Iniciativa') : 0)}`, label: `${t.name}: Iniciativa`, init: { name: t.name, tokenId: t.id } })
    })
  const setLayer = (ts: Token[], hide: boolean) => ts.forEach((t) => dispatch({ type: 'token/patch', id: t.id, patch: { layer: hide ? 'gm' : undefined } }))

  if (!open)
    return (
      <div className="ironbar border-t border-ferro px-3 py-1 shrink-0">
        <button className="btn min-h-7 text-sm" onClick={() => setOpen(true)} aria-expanded={false}>
          Inimigos <span className="num">({all.length})</span>
        </button>
      </div>
    )

  return (
    <section className="border-t border-ferro pillars shrink-0" aria-label="Inimigos no mapa">
      <div className="ironbar flex flex-wrap items-center gap-2 px-3 py-1.5">
        <button className="gotica text-lg flex items-center gap-1" onClick={() => setOpen(false)} aria-expanded>
          Inimigos <span className="num text-sm text-cinza">({all.length})</span> <span aria-hidden="true" className="text-cinza text-sm">▾</span>
        </button>
        <input className="field min-h-7 w-40 py-0" placeholder="Procurar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar inimigo pelo nome" />
        <label className="text-sm text-cinza flex items-center gap-1">
          Ordem
          <select className="field min-h-7 py-0 w-auto" value={sort} onChange={(e) => setSort(e.target.value as 'nome' | 'pv')}>
            <option value="nome">nome</option>
            <option value="pv">mais feridos</option>
          </select>
        </label>
        <span className="flex-1" />
        {beasts.length > 0 && (
          <span className="flex items-center gap-1" role="group" aria-label="Bestiário">
            <select className="field min-h-7 py-0 w-36 text-sm" value={beast} onChange={(e) => setBeast(e.target.value)} aria-label="Monstro do bestiário">
              <option value="">Bestiário…</option>
              {beasts.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <input className="field num min-h-7 py-0 w-12 text-center" type="number" min={1} max={30} value={qty} onChange={(e) => setQty(Number(e.target.value))} aria-label="Quantos" />
            <button className="btn btn-lamp min-h-7 text-sm" disabled={!beast} onClick={place}>Colocar</button>
            {beast && (
              <button
                className="btn min-h-7 px-2 text-sm"
                onClick={() => confirm(`Tirar "${c.bestiary?.[beast]?.name}" do bestiário? Os tokens no mapa ficam.`) && (dispatch({ type: 'bestiary/set', id: beast }), setBeast(''))}
                aria-label="Tirar do bestiário"
                title="Tirar do bestiário"
              >
                ×
              </button>
            )}
          </span>
        )}
        {list.length > 0 && (
          <>
            <button className="btn min-h-7 text-sm" onClick={rollAll} title="Rola 1d20 + Iniciativa da ficha de cada inimigo da lista e põe na ordem">
              Rolar iniciativa
            </button>
            <button className="btn min-h-7 text-sm" onClick={() => setLayer(list, false)} disabled={hiddenCount === 0} title="Os jogadores passam a receber esses tokens (se estiverem à vista)">
              Mostrar todos
            </button>
            <button className="btn min-h-7 text-sm" onClick={() => setLayer(list, true)} disabled={hiddenCount === list.length} title="Vão para a Camada do Mestre: os jogadores não recebem">
              Ocultar todos
            </button>
          </>
        )}
      </div>
      {all.length === 0 ? (
        <p className="px-3 py-3 text-sm text-cinza">Nenhum inimigo neste mapa. Tokens que nenhum jogador controla aparecem aqui.</p>
      ) : list.length === 0 ? (
        <p className="px-3 py-3 text-sm text-cinza">Nenhum inimigo com esse nome.</p>
      ) : (
        <ul className="flex gap-2 overflow-x-auto px-3 py-2">
          {list.map((t) => {
            const b = tokenBars(c, t)
            const hidden = t.layer === 'gm'
            const img = t.asset ? assets[t.asset] : undefined
            const pct = b.pvMax > 0 ? Math.max(0, Math.min(100, (b.pv / b.pvMax) * 100)) : 0
            const down = b.pvMax > 0 && b.pv <= 0
            return (
              <li
                key={t.id}
                className={`frame shrink-0 w-48 p-2 flex flex-col gap-1 ${t.id === selected || (group.length > 1 && group.includes(t.id)) ? 'lit' : ''} ${t.id === activeId ? 'border-critico' : ''} ${hidden ? 'opacity-70' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <button
                    className="w-9 h-9 shrink-0 rounded-full overflow-hidden border-2 flex items-center justify-center bg-abismo"
                    style={{ borderColor: hidden ? '#4a9b8e' : t.color, borderStyle: hidden ? 'dashed' : 'solid' }}
                    onClick={(e) => pick(t, e)}
                    title="Selecionar e centralizar no mapa (Shift + clique: junta vários)"
                    aria-label={`Selecionar ${t.name}`}
                  >
                    {img ? <img src={img} alt="" className="w-full h-full object-cover" /> : <span className="gotica text-sm">{initials(t.name)}</span>}
                  </button>
                  <button className="flex-1 min-w-0 text-left" onClick={(e) => pick(t, e)} title="Selecionar e centralizar no mapa (Shift + clique: junta vários)">
                    <span className={`block truncate text-sm font-bold ${down ? 'line-through text-seiva-claro' : ''}`}>{t.name}</span>
                    <span className="block text-[11px] text-cinza">{hidden ? 'oculto dos jogadores' : 'na mesa'}{torchOf(c, t) > 0 ? ', com tocha' : ''}{t.id === activeId ? ', no turno' : ''}</span>
                  </button>
                </div>
                {b.pvMax > 0 ? (
                  <div>
                    <div className="h-1.5 bg-abismo" aria-hidden="true">
                      <div className="h-full bg-seiva" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center gap-1 mt-1">
                      <button className="btn min-h-6 px-1.5 text-xs num" onClick={() => setPv(t, b.pv - 1)} aria-label={`Tirar 1 PV de ${t.name}`}>−1</button>
                      <Field numeric value={b.pv} onCommit={(v) => setPv(t, Math.round(v))} className="field min-h-6 py-0 px-1 num text-center text-sm flex-1 min-w-0" aria-label={`PV de ${t.name}`} />
                      <span className="text-xs text-cinza num">/{b.pvMax}</span>
                      <button className="btn min-h-6 px-1.5 text-xs num" onClick={() => setPv(t, Math.min(b.pvMax, b.pv + 1))} aria-label={`Dar 1 PV a ${t.name}`}>+1</button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-cinza">Sem PV definido (abra o token para pôr).</p>
                )}
                <div className="flex items-center gap-1 min-h-5" title={(t.conditions ?? []).join(', ') || 'Sem condições'}>
                  {(t.conditions ?? []).slice(0, 5).map((n) => (
                    <span key={n} className="text-[10px] px-1 font-bold text-osso" style={{ background: COND[n]?.color ?? '#333' }}>{COND[n]?.short ?? n.slice(0, 2)}{t.condTurns?.[n] ? ` ${t.condTurns[n]}` : ''}</span>
                  ))}
                  {(t.conditions?.length ?? 0) > 5 && <span className="text-[10px] text-cinza">+{t.conditions!.length - 5}</span>}
                  {(t.conditions?.length ?? 0) === 0 && <span className="text-[11px] text-cinza">sem condições</span>}
                </div>
                <div className="flex gap-1">
                  <button className="btn min-h-6 px-1.5 text-xs flex-1" onClick={() => onSelect(t.id)} title="Abrir o painel do token (condições, PV, visão…)">Status</button>
                  <button className="btn min-h-6 px-1.5 text-xs flex-1" onClick={() => setLayer([t], !hidden)}>{hidden ? 'Mostrar' : 'Ocultar'}</button>
                  <button
                    className="btn btn-danger min-h-6 px-1.5 text-xs"
                    onClick={() => {
                      if (selected === t.id) onSelect(null)
                      dispatch({ type: 'token/remove', id: t.id })
                    }}
                    aria-label={`Remover ${t.name} do mapa`}
                    title="Remover do mapa"
                  >
                    ×
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
