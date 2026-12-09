import { markerText } from '../core/grid'
import { dispatch } from '../core/net'
import { GM } from '../core/reducer'
import { MARKERS } from '../core/rules'
import { useSession } from '../core/store'
import type { Id, Marker, MarkerKind } from '../core/types'
import { Field } from './ui'
import { useEditCampaign } from './useMap'

/** Marcador de chão selecionado: nome, tipo, camada e apagar. */
export default function MarkerInspector({ id, onClose }: { id: Id; onClose: () => void }) {
  const m = useEditCampaign().markers[id]
  const g = useSession((s) => s.campaign!.scene.grid)
  const isGm = useSession((s) => s.me === GM)
  if (!m) return null
  const save = (p: Partial<Marker>) => dispatch({ type: 'marker/upsert', marker: { ...m, ...p } })
  return (
    <div className="frame absolute left-2 right-2 bottom-2 lg:right-auto lg:bottom-3 lg:left-14 lg:w-[300px] p-3 text-sm flex flex-col gap-2 z-10">
      <div className="flex items-center gap-2">
        <Field value={m.label ?? ''} placeholder={MARKERS[m.kind].name} onCommit={(label) => save({ label: label.trim().slice(0, 40) || undefined })} className="field" aria-label="Nome do marcador" />
        <button className="btn px-2" onClick={onClose} aria-label="Fechar painel do marcador">×</button>
      </div>
      <div className="flex items-center gap-2">
        <select className="field" value={m.kind} onChange={(e) => save({ kind: e.target.value as MarkerKind })} aria-label="Tipo de marcador">
          {Object.entries(MARKERS).map(([k, d]) => (
            <option key={k} value={k}>{d.name}</option>
          ))}
        </select>
        <span className="text-cinza whitespace-nowrap">{markerText(g, m.shape, m.points)}</span>
      </div>
      {isGm && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={m.layer === 'gm'} onChange={(e) => save({ layer: e.target.checked ? 'gm' : undefined })} />
          Na Camada do Mestre (os jogadores não recebem)
        </label>
      )}
      <p className="text-xs text-cinza">Arraste o marcador para mudar de lugar.</p>
      <button className="btn btn-danger" onClick={() => (dispatch({ type: 'marker/remove', id }), onClose())}>Apagar marcador</button>
    </div>
  )
}
