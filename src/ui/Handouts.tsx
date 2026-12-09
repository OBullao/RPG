// Pistas: o Mestre prepara imagens e textos e mostra a todos ou só a alguns jogadores.
// Quem não está na lista nem recebe a pista (viewFor corta no computador do Mestre).
import { useEffect, useState, useSyncExternalStore } from 'react'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch } from '../core/net'
import { GM } from '../core/reducer'
import { uid } from '../core/rules'
import { toast, useSession } from '../core/store'
import type { Handout, Id } from '../core/types'
import { Field, TextArea } from './ui'

// ---------- pistas já vistas pelo jogador (neste navegador) ----------

const seenKey = (campaignId: Id) => `mesa-t20:vistas:${campaignId}`
const seenSubs = new Set<() => void>()
const seenCache = new Map<string, string>()
function readSeen(campaignId: Id): Set<Id> {
  try {
    return new Set(JSON.parse(localStorage.getItem(seenKey(campaignId)) ?? '[]'))
  } catch {
    return new Set()
  }
}
function markSeen(campaignId: Id, id: Id) {
  const s = readSeen(campaignId)
  if (s.has(id)) return
  s.add(id)
  try {
    localStorage.setItem(seenKey(campaignId), JSON.stringify([...s]))
  } catch {
    /* sem localStorage: só não lembra */
  }
  seenCache.delete(campaignId)
  seenSubs.forEach((f) => f())
}
/** Ids vistos, como texto estável (para useSyncExternalStore). */
function useSeen(campaignId: Id) {
  const raw = useSyncExternalStore(
    (f) => (seenSubs.add(f), () => void seenSubs.delete(f)),
    () => {
      if (!seenCache.has(campaignId)) seenCache.set(campaignId, [...readSeen(campaignId)].join(','))
      return seenCache.get(campaignId)!
    },
  )
  return new Set(raw ? raw.split(',') : [])
}

/** Quantas pistas o jogador ainda não abriu. */
export function useUnseenHandouts() {
  const isGm = useSession((s) => s.me === GM)
  const campaignId = useSession((s) => s.campaign!.id)
  const handouts = useSession((s) => s.campaign!.handouts)
  const seen = useSeen(campaignId)
  if (isGm) return 0
  return Object.values(handouts).filter((h) => h.shown && !seen.has(h.id)).length
}

/** Jogador: pista nova abre sozinha na tela. */
export function HandoutPopup() {
  const campaignId = useSession((s) => s.campaign!.id)
  const handouts = useSession((s) => s.campaign!.handouts)
  const seen = useSeen(campaignId)
  const next = Object.values(handouts)
    .filter((h) => h.shown && !seen.has(h.id))
    .sort((a, b) => a.at - b.at)[0]
  if (!next) return null
  return <HandoutViewer h={next} onClose={() => markSeen(campaignId, next.id)} />
}

export function HandoutViewer({ h, onClose }: { h: Handout; onClose: () => void }) {
  const img = useSession((s) => (h.image ? s.assets[h.image] : undefined))
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={h.title} className="paper max-w-3xl w-full max-h-full overflow-y-auto p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <h2 className="text-3xl flex-1">{h.title || 'Pista'}</h2>
          <button className="btn px-3" onClick={onClose} aria-label="Fechar pista">×</button>
        </div>
        {h.image && (img ? <img src={img} alt="" className="mt-3 max-h-[65vh] w-full object-contain border border-tinta/40 bg-tinta/10" /> : <p className="mt-3 text-tinta-clara">Recebendo a imagem…</p>)}
        {h.text && <p className="mt-3 whitespace-pre-wrap text-lg leading-relaxed">{h.text}</p>}
      </div>
    </div>
  )
}

// ---------- painel ----------

export function HandoutsPanel() {
  const isGm = useSession((s) => s.me === GM)
  return isGm ? <GmHandouts /> : <PlayerHandouts />
}

function PlayerHandouts() {
  const campaignId = useSession((s) => s.campaign!.id)
  const handouts = useSession((s) => s.campaign!.handouts)
  const seen = useSeen(campaignId)
  const [open, setOpen] = useState<Handout | null>(null)
  const list = Object.values(handouts).filter((h) => h.shown).sort((a, b) => b.at - a.at)
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-2">
      {list.length === 0 && <p className="text-sm text-cinza">Quando o Mestre mostrar uma pista (carta, mapa, retrato, bilhete), ela fica guardada aqui.</p>}
      {list.map((h) => (
        <HandoutCard key={h.id} h={h} fresh={!seen.has(h.id)} onOpen={() => (setOpen(h), markSeen(campaignId, h.id))} />
      ))}
      {open && <HandoutViewer h={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function HandoutCard({ h, fresh, onOpen, children }: { h: Handout; fresh?: boolean; onOpen: () => void; children?: React.ReactNode }) {
  const img = useSession((s) => (h.image ? s.assets[h.image] : undefined))
  return (
    <article className={`frame p-2 flex gap-2 ${fresh ? 'lit' : ''}`}>
      <button className="w-14 h-14 shrink-0 border border-ferro bg-abismo overflow-hidden" onClick={onOpen} aria-label={`Abrir ${h.title}`}>
        {img ? <img src={img} alt="" className="w-full h-full object-cover" /> : <span className="gotica text-2xl text-cinza">{h.title[0] ?? '?'}</span>}
      </button>
      <div className="flex-1 min-w-0">
        <button className="text-left w-full" onClick={onOpen}>
          <span className="gotica text-lg block truncate">{h.title || 'Pista'}</span>
          {h.text && <span className="text-sm text-cinza block truncate">{h.text}</span>}
        </button>
        {children}
      </div>
    </article>
  )
}

function GmHandouts() {
  const c = useSession((s) => s.campaign!)
  const [editing, setEditing] = useState<Handout | null>(null)
  const [view, setView] = useState<Handout | null>(null)
  const list = Object.values(c.handouts).sort((a, b) => b.at - a.at)
  const players = Object.values(c.players)
  const who = (h: Handout) => (h.to.length === 0 ? 'todos' : h.to.map((id) => c.players[id]?.name ?? '?').join(', '))
  const show = (h: Handout) => dispatch({ type: 'handout/upsert', handout: { ...h, shown: true, at: Date.now() } })
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-2">
      <button className="btn btn-lamp" onClick={() => setEditing({ id: uid('h_'), title: '', text: '', to: [], shown: false, at: Date.now() })}>
        Nova pista
      </button>
      {list.length === 0 && <p className="text-sm text-cinza">Prepare cartas, retratos, mapas de tesouro ou bilhetes. Mostre na hora certa, para todos ou só para alguém.</p>}
      {list.map((h) => (
        <HandoutCard key={h.id} h={h} onOpen={() => setView(h)}>
          <p className="text-xs text-cinza truncate">{h.shown ? `Mostrada a ${who(h)}` : `Guardada · para ${who(h)}`}</p>
          <div className="flex flex-wrap gap-1 mt-1">
            {h.shown ? (
              <button className="btn min-h-7 px-2 text-sm" onClick={() => dispatch({ type: 'handout/upsert', handout: { ...h, shown: false } })}>Recolher</button>
            ) : (
              <button className="btn btn-lamp min-h-7 px-2 text-sm" onClick={() => show(h)}>Mostrar</button>
            )}
            <button className="btn min-h-7 px-2 text-sm" onClick={() => setEditing(h)}>Editar</button>
            <button className="btn btn-danger min-h-7 px-2 text-sm" onClick={() => confirm(`Apagar a pista "${h.title}"?`) && dispatch({ type: 'handout/remove', id: h.id })}>Apagar</button>
          </div>
        </HandoutCard>
      ))}
      {editing && <HandoutEditor h={editing} players={players} onClose={() => setEditing(null)} onShow={show} />}
      {view && <HandoutViewer h={view} onClose={() => setView(null)} />}
    </div>
  )
}

function HandoutEditor({ h: start, players, onClose, onShow }: { h: Handout; players: { id: Id; name: string }[]; onClose: () => void; onShow: (h: Handout) => void }) {
  const [h, setH] = useState(start)
  const img = useSession((s) => (h.image ? s.assets[h.image] : undefined))
  const pick = async () => {
    const f = await pickFile('image/png,image/jpeg,image/webp')
    if (!f) return
    try {
      setH({ ...h, image: addAsset(await compressImage(f, 1600)) })
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const ready = () => {
    if (!h.title.trim() && !h.text.trim() && !h.image) {
      toast('Dê um título, um texto ou uma imagem à pista.')
      return null
    }
    return { ...h, title: h.title.trim() || 'Pista' }
  }
  const save = () => {
    const x = ready()
    if (!x) return
    dispatch({ type: 'handout/upsert', handout: x })
    onClose()
  }
  const showNow = () => {
    const x = ready()
    if (!x) return
    onShow(x)
    onClose()
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Pista" className="frame w-full max-w-lg max-h-full overflow-y-auto p-4 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center">
          <h2 className="text-2xl flex-1">{start.title ? 'Editar pista' : 'Nova pista'}</h2>
          <button className="btn px-3" onClick={onClose} aria-label="Fechar">×</button>
        </div>
        <label>
          <span className="label">Título</span>
          <Field value={h.title} onCommit={(title) => setH((x) => ({ ...x, title }))} placeholder="Ex.: Carta do duque" />
        </label>
        <div className="flex gap-2 items-start">
          <div className="w-24 h-24 shrink-0 border border-ferro bg-abismo flex items-center justify-center overflow-hidden">
            {img ? <img src={img} alt="" className="w-full h-full object-cover" /> : <span className="text-xs text-cinza p-1 text-center">sem imagem</span>}
          </div>
          <div className="flex flex-col gap-1">
            <button className="btn" onClick={pick}>{h.image ? 'Trocar imagem' : 'Escolher imagem'}</button>
            {h.image && <button className="btn" onClick={() => setH({ ...h, image: undefined })}>Tirar imagem</button>}
          </div>
        </div>
        <label>
          <span className="label">Texto</span>
          <TextArea value={h.text} onCommit={(text) => setH((x) => ({ ...x, text }))} rows={5} className="field resize-y" placeholder="O que está escrito, ou o que os personagens percebem." />
        </label>
        <fieldset>
          <legend className="label">Para quem</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={h.to.length === 0} onChange={() => setH({ ...h, to: [] })} /> Todos
            </label>
            {players.map((p) => (
              <label key={p.id} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={h.to.includes(p.id)}
                  onChange={(e) => setH({ ...h, to: e.target.checked ? [...h.to, p.id] : h.to.filter((x) => x !== p.id) })}
                />
                {p.name}
              </label>
            ))}
          </div>
          {players.length === 0 && <p className="text-xs text-cinza">Os jogadores aparecem aqui quando entrarem na mesa.</p>}
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn" onClick={save}>{start.shown ? 'Salvar' : 'Guardar para depois'}</button>
          <button className="btn btn-lamp" onClick={showNow}>{start.shown ? 'Salvar e mostrar de novo' : 'Mostrar agora'}</button>
        </div>
      </div>
    </div>
  )
}
