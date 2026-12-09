import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch, intent } from '../core/net'
import { sign, skillBonus } from '../core/rules'
import { toast, useSession } from '../core/store'
import type { Bars, Id, Token } from '../core/types'
import { Field } from './ui'

/** Painel do Mestre para o token selecionado. */
export default function TokenInspector({ id, onClose }: { id: Id; onClose: () => void }) {
  const c = useSession((s) => s.campaign!)
  const t = c.tokens[id]
  const patch = (p: Partial<Token>) => dispatch({ type: 'token/patch', id, patch: p })
  const ch = t.characterId ? c.characters[t.characterId] : undefined
  const players = Object.values(c.players)

  const changeImage = async () => {
    const f = await pickFile('image/png,image/jpeg,image/webp')
    if (!f) return
    try {
      patch({ asset: addAsset(await compressImage(f, 256)) })
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const toInitiative = () => {
    const bonus = ch ? skillBonus(ch, 'Iniciativa') : 0
    intent({ type: 'roll', formula: `1d20${sign(bonus)}`, label: `${t.name}: Iniciativa`, init: { name: t.name, tokenId: t.id } })
  }
  const setBar = (k: keyof Bars, v: number) => patch({ bars: { ...t.bars, [k]: Math.round(v) } })

  return (
    <div className="frame absolute left-3 bottom-14 lg:bottom-3 lg:left-14 w-[min(320px,calc(100%-24px))] p-3 text-sm flex flex-col gap-2 max-h-[70%] overflow-y-auto z-10">
      <div className="flex items-center gap-2">
        <Field value={t.name} onCommit={(name) => patch({ name })} className="field gotica text-lg" aria-label="Nome do token" />
        <button className="btn px-2" onClick={onClose} aria-label="Fechar painel do token">×</button>
      </div>
      <div className="grid grid-cols-[1fr_auto_auto] gap-2 items-end">
        <label>
          <span className="label">Ficha ligada</span>
          <select className="field" value={t.characterId ?? ''} onChange={(e) => patch({ characterId: e.target.value || undefined })}>
            <option value="">Nenhuma (PV/PM do token)</option>
            {Object.values(c.characters).map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Quadrados</span>
          <Field numeric value={t.size} onCommit={(v) => patch({ size: Math.max(1, Math.min(10, Math.round(v))) })} className="field num w-14" />
        </label>
        <label>
          <span className="label">Borda</span>
          <input type="color" className="field w-12 p-0.5" value={t.color} onChange={(e) => patch({ color: e.target.value })} />
        </label>
      </div>
      {!ch && (
        <div className="grid grid-cols-4 gap-1">
          {(['pv', 'pvMax', 'pm', 'pmMax'] as const).map((k) => (
            <label key={k}>
              <span className="label">{{ pv: 'PV', pvMax: 'PV máx', pm: 'PM', pmMax: 'PM máx' }[k]}</span>
              <Field numeric value={t.bars[k]} onCommit={(v) => setBar(k, v)} className="field num" />
            </label>
          ))}
        </div>
      )}
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={t.showBars} onChange={(e) => patch({ showBars: e.target.checked })} /> Jogadores veem PV e PM
      </label>
      {players.length > 0 && (
        <fieldset>
          <legend className="label">Quem pode mover {ch?.owner ? `(além de ${c.players[ch.owner]?.name ?? 'dono da ficha'})` : ''}</legend>
          <div className="flex flex-wrap gap-x-3">
            {players.map((p) => (
              <label key={p.id} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={t.controlledBy.includes(p.id)}
                  onChange={(e) => patch({ controlledBy: e.target.checked ? [...t.controlledBy, p.id] : t.controlledBy.filter((x) => x !== p.id) })}
                />
                {p.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex flex-wrap gap-1">
        <button className="btn" onClick={changeImage}>Trocar imagem</button>
        <button className="btn" onClick={toInitiative}>Rolar iniciativa</button>
        <button className="btn btn-danger" onClick={() => (dispatch({ type: 'token/remove', id }), onClose())}>Excluir token</button>
      </div>
    </div>
  )
}
