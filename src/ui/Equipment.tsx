// Painel de Equipamentos: uma figura num nicho de pedra e seis quadrados sobre o corpo.
// Clicar num quadrado (ou soltar ali um item arrastado da Mochila) escolhe o que vestir.
import { useState, type DragEvent } from 'react'
import { EQUIP_SLOTS, HANDS, WEAR_NAMES, equipPatch, fits, itemStats, slotOf, worn } from '../core/equip'
import { newItem } from '../core/rules'
import type { Character, EquipSlot, Item } from '../core/types'
import { Modal } from './Modal'
import type { TabProps } from './Sheet'
import { Field } from './ui'

export const ITEM_DRAG = 'application/x-mesa-item'

// posição de cada quadrado sobre a figura (porcentagem da caixa)
const AT: Record<EquipSlot, [number, number]> = {
  cabeca: [50, 2], peito: [50, 25], maoD: [13, 43], maoE: [87, 43], pernas: [50, 57], pes: [50, 82],
}

const ICON: Record<EquipSlot, string> = {
  cabeca: 'M5 14a7 7 0 0 1 14 0v4H5z M5 14h14 M12 7V4 M9 18v-4 M15 18v-4',
  peito: 'M8 4l4 2 4-2 4 3-2 5v8H6v-8L4 7z M12 6v14 M9 12h6',
  maoD: 'M19 3l-9 9 M16 3h3v3 M10 12l-3 3 M6 13l5 5 M7 17l-3 3',
  maoE: 'M12 3l7 2.5v6c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5v-6z M12 7v10 M8.5 10.5h7',
  pernas: 'M7 3h10l-1 8-1.5 10h-3L12 12l-.5 9h-3L7 11z',
  pes: 'M8 3h4v10l6 3v4H6v-4l2-3z M6 18h12',
}

export function EquipPanel({ ch, can, patch }: Pick<TabProps, 'ch' | 'can' | 'patch'>) {
  const [open, setOpen] = useState<EquipSlot | null>(null)
  const [over, setOver] = useState<EquipSlot | null>(null)
  const ok = can('equip') && can('armorBonus')
  const put = (slot: EquipSlot, id?: string) => patch(equipPatch(ch, slot, id))
  const drop = (slot: EquipSlot) => (e: DragEvent) => {
    e.preventDefault()
    setOver(null)
    const id = e.dataTransfer.getData(ITEM_DRAG)
    if (id && ch.items.some((x) => x.id === id)) put(slot, id)
  }
  return (
    <section aria-label="Equipamentos">
      <h3 className="ornament">Equipamentos</h3>
      <div className="equip-niche">
        <Figure />
        {EQUIP_SLOTS.map((s) => {
          const it = worn(ch, s.key)
          const [x, y] = AT[s.key]
          const stats = it ? itemStats(it) : ''
          const weapon = it && HANDS.includes(s.key) && it.damage
          const label = it ? `${s.name}: ${it.name}${stats ? ` (${stats})` : ''}${weapon ? '. Ataque na aba Combate' : ''}` : `${s.name}: vazio (${s.hint})`
          return (
            <button
              key={s.key}
              className={`equip-slot ${it ? 'is-full' : ''} ${over === s.key ? 'is-over' : ''}`}
              style={{ left: `${x}%`, top: `${y}%` }}
              onClick={() => setOpen(s.key)}
              disabled={!ok && !it}
              title={label}
              aria-label={ok ? `${label}. Trocar` : label}
              onDragOver={(e) => ok && e.dataTransfer.types.includes(ITEM_DRAG) && (e.preventDefault(), setOver(s.key))}
              onDragLeave={() => setOver((o) => (o === s.key ? null : o))}
              onDrop={ok ? drop(s.key) : undefined}
            >
              {it ? (
                <>
                  <span className="equip-name">{it.name}</span>
                  {(it.def || it.damage) && <span className="equip-badge num">{it.def ? `+${it.def}` : it.damage}</span>}
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
                    <path d={ICON[s.key]} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />
                  </svg>
                  <span className="equip-empty">{s.name}</span>
                </>
              )}
            </button>
          )
        })}
      </div>
      <div className="equip-sum num">
        <span title={ch.armorName || 'sem armadura'}>Armadura <b>+{ch.armorBonus ?? 0}</b></span>
        <span title={ch.shieldName || 'sem escudo'}>Escudo <b>+{ch.shieldBonus ?? 0}</b></span>
        <span title="Tirada de Acrobacia, Furtividade e Ladinagem">Penalidade <b>{ch.armorPenalty ? `−${ch.armorPenalty}` : '0'}</b></span>
        <label className="flex items-center gap-1.5" title="Outros bônus na Defesa (poderes, itens mágicos)">
          Outros
          <Field numeric value={ch.defenseBonus} onCommit={(v) => patch({ defenseBonus: Math.round(v) })} disabled={!can('defenseBonus')} className="paper-field num w-10 text-center min-h-6" aria-label="Outros bônus na Defesa" />
        </label>
      </div>
      {open && <SlotPicker ch={ch} slot={open} editable={ok} onPick={(id) => (put(open, id), setOpen(null))} onCreate={(it) => (patch(equipPatch({ ...ch, items: [...ch.items, it] }, open, it.id)), setOpen(null))} onClose={() => setOpen(null)} />}
    </section>
  )
}

/** Figura em gravura num nicho de arco, como uma estátua numa parede da megaestrutura. */
function Figure() {
  return (
    <svg viewBox="0 0 200 320" className="equip-figure" aria-hidden="true">
      <defs>
        <pattern id="equip-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0V5" stroke="#e9e0cc" strokeOpacity=".07" strokeWidth="1.2" />
        </pattern>
        <linearGradient id="equip-rim" x1="0" x2="1">
          <stop offset="0" stopColor="#e5a94c" stopOpacity=".55" />
          <stop offset=".35" stopColor="#e5a94c" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* nicho: arco ogival e fiadas de pedra */}
      <path d="M22 318V112C22 50 62 8 100 4c38 4 78 46 78 108v206" fill="#0d0c0a" stroke="#4a4235" strokeWidth="2" />
      <path d="M32 318V114C32 60 66 22 100 16c34 6 68 44 68 98v204" fill="none" stroke="#2a251e" strokeWidth="1" />
      <path d="M22 150H32M168 150H178M22 210H32M168 210H178M22 270H32M168 270H178" stroke="#4a4235" />
      {/* a figura: capuz, manto, braços soltos */}
      <g>
        <path
          id="equip-body"
          d="M100 14c-14 0-23 12-23 27 0 13 9 23 23 23s23-10 23-23c0-15-9-27-23-27z M100 66c-13 0-27 4-37 12l-12 56-6 46 11 2 10-42 4-24 2 60 8 66 4 58 14 2 2-98 2 98 14-2 4-58 8-66 2-60 4 24 10 42 11-2-6-46-12-56c-10-8-24-12-37-12z"
          fill="#17150f"
        />
        <use href="#equip-body" fill="url(#equip-hatch)" />
        <use href="#equip-body" fill="none" stroke="url(#equip-rim)" strokeWidth="2" />
        <use href="#equip-body" fill="none" stroke="#5e5443" strokeWidth="1" />
      </g>
      {/* chão do nicho */}
      <path d="M40 304h120" stroke="#5e5443" />
      <path d="M52 310h96" stroke="#2a251e" />
    </svg>
  )
}

function SlotPicker({ ch, slot, editable, onPick, onCreate, onClose }: { ch: Character; slot: EquipSlot; editable: boolean; onPick: (id?: string) => void; onCreate: (it: Item) => void; onClose: () => void }) {
  const s = EQUIP_SLOTS.find((x) => x.key === slot)!
  const cur = worn(ch, slot)
  const { fit, other } = fits(ch, slot)
  const [making, setMaking] = useState(false)
  const card = (x: Item) => {
    const at = slotOf(ch, x.id)
    const here = at === slot
    return (
      <button key={x.id} className={`pick-card ${here ? 'is-on' : ''}`} disabled={!editable || here} onClick={() => onPick(x.id)} aria-pressed={here}>
        <span className="pick-name">{x.name}</span>
        <span className="pick-meta num">
          {itemStats(x) || (x.wear ? WEAR_NAMES[x.wear] : 'sem bônus')}
          {at && !here && ` · vestido: ${EQUIP_SLOTS.find((e) => e.key === at)!.name}`}
        </span>
      </button>
    )
  }
  return (
    <Modal
      title={s.name}
      sub={cur ? <>Vestido agora: <b className="text-osso">{cur.name}</b></> : s.hint}
      onClose={onClose}
      size="sm"
      footer={
        editable && (
          <>
            {cur && <button className="btn btn-danger" onClick={() => onPick(undefined)}>Tirar</button>}
            <button className="btn ml-auto" onClick={() => setMaking((v) => !v)} aria-expanded={making}>Nova peça</button>
          </>
        )
      }
    >
      {making && editable ? (
        <NewPiece slot={slot} onCreate={onCreate} />
      ) : (
        <div className="flex flex-col gap-3">
          {fit.length > 0 && <div className="flex flex-col gap-1.5">{fit.map(card)}</div>}
          {other.length > 0 && (
            <div>
              <p className="label">Outros itens da mochila</p>
              <div className="flex flex-col gap-1.5">{other.map(card)}</div>
            </div>
          )}
          {!fit.length && !other.length && <p className="text-sm text-cinza">Nada na mochila serve aqui. Crie uma peça nova: ela vai para a mochila já vestida.</p>}
        </div>
      )}
    </Modal>
  )
}

function NewPiece({ slot, onCreate }: { slot: EquipSlot; onCreate: (it: Item) => void }) {
  const s = EQUIP_SLOTS.find((x) => x.key === slot)!
  const hand = HANDS.includes(slot)
  const [name, setName] = useState('')
  const [def, setDef] = useState('')
  const [pen, setPen] = useState('')
  const [dmg, setDmg] = useState('')
  const n = (v: string) => Math.max(0, Math.round(Number(v.replace(',', '.')) || 0))
  return (
    <form
      className="grid grid-cols-2 gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        onCreate({ ...newItem(), name: name.trim(), wear: s.wear, def: n(def) || undefined, penalty: n(pen) || undefined, damage: dmg.trim() || undefined, slots: slot === 'peito' ? 2 : 1 })
      }}
    >
      <label className="col-span-2">
        <span className="label">Nome</span>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={s.hint.split(',')[0]} data-autofocus />
      </label>
      {hand && (
        <label className="col-span-2">
          <span className="label">Dano (arma)</span>
          <input className="field num" value={dmg} onChange={(e) => setDmg(e.target.value)} placeholder="1d8, vazio se não for arma" />
        </label>
      )}
      <label>
        <span className="label">Defesa</span>
        <input className="field num" inputMode="numeric" value={def} onChange={(e) => setDef(e.target.value)} placeholder="0" />
      </label>
      <label>
        <span className="label">Penalidade</span>
        <input className="field num" inputMode="numeric" value={pen} onChange={(e) => setPen(e.target.value)} placeholder="0" />
      </label>
      <button className="btn btn-lamp col-span-2 mt-1" disabled={!name.trim()}>Criar e vestir</button>
    </form>
  )
}
