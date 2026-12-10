import { useEffect, useRef, useState } from 'react'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch } from '../core/net'
import { activeData } from '../core/reducer'
import { newScene, uid } from '../core/rules'
import { setSession, toast, useSession } from '../core/store'
import type { SceneData } from '../core/types'
import { Field } from './ui'

/** Botão "Mapas" da barra de cima: biblioteca de mapas pré-montados do Mestre. */
export function ScenesButton() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button className="btn text-sm min-h-8 max-sm:px-2" aria-expanded={open} aria-pressed={open} onClick={() => setOpen(!open)}>
        Mapas
      </button>
      {open && <ScenesPanel onDone={() => setOpen(false)} />}
    </div>
  )
}

function ScenesPanel({ onDone }: { onDone: () => void }) {
  const c = useSession((s) => s.campaign!)
  const assets = useSession((s) => s.assets)
  const edit = useSession((s) => s.editScene) ?? c.sceneId
  const list: SceneData[] = [activeData(c), ...Object.values(c.scenes).sort((a, b) => a.name.localeCompare(b.name))]
  const current = list.find((d) => d.id === edit) ?? list[0]

  const open = (id: string) => {
    setSession({ editScene: id === c.sceneId ? undefined : id, viewAs: undefined })
    onDone()
  }
  const show = (id: string) => {
    dispatch({ type: 'scenes/activate', id })
    setSession({ editScene: undefined })
    toast('Mapa mostrado aos jogadores.')
    onDone()
  }
  const add = (d: SceneData) => {
    dispatch({ type: 'scenes/add', data: d })
    setSession({ editScene: d.id, viewAs: undefined })
    toast('Mapa criado. Prepare do seu jeito; os jogadores só veem quando você clicar em “Mostrar aos jogadores”.')
    onDone()
  }
  const fromImage = async () => {
    const f = await pickFile('image/png,image/jpeg,image/webp')
    if (!f) return
    try {
      const asset = addAsset(await compressImage(f, 4096))
      add(newScene(f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Novo mapa', current.scene.grid, asset))
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const duplicate = (d: SceneData) => {
    const reId = <T extends { id: string }>(rec: Record<string, T>, p: string) =>
      Object.fromEntries(
        Object.values(rec).map((x) => {
          const id = uid(p)
          return [id, { ...x, id }]
        }),
      )
    add({ ...d, id: uid('s_'), name: `${d.name} (cópia)`, tokens: reId(d.tokens, 't_'), markers: reId(d.markers, 'm_'), explored: {} })
  }

  return (
    <div className="frame absolute right-0 top-full mt-2 z-40 w-[min(420px,calc(100vw-24px))] max-h-[75vh] overflow-y-auto p-3 flex flex-col gap-2 shadow-2xl" role="dialog" aria-label="Mapas pré-montados">
      <h2 className="text-lg">Mapas</h2>
      <p className="text-xs text-cinza">Cada mapa guarda imagem, grade, tokens, marcadores, névoa e paredes. Prepare antes e mostre na hora.</p>
      <ul className="flex flex-col gap-1.5">
        {list.map((d) => {
          const live = d.id === c.sceneId
          const editing = d.id === edit
          const img = d.scene.mapAsset ? assets[d.scene.mapAsset] : undefined
          return (
            <li key={d.id} className={`border p-2 flex gap-2 items-center ${live ? 'lit' : editing ? 'border-lodo-claro' : 'border-ferro'}`}>
              <div className="w-16 h-11 shrink-0 bg-abismo border border-ferro overflow-hidden">
                {img && <img src={img} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <Field value={d.name} onCommit={(name) => name.trim() && dispatch({ type: 'scene/rename', name: name.trim(), scene: d.id })} className="field min-h-7 py-0" aria-label="Nome do mapa" />
                <div className="flex flex-wrap gap-1 mt-1 text-xs items-center">
                  {live && <span className="text-lamparina">Ao vivo</span>}
                  {editing && !live && <span className="text-lodo-claro">Aberto para preparar</span>}
                  {!editing && <button className="btn min-h-6 px-2" onClick={() => open(d.id)}>{live ? 'Voltar a este' : 'Preparar'}</button>}
                  {!live && <button className="btn btn-lamp min-h-6 px-2" onClick={() => show(d.id)}>Mostrar aos jogadores</button>}
                  <button
                    className="btn min-h-6 px-2"
                    aria-pressed={!!d.scene.dark}
                    onClick={() => dispatch({ type: 'scene/patch', scene: d.id, patch: d.scene.dark ? { dark: false } : { dark: true, vision: true } })}
                    title="Alterna este mapa entre iluminado e escuro"
                  >
                    {d.scene.dark ? '☾ Escuro' : '☀ Iluminado'}
                  </button>
                  <button className="btn min-h-6 px-2" onClick={() => duplicate(d)}>Duplicar</button>
                  {!live && (
                    <button className="btn btn-danger min-h-6 px-2" onClick={() => confirm(`Excluir o mapa “${d.name}”? Isso não tem volta.`) && (edit === d.id && setSession({ editScene: undefined }), dispatch({ type: 'scenes/remove', id: d.id }))}>
                      Excluir
                    </button>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-lamp" onClick={fromImage}>Novo mapa (imagem)</button>
        <button className="btn" onClick={() => add(newScene(`Mapa ${list.length + 1}`, current.scene.grid))}>Novo mapa vazio</button>
      </div>
    </div>
  )
}
