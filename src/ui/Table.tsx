import { useEffect, useState } from 'react'
import { snapPoint } from '../core/grid'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch } from '../core/net'
import { GM, canEditMarker, canMove } from '../core/reducer'
import { MARKERS, newToken } from '../core/rules'
import { getSession, toast, useSession } from '../core/store'
import type { Id, MarkerKind, MarkerShape } from '../core/types'
import { AudioButton, AudioEngine } from './Audio'
import GmSettings from './GmSettings'
import { HandoutPopup, HandoutsPanel, useUnseenHandouts } from './Handouts'
import LeftPanel from './LeftPanel'
import { leaveTable } from './Lobby'
import MapView, { viewCenter, type FogSettings, type MarkSettings, type Tool } from './MapView'
import MarkerInspector from './MarkerInspector'
import Sheet from './Sheet'
import TokenInspector from './TokenInspector'

const wide = () => matchMedia('(min-width: 1024px)').matches

export async function createTokenFromFile(gmLayer = false) {
  const file = await pickFile('image/png,image/jpeg,image/webp')
  if (!file) return
  try {
    const asset = addAsset(await compressImage(file, 256))
    const c = getSession().campaign!
    const p = viewCenter()
    const [x, y] = c.scene.grid.snap ? snapPoint(c.scene.grid, p.x, p.y, 1) : [p.x, p.y]
    const t = { ...newToken(file.name.replace(/\.[^.]+$/, '').slice(0, 30) || 'Token', Math.round(x), Math.round(y), asset), layer: gmLayer ? ('gm' as const) : undefined }
    dispatch({ type: 'token/upsert', token: t })
    return t.id
  } catch (e) {
    toast((e as Error).message)
  }
}

type RightTab = 'ficha' | 'pistas' | 'notas'

export default function Table() {
  const isGm = useSession((s) => s.me === GM)
  const perms = useSession((s) => s.campaign!.perms)
  const [tool, setTool] = useState<Tool>('select')
  const [fog, setFog] = useState<FogSettings>({ mode: 'reveal', kind: 'brush', cells: 2 })
  const [mark, setMark] = useState<MarkSettings>({ kind: 'fogo', shape: 'circle' })
  const [gmLayer, setGmLayer] = useState(false)
  const [selected, setSelected] = useState<Id | null>(null)
  const [shareRuler, setShareRuler] = useState(true)
  const [left, setLeft] = useState(wide)
  const [right, setRight] = useState(wide)
  const [rightTab, setRightTab] = useState<RightTab>('ficha')
  const [settings, setSettings] = useState(false)
  const unseen = useUnseenHandouts()
  const sel = useSession((s) => {
    const c = s.campaign!
    if (!selected) return null
    const t = c.tokens[selected]
    if (t) return isGm || canMove(c, s.me, t) ? 'token' : null
    const m = c.markers[selected]
    if (m) return canEditMarker(s.me, m) ? 'marker' : null
    return null
  })

  // ferramenta que o Mestre desligou volta para Mover
  useEffect(() => {
    if (isGm) return
    if ((tool === 'ping' && !perms.ping) || (tool === 'ruler' && !perms.ruler) || (tool === 'mark' && !perms.markers)) setTool('select')
  }, [isGm, tool, perms])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      const c = getSession().campaign!
      if (k === 'v') setTool('select')
      else if (k === 'r' && (isGm || c.perms.ruler)) setTool('ruler')
      else if (k === 'p' && (isGm || c.perms.ping)) setTool('ping')
      else if (k === 'm' && (isGm || c.perms.markers)) setTool('mark')
      else if (k === 'n' && isGm) setTool('fog')
      else if (k === 'o' && isGm) setGmLayer((v) => !v)
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        if (c.tokens[selected] && isGm) dispatch({ type: 'token/remove', id: selected })
        else if (c.markers[selected] && canEditMarker(getSession().me, c.markers[selected])) dispatch({ type: 'marker/remove', id: selected })
        else return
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
  const openRight = (tab: RightTab) => {
    setRightTab(tab)
    setRight(true)
    if (!wide()) setLeft(false)
  }

  const tools: [Tool, string, string][] = [
    ['select', 'Mover', 'V'],
    ...((isGm || perms.ruler ? [['ruler', 'Régua', 'R']] : []) as [Tool, string, string][]),
    ...((isGm || perms.ping ? [['ping', 'Ping', 'P']] : []) as [Tool, string, string][]),
    ...((isGm || perms.markers ? [['mark', 'Marcar', 'M']] : []) as [Tool, string, string][]),
    ...((isGm ? [['fog', 'Névoa', 'N']] : []) as [Tool, string, string][]),
  ]

  return (
    <div className="h-full flex flex-col">
      <TopBar onSettings={() => setSettings(true)} />
      <div className="relative flex-1 flex min-h-0">
        <aside className={`${left ? 'flex' : 'hidden'} flex-col w-[330px] max-lg:w-full shrink-0 border-r border-ferro pillars max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-30 max-lg:shadow-2xl`}>
          <LeftPanel />
        </aside>

        <div className="relative flex-1 min-w-0">
          <MapView tool={tool} fog={fog} mark={mark} gmLayer={gmLayer} selected={selected} onSelect={setSelected} shareRuler={shareRuler} />

          <div className="absolute top-2 left-2 right-2 lg:top-3 lg:left-3 lg:right-3 flex flex-wrap items-start gap-2 pointer-events-none">
            <div className="frame flex gap-1 p-1.5 pointer-events-auto max-w-full overflow-x-auto" role="toolbar" aria-label="Ferramentas do mapa">
              {tools.map(([t, label, key]) => (
                <button key={t} className="btn" aria-pressed={tool === t} onClick={() => setTool(t)} title={`${label} (${key})`}>
                  {label}
                </button>
              ))}
              {isGm && (
                <>
                  <span className="w-px self-stretch bg-ferro mx-0.5 shrink-0" />
                  <button className="btn" onClick={async () => setSelected((await createTokenFromFile(gmLayer)) ?? null)}>
                    Novo token
                  </button>
                  <button
                    className="btn"
                    aria-pressed={gmLayer}
                    onClick={() => setGmLayer(!gmLayer)}
                    title="O que você criar com isto ligado fica só para você: os jogadores nem recebem. (O)"
                  >
                    {gmLayer ? 'Camada do Mestre' : 'Camada da mesa'}
                  </button>
                </>
              )}
            </div>
            {tool === 'ruler' && (
              <div className="frame flex items-center gap-3 px-3 py-1.5 pointer-events-auto text-sm">
                <span className="text-cinza max-sm:hidden">Arraste para medir em linha reta, ou clique ponto a ponto e dê dois cliques para terminar.</span>
                <label className="flex items-center gap-1.5 whitespace-nowrap">
                  <input type="checkbox" checked={shareRuler} onChange={(e) => setShareRuler(e.target.checked)} /> Mostrar à mesa
                </label>
              </div>
            )}
            {tool === 'fog' && isGm && <FogBar fog={fog} setFog={setFog} />}
            {tool === 'mark' && <MarkBar mark={mark} setMark={setMark} isGm={isGm} gmLayer={gmLayer} />}
          </div>

          {sel === 'token' && selected && <TokenInspector id={selected} onClose={() => setSelected(null)} />}
          {sel === 'marker' && selected && <MarkerInspector id={selected} onClose={() => setSelected(null)} />}

          <button className="btn absolute bottom-3 left-3 max-lg:hidden px-2" onClick={() => openSide('left')} aria-label={left ? 'Esconder painel de dados' : 'Mostrar painel de dados'}>
            {left ? '‹' : '›'}
          </button>
          <button className="btn absolute bottom-3 right-3 max-lg:hidden px-2" onClick={() => openSide('right')} aria-label={right ? 'Esconder ficha' : 'Mostrar ficha'}>
            {right ? '›' : '‹'}
          </button>
        </div>

        <aside className={`${right ? 'flex' : 'hidden'} flex-col w-[370px] max-lg:w-full shrink-0 border-l border-ferro pillars max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 max-lg:shadow-2xl`}>
          <div className="flex border-b border-ferro bg-pedra shrink-0" role="tablist" aria-label="Painel da direita">
            {(
              [
                ['ficha', 'Ficha'],
                ['pistas', unseen > 0 ? `Pistas (${unseen})` : 'Pistas'],
                ...(isGm ? [['notas', 'Notas do Mestre']] : []),
              ] as [RightTab, string][]
            ).map(([t, label]) => (
              <button
                key={t}
                role="tab"
                aria-selected={rightTab === t}
                className={`flex-1 py-2 text-sm border-b-2 ${rightTab === t ? 'border-lamparina text-lamparina' : 'border-transparent text-cinza hover:text-osso'}`}
                onClick={() => setRightTab(t)}
              >
                {label}
              </button>
            ))}
          </div>
          {rightTab === 'ficha' ? <Sheet /> : rightTab === 'pistas' ? <HandoutsPanel /> : <GmNotes />}
        </aside>
      </div>

      <nav className="lg:hidden grid grid-cols-4 border-t border-ferro bg-pedra" aria-label="Painéis">
        <button className="btn border-0 min-h-11" aria-pressed={left} onClick={() => openSide('left')}>Dados</button>
        <button className="btn border-0 min-h-11" aria-pressed={!left && !right} onClick={() => (setLeft(false), setRight(false))}>Mapa</button>
        <button className="btn border-0 min-h-11" aria-pressed={right && rightTab === 'ficha'} onClick={() => (right && rightTab === 'ficha' ? setRight(false) : openRight('ficha'))}>Ficha</button>
        <button className="btn border-0 min-h-11" aria-pressed={right && rightTab === 'pistas'} onClick={() => (right && rightTab === 'pistas' ? setRight(false) : openRight('pistas'))}>
          Pistas{unseen > 0 && <span className="text-lamparina num"> {unseen}</span>}
        </button>
      </nav>

      {settings && isGm && <GmSettings onClose={() => setSettings(false)} />}
      <AudioEngine />
      {!isGm && <HandoutPopup />}
    </div>
  )
}

const SHAPES: [MarkerShape, string][] = [
  ['circle', 'Círculo'],
  ['cone', 'Cone'],
  ['line', 'Linha'],
  ['square', 'Quadrado'],
]

function MarkBar({ mark, setMark, isGm, gmLayer }: { mark: MarkSettings; setMark: (m: MarkSettings) => void; isGm: boolean; gmLayer: boolean }) {
  return (
    <div className="frame flex flex-wrap items-center gap-1 p-1.5 pointer-events-auto text-sm max-w-full">
      {(Object.entries(MARKERS) as [MarkerKind, (typeof MARKERS)[MarkerKind]][]).map(([k, d]) => (
        <button key={k} className="btn px-2" aria-pressed={mark.kind === k} onClick={() => setMark({ ...mark, kind: k })}>
          <span className="inline-block w-3 h-3 border border-ferro-claro" style={{ background: d.color }} aria-hidden="true" />
          {d.name}
        </button>
      ))}
      <span className="w-px self-stretch bg-ferro mx-1" />
      {SHAPES.map(([s, label]) => (
        <button key={s} className="btn px-2" aria-pressed={mark.shape === s} onClick={() => setMark({ ...mark, shape: s })}>
          {label}
        </button>
      ))}
      <span className="text-cinza px-2">
        Arraste no mapa.{' '}
        {isGm && (gmLayer || mark.kind === 'armadilha') ? 'Este fica só para você.' : isGm ? 'Todos veem.' : 'Você pode mover e apagar os seus.'}
      </span>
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

/** Caderno secreto do Mestre: nunca sai deste computador. */
function GmNotes() {
  const text = useSession((s) => s.campaign!.gmNotes ?? '')
  const [v, setV] = useState(text)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setV(text)
  }, [text, focused])
  return (
    <div className="flex-1 min-h-0 flex flex-col p-3 gap-2">
      <p className="text-sm text-cinza">Só você vê. Bom para o roteiro da sessão, segredos dos NPCs e o que os jogadores ainda não descobriram.</p>
      <textarea
        className="field flex-1 min-h-40 resize-none leading-relaxed"
        value={v}
        onFocus={() => setFocused(true)}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          setFocused(false)
          if (v !== text) dispatch({ type: 'gmNotes/set', text: v })
        }}
        aria-label="Notas do Mestre"
        placeholder="Anotações da campanha…"
      />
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
    <header className="flex items-center gap-2 sm:gap-3 px-3 h-12 border-b border-ferro bg-pedra shrink-0">
      <h1 className="text-xl truncate min-w-0">{c.name}</h1>
      <span className="text-cinza text-sm max-sm:hidden">Sala <span className="num tracking-widest text-osso">{c.code}</span></span>
      {isGm && (
        <button className="btn text-sm min-h-7 max-sm:px-2" onClick={invite}>
          <span className="max-sm:hidden">Copiar convite</span>
          <span className="sm:hidden">Convite</span>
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
      <AudioButton />
      {isGm ? (
        <button className="btn text-sm min-h-8 max-sm:px-2" onClick={onSettings}>
          <span className="max-sm:hidden">Configurar mesa</span>
          <span className="sm:hidden">Mesa</span>
        </button>
      ) : (
        <button className="btn text-sm min-h-8" onClick={() => confirm('Sair da mesa?') && leaveTable()}>
          Sair
        </button>
      )}
    </header>
  )
}
