import { useEffect, useRef, useState } from 'react'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch, undo } from '../core/net'
import { exportFile, lastExport } from '../core/persist'
import { ALL, GM, TOKEN_VIEW, canEditMarker, canMove, canRotate } from '../core/reducer'
import { MARKERS, newToken } from '../core/rules'
import { getSession, setSession, toast, useSession } from '../core/store'
import { DEFAULT_FACING, torchOf, visionRange } from '../core/vision'
import type { Campaign, Id, MarkerKind, MarkerShape } from '../core/types'
import { AudioButton, AudioEngine } from './Audio'
import CritBurst from './CritBurst'
import ActionBar, { AimBanner } from './ActionBar'
import EnemyBar from './EnemyBar'
import GroupPanel from './GroupPanel'
import GmSettings from './GmSettings'
import LevelUp from './LevelUp'
import { HandoutPopup, HandoutsPanel, useUnseenHandouts } from './Handouts'
import LeftPanel from './LeftPanel'
import { leaveTable } from './Lobby'
import MapView, { viewCenter, type FogSettings, type MarkSettings, type TerrainSettings, type Tool, type WallSettings } from './MapView'
import MarkerInspector from './MarkerInspector'
import Sheet from './Sheet'
import TokenInspector from './TokenInspector'
import { ScenesButton } from './Scenes'
import { editCampaign, useEditCampaign } from './useMap'
import { useMapTiles } from './useMapTiles'

const wide = () => matchMedia('(min-width: 1024px)').matches

export async function createTokenFromFile(gmLayer = false) {
  const file = await pickFile('image/png,image/jpeg,image/webp')
  if (!file) return
  try {
    const asset = addAsset(await compressImage(file, 256))
    const { x, y } = viewCenter() // movimento livre: nada de grudar na grade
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
  const [wall, setWall] = useState<WallSettings>({ mode: 'draw' })
  const [terrain, setTerrain] = useState<TerrainSettings>({ kind: 'dificil' })
  const lastScene = useRef<Tool>('fog') // aba Cenário volta para a última ferramenta usada nela
  const viewAs = useSession((s) => s.viewAs)
  const lastTurn = useRef<{ id: Id; facing: number; at: number } | null>(null)
  const [gmLayer, setGmLayer] = useState(false)
  const [selected, setSelected] = useState<Id | null>(null)
  const [group, setGroup] = useState<Id[]>([])
  const [shareRuler, setShareRuler] = useState(true)
  const [left, setLeft] = useState(wide)
  const [right, setRight] = useState(wide)
  const [rightTab, setRightTab] = useState<RightTab>('ficha')
  const [settings, setSettings] = useState(false)
  const unseen = useUnseenHandouts()
  // só o tipo do que está selecionado: a mesa inteira não redesenha a cada mudança da campanha
  const sel = useSession((s) => {
    if (!selected || s.viewAs) return null
    const ec = editCampaign(s)
    const t = ec.tokens[selected]
    if (t) return s.me === GM || canMove(ec, s.me, t) ? 'token' : null
    const m = ec.markers[selected]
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && isGm) return void (e.preventDefault(), undo())
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape') setGroup([])
      const k = e.key.toLowerCase()
      const c = editCampaign()
      const t = selected ? c.tokens[selected] : undefined
      if (k === 'v') setTool('select')
      else if (k === 'r' && (isGm || c.perms.ruler)) setTool('ruler')
      else if (k === 'p' && (isGm || c.perms.ping)) setTool('ping')
      else if (k === 'm' && (isGm || c.perms.markers)) setTool('mark')
      else if (k === 'n' && isGm) setTool('fog')
      else if (k === 'w' && isGm) setTool('wall')
      else if (k === 't' && isGm) setTool('terrain')
      else if ((k === 'q' || k === 'e') && t && c.scene.vision && canRotate(c, getSession().me, t)) {
        // várias teclas seguidas somam, mesmo antes de a resposta do Mestre chegar
        const last = lastTurn.current
        const base = last?.id === t.id && Date.now() - last.at < 1500 ? last.facing : t.facing ?? DEFAULT_FACING
        const facing = base + (k === 'q' ? -15 : 15)
        lastTurn.current = { id: t.id, facing, at: Date.now() }
        dispatch({ type: 'token/patch', id: t.id, patch: { facing } })
      }
      else if (k === 'o' && isGm) setGmLayer((v) => !v)
      else if ((e.key === 'Delete' || e.key === 'Backspace') && isGm && group.length > 1) {
        if (!confirm(`Remover os ${group.length} tokens do mapa?`)) return
        group.forEach((id) => dispatch({ type: 'token/remove', id }))
        setGroup([])
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        if (c.tokens[selected] && isGm) dispatch({ type: 'token/remove', id: selected })
        else if (c.markers[selected] && canEditMarker(getSession().me, c.markers[selected])) dispatch({ type: 'marker/remove', id: selected })
        else return
        setSelected(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isGm, selected, group])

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
    ...((isGm ? [['fog', 'Cenário', 'N']] : []) as [Tool, string, string][]),
  ]
  const sceneTool = SCENE_TOOLS.includes(tool)
  if (sceneTool) lastScene.current = tool

  return (
    <div className="h-full flex flex-col">
      <TopBar onSettings={() => setSettings(true)} />
      <div className="relative flex-1 flex min-h-0">
        <aside className={`${left ? 'flex' : 'hidden'} flex-col w-[330px] max-lg:w-full shrink-0 border-r border-ferro pillars max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-30 max-lg:shadow-2xl`}>
          <LeftPanel />
        </aside>

        <div className="relative flex-1 min-w-0 flex flex-col">
          <div className="relative flex-1 min-h-0">
          <MapView
            tool={tool}
            fog={fog}
            mark={mark}
            wall={wall}
            terrain={terrain}
            gmLayer={gmLayer}
            selected={selected}
            onSelect={setSelected}
            shareRuler={shareRuler}
            group={isGm && !viewAs ? group : []}
            onGroup={setGroup}
            onToolDone={() => setTool('select')}
          />
          {isGm && <MapBanner />}
          <AimBanner />

          <div className="absolute top-2 left-2 right-2 lg:top-3 lg:left-3 lg:right-3 flex flex-wrap items-start gap-2 pointer-events-none">
            <div className="forge flex flex-wrap gap-1 p-1.5 pointer-events-auto max-w-full" role="toolbar" aria-label="Ferramentas do mapa">
              {tools.map(([t, label, key]) => (
                <button
                  key={t}
                  className="btn talisman"
                  aria-pressed={t === 'fog' ? sceneTool : tool === t}
                  onClick={() => setTool(t === 'fog' ? lastScene.current : t)}
                  title={t === 'fog' ? 'Névoa, paredes e portas, terreno e regras de cobertura e flanquear (N)' : `${label} (${key})`}
                >
                  {label}
                </button>
              ))}
              {isGm && (
                <>
                  <span className="w-px self-stretch bg-ferro mx-0.5 shrink-0" />
                  <UndoButton />
                  <button className="btn" onClick={async () => setSelected((await createTokenFromFile(gmLayer)) ?? null)}>
                    Novo token
                  </button>
                  <DarkToggle />
                  <button
                    className="btn"
                    onClick={() => {
                      if (!confirm('Resetar a névoa deste mapa? Some tudo o que os jogadores exploraram e o que você revelou: volta tudo a ficar coberto.')) return
                      dispatch({ type: 'explored/reset' })
                      dispatch({ type: 'fog/set', fog: { enabled: true, ops: [] } })
                    }}
                    title="Apaga a área explorada e cobre o mapa inteiro com névoa de novo"
                  >
                    Resetar névoa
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
              <div className="forge flex items-center gap-3 px-3 py-1.5 pointer-events-auto text-sm">
                <span className="text-cinza max-sm:hidden">Arraste para medir em linha reta, ou clique ponto a ponto e dê dois cliques para terminar.</span>
                <label className="flex items-center gap-1.5 whitespace-nowrap">
                  <input type="checkbox" checked={shareRuler} onChange={(e) => setShareRuler(e.target.checked)} /> Mostrar à mesa
                </label>
              </div>
            )}
            {sceneTool && isGm && (
              <SceneBar tool={tool} setTool={setTool}>
                {tool === 'fog' && <FogBar fog={fog} setFog={setFog} />}
                {tool === 'wall' && <WallBar wall={wall} setWall={setWall} />}
                {tool === 'terrain' && <TerrainBar terrain={terrain} setTerrain={setTerrain} />}
              </SceneBar>
            )}
            {tool === 'calib' && isGm && (
              <div className="forge flex flex-wrap items-center gap-3 px-3 py-1.5 pointer-events-auto text-sm max-w-full">
                <span>
                  Arraste de um canto ao canto oposto de <strong>um</strong> quadradinho desenhado no mapa. Aproxime antes (+) para acertar melhor.
                </span>
                <button className="btn" onClick={() => setTool('select')}>Cancelar</button>
              </div>
            )}
            {tool === 'mark' && <MarkBar mark={mark} setMark={setMark} isGm={isGm} gmLayer={gmLayer} />}
          </div>

          {isGm && !viewAs && group.length > 1 ? (
            <GroupPanel ids={group} onClear={() => setGroup([])} />
          ) : (
            sel === 'token' && selected && <TokenInspector id={selected} onClose={() => setSelected(null)} />
          )}
          {sel === 'marker' && selected && <MarkerInspector id={selected} onClose={() => setSelected(null)} />}

          <button className="btn absolute bottom-3 left-3 max-lg:hidden px-2" onClick={() => openSide('left')} aria-label={left ? 'Esconder painel de dados' : 'Mostrar painel de dados'}>
            {left ? '‹' : '›'}
          </button>
          <button className="btn absolute bottom-3 right-3 max-lg:hidden px-2" onClick={() => openSide('right')} aria-label={right ? 'Esconder ficha' : 'Mostrar ficha'}>
            {right ? '›' : '‹'}
          </button>
          </div>
          {isGm ? <EnemyBar selected={selected} onSelect={setSelected} group={group} onGroup={setGroup} gmLayer={gmLayer} /> : <ActionBar />}
        </div>

        <aside className={`${right ? 'flex' : 'hidden'} flex-col w-[370px] max-lg:w-full shrink-0 border-l border-ferro pillars max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 max-lg:shadow-2xl`}>
          <div className="flex ironbar shrink-0" role="tablist" aria-label="Painel da direita">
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

      <nav className="lg:hidden grid grid-cols-4 border-t border-ferro ironbar" aria-label="Painéis">
        <button className="btn border-0 min-h-11" aria-pressed={left} onClick={() => openSide('left')}>Dados</button>
        <button className="btn border-0 min-h-11" aria-pressed={!left && !right} onClick={() => (setLeft(false), setRight(false))}>Mapa</button>
        <button className="btn border-0 min-h-11" aria-pressed={right && rightTab === 'ficha'} onClick={() => (right && rightTab === 'ficha' ? setRight(false) : openRight('ficha'))}>Ficha</button>
        <button className="btn border-0 min-h-11" aria-pressed={right && rightTab === 'pistas'} onClick={() => (right && rightTab === 'pistas' ? setRight(false) : openRight('pistas'))}>
          Pistas{unseen > 0 && <span className="text-lamparina num"> {unseen}</span>}
        </button>
      </nav>

      {settings && isGm && <GmSettings onClose={() => setSettings(false)} onCalibrate={() => (setSettings(false), setTool('calib'))} />}
      {isGm && <MapTiles />}
      <AudioEngine />
      <CritBurst />
      <LevelUp />
      {!isGm && <HandoutPopup />}
    </div>
  )
}

/** Mestre: corta os mapas em pedaços (componente à parte para não redesenhar a mesa inteira). */
function MapTiles() {
  useMapTiles()
  return null
}

/** Iluminado ou Mapa escuro, para o mapa que você está mexendo. Escurecer liga o cone de visão (sem ele não há o que escurecer). */
function DarkToggle() {
  const scene = useEditCampaign().scene
  const toggle = () => {
    if (scene.dark) return dispatch({ type: 'scene/patch', patch: { dark: false } })
    dispatch({ type: 'scene/patch', patch: { dark: true, vision: true } })
    if (!scene.vision) toast('Cone de visão ligado neste mapa: no escuro, quem não tem visão no escuro fica com 20% do alcance.')
  }
  return (
    <button className="btn" aria-pressed={!!scene.dark} onClick={toggle} title="Alterna este mapa entre iluminado e escuro">
      {scene.dark ? '☾ Escuro' : '☀ Iluminado'}
    </button>
  )
}

function UndoButton() {
  const n = useSession((s) => s.undos ?? 0)
  return (
    <button className="btn px-2" onClick={undo} disabled={!n} title="Desfazer a última coisa que você mexeu (Ctrl+Z)" aria-label="Desfazer (Ctrl+Z)">
      ↶
    </button>
  )
}

/** Lembrete de cópia: depois de meia hora mexendo sem baixar o .json, o botão acende. */
function BackupButton() {
  const c = useSession((s) => s.campaign!)
  const [, tick] = useState(0)
  const [since] = useState(() => Date.now())
  useEffect(() => {
    const i = setInterval(() => tick((n) => n + 1), 60_000)
    return () => clearInterval(i)
  }, [])
  const due = Date.now() - Math.max(lastExport(c.id), since) > 30 * 60_000
  return (
    <button
      className={`btn ${due ? 'btn-lamp' : ''}`}
      onClick={() => (exportFile(getSession().campaign!, getSession().assets), tick((n) => n + 1))}
      title="Baixa a campanha inteira num arquivo .json. Guarde no seu PC: se o navegador for limpo, é com ele que você volta."
    >
      {due ? 'Baixar cópia ●' : 'Baixar cópia'}
    </button>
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
    <div className="forge flex flex-wrap items-center gap-1 p-1.5 pointer-events-auto text-sm max-w-full">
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

/** Aviso no topo do mapa quando o Mestre não está vendo o mapa ao vivo do jeito normal. */
function MapBanner() {
  const c = useSession((s) => s.campaign!)
  const edit = useSession((s) => s.editScene)
  const viewAs = useSession((s) => s.viewAs)
  const ec = useEditCampaign()
  const editing = edit && edit !== c.sceneId ? c.scenes[edit] : undefined
  if (!editing && !viewAs) return null
  const eyes = viewAs?.startsWith(TOKEN_VIEW) ? ec.tokens[viewAs.slice(TOKEN_VIEW.length)] : undefined
  const who = viewAs === ALL ? 'todos os jogadores juntos' : eyes ? `os olhos de ${eyes.name}` : playerLabel(c, viewAs ?? '')
  // pelos olhos de um token: de onde vem a visão e quanto ele enxerga agora (para conferir de relance)
  const eyesSheet = eyes?.characterId ? ec.characters[eyes.characterId] : undefined
  const eyesInfo = eyes && (() => {
    const sc = ec.scene
    if (!sc.vision) return 'Cone de visão desligado neste mapa: ele vê tudo o que a névoa não cobre.'
    const fmt = (m: number) => `${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m`
    const dark = eyesSheet ? eyesSheet.darkvision : eyes.darkvision
    const torch = torchOf(ec, eyes)
    const why = !sc.dark ? 'Mapa iluminado' : dark ? 'Mapa escuro, com visão no escuro' : torch ? `Mapa escuro, segurando tocha de ${fmt(torch)}` : 'Mapa escuro, sem visão no escuro e sem tocha'
    return `${why}: enxerga ${fmt(visionRange(ec, eyes))} no cone, mais 0,5 quadrado em volta.`
  })()
  return (
    <div className="absolute bottom-14 lg:bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col gap-2 items-center w-[min(560px,calc(100%-24px))] pointer-events-none">
      {viewAs && (
        <div className="frame lit flex flex-wrap items-center justify-center gap-2 px-3 py-2 text-sm pointer-events-auto" role="status">
          <span>Você está vendo {eyes ? 'por' : 'como'} <strong>{who}</strong>{editing ? ` no mapa “${editing.name}”` : ''}.</span>
          <button className="btn min-h-7" onClick={() => setSession({ viewAs: undefined })}>Voltar à visão do Mestre</button>
          {eyes && (
            <span className="w-full text-center text-xs text-cinza">
              {eyesInfo}{' '}
              {eyesSheet ? (
                <>
                  Valores da ficha “{eyesSheet.name}”{eyesSheet.npc ? ' (NPC)' : ''}.{' '}
                  <button className="underline text-lamparina" onClick={() => setSession({ charId: eyesSheet.id })}>Abrir essa ficha</button>
                </>
              ) : (
                'Token sem ficha ligada: valem a visão no escuro e a tocha do painel do token.'
              )}
            </span>
          )}
        </div>
      )}
      {editing && (
        <div className="frame flex flex-wrap items-center justify-center gap-2 px-3 py-2 text-sm pointer-events-auto border-lodo-claro" role="status">
          <span>Preparando “{editing.name}”. Os jogadores continuam vendo “{c.sceneName}”.</span>
          <button className="btn btn-lamp min-h-7" onClick={() => (dispatch({ type: 'scenes/activate', id: editing.id }), setSession({ editScene: undefined }))}>
            Mostrar aos jogadores
          </button>
          <button className="btn min-h-7" onClick={() => setSession({ editScene: undefined, viewAs: undefined })}>Voltar ao mapa ao vivo</button>
        </div>
      )}
    </div>
  )
}

const SCENE_TOOLS: Tool[] = ['fog', 'wall', 'terrain']

/**
 * Aba Cenário (antes Névoa e Visão): névoa, paredes e portas, terreno pintado e as regras de combate que dependem do mapa.
 * Em cima, as divisórias e as chaves gerais; embaixo, as ferramentas da divisória aberta.
 */
function SceneBar({ tool, setTool, children }: { tool: Tool; setTool: (t: Tool) => void; children: React.ReactNode }) {
  const c = useEditCampaign()
  const live = useSession((s) => s.campaign!)
  const tabs: [Tool, string, string][] = [
    ['fog', 'Névoa', 'N'],
    ['wall', 'Paredes e portas', 'W'],
    ['terrain', 'Terreno', 'T'],
  ]
  return (
    <div className="frame flex flex-col gap-1 p-1.5 pointer-events-auto max-w-full text-sm">
      <div className="flex flex-wrap items-center gap-1 max-w-full">
        <div className="flex gap-1" role="tablist" aria-label="Partes do cenário">
          {tabs.map(([t, label, key]) => (
            <button key={t} role="tab" aria-selected={tool === t} className="btn" onClick={() => setTool(t)} title={`${label} (${key})`}>
              {label}
            </button>
          ))}
        </div>
        <span className="w-px self-stretch bg-ferro mx-1" />
        <label className="flex items-center gap-1.5 px-1.5">
          <input type="checkbox" checked={c.fog.enabled} onChange={(e) => dispatch({ type: 'fog/set', fog: { enabled: e.target.checked, ops: c.fog.ops } })} /> Névoa ligada
        </label>
        <label className="flex items-center gap-1.5 px-1.5">
          <input type="checkbox" checked={!!c.scene.vision} onChange={(e) => dispatch({ type: 'scene/patch', patch: { vision: e.target.checked } })} /> Cone de visão
        </label>
        <label className="flex items-center gap-1.5 px-1.5" title="Quem não tem visão no escuro fica com 20% do alcance; a tocha ilumina até o alcance dela">
          <input type="checkbox" checked={!!c.scene.dark} onChange={(e) => dispatch({ type: 'scene/patch', patch: { dark: e.target.checked } })} /> Mapa escuro
        </label>
        <span className="w-px self-stretch bg-ferro mx-1" />
        <label className="flex items-center gap-1.5 px-1.5" title="Obstáculo, criatura ou terreno de cobertura entre quem ataca e o alvo: +5 na Defesa do alvo. Parede no caminho inteiro sempre impede o ataque.">
          <input type="checkbox" checked={!live.noCover} onChange={(e) => dispatch({ type: 'campaign/patch', patch: { noCover: !e.target.checked } })} /> Cobertura (+5 na Defesa)
        </label>
        <label className="flex items-center gap-1.5 px-1.5" title="Atacar corpo a corpo com um aliado também em corpo a corpo do lado oposto do alvo: +2 no ataque. Não vale à distância.">
          <input type="checkbox" checked={!live.noFlank} onChange={(e) => dispatch({ type: 'campaign/patch', patch: { noFlank: !e.target.checked } })} /> Flanquear (+2 corpo a corpo)
        </label>
      </div>
      <div className="h-px bg-ferro" />
      {children}
    </div>
  )
}

const TERRAIN_KINDS: [TerrainSettings['kind'], string, string][] = [
  ['dificil', 'Terreno difícil', 'Mata fechada, escombros, neve funda: andar custa o dobro (cada quadrado conta 3 m).'],
  ['agua', 'Água', 'Conta como terreno difícil para andar. Nadar pede teste de Atletismo (a penalidade de armadura conta).'],
  ['cobertura', 'Cobertura', 'Caixotes, muro baixo, carroça: quem está atrás ganha +5 na Defesa contra ataques que passam por aqui. Não tapa a visão.'],
  ['apagar', 'Apagar', 'Arraste sobre o terreno pintado para apagar.'],
]

function TerrainBar({ terrain, setTerrain }: { terrain: TerrainSettings; setTerrain: (t: TerrainSettings) => void }) {
  const c = useEditCampaign()
  const n = Object.keys(c.scene.terrain ?? {}).length
  return (
    <div className="flex flex-wrap items-center gap-1 max-w-full">
      {TERRAIN_KINDS.map(([k, label, hint]) => (
        <button key={k} className="btn" aria-pressed={terrain.kind === k} onClick={() => setTerrain({ kind: k })} title={hint}>
          {k !== 'apagar' && <span className={`terrain-swatch terrain-${k}`} aria-hidden />}
          {label}
        </button>
      ))}
      {n > 0 && (
        <button className="btn btn-danger" onClick={() => confirm(`Apagar os ${n} quadrados de terreno deste mapa?`) && dispatch({ type: 'scene/patch', patch: { terrain: {} } })}>
          Apagar todo o terreno
        </button>
      )}
      <span className="text-cinza px-2">Clique ou arraste pelos quadrados. {TERRAIN_KINDS.find(([k]) => k === terrain.kind)?.[2]}</span>
    </div>
  )
}

function WallBar({ wall, setWall }: { wall: WallSettings; setWall: (w: WallSettings) => void }) {
  const c = useEditCampaign()
  return (
    <div className="flex flex-wrap items-center gap-1 max-w-full">
      <button className="btn" aria-pressed={wall.mode === 'draw'} onClick={() => setWall({ mode: 'draw' })}>Desenhar paredes</button>
      <button className="btn" aria-pressed={wall.mode === 'door'} onClick={() => setWall({ mode: 'door' })} title="Porta: um trecho que você abre e fecha com um clique (ferramenta Mover)">Pôr porta</button>
      <button className="btn" aria-pressed={wall.mode === 'erase'} onClick={() => setWall({ mode: 'erase' })}>Apagar parede ou porta</button>
      {c.walls.length > 0 && (
        <button className="btn btn-danger" onClick={() => confirm(`Apagar as ${c.walls.length} paredes deste mapa?`) && dispatch({ type: 'wall/set', walls: [] })}>
          Apagar todas
        </button>
      )}
      <span className="text-cinza px-2">
        {wall.mode === 'draw'
          ? 'Clique ponto a ponto; dois cliques terminam. Só você vê as paredes.'
          : wall.mode === 'door'
            ? 'Clique numa ponta e depois na outra. Para abrir e fechar, use Mover e clique no quadradinho da porta.'
            : 'Clique numa parede ou porta para apagar.'}
      </span>
    </div>
  )
}

function FogBar({ fog, setFog }: { fog: FogSettings; setFog: (f: FogSettings) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1 max-w-full">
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
      {fog.mode === 'hide' && <span className="text-cinza px-2">Cobrir também apaga o que os jogadores já tinham explorado ali.</span>}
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
  const invite = () => {
    const url = `${location.origin}${location.pathname}?sala=${c.code}`
    navigator.clipboard.writeText(url).then(
      () => toast('Convite copiado. Mande o link para os jogadores.'),
      () => toast(`Convite: ${url}`),
    )
  }
  return (
    <header className="flex items-center gap-2 sm:gap-3 px-3 h-12 ironbar shrink-0 relative z-20">
      <h1 className="text-xl truncate min-w-0">{c.name}</h1>
      <span className="text-cinza text-sm max-sm:hidden">Sala <span className="num tracking-widest text-osso">{c.code}</span></span>
      {isGm && (
        <button className="btn text-sm min-h-7 max-sm:px-2" onClick={invite}>
          <span className="max-sm:hidden">Copiar convite</span>
          <span className="sm:hidden">Convite</span>
        </button>
      )}
      <span className="flex-1" />
      <ViewSelect />
      <span className="flex-1" />
      {status !== 'online' && (
        <span className={`text-sm truncate ${status === 'offline' ? 'text-seiva-claro' : 'text-lamparina'}`} role="status">
          {statusText ?? 'Conectando…'}
        </span>
      )}
      <AudioButton />
      {isGm && <BackupButton />}
      {isGm && <ScenesButton />}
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

/** Nome que aparece para cada jogador: o personagem dele e a classe ("Kaelen (Arcanista)"); sem ficha, o token dele; sem token, o nome do jogador. */
function playerLabel(c: Campaign, pid: string) {
  const ch = Object.values(c.characters).find((x) => x.owner === pid && !x.npc)
  if (ch) return ch.className ? `${ch.name} (${ch.className})` : ch.name
  return Object.values(c.tokens).find((t) => t.controlledBy.includes(pid))?.name ?? c.players[pid]?.name ?? 'jogador'
}

/** Seletor de visão: o Mestre escolhe um jogador e passa a ver o mapa exatamente como ele vê. */
function ViewSelect() {
  const c = useSession((s) => s.campaign!)
  const online = useSession((s) => s.online)
  const isGm = useSession((s) => s.me === GM)
  const viewAs = useSession((s) => s.viewAs)
  const list = Object.values(c.players)
  const ordered = [...list.filter((p) => online.includes(p.id)), ...list.filter((p) => !online.includes(p.id))].slice(0, 10)
  const tokens = Object.values(useEditCampaign().tokens).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }))
  const icon = (
    <svg viewBox="0 0 24 24" className="w-5 h-5 text-cinza shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.7.8 2.7 2.5 3 5.2" />
    </svg>
  )
  if (!isGm)
    return (
      <span className="flex items-center gap-1.5 text-sm text-cinza" title="Jogadores conectados">
        {icon}
        <span className="num">{online.length}/10</span>
      </span>
    )
  return (
    <label className="flex items-center gap-1.5" title="Ver o mapa como um jogador vê">
      {icon}
      <select
        className={`field min-h-8 py-0 w-auto max-w-52 text-sm ${viewAs ? 'lit text-lamparina' : ''}`}
        value={viewAs && (!viewAs.startsWith(TOKEN_VIEW) || tokens.some((t) => TOKEN_VIEW + t.id === viewAs)) ? viewAs : GM}
        onChange={(e) => setSession({ viewAs: e.target.value === GM ? undefined : e.target.value })}
        aria-label="Ver o mapa como"
      >
        <option value={GM}>Mestre (Arquiteto)</option>
        {Array.from({ length: 10 }, (_, i) => {
          const p = ordered[i]
          if (!p)
            return (
              <option key={i} disabled>
                Slot {i + 1} (Livre) ○
              </option>
            )
          return (
            <option key={p.id} value={p.id}>
              {playerLabel(c, p.id)} {online.includes(p.id) ? '●' : '○'}
            </option>
          )
        })}
        {list.length > 1 && <option value={ALL}>Todos os jogadores juntos</option>}
        {tokens.length > 0 && (
          <optgroup label="Pelos olhos de um token">
            {tokens.map((t) => (
              <option key={t.id} value={TOKEN_VIEW + t.id}>
                {t.name}
                {t.layer === 'gm' ? ' (oculto)' : ''}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </label>
  )
}
