import { useState } from 'react'
import { dispatch, intent } from '../core/net'
import { sign, skillBonus, tokenBars } from '../core/rules'
import type { Id, Token } from '../core/types'
import { useEditCampaign } from './useMap'

/** Vários tokens selecionados (Mestre): dano ou cura em todos, esconder, mostrar, iniciativa, remover. */
export default function GroupPanel({ ids, onClear }: { ids: Id[]; onClear: () => void }) {
  const c = useEditCampaign()
  const [n, setN] = useState('')
  const list = ids.map((id) => c.tokens[id]).filter((t): t is Token => !!t)
  const amount = Math.max(0, Math.round(Number(n.replace(',', '.')) || 0))
  const hurt = (sign: 1 | -1) =>
    list.forEach((t) => {
      const b = tokenBars(c, t)
      const pv = sign < 0 ? b.pv - amount : Math.min(b.pvMax, b.pv + amount)
      const ch = t.characterId ? c.characters[t.characterId] : undefined
      if (ch) dispatch({ type: 'char/patch', id: ch.id, patch: { pv } })
      else dispatch({ type: 'token/patch', id: t.id, patch: { bars: { ...t.bars, pv } } })
    })
  const layer = (hide: boolean) => list.forEach((t) => dispatch({ type: 'token/patch', id: t.id, patch: { layer: hide ? 'gm' : undefined } }))
  const rollInit = () =>
    list.forEach((t) => {
      const ch = t.characterId ? c.characters[t.characterId] : undefined
      intent({ type: 'roll', formula: `1d20${sign(ch ? skillBonus(ch, 'Iniciativa') : 0)}`, label: `${t.name}: Iniciativa`, init: { name: t.name, tokenId: t.id } })
    })
  const remove = () => {
    if (!confirm(`Remover os ${list.length} tokens do mapa?`)) return
    list.forEach((t) => dispatch({ type: 'token/remove', id: t.id }))
    onClear()
  }
  return (
    <div className="frame absolute left-2 right-2 bottom-2 lg:right-auto lg:bottom-3 lg:left-14 lg:w-[340px] p-3 text-sm flex flex-col gap-2 z-10" aria-label="Tokens selecionados">
      <div className="flex items-center gap-2">
        <h2 className="text-lg flex-1">
          <span className="num">{list.length}</span> tokens selecionados
        </h2>
        <button className="btn px-2" onClick={onClear} aria-label="Limpar seleção">×</button>
      </div>
      <p className="text-xs text-cinza truncate" title={list.map((t) => t.name).join(', ')}>{list.map((t) => t.name).join(', ')}</p>
      <div className="flex items-center gap-1">
        <input className="field num w-20" inputMode="numeric" placeholder="PV" value={n} onChange={(e) => setN(e.target.value)} aria-label="Quantos PV" />
        <button className="btn flex-1" disabled={!amount} onClick={() => hurt(-1)}>Dano em todos</button>
        <button className="btn flex-1" disabled={!amount} onClick={() => hurt(1)}>Cura em todos</button>
      </div>
      <div className="flex flex-wrap gap-1">
        <button className="btn" onClick={() => layer(true)} title="Vão para a Camada do Mestre: os jogadores não recebem">Ocultar</button>
        <button className="btn" onClick={() => layer(false)}>Mostrar</button>
        <button className="btn" onClick={rollInit}>Rolar iniciativa</button>
        <button className="btn btn-danger" onClick={remove}>Remover</button>
      </div>
      <p className="text-xs text-cinza">Arraste um deles e o grupo anda junto. Shift + clique tira ou põe um token; Esc limpa.</p>
    </div>
  )
}
