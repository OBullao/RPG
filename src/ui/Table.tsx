import { useEffect, useState } from 'react'
import { snapPoint } from '../core/grid'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch } from '../core/net'
import { GM } from '../core/reducer'
import { newToken } from '../core/rules'
import { getSession, toast, useSession } from '../core/store'
import type { Id } from '../core/types'
import GmSettings from './GmSettings'
import LeftPanel from './LeftPanel'
import { leaveTable } from './Lobby'
import MapView, { viewCenter, type FogSettings, type Tool } from './MapView'
import Sheet from './Sheet'
import TokenInspector from './TokenInspector'

const wide = () => matchMedia('(min-width: 1024px)').matches

export async function createTokenFromFile() {
  const file = await pickFile('image/png,image/jpeg,image/webp')
  if (!file) return
  try {
    const asset = addAsset(await compressImage(file, 256))
    const c = getSession().campaign!
    const p = viewCenter()
    const [x, y] = c.scene.grid.snap ? snapPoint(c.scene.grid, p.x, p.y, 1) : [p.x, p.y]
    const t = newToken(file.name.replace(/\.[^.]+$/, '').slice(0, 30) || 'Token', Math.round(x), Math.round(y), asset)
    dispatch({ type: 'token/upsert', token: t })
    return t.id
  } catch (e) {
    toast((e as Error).message)
  }
}

export default function Table() {
  const isGm = useSession((s) => s.me === GM)
  const [tool, setTool] = useState<Tool>('select')
  const [fog, setFog] = useState<FogSettings>({ mode: 'reveal', kind: 'brush', cells: 2 })
  const [selected, setSelected] = useState<Id | null>(null)
  const [shareRuler, setShareRuler] = useState(true)
  const [left, setLeft] = useState(wide)
  const [right, setRight] = useState(wide)
  const [settings, setSettings] = useState(false)
  const selectedExists = useSession((s) => !!(selected && s.campaign?.tokens[selected]))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'v') setTool('select')
      else if (k === 'r') setTool('ruler')
      else if (k === 'p') setTool('ping')
      else if (k === 'n' && isGm) setTool('fog')
      else if ((e.key === 'Delete' || e.key === 'Backspace') && isGm && selected) {
        dispatch({ type: 'token/remove', id: selected })
        setSelected(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isGm, selected])

  const openSide = (side: 'left' | 'right') => {
    if (side === 'left') setLeft((v) => !v)
    else setRight((v) => !v)
    if (!wide()) side === 'left' ? setRight(false) : setLeft(false) // no celular, um painel por vez
  }

  const tools: [Tool, string, string][] = [
    ['select', 'Mover', 'V'],
    ['ruler', 'Régua', 'R'],
    ['ping', 'Ping', 'P'],
    ...(isGm ? ([['fog', 'Névoa', 'N']] as [Tool, string, string][]) : []),
  ]

  return (
    <div className="h-full flex flex-col">
      <TopBar onSettings={() => setSettings(true)} />
      <div className="relative flex-1 flex min-h-0">
        <aside className={`${left ? 'flex' : 'hidden'} flex-col w-[min(330px,100vw)] shrink-0 border-r border-ferro pillars max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-30 max-lg:shadow-2xl`}>
          <LeftPanel />
        </aside>

        <div className="relative flex-1 min-w-0">
          <MapView tool={tool} fog={fog} selected={selected} onSelect={setSelected} shareRuler={shareRuler} />

          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-start gap-2 pointer-events-none">
            <div className="frame flex flex-wrap gap-1 p-1.5 pointer-events-auto" role="toolbar" aria-label="Ferramentas do mapa">
              {tools.map(([t, label, key]) => (
                <button key={t} className="btn" aria-pressed={tool === t} onClick={() => setTool(t)} title={`${label} (${key})`}>
                  {label}
                </button>
              ))}
              {isGm && (
                <button className="btn" onClick={async () => setSelected((await createTokenFromFile()) ?? null)}>
                  Novo token
                </button>
              )}
            </div>
            {tool === 'ruler' && (
              <div className="frame flex items-center gap-3 px-3 py-1.5 pointer-events-auto text-sm">
                <span className="text-cinza">Arraste para medir em linha reta, ou clique ponto a ponto e dê dois cliques para terminar.</span>
                <label className="flex items-center gap-1.5 whitespace-nowrap">
                  <input type="checkbox" checked={shareRuler} onChange={(e) => setShareRuler(e.target.checked)} /> Mostrar à mesa
                </label>
              </div>
            )}
            {tool === 'fog' && isGm && <FogBar fog={fog} setFog={setFog} />}
          </div>

          {isGm && selected && selectedExists && <TokenInspector id={selected} onClose={() => setSelected(null)} />}

          <button className="btn absolute bottom-3 left-3 max-lg:hidden px-2" onClick={() => openSide('left')} aria-label={left ? 'Esconder painel de dados' : 'Mostrar painel de dados'}>
            {left ? '‹' : '›'}
          </button>
          <button className="btn absolute bottom-3 right-3 max-lg:hidden px-2" onClick={() => openSide('right')} aria-label={right ? 'Esconder ficha' : 'Mostrar ficha'}>
            {right ? '›' : '‹'}
          </button>
        </div>

        <aside className={`${right ? 'flex' : 'hidden'} flex-col w-[min(370px,100vw)] shrink-0 border-l border-ferro pillars max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 max-lg:shadow-2xl`}>
          <Sheet />
        </aside>
      </div>

      <nav className="lg:hidden grid grid-cols-3 border-t border-ferro bg-pedra" aria-label="Painéis">
        <button className="btn border-0" aria-pressed={left} onClick={() => openSide('left')}>Dados</button>
        <button className="btn border-0" aria-pressed={!left && !right} onClick={() => (setLeft(false), setRight(false))}>Mapa</button>
        <button className="btn border-0" aria-pressed={right} onClick={() => openSide('right')}>Ficha</button>
      </nav>

      {settings && isGm && <GmSettings onClose={() => setSettings(false)} />}
    </div>
  )
}

function FogBar({ fog, setFog }: { fog: FogSettings; setFog: (f: FogSettings) => void }) {
  const enabled = useSession((s) => s.campaign!.fog.enabled)
  const ops = useSession((s) => s.campaign!.fog.ops)
  return (
    <div className="frame flex flex-wrap items-center gap-1 p-1.5 pointer-events-auto text-sm">
      <label className="flex items-center gap-1.5 px-2">
        <input type="checkbox" checked={enabled} onChange={(e) => dispatch({ type: 'fog/set', fog: { enabled: e.target.checked, ops } })} /> Névoa ligada
      </label>
      <span className="w-px self-stretch bg-ferro mx-1" />
      {(['reveal', 'hide'] as const).map((m) => (
        <button key={m} className="btn" aria-pressed={fog.mode === m} onClick={() => setFog({ ...fog, mode: m })}>
          {m === 'reveal' ? 'Revelar' : 'Ocultar'}
        </button>
      ))}
      <span className="w-px self-stretch bg-ferro mx-1" />
      {(['brush', 'rect', 'poly'] as const).map((k) => (
        <button key={k} className="btn" aria-pressed={fog.kind === k} onClick={() => setFog({ ...fog, kind: k })}>
          {{ brush: 'Pincel', rect: 'Retângulo', poly: 'Polígono' }[k]}
        </button>
      ))}
      {fog.kind === 'brush' && (
        <label className="flex items-center gap-2 px-2">
          Tamanho
          <input type="range" min={1} max={8} value={fog.cells} onChange={(e) => setFog({ ...fog, cells: Number(e.target.value) })} />
          <span className="num w-4">{fog.cells}</span>
        </label>
      )}
      {fog.kind === 'poly' && <span className="text-cinza px-2">Clique os cantos; dois cliques fecham.</span>}
      <span className="w-px self-stretch bg-ferro mx-1" />
      <button className="btn" onClick={() => dispatch({ type: 'fog/set', fog: { enabled: true, ops: [] } })}>Cobrir tudo</button>
      <button className="btn" onClick={() => dispatch({ type: 'fog/set', fog: { enabled: true, ops: [{ mode: 'reveal', kind: 'rect', points: [-50000, -50000, 50000, 50000] }] } })}>
        Revelar tudo
      </button>
    </div>
  )
}

function TopBar({ onSettings }: { onSettings: () => void }) {
  const c = useSession((s) => s.campaign!)
  const isGm = useSession((s) => s.me === GM)
  const status = useSession((s) => s.status)
  const statusText = useSession((s) => s.statusText)
  const online = useSession((s) => s.online)
  const names = online.map((id) => c.players[id]?.name ?? '?')
  const invite = () => {
    const url = `${location.origin}${location.pathname}?sala=${c.code}`
    navigator.clipboard.writeText(url).then(
      () => toast('Convite copiado. Mande o link para os jogadores.'),
      () => toast(`Convite: ${url}`),
    )
  }
  return (
    <header className="flex items-center gap-3 px-3 h-12 border-b border-ferro bg-pedra shrink-0">
      <h1 className="text-xl truncate">{c.name}</h1>
      <span className="text-cinza text-sm max-sm:hidden">Sala <span className="num tracking-widest text-osso">{c.code}</span></span>
      {isGm && (
        <button className="btn text-sm min-h-7" onClick={invite}>
          Copiar convite
        </button>
      )}
      <span className="text-sm text-cinza truncate max-md:hidden" title={names.join(', ')}>
        {online.length === 0 ? 'Nenhum jogador conectado' : `${online.length} conectado${online.length > 1 ? 's' : ''}: ${names.join(', ')}`}
      </span>
      <span className="flex-1" />
      {status !== 'online' && (
        <span className={`text-sm truncate ${status === 'offline' ? 'text-seiva-claro' : 'text-lamparina'}`} role="status">
          {statusText ?? 'Conectando…'}
        </span>
      )}
      {isGm ? (
        <button className="btn text-sm min-h-8" onClick={onSettings}>
          Configurar mesa
        </button>
      ) : (
        <button className="btn text-sm min-h-8" onClick={() => confirm('Sair da mesa?') && leaveTable()}>
          Sair
        </button>
      )}
    </header>
  )
}
