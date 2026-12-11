import Konva from 'konva'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Circle, Group, Image as KImage, Label, Layer, Line, Rect, Shape, Stage, Tag, Text, Wedge } from 'react-konva'
import { cellOf, hexCenter, markerText, metersText, pathCells, snapMarker, terrainExtra } from '../core/grid'
import { aimAt, aimLabel, aimProblem, reachOf } from '../core/aim'
import { dispatch, intent, sendEvent } from '../core/net'
import { ALL, GM, TOKEN_VIEW, VIEWER, canEditMarker, canMove, canRotate } from '../core/reducer'
import { CONDITIONS, MARKERS, tokenBars, uid } from '../core/rules'
import { onEvent, setSession, toast, useSession } from '../core/store'
import type { FogOp, Grid, Id, Marker, MarkerKind, MarkerShape, TerrainKind, Token } from '../core/types'
import { useImage } from './ui'
import { CondIcon, condColor, condRuns, condTip } from './condIcons'
import { useMapCampaign } from './useMap'
import { DEFAULT_FACING, blockers, exploreCell, sightOf, torchOf } from '../core/vision'

Konva.dragButtons = [0, 1] // botão do meio também arrasta o mapa

export type Tool = 'select' | 'ruler' | 'ping' | 'fog' | 'mark' | 'wall' | 'terrain' | 'calib'
export type TerrainSettings = { kind: TerrainKind | 'apagar' }
export type WallSettings = { mode: 'draw' | 'erase' | 'door' }
export type FogSettings = { mode: 'reveal' | 'hide'; kind: 'brush' | 'rect' | 'poly'; cells: number }
export type MarkSettings = { kind: MarkerKind; shape: MarkerShape }
export type View = { x: number; y: number; scale: number; w: number; h: number }

/** Enquadramento atual do mapa, para criar tokens no centro da tela. */
export const viewport: { current: View } = { current: { x: 0, y: 0, scale: 1, w: 0, h: 0 } }
/** Comandos do mapa para botões fora dele (barra de inimigos): aproximar, enquadrar, centralizar num ponto. */
export const mapApi: { current: { zoomBy: (k: number) => void; fit: () => void; focus: (x: number, y: number) => void } | null } = { current: null }

export const viewCenter = () => {
  const v = viewport.current
  return { x: (v.w / 2 - v.x) / v.scale, y: (v.h / 2 - v.y) / v.scale }
}

const LAMP = '#e5a94c'
const GM_LAYER = '#4a9b8e'
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Tira pontos repetidos seguidos (sobram do duplo clique). */
const dedupe = (p: number[]) => {
  const out: number[] = []
  for (let i = 0; i + 1 < p.length; i += 2)
    if (out[out.length - 2] !== p[i] || out[out.length - 1] !== p[i + 1]) out.push(p[i], p[i + 1])
  return out
}
const CONDITION = Object.fromEntries(CONDITIONS.map((x) => [x.name, x]))

type Props = {
  tool: Tool
  fog: FogSettings
  mark: MarkSettings
  wall: WallSettings
  terrain: TerrainSettings
  gmLayer: boolean // o que o Mestre cria agora vai para a Camada do Mestre
  selected: Id | null
  onSelect: (id: Id | null) => void
  shareRuler: boolean
  group: Id[] // vários tokens selecionados (Mestre: Shift + arrastar ou Shift + clique)
  onGroup: (ids: Id[]) => void
  onToolDone: () => void // ferramenta de uma vez só (ajustar pela grade) terminou
}

const DOOR = '#c08a4a'

export default function MapView({ tool, fog, mark, wall, terrain, gmLayer, selected, onSelect, shareRuler, group, onGroup, onToolDone }: Props) {
  const c = useMapCampaign()
  const me = useSession((s) => s.me)
  const viewAs = useSession((s) => s.viewAs)
  const assets = useSession((s) => s.assets)
  const aim = useSession((s) => s.aim)
  const realGm = me === GM
  const readOnly = realGm && !!viewAs // Mestre na visão de um jogador: só olha
  const isGm = realGm && !viewAs
  const who = viewAs?.startsWith(TOKEN_VIEW) ? VIEWER : (viewAs ?? me) // de quem é o ponto de vista desenhado
  const myName = realGm ? 'Mestre' : c.players[me]?.name ?? 'Jogador'
  const g = c.scene.grid
  const wrap = useRef<HTMLDivElement>(null)
  const stage = useRef<Konva.Stage>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const mapImg = useImage(c.scene.mapAsset ? assets[c.scene.mapAsset] : undefined)
  const [mapDrag, setMapDrag] = useState<number | null>(null) // tamanho do mapa enquanto o Mestre arrasta o canto
  const mapScale = mapDrag ?? c.scene.mapScale
  const tiles = !c.scene.mapAsset ? c.scene.tiles : undefined // jogador com névoa/cone: só os pedaços que já viu
  const mapW = mapImg ? mapImg.width * mapScale : tiles ? tiles.w * mapScale : 2100
  const mapH = mapImg ? mapImg.height * mapScale : tiles ? tiles.h * mapScale : 1400
  viewport.current = { ...view, ...size }
  const canPing = realGm || c.perms.ping
  const canRuler = realGm || c.perms.ruler

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(wrap.current!)
    return () => ro.disconnect()
  }, [])

  // enquadra o mapa quando ele muda
  const fitted = useRef('')
  const fitKey = `${c.sceneId}|${c.scene.mapAsset}|${!!mapImg || !!tiles}`
  const fit = () => {
    const k = Math.min(size.w / mapW, size.h / mapH) * 0.95
    setView({ scale: k, x: (size.w - mapW * k) / 2, y: (size.h - mapH * k) / 2 })
  }
  useEffect(() => {
    if (!size.w || fitted.current === fitKey) return
    fitted.current = fitKey
    fit()
  }, [fitKey, size.w, size.h, mapW, mapH]) // eslint-disable-line react-hooks/exhaustive-deps

  // aproximar/afastar mantendo o centro da tela no lugar
  const zoomBy = (k: number) =>
    setView((v) => {
      const scale = clamp(v.scale * k, 0.05, 8)
      const cx = size.w / 2, cy = size.h / 2
      return { scale, x: cx - ((cx - v.x) / v.scale) * scale, y: cy - ((cy - v.y) / v.scale) * scale }
    })
  const focus = (x: number, y: number) =>
    setView((v) => {
      const scale = Math.max(v.scale, 0.6)
      return { scale, x: size.w / 2 - x * scale, y: size.h / 2 - y * scale }
    })
  mapApi.current = { zoomBy, fit, focus }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey) return
      if (e.key === '+' || e.key === '=') mapApi.current?.zoomBy(1.25)
      else if (e.key === '-' || e.key === '_') mapApi.current?.zoomBy(0.8)
      else if (e.key === '0') mapApi.current?.fit()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  // ---------- eventos passageiros: pings e réguas dos outros ----------
  const [pings, setPings] = useState<{ id: number; x: number; y: number; by: string }[]>([])
  const [rulers, setRulers] = useState<Record<Id, { name: string; points: number[] }>>({})
  useEffect(
    () =>
      onEvent((e) => {
        if (e.t === 'ping') {
          const id = Math.random()
          setPings((p) => [...p, { id, x: e.x, y: e.y, by: e.by }])
          setTimeout(() => setPings((p) => p.filter((q) => q.id !== id)), 1800)
        } else if (e.t === 'ruler' && e.by !== me) {
          setRulers((r) => {
            const { [e.by]: _old, ...rest } = r
            return e.points.length >= 4 ? { ...rest, [e.by]: { name: e.name, points: e.points } } : rest
          })
        }
      }),
    [me],
  )

  // ---------- ferramentas ----------
  const space = useRef(false)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) space.current = e.type === 'keydown'
      if (e.type === 'keydown' && e.key === 'Escape') {
        setRuler(null)
        setDraft(null)
        setMarkDraft(null)
        setWallDraft(null)
        setBox(null)
        setDoorDraft(null)
      }
    }
    window.addEventListener('keydown', k)
    window.addEventListener('keyup', k)
    return () => {
      window.removeEventListener('keydown', k)
      window.removeEventListener('keyup', k)
    }
  }, [])

  const [ruler, setRuler] = useState<{ points: number[]; live: boolean } | null>(null)
  const [draft, setDraft] = useState<FogOp | null>(null)
  const [paint, setPaint] = useState<Record<string, TerrainKind | null> | null>(null) // terreno sendo pintado (vai ao soltar)
  const paintKind = terrain.kind === 'apagar' ? null : terrain.kind
  const [markDraft, setMarkDraft] = useState<Marker | null>(null)
  const [wallDraft, setWallDraft] = useState<number[] | null>(null)
  const [doorDraft, setDoorDraft] = useState<number[] | null>(null)
  const [box, setBox] = useState<number[] | null>(null) // retângulo: seleção de vários tokens ou quadradinho para ajustar o mapa
  const [rot, setRot] = useState<{ id: Id; facing: number } | null>(null)
  const [hover, setHover] = useState<Id | null>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const drawing = useRef(false)
  const rel = () => stage.current!.getRelativePointerPosition()!

  useEffect(() => {
    setRuler(null)
    setDraft(null)
    setMarkDraft(null)
    setWallDraft(null)
    setDoorDraft(null)
    setBox(null)
  }, [tool, wall.mode])

  // parede livre em qualquer ponto e ângulo; só gruda na ponta de outra parede, para fechar contornos
  const snapWall = (x: number, y: number): [number, number] => {
    const near = 10 / view.scale
    for (const w of c.walls)
      for (const [ex, ey] of [[w[0], w[1]], [w[2], w[3]]]) if (Math.hypot(ex - x, ey - y) < near) return [ex, ey]
    return [Math.round(x), Math.round(y)]
  }
  const wallNear = (x: number, y: number, list = c.walls) => {
    let best = -1, bd = 10 / view.scale
    list.forEach(([x1, y1, x2, y2], i) => {
      const dx = x2 - x1, dy = y2 - y1
      const len = dx * dx + dy * dy
      const t = len ? clamp(((x - x1) * dx + (y - y1) * dy) / len, 0, 1) : 0
      const d = Math.hypot(x1 + t * dx - x, y1 + t * dy - y)
      if (d < bd) (bd = d), (best = i)
    })
    return best
  }

  // régua compartilhada com a mesa
  const lastRuler = useRef(0)
  useEffect(() => {
    if (!shareRuler || !canRuler) return
    const now = Date.now()
    if (ruler?.live && now - lastRuler.current < 80) return
    lastRuler.current = now
    sendEvent({ t: 'ruler', by: me, name: myName, points: ruler?.points ?? [] })
  }, [ruler, shareRuler, canRuler, me, myName])

  const commitFog = (op: FogOp) => {
    if (op.kind === 'poly' && op.points.length < 6) return
    dispatch({ type: 'fog/op', op: { ...op, points: op.points.map((n) => Math.round(n)) } })
  }

  const ping = (x: number, y: number) => canPing && sendEvent({ t: 'ping', x, y, by: myName })

  // toque longo no celular: ping
  const longPress = useRef(0)
  const cancelLong = () => clearTimeout(longPress.current)

  const onDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const btn = 'button' in e.evt ? e.evt.button : 0
    if (btn !== 0 || space.current) return
    const p = rel()
    if (('altKey' in e.evt && e.evt.altKey) || tool === 'ping') return void ping(p.x, p.y)
    if (readOnly && tool !== 'ruler') return void (e.target === stage.current && onSelect(null))
    if (tool === 'calib' && isGm) {
      drawing.current = true
      return void setBox([p.x, p.y, p.x, p.y])
    }
    if (tool === 'select' && isGm && e.target === stage.current && 'shiftKey' in e.evt && e.evt.shiftKey) {
      drawing.current = true
      return void setBox([p.x, p.y, p.x, p.y])
    }
    if (tool === 'terrain' && isGm) {
      drawing.current = true
      return void setPaint({ [cellOf(g, p.x, p.y).join(',')]: paintKind })
    }
    if (tool === 'wall' && isGm) {
      const doors = c.doors ?? []
      if (wall.mode === 'erase') {
        const d = wallNear(p.x, p.y, doors.map((x) => x.p))
        if (d >= 0) return void dispatch({ type: 'door/set', doors: doors.filter((_, j) => j !== d) })
        const i = wallNear(p.x, p.y)
        if (i >= 0) dispatch({ type: 'wall/set', walls: c.walls.filter((_, j) => j !== i) })
        return
      }
      if (wall.mode === 'door') {
        const [x, y] = snapWall(p.x, p.y)
        if (!doorDraft) return void setDoorDraft([x, y, x, y])
        if (Math.hypot(x - doorDraft[0], y - doorDraft[1]) > 2) dispatch({ type: 'door/set', doors: [...doors, { id: uid('d_'), p: [doorDraft[0], doorDraft[1], x, y] }] })
        return void setDoorDraft(null)
      }
      const [x, y] = snapWall(p.x, p.y)
      if (wallDraft && Math.hypot(x - wallDraft[0], y - wallDraft[1]) > 2) dispatch({ type: 'wall/add', walls: [[wallDraft[0], wallDraft[1], x, y]] })
      setWallDraft([x, y, x, y]) // a próxima parede começa onde esta terminou
      return
    }
    if ('touches' in e.evt && tool === 'select') {
      down.current = p
      cancelLong()
      longPress.current = window.setTimeout(() => {
        const q = stage.current?.getRelativePointerPosition()
        if (q && Math.hypot(q.x - p.x, q.y - p.y) * view.scale < 12) ping(q.x, q.y)
      }, 550)
    }
    if (tool === 'ruler') {
      down.current = p
      if (!ruler?.live) setRuler({ points: [p.x, p.y, p.x, p.y], live: true })
    } else if (tool === 'fog' && isGm) {
      if (fog.kind === 'poly') setDraft((d) => (d ? { ...d, points: [...d.points.slice(0, -2), p.x, p.y, p.x, p.y] } : { mode: fog.mode, kind: 'poly', points: [p.x, p.y, p.x, p.y] }))
      else {
        drawing.current = true
        setDraft({ mode: fog.mode, kind: fog.kind, points: [p.x, p.y, p.x, p.y], size: fog.cells * g.size })
      }
    } else if (tool === 'mark' && (isGm || c.perms.markers)) {
      drawing.current = true
      setMarkDraft({
        id: uid('m_'), kind: mark.kind, shape: mark.shape, points: [p.x, p.y, p.x, p.y],
        owner: isGm ? undefined : me, layer: isGm && (gmLayer || mark.kind === 'armadilha') ? 'gm' : undefined,
      })
    } else if (tool === 'select' && e.target === stage.current) {
      onSelect(null)
      if (group.length) onGroup([])
    }
  }

  const onMove = () => {
    if (!stage.current?.getPointerPosition()) return
    const p = rel()
    if (down.current && tool === 'select' && Math.hypot(p.x - down.current.x, p.y - down.current.y) * view.scale > 12) cancelLong()
    if (ruler?.live) setRuler((r) => r && { ...r, points: [...r.points.slice(0, -2), p.x, p.y] })
    if (paint && drawing.current) {
      const k = cellOf(g, p.x, p.y).join(',')
      if (!(k in paint)) setPaint({ ...paint, [k]: paintKind })
    }
    if (wallDraft) {
      const [x, y] = snapWall(p.x, p.y)
      setWallDraft((w) => w && [w[0], w[1], x, y])
    }
    if (doorDraft) {
      const [x, y] = snapWall(p.x, p.y)
      setDoorDraft((d) => d && [d[0], d[1], x, y])
    }
    if (box && drawing.current) setBox((b) => b && [b[0], b[1], p.x, p.y])
    if (markDraft && drawing.current) setMarkDraft((m) => m && { ...m, points: [m.points[0], m.points[1], p.x, p.y] })
    if (!draft) return
    if (draft.kind === 'brush' && drawing.current) setDraft((d) => d && { ...d, points: [...d.points, p.x, p.y] })
    else if (draft.kind === 'rect' && drawing.current) setDraft((d) => d && { ...d, points: [d.points[0], d.points[1], p.x, p.y] })
    else if (draft.kind === 'poly') setDraft((d) => d && { ...d, points: [...d.points.slice(0, -2), p.x, p.y] })
  }

  const onUp = () => {
    cancelLong()
    if (tool === 'ruler' && ruler?.live && down.current) {
      const p = rel()
      const moved = Math.hypot(p.x - down.current.x, p.y - down.current.y) * view.scale > 6
      if (moved && ruler.points.length === 4) setRuler({ ...ruler, live: false }) // arrastou: régua reta
      else if (!moved) setRuler({ ...ruler, points: [...ruler.points, p.x, p.y] }) // clicou: novo ponto do caminho
    }
    down.current = null
    if (box && drawing.current) {
      const [x0, x1] = [Math.min(box[0], box[2]), Math.max(box[0], box[2])]
      const [y0, y1] = [Math.min(box[1], box[3]), Math.max(box[1], box[3])]
      if (tool === 'calib') calibrate(x0, y0, x1 - x0, y1 - y0)
      else {
        const inside = Object.values(c.tokens).filter((t) => t.x >= x0 && t.x <= x1 && t.y >= y0 && t.y <= y1).map((t) => t.id)
        onGroup([...new Set([...group, ...(selected ? [selected] : []), ...inside])])
      }
      setBox(null)
    }
    if (draft && drawing.current) {
      commitFog(draft)
      setDraft(null)
    }
    if (markDraft && drawing.current) {
      const pts = snapMarker(g, markDraft.shape, markDraft.points).map(Math.round)
      const big = markDraft.shape === 'square' ? Math.abs(pts[2] - pts[0]) > 4 && Math.abs(pts[3] - pts[1]) > 4 : Math.hypot(pts[2] - pts[0], pts[3] - pts[1]) > 4
      if (big) {
        dispatch({ type: 'marker/upsert', marker: { ...markDraft, points: pts } })
        onSelect(markDraft.id)
      }
      setMarkDraft(null)
    }
    if (paint && drawing.current) {
      dispatch({ type: 'scene/patch', patch: { terrain: withPaint(c.scene.terrain, paint) } })
      setPaint(null)
    }
    drawing.current = false
  }

  /** O retângulo que o Mestre arrastou é um quadradinho do desenho: o mapa muda de tamanho até ele ficar do tamanho da grade. */
  const calibrate = (x: number, y: number, w: number, h: number) => {
    if (w * view.scale < 6 || h * view.scale < 6) return toast('Arraste de um canto ao canto oposto de um quadradinho do desenho.')
    const k = g.size / ((w + h) / 2)
    const off = (n: number) => Math.round((((n * k) % g.size) + g.size) % g.size)
    dispatch({ type: 'scene/rescale', k, grid: g.type === 'square' ? { offsetX: off(x), offsetY: off(y) } : undefined })
    toast(`Mapa ajustado à grade (${Math.round(c.scene.mapScale * k * 100)}% do tamanho original).`)
    onToolDone()
  }

  const onDbl = () => {
    setWallDraft(null)
    if (ruler?.live) setRuler({ points: dedupe(ruler.points), live: false })
    if (draft?.kind === 'poly') {
      commitFog({ ...draft, points: dedupe(draft.points) })
      setDraft(null)
    }
  }

  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const p = stage.current!.getPointerPosition()!
    const k = Math.exp(-e.evt.deltaY * (e.evt.ctrlKey ? 0.01 : 0.0015))
    setView((v) => {
      const scale = clamp(v.scale * k, 0.05, 8)
      return { scale, x: p.x - ((p.x - v.x) / v.scale) * scale, y: p.y - ((p.y - v.y) / v.scale) * scale }
    })
  }

  // pinça de dois dedos no celular
  const pinch = useRef<{ d: number; cx: number; cy: number } | null>(null)
  const onTouchMove = (e: Konva.KonvaEventObject<TouchEvent>) => {
    const t = e.evt.touches
    if (t.length !== 2) return onMove()
    cancelLong()
    e.evt.preventDefault()
    stage.current!.stopDrag()
    const r = wrap.current!.getBoundingClientRect()
    const [x1, y1, x2, y2] = [t[0].clientX - r.left, t[0].clientY - r.top, t[1].clientX - r.left, t[1].clientY - r.top]
    const now = { d: Math.hypot(x2 - x1, y2 - y1), cx: (x1 + x2) / 2, cy: (y1 + y2) / 2 }
    const prev = pinch.current
    pinch.current = now
    if (!prev) return
    setView((v) => {
      const scale = clamp((v.scale * now.d) / prev.d, 0.05, 8)
      return { scale, x: now.cx - ((prev.cx - v.x) / v.scale) * scale, y: now.cy - ((prev.cy - v.y) / v.scale) * scale }
    })
  }

  // ---------- arrastar tokens ----------
  const [drag, setDrag] = useState<{ id: Id; x: number; y: number; done?: boolean } | null>(null)
  const lastSend = useRef(0)
  const dragFrom = useRef<{ id: Id; x: number; y: number } | null>(null) // onde o token arrastado estava (o grupo anda junto)
  const inGroup = (id: Id) => group.length > 1 && group.includes(id)
  const posOf = (t: Token) => {
    if (drag?.id === t.id) return drag
    const f = dragFrom.current
    if (drag && f && inGroup(drag.id) && inGroup(t.id)) return { x: t.x + drag.x - f.x, y: t.y + drag.y - f.y }
    return t
  }
  useEffect(() => {
    if (!drag?.done) return
    const t = c.tokens[drag.id]
    if (!t || (t.x === drag.x && t.y === drag.y)) return setDrag(null)
    const tm = setTimeout(() => setDrag(null), 1500)
    return () => clearTimeout(tm)
  }, [drag, c.tokens])

  const activeTokenId = c.initiative.entries[c.initiative.turn]?.tokenId
  const tokens = Object.values(c.tokens).sort((a, b) => (a.id === selected ? 1 : b.id === selected ? -1 : b.size - a.size))
  const markers = Object.values(c.markers)
  const fogFill = isGm ? '#0b1917' : '#08090a'
  const cursor = { select: 'default', ruler: 'crosshair', ping: 'pointer', fog: 'crosshair', mark: 'crosshair', wall: wall.mode === 'erase' ? 'not-allowed' : 'crosshair', terrain: 'crosshair', calib: 'crosshair' }[tool]
  const vision = !!c.scene.vision
  const facingOf = (t: Token) => (rot?.id === t.id ? rot.facing : t.facing ?? DEFAULT_FACING)
  // cones que o Mestre vê: dos tokens de jogadores e do selecionado (calculados aqui, com a posição ao vivo do arrasto)
  const gmCones = isGm && vision
    ? tokens
        .filter((t) => t.id === selected || canMove(c, ALL, t))
        .map((t) => {
          const pos = posOf(t)
          const [cone, ...around] = sightOf(c, { ...t, x: pos.x, y: pos.y, facing: facingOf(t) })
          return { id: t.id, poly: cone, around }
        })
    : []
  const sel = selected ? c.tokens[selected] : undefined
  const handle = sel && vision && !readOnly && tool === 'select' && canRotate(c, who, sel) ? sel : undefined
  const hovered = hover ? c.tokens[hover] : undefined
  // mira de ataque: alcance em volta do atacante e linha até o token sob o mouse (paredes, só o Mestre confere)
  const aimAttack = aim ? c.characters[aim.charId]?.attacks.find((x) => x.id === aim.attackId) : undefined
  const aimFrom = aimAttack ? tokens.find((t) => t.characterId === aim!.charId) : undefined
  const aimFromPos = aimFrom && { ...aimFrom, ...posOf(aimFrom) }
  const aimOf = (to: Token) =>
    aimAt(
      { grid: g, walls: blockers(c), tokens: tokens.filter((t) => t.layer !== 'gm'), characters: c.characters, terrain: c.scene.terrain, noCover: c.noCover, noFlank: c.noFlank },
      aimAttack!,
      aimFromPos!,
      to,
    )
  const rulerText = (pts: number[]) => {
    const extra = terrainExtra(g, pts, c.scene.terrain)
    return metersText(pathCells(g, pts) + extra, g) + (extra ? ' · com terreno difícil' : '')
  }
  const aimTo = aimFromPos && hovered && hovered.id !== aimFromPos.id ? hovered : undefined
  const aimNow = aimTo && aimOf(aimTo)
  const aimReach = aimAttack && reachOf(aimAttack)
  const fire = (t: Token) => {
    const problem = aimProblem(aimOf(t), t.name, aimAttack!.name)
    if (problem) return toast(problem)
    setSession({ aim: undefined })
    intent({ type: 'attack', charId: aim!.charId, attackId: aim!.attackId, targetId: t.id })
  }

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden abyss" style={{ cursor: aimFrom ? 'crosshair' : cursor, touchAction: 'none' }}>
      {size.w > 0 && (
        <Stage
          ref={stage}
          width={size.w}
          height={size.h}
          x={view.x}
          y={view.y}
          scaleX={view.scale}
          scaleY={view.scale}
          draggable
          onDragStart={(e) => {
            if (e.target !== stage.current) return
            cancelLong()
            const ev = e.evt as MouseEvent | undefined
            const middle = !!ev && 'buttons' in ev && (ev.buttons & 4) !== 0
            if ((tool !== 'select' && !space.current && !middle) || box) stage.current!.stopDrag()
          }}
          onDragMove={(e) => e.target === stage.current && setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() }))}
          onDragEnd={(e) => e.target === stage.current && setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() }))}
          onWheel={onWheel}
          onMouseDown={onDown}
          onTouchStart={(e) => (e.evt.touches.length === 1 ? onDown(e) : cancelLong())}
          onMouseMove={onMove}
          onTouchMove={onTouchMove}
          onMouseUp={onUp}
          onTouchEnd={() => {
            pinch.current = null
            onUp()
          }}
          onDblClick={onDbl}
          onDblTap={onDbl}
          onContextMenu={(e) => e.evt.preventDefault()}
        >
          <Layer listening={false}>
            {mapImg ? <KImage image={mapImg} width={mapW} height={mapH} /> : <Rect width={mapW} height={mapH} fill="#14120f" />}
            {tiles?.ids.map((id, i) => {
              const cols = Math.ceil(tiles.w / tiles.size)
              const side = tiles.size * mapScale
              return id ? <Tile key={id} src={assets[id]} x={(i % cols) * side} y={Math.floor(i / cols) * side} k={mapScale} /> : null
            })}
            <TerrainShape g={g} terrain={paint ? withPaint(c.scene.terrain, paint) : c.scene.terrain} />
            {g.show && (
              <Shape
                stroke={g.color}
                strokeWidth={g.width}
                opacity={g.opacity}
                strokeScaleEnabled={false}
                perfectDrawEnabled={false}
                sceneFunc={(ctx, shape) => {
                  ctx.beginPath()
                  drawGrid(ctx, g, mapW, mapH)
                  ctx.strokeShape(shape)
                }}
              />
            )}
          </Layer>

          {vision && (
            <Layer listening={false}>
              {/* luz de lanterna bem fraca dentro do cone do jogador */}
              {!isGm && c.sight?.map((p, i) => <Line key={i} points={p} closed fill={LAMP} opacity={0.05} />)}
              {/* Mestre: só o contorno do cone do token selecionado, para mirar ao girar */}
              {gmCones.filter((k) => k.id === selected).map(({ id, poly }) => (
                <Line key={id} points={poly} closed stroke={LAMP} strokeWidth={1.5} dash={[6, 4]} strokeScaleEnabled={false} />
              ))}
            </Layer>
          )}

          <Layer>
            {markers.map((m) => (
              <MarkerNode
                key={m.id}
                m={m}
                g={g}
                scale={view.scale}
                selected={m.id === selected}
                draggable={!readOnly && tool === 'select' && canEditMarker(who, m)}
                listening={tool === 'select'}
                onDown={() => onSelect(m.id)}
                onMoved={(dx, dy) => {
                  const k = g.snap ? g.size : 1
                  const [sx, sy] = [Math.round(dx / k) * k, Math.round(dy / k) * k]
                  const p = m.points
                  dispatch({ type: 'marker/upsert', marker: { ...m, points: [p[0] + sx, p[1] + sy, p[2] + sx, p[3] + sy].map(Math.round) } })
                }}
              />
            ))}
            {markDraft && <MarkerNode m={{ ...markDraft, points: snapMarker(g, markDraft.shape, markDraft.points) }} g={g} scale={view.scale} selected={false} draggable={false} listening={false} />}
          </Layer>

          <Layer>
            {/* tocha: brilho quente em volta (mapa escuro) */}
            {c.scene.dark &&
              tokens
                .filter((t) => torchOf(c, t) > 0)
                .map((t) => {
                  const pos = posOf(t)
                  const r = (torchOf(c, t) / g.meters) * g.size
                  return (
                    <Circle
                      key={'luz' + t.id}
                      x={pos.x}
                      y={pos.y}
                      radius={r}
                      listening={false}
                      fillRadialGradientStartRadius={0}
                      fillRadialGradientEndRadius={r}
                      fillRadialGradientColorStops={[0, 'rgba(229,169,76,0.32)', 0.6, 'rgba(229,169,76,0.12)', 1, 'rgba(229,169,76,0)']}
                    />
                  )
                })}
            {tokens.map((t) => {
              const pos = posOf(t)
              const movable = !readOnly && tool === 'select' && canMove(c, who, t)
              return (
                <TokenNode
                  key={t.id}
                  t={t}
                  x={pos.x}
                  y={pos.y}
                  cell={g.size}
                  scale={view.scale}
                  img={assets[t.asset ?? '']}
                  bars={tokenBars(c, t)}
                  showBars={t.showBars || canMove(c, who, t)}
                  facing={vision ? facingOf(t) : undefined}
                  onHover={(on) => setHover(on ? t.id : null)}
                  selected={t.id === selected || inGroup(t.id)}
                  active={t.id === activeTokenId}
                  draggable={movable && !aimFrom}
                  onDown={(e) => {
                    if (aimFrom) return void (t.id !== aimFrom.id && fire(t))
                    if (tool !== 'select') return
                    if (isGm && !readOnly && 'shiftKey' in e.evt && e.evt.shiftKey) {
                      // Shift + clique: entra ou sai do grupo (o selecionado entra junto)
                      const base = group.length ? group : selected ? [selected] : []
                      return onGroup(base.includes(t.id) ? base.filter((x) => x !== t.id) : [...base, t.id])
                    }
                    if (!inGroup(t.id) && group.length) onGroup([])
                    onSelect(t.id)
                  }}
                  onOpen={() => t.characterId && setSession({ charId: t.characterId })}
                  onDragMove={(x, y) => {
                    cancelLong()
                    if (dragFrom.current?.id !== t.id) dragFrom.current = { id: t.id, x: t.x, y: t.y }
                    setDrag({ id: t.id, x, y })
                    if (Date.now() - lastSend.current > 40) {
                      lastSend.current = Date.now()
                      dispatch({ type: 'token/patch', id: t.id, patch: { x: Math.round(x), y: Math.round(y) } })
                    }
                  }}
                  onDragEnd={(x0, y0) => {
                    const [x, y] = [Math.round(x0), Math.round(y0)] // movimento livre
                    const f = dragFrom.current
                    if (f?.id === t.id && inGroup(t.id))
                      for (const id of group) {
                        const o = c.tokens[id]
                        if (o && id !== t.id) dispatch({ type: 'token/patch', id, patch: { x: Math.round(o.x + x - f.x), y: Math.round(o.y + y - f.y) } })
                      }
                    dragFrom.current = null
                    setDrag({ id: t.id, x, y, done: true })
                    dispatch({ type: 'token/patch', id: t.id, patch: { x, y } })
                    // em combate, andar na própria vez gasta a ação de movimento (uma vez por turno)
                    const ch = t.characterId ? c.characters[t.characterId] : undefined
                    if (ch && !readOnly && t.id === activeTokenId && !(ch.turn?.move) && (f?.id !== t.id || Math.hypot(x - f.x, y - f.y) > 4)) intent({ type: 'act', charId: ch.id, what: 'mover' })
                  }}
                />
              )
            })}
          </Layer>

          {/* fora da visão atual: explorado ou revelado aparece escurecido (e sem tokens, que nem chegam ao jogador) */}
          <Layer listening={false} visible={vision && !isGm} opacity={0.5}>
            <Rect x={-50000} y={-50000} width={100000} height={100000} fill="#0b0a09" />
            {(c.sight ?? []).map((p, i) => (
              <Line key={i} points={p} closed fill="#000" globalCompositeOperation="destination-out" />
            ))}
          </Layer>

          {/* névoa: com cone ligado e névoa desligada, tudo é escuro fora dos cones. O cone dissolve a névoa. */}
          <Layer listening={false} visible={c.fog.enabled || vision} opacity={isGm ? 0.55 : 1}>
            <Rect x={-50000} y={-50000} width={100000} height={100000} fill={fogFill} />
            {c.fog.enabled && c.fog.ops.map((op, i) => <FogShape key={i} op={op} fill={fogFill} />)}
            {draft && <FogShape op={draft} fill={fogFill} />}
            {/* já explorado: o mapa volta a aparecer (escurecido pela camada de baixo) */}
            {!isGm && vision && <ExploredMask cells={c.explored?.[who]} cell={exploreCell(g)} />}
            {(isGm ? gmCones.flatMap((k) => [k.poly, ...k.around]) : c.sight ?? []).map((p, i) => (
              <Line key={`v${i}`} points={p} closed fill="#000" globalCompositeOperation="destination-out" />
            ))}
            {/* o próprio token sempre aparece para quem o controla */}
            {!isGm &&
              tokens
                .filter((t) => canMove(c, who, t))
                .map((t) => {
                  const pos = drag?.id === t.id ? drag : t
                  return <Circle key={t.id} x={pos.x} y={pos.y} radius={(t.size * g.size) / 2 + 4} fill="#000" globalCompositeOperation="destination-out" />
                })}
          </Layer>

          {(handle || (isGm && !readOnly && (tool === 'wall' || tool === 'calib' || (tool === 'select' && (mapImg || box || c.doors?.length))))) && (
            <Layer>
              {box && (
                <Rect
                  x={Math.min(box[0], box[2])}
                  y={Math.min(box[1], box[3])}
                  width={Math.abs(box[2] - box[0])}
                  height={Math.abs(box[3] - box[1])}
                  stroke={tool === 'calib' ? LAMP : GM_LAYER}
                  strokeWidth={2}
                  dash={[6, 4]}
                  strokeScaleEnabled={false}
                  fill={tool === 'calib' ? 'rgba(229,169,76,0.12)' : 'rgba(74,155,142,0.12)'}
                  listening={false}
                />
              )}
              {isGm && tool === 'select' &&
                (c.doors ?? []).map((d) => {
                  const [mx, my] = [(d.p[0] + d.p[2]) / 2, (d.p[1] + d.p[3]) / 2]
                  const s = 16 / view.scale
                  return (
                    <Group key={d.id}>
                      <Line points={d.p} stroke={DOOR} strokeWidth={2} dash={d.open ? [5, 5] : undefined} opacity={0.8} strokeScaleEnabled={false} listening={false} />
                      <Rect
                        x={mx - s / 2}
                        y={my - s / 2}
                        width={s}
                        height={s}
                        cornerRadius={2 / view.scale}
                        fill={d.open ? '#0b0a09' : DOOR}
                        stroke={DOOR}
                        strokeWidth={2}
                        strokeScaleEnabled={false}
                        hitStrokeWidth={10}
                        onMouseEnter={(e) => (e.target.getStage()!.container().style.cursor = 'pointer')}
                        onMouseLeave={(e) => (e.target.getStage()!.container().style.cursor = '')}
                        onClick={() => dispatch({ type: 'door/toggle', id: d.id })}
                        onTap={() => dispatch({ type: 'door/toggle', id: d.id })}
                      />
                    </Group>
                  )
                })}
              {isGm && mapImg && tool === 'select' && (
                <MapResize
                  imgW={mapImg.width}
                  value={mapScale}
                  scale={view.scale}
                  onChange={(k, done) => {
                    setMapDrag(done ? null : k)
                    if (done && k !== c.scene.mapScale) dispatch({ type: 'scene/rescale', k: k / c.scene.mapScale })
                  }}
                />
              )}
              {isGm && tool === 'wall' && (
                <>
                  {c.walls.map((w, i) => (
                    <Group key={i} listening={false}>
                      <Line points={w} stroke="#0b0a09" strokeWidth={6} strokeScaleEnabled={false} lineCap="round" />
                      <Line points={w} stroke={wall.mode === 'erase' ? '#d0584f' : GM_LAYER} strokeWidth={3} strokeScaleEnabled={false} lineCap="round" />
                      <Circle x={w[0]} y={w[1]} radius={3.5 / view.scale} fill={GM_LAYER} />
                      <Circle x={w[2]} y={w[3]} radius={3.5 / view.scale} fill={GM_LAYER} />
                    </Group>
                  ))}
                  {wallDraft && <Line points={wallDraft} stroke={GM_LAYER} strokeWidth={2} dash={[8, 5]} strokeScaleEnabled={false} listening={false} />}
                  {(c.doors ?? []).map((d) => (
                    <Group key={d.id} listening={false}>
                      <Line points={d.p} stroke="#0b0a09" strokeWidth={7} strokeScaleEnabled={false} lineCap="round" />
                      <Line points={d.p} stroke={wall.mode === 'erase' ? '#d0584f' : DOOR} strokeWidth={4} dash={d.open ? [6, 5] : undefined} strokeScaleEnabled={false} lineCap="round" />
                    </Group>
                  ))}
                  {doorDraft && <Line points={doorDraft} stroke={DOOR} strokeWidth={4} dash={[8, 5]} strokeScaleEnabled={false} listening={false} />}
                </>
              )}
              {handle && (
                <RotateHandle
                  t={drag?.id === handle.id ? { ...handle, x: drag.x, y: drag.y } : handle}
                  facing={facingOf(handle)}
                  dist={((handle.size * g.size) / 2) * 0.92 + 26 / view.scale}
                  scale={view.scale}
                  onRotate={(f, done) => {
                    setRot(done ? null : { id: handle.id, facing: f })
                    if (done || Date.now() - lastSend.current > 40) {
                      lastSend.current = Date.now()
                      dispatch({ type: 'token/patch', id: handle.id, patch: { facing: f } })
                    }
                  }}
                />
              )}
            </Layer>
          )}

          <Layer listening={false}>
            {draft && (
              <Line points={draft.points} closed={draft.kind !== 'brush'} stroke="#7fb4a4" strokeWidth={1.5} dash={[6, 4]} strokeScaleEnabled={false} />
            )}
            {Object.entries(rulers).map(([by, r]) => (
              <RulerShape key={by} points={r.points} color="#a89e8a" label={`${r.name}: ${rulerText(r.points)}`} scale={view.scale} />
            ))}
            {ruler && <RulerShape points={ruler.points} color={LAMP} label={rulerText(ruler.points)} scale={view.scale} />}
            {aimFromPos && aimReach?.m !== undefined &&
              (aimReach.ranged ? [2, 1] : [1]).map((k) => (
                <Circle
                  key={'alcance' + k}
                  x={aimFromPos.x}
                  y={aimFromPos.y}
                  radius={((k * aimReach.m!) / g.meters) * g.size + (aimFromPos.size * g.size) / 2}
                  stroke={LAMP}
                  strokeWidth={2}
                  opacity={k === 1 ? 0.9 : 0.45}
                  dash={[8, 6]}
                  strokeScaleEnabled={false}
                  fill={k === 1 ? 'rgba(229,169,76,0.07)' : undefined}
                />
              ))}
            {aimFromPos && aimTo && aimNow && (
              <RulerShape
                points={[aimFromPos.x, aimFromPos.y, aimTo.x, aimTo.y]}
                color={aimNow.total || aimNow.out ? '#d0584f' : aimNow.cover || aimNow.far || aimNow.engaged ? LAMP : '#7fb4a4'}
                label={aimLabel(aimNow)}
                scale={view.scale}
              />
            )}
            {pings.map((p) => (
              <Ping key={p.id} x={p.x} y={p.y} by={p.by} scale={view.scale} />
            ))}
          </Layer>
        </Stage>
      )}
      {hovered && (hovered.conditions?.length ?? 0) > 0 && (
        <div
          className="frame pointer-events-none absolute z-10 px-2.5 py-1.5 text-sm w-72 max-w-[calc(100%-16px)]"
          style={{ left: view.x + hovered.x * view.scale + ((hovered.size * g.size) / 2) * view.scale + 8, top: view.y + hovered.y * view.scale - 12 }}
          role="tooltip"
        >
          <span className="gotica text-base">{hovered.name}</span>
          <ul className="flex flex-col gap-1 mt-1">
            {hovered.conditions!.map((k) => (
              <li key={k} className="flex items-start gap-1.5">
                <CondIcon name={k} size={18} />
                <span className="text-xs leading-snug">{condTip(k, hovered.condTurns?.[k])}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* aumentar e diminuir o mapa */}
      <div className="forge absolute right-3 bottom-14 z-10 flex flex-col gap-1 p-1.5" role="group" aria-label="Tamanho do mapa na tela">
        <button className="btn talisman min-h-8 w-10 px-0 text-lg" onClick={() => zoomBy(1.25)} title="Aumentar (+)" aria-label="Aumentar o mapa">+</button>
        <button className="btn talisman min-h-7 w-10 px-0 text-[11px] num" onClick={() => setView((v) => ({ ...v, scale: 1, x: size.w / 2 - ((size.w / 2 - v.x) / v.scale), y: size.h / 2 - ((size.h / 2 - v.y) / v.scale) }))} title="Tamanho real (100%)" aria-label="Tamanho real">
          {Math.round(view.scale * 100)}%
        </button>
        <button className="btn talisman min-h-8 w-10 px-0 text-lg" onClick={() => zoomBy(0.8)} title="Diminuir (−)" aria-label="Diminuir o mapa">−</button>
        <button className="btn talisman min-h-8 w-10 px-0 text-xs" onClick={fit} title="Enquadrar o mapa inteiro (0)" aria-label="Enquadrar o mapa inteiro">⤢</button>
      </div>
      {/* escuridão nas bordas: a mesa é iluminada só pela lamparina */}
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 50%, transparent 52%, #000000b3 100%)' }} />
      {!c.scene.mapAsset && !tiles && (
        <p className="pointer-events-none absolute inset-x-0 top-1/2 text-center text-cinza px-6">
          {isGm ? 'Carregue um mapa em “Configurar mesa”, ou use a grade vazia.' : 'O Mestre ainda não carregou um mapa.'}
        </p>
      )}
    </div>
  )
}

function Tile({ src, x, y, k }: { src?: string; x: number; y: number; k: number }) {
  const img = useImage(src)
  return img ? <KImage image={img} x={x} y={y} width={img.width * k} height={img.height * k} /> : null
}

function drawGrid(ctx: Konva.Context, g: Grid, w: number, h: number) {
  if (g.type === 'square') {
    const s = g.size
    for (let x = ((g.offsetX % s) + s) % s; x <= w; x += s) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
    }
    for (let y = ((g.offsetY % s) + s) % s; y <= h; y += s) {
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
    }
    return
  }
  const R = g.size / Math.sqrt(3)
  const rows = Math.ceil(h / (1.5 * R)) + 2
  for (let r = -1 - Math.ceil(g.offsetY / (1.5 * R)); r < rows; r++) {
    const qStart = Math.floor(-r / 2) - 1 - Math.ceil(g.offsetX / g.size)
    for (let q = qStart; q < qStart + w / g.size + 3; q++) {
      const [cx, cy] = hexCenter(g, q, r)
      for (let i = 0; i <= 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 30)
        const px = cx + R * Math.cos(a), py = cy + R * Math.sin(a)
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
    }
  }
}

function FogShape({ op, fill }: { op: FogOp; fill: string }) {
  const gco = op.mode === 'reveal' ? 'destination-out' : 'source-over'
  if (op.kind === 'rect') {
    const [x1, y1, x2, y2] = op.points
    return <Rect x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} fill={fill} globalCompositeOperation={gco} />
  }
  if (op.kind === 'poly') return <Line points={op.points} closed fill={fill} globalCompositeOperation={gco} />
  return <Line points={op.points} stroke={fill} strokeWidth={op.size ?? 100} lineCap="round" lineJoin="round" globalCompositeOperation={gco} />
}

/** Cone de Tormenta 20 desenhado com a largura final igual ao comprimento (~53°). */
const CONE_ANGLE = (2 * Math.atan(0.5) * 180) / Math.PI

type MarkerProps = {
  m: Marker
  g: Grid
  scale: number
  selected: boolean
  draggable: boolean
  listening: boolean
  onDown?: () => void
  onMoved?: (dx: number, dy: number) => void
}

function MarkerNode({ m, g, scale, selected, draggable, listening, onDown, onMoved }: MarkerProps) {
  const def = MARKERS[m.kind]
  const [x1, y1, x2, y2] = m.points
  const L = Math.hypot(x2 - x1, y2 - y1)
  const dark = m.kind === 'escuridao'
  const style = {
    fill: def.color,
    opacity: 1,
    stroke: selected ? LAMP : m.layer === 'gm' ? GM_LAYER : dark ? '#655b4b' : def.color,
    strokeWidth: selected ? 3 : 2,
    strokeScaleEnabled: false,
    dash: m.layer === 'gm' || m.kind === 'armadilha' ? [8, 5] : undefined,
  }
  const fillOpacity = dark ? 0.82 : m.kind === 'nevoa' ? 0.55 : m.kind === 'armadilha' ? 0.22 : 0.32
  let shape
  let labelAt = [x1, y1]
  if (m.shape === 'circle') {
    shape = <Circle x={x1} y={y1} radius={L} {...style} fill={undefined} />
    labelAt = [x1, y1]
  } else if (m.shape === 'square') {
    shape = <Rect x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} {...style} fill={undefined} />
    labelAt = [(x1 + x2) / 2, (y1 + y2) / 2]
  } else if (m.shape === 'cone') {
    const rot = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI - CONE_ANGLE / 2
    shape = <Wedge x={x1} y={y1} radius={L} angle={CONE_ANGLE} rotation={rot} {...style} fill={undefined} />
    labelAt = [x1 + (x2 - x1) * 0.6, y1 + (y2 - y1) * 0.6]
  } else {
    shape = <Line points={m.points} {...style} fill={undefined} />
    labelAt = [(x1 + x2) / 2, (y1 + y2) / 2]
  }
  // preenchimento translúcido por baixo do contorno (a linha vira uma faixa de 1 quadrado)
  const fill =
    m.shape === 'line' ? (
      <Line points={m.points} stroke={def.color} strokeWidth={g.size} opacity={fillOpacity} lineCap="butt" />
    ) : m.shape === 'circle' ? (
      <Circle x={x1} y={y1} radius={L} fill={def.color} opacity={fillOpacity} />
    ) : m.shape === 'square' ? (
      <Rect x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} fill={def.color} opacity={fillOpacity} />
    ) : (
      <Wedge x={x1} y={y1} radius={L} angle={CONE_ANGLE} rotation={(Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI - CONE_ANGLE / 2} fill={def.color} opacity={fillOpacity} />
    )
  const text = `${m.label || def.name} · ${markerText(g, m.shape, m.points)}${m.layer === 'gm' ? ' · oculto' : ''}`
  return (
    <Group
      draggable={draggable}
      listening={listening}
      onMouseDown={onDown}
      onTouchStart={onDown}
      onDragEnd={(e) => {
        const dx = e.target.x(), dy = e.target.y()
        e.target.position({ x: 0, y: 0 })
        onMoved?.(dx, dy)
      }}
    >
      {fill}
      {shape}
      {m.kind === 'armadilha' && (
        <Group x={labelAt[0]} y={labelAt[1]} listening={false}>
          <Line points={[-10, -10, 10, 10]} stroke={def.color} strokeWidth={3} strokeScaleEnabled={false} />
          <Line points={[10, -10, -10, 10]} stroke={def.color} strokeWidth={3} strokeScaleEnabled={false} />
        </Group>
      )}
      <Text
        text={text}
        x={labelAt[0] - 100 / scale}
        y={labelAt[1] + (m.kind === 'armadilha' ? 14 : -7) / scale}
        width={200 / scale}
        align="center"
        fontSize={12 / scale}
        fill="#e9e0cc"
        shadowColor="#000"
        shadowBlur={4}
        shadowOpacity={1}
        listening={false}
      />
    </Group>
  )
}

/** Terreno pintado com o que vai mudar ao soltar o mouse (null apaga). */
const withPaint = (t: Record<string, TerrainKind> | undefined, paint: Record<string, TerrainKind | null>) => {
  const out = { ...t }
  for (const [k, v] of Object.entries(paint)) if (v) out[k] = v
  else delete out[k]
  return out
}

/** Terreno no mapa: difícil com hachura cor de lama, água em verde-pântano com ondas, cobertura como caixote de pedra. */
const TERRAIN_LOOK: Record<TerrainKind, { fill: string; line: string }> = {
  dificil: { fill: 'rgba(139,94,52,0.24)', line: 'rgba(217,130,43,0.55)' },
  agua: { fill: 'rgba(42,111,104,0.38)', line: 'rgba(122,190,178,0.55)' },
  cobertura: { fill: 'rgba(120,112,98,0.34)', line: 'rgba(230,225,214,0.55)' },
}
function TerrainShape({ g, terrain }: { g: Grid; terrain?: Record<string, TerrainKind> }) {
  const cells = Object.entries(terrain ?? {})
  if (!cells.length) return null
  return (
    <Shape
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(kctx) => {
        const ctx = kctx._context
        const s = g.size
        for (const [key, kind] of cells) {
          const [a, b] = key.split(',').map(Number)
          const look = TERRAIN_LOOK[kind]
          if (!look) continue
          ctx.save()
          ctx.beginPath()
          let [x0, y0] = [g.offsetX + a * s, g.offsetY + b * s]
          if (g.type === 'hex') {
            const [cx, cy] = hexCenter(g, a, b)
            const R = s / Math.sqrt(3)
            for (let i = 0; i < 6; i++) ctx[i ? 'lineTo' : 'moveTo'](cx + R * Math.cos((Math.PI / 3) * i - Math.PI / 6), cy + R * Math.sin((Math.PI / 3) * i - Math.PI / 6))
            ctx.closePath()
            ;[x0, y0] = [cx - s / 2, cy - s / 2]
          } else ctx.rect(x0, y0, s, s)
          ctx.fillStyle = look.fill
          ctx.fill()
          ctx.clip()
          ctx.strokeStyle = look.line
          ctx.lineWidth = Math.max(1, s / 40)
          ctx.beginPath()
          if (kind === 'dificil') for (let k = -s; k < s; k += s / 4) (ctx.moveTo(x0 + k, y0 + s), ctx.lineTo(x0 + k + s, y0))
          else if (kind === 'agua')
            for (let r = 0.3; r < 1; r += 0.35) {
              ctx.moveTo(x0 + s * 0.12, y0 + s * r)
              ctx.bezierCurveTo(x0 + s * 0.35, y0 + s * (r - 0.1), x0 + s * 0.55, y0 + s * (r + 0.1), x0 + s * 0.88, y0 + s * r)
            }
          else {
            ctx.rect(x0 + s * 0.18, y0 + s * 0.18, s * 0.64, s * 0.64)
            ctx.moveTo(x0 + s * 0.18, y0 + s * 0.18)
            ctx.lineTo(x0 + s * 0.82, y0 + s * 0.82)
          }
          ctx.stroke()
          ctx.restore()
        }
      }}
    />
  )
}

function RulerShape({ points, color, label, scale }: { points: number[]; color: string; label: string; scale: number }) {
  if (points.length < 4) return null
  const n = points.length
  const dots = []
  for (let i = 0; i < n; i += 2) dots.push(<Circle key={i} x={points[i]} y={points[i + 1]} radius={4 / scale} fill={color} />)
  return (
    <Group>
      <Line points={points} stroke="#000" strokeWidth={5} opacity={0.5} strokeScaleEnabled={false} />
      <Line points={points} stroke={color} strokeWidth={2} dash={[10, 6]} strokeScaleEnabled={false} />
      {dots}
      <Label x={points[n - 2]} y={points[n - 1] - 12 / scale} scaleX={1 / scale} scaleY={1 / scale}>
        <Tag fill="#0b0a09" stroke={color} strokeWidth={1} pointerDirection="down" pointerWidth={10} pointerHeight={6} />
        <Text text={label} padding={6} fontSize={14} fill="#e9e0cc" fontFamily="Alegreya Sans" />
      </Label>
    </Group>
  )
}

function Ping({ x, y, by, scale }: { x: number; y: number; by: string; scale: number }) {
  const ring = useRef<Konva.Group>(null)
  useEffect(() => {
    if (!ring.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const tw = new Konva.Tween({ node: ring.current, duration: 1.5, scaleX: 1, scaleY: 1, opacity: 0, easing: Konva.Easings.EaseOut })
    tw.play()
    return () => tw.destroy()
  }, [])
  return (
    <Group x={x} y={y}>
      <Group ref={ring} scaleX={0.25} scaleY={0.25}>
        <Circle radius={70 / scale} stroke={LAMP} strokeWidth={3} strokeScaleEnabled={false} />
        <Circle radius={42 / scale} stroke={LAMP} strokeWidth={2} strokeScaleEnabled={false} />
      </Group>
      <Circle radius={5 / scale} fill={LAMP} />
      <Text text={by} y={10 / scale} x={-60 / scale} width={120 / scale} align="center" fontSize={13 / scale} fill="#e9e0cc" />
    </Group>
  )
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'
}

type TokenProps = {
  t: Token
  x: number
  y: number
  cell: number
  scale: number
  img?: string
  bars: Token['bars']
  showBars: boolean
  selected: boolean
  active: boolean
  draggable: boolean
  onDown: (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void
  onOpen: () => void
  onDragMove: (x: number, y: number) => void
  onDragEnd: (x: number, y: number) => void
  facing?: number
  onHover?: (on: boolean) => void
}

function TokenNode({ t, x, y, cell, scale, img, bars, showBars, selected, active, draggable, onDown, onOpen, onDragMove, onDragEnd, facing, onHover }: TokenProps) {
  const image = useImage(img)
  const r = ((t.size * cell) / 2) * 0.92
  const side = image ? Math.min(image.width, image.height) : 0
  const crop = image ? { x: (image.width - side) / 2, y: (image.height - side) / 2, width: side, height: side } : undefined
  const hidden = t.layer === 'gm'
  const down = t.down || (bars.pvMax > 0 && bars.pv <= 0) // caído: 0 PV ou menos
  const bar = (yy: number, v: number, max: number, color: string) =>
    max > 0 && (
      <>
        <Rect x={-r} y={yy} width={r * 2} height={5} fill="#08090a" />
        <Rect x={-r} y={yy} width={r * 2 * clamp(v / max, 0, 1)} height={5} fill={color} />
      </>
    )
  // condições: ícones em pixel art numa fileira logo acima do token (sem cobrir o retrato)
  const conds = (t.conditions ?? []).map((n) => CONDITION[n]).filter(Boolean)
  const shown = conds.slice(0, conds.length > 5 ? 4 : 5)
  const badge = Math.max(r * 0.46, 17 / scale)
  const rowW = (shown.length + (conds.length > shown.length ? 1 : 0)) * (badge + 2)
  return (
    <Group
      x={x}
      y={y}
      opacity={hidden ? 0.6 : 1}
      draggable={draggable}
      onMouseDown={onDown}
      onTouchStart={onDown}
      onDblClick={onOpen}
      onDblTap={onOpen}
      onDragMove={(e) => onDragMove(e.target.x(), e.target.y())}
      onDragEnd={(e) => onDragEnd(e.target.x(), e.target.y())}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
    >
      {active && (
        <Circle
          radius={r * 2.6}
          listening={false}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={r * 2.6}
          fillRadialGradientColorStops={[0, 'rgba(229,169,76,0.55)', 0.4, 'rgba(229,169,76,0.18)', 1, 'rgba(229,169,76,0)']}
        />
      )}
      <Circle
        radius={r}
        fill="#191713"
        stroke={selected ? LAMP : hidden ? GM_LAYER : t.color}
        strokeWidth={selected ? 4 : 3}
        dash={hidden ? [6, 4] : undefined}
        shadowColor="#000"
        shadowBlur={10}
        shadowOpacity={0.7}
      />
      {facing !== undefined && (
        <Line
          points={[r + 9, 0, r + 1, -6, r + 1, 6]}
          rotation={facing}
          closed
          fill={LAMP}
          stroke="#0b0a09"
          strokeWidth={1}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {image ? (
        <Group clipFunc={(ctx) => ctx.arc(0, 0, r - 2, 0, Math.PI * 2)}>
          <KImage image={image} x={-r} y={-r} width={r * 2} height={r * 2} crop={crop} />
        </Group>
      ) : (
        <Text text={initials(t.name)} x={-r} y={-r * 0.42} width={r * 2} align="center" fontSize={r * 0.85} fontFamily="IM Fell English SC" fill="#e9e0cc" listening={false} />
      )}
      {down && (
        <Group listening={false}>
          <Circle radius={r - 2} fill="#000" opacity={0.55} />
          <Line points={[-r * 0.55, -r * 0.55, r * 0.55, r * 0.55]} stroke="#e0635a" strokeWidth={Math.max(3, r * 0.14)} lineCap="round" />
          <Line points={[r * 0.55, -r * 0.55, -r * 0.55, r * 0.55]} stroke="#e0635a" strokeWidth={Math.max(3, r * 0.14)} lineCap="round" />
        </Group>
      )}
      {conds.length > 0 && (
        <Group y={-r - badge - 3} x={-rowW / 2} listening={false}>
          {shown.map((k, i) => (
            <Group key={k.name} x={i * (badge + 2)}>
              <Rect width={badge} height={badge} fill="#0b0a09" opacity={0.85} stroke={condColor(k.name)} strokeWidth={1.5} strokeScaleEnabled={false} />
              <PixelIcon name={k.name} size={badge} />
            </Group>
          ))}
          {conds.length > shown.length && (
            <Group x={shown.length * (badge + 2)}>
              <Rect width={badge} height={badge} fill="#191713" stroke="#655b4b" strokeWidth={1} strokeScaleEnabled={false} />
              <Text text={`+${conds.length - shown.length}`} width={badge} height={badge} align="center" verticalAlign="middle" fontSize={badge * 0.5} fill="#e9e0cc" />
            </Group>
          )}
        </Group>
      )}
      {showBars && (
        <Group y={r + 4} listening={false}>
          {bar(0, bars.pv, bars.pvMax, '#a62c2b')}
          {bar(7, bars.pm, bars.pmMax, '#4a9b8e')}
        </Group>
      )}
      <Text
        text={hidden ? `${t.name} (oculto)` : t.name}
        x={-r * 2}
        y={r + (showBars ? 18 : 5)}
        width={r * 4}
        align="center"
        fontSize={Math.min(13 / scale, r * 0.75)}
        fill="#e9e0cc"
        shadowColor="#000"
        shadowBlur={4}
        shadowOpacity={1}
        listening={false}
      />
    </Group>
  )
}

/** Alça para girar o cone de visão do token selecionado. */
/** Canto do mapa (Mestre): arrastar aumenta ou diminui o mapa sem deformar o desenho; o canto de cima à esquerda fica parado. */
function MapResize({ imgW, value, scale, onChange }: { imgW: number; value: number; scale: number; onChange: (k: number, done: boolean) => void }) {
  const [hover, setHover] = useState(false)
  const [dragging, setDragging] = useState(false)
  const at = (x: number) => clamp(Math.round((x / imgW) * 100) / 100, 0.1, 10)
  const s = 1 / scale
  const label = dragging ? `${Math.round(value * 100)}%` : hover ? 'Arraste: tamanho do mapa' : ''
  const labelW = (label.length * 13 * 0.6 + 10) * s // fonte monoespaçada: dá para saber a largura
  return (
    <Group
      x={imgW * value}
      y={0}
      draggable
      onMouseEnter={(e) => (setHover(true), (e.target.getStage()!.container().style.cursor = 'nesw-resize'))}
      onMouseLeave={(e) => (setHover(false), (e.target.getStage()!.container().style.cursor = ''))}
      onDragStart={() => setDragging(true)}
      onDragMove={(e) => {
        const k = at(e.target.x())
        e.target.position({ x: imgW * k, y: 0 })
        onChange(k, false)
      }}
      onDragEnd={(e) => {
        setDragging(false)
        onChange(at(e.target.x()), true)
      }}
    >
      <Line points={[-22 * s, 0, 0, 0, 0, 22 * s]} stroke="#0b0a09" strokeWidth={7} strokeScaleEnabled={false} lineCap="round" lineJoin="round" />
      <Line points={[-22 * s, 0, 0, 0, 0, 22 * s]} stroke={LAMP} strokeWidth={4} strokeScaleEnabled={false} lineCap="round" lineJoin="round" />
      <Circle radius={8 * s} fill={LAMP} stroke="#0b0a09" strokeWidth={2} strokeScaleEnabled={false} hitStrokeWidth={18} />
      {label && (
        <Label x={-labelW - 14 * s} y={12 * s} listening={false}>
          <Tag fill="#0b0a09" stroke={LAMP} strokeWidth={1} strokeScaleEnabled={false} />
          <Text text={label} fill="#e8e1d3" fontSize={13 * s} padding={5 * s} fontFamily="ui-monospace, monospace" />
        </Label>
      )}
    </Group>
  )
}

function RotateHandle({ t, facing, dist, scale, onRotate }: { t: Token; facing: number; dist: number; scale: number; onRotate: (facing: number, done: boolean) => void }) {
  const a = (facing * Math.PI) / 180
  const at = { x: t.x + Math.cos(a) * dist, y: t.y + Math.sin(a) * dist }
  const angleOf = (x: number, y: number) => Math.round((Math.atan2(y - t.y, x - t.x) * 180) / Math.PI)
  return (
    <>
      <Line points={[t.x, t.y, at.x, at.y]} stroke={LAMP} strokeWidth={1.5} dash={[4, 4]} strokeScaleEnabled={false} listening={false} />
      <Circle
        x={at.x}
        y={at.y}
        radius={9 / scale}
        fill={LAMP}
        stroke="#0b0a09"
        strokeWidth={2}
        strokeScaleEnabled={false}
        draggable
        hitStrokeWidth={14}
        onMouseEnter={(e) => (e.target.getStage()!.container().style.cursor = 'grab')}
        onMouseLeave={(e) => (e.target.getStage()!.container().style.cursor = '')}
        onDragMove={(e) => onRotate(angleOf(e.target.x(), e.target.y()), false)}
        onDragEnd={(e) => {
          const f = angleOf(e.target.x(), e.target.y())
          const b = (f * Math.PI) / 180
          e.target.position({ x: t.x + Math.cos(b) * dist, y: t.y + Math.sin(b) * dist })
          onRotate(f, true)
        }}
      />
    </>
  )
}

/**
 * Memória do que o jogador já viu: uma imagem pequena (1 pixel por célula de meio quadrado) esticada sobre o mapa.
 * O esticamento suaviza as bordas, como névoa se abrindo.
 */
function ExploredMask({ cells, cell }: { cells?: Record<string, 1>; cell: number }) {
  const mask = useMemo(() => {
    const keys = Object.keys(cells ?? {})
    if (!keys.length) return null
    const pts = keys.map((k) => k.split(',').map(Number))
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
    const x0 = Math.min(...xs) - 1, y0 = Math.min(...ys) - 1
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(...xs) - x0 + 2
    canvas.height = Math.max(...ys) - y0 + 2
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#000'
    for (const [x, y] of pts) ctx.fillRect(x - x0, y - y0, 1, 1)
    return { canvas, x0, y0 }
  }, [cells])
  if (!mask) return null
  return (
    <KImage
      image={mask.canvas}
      x={mask.x0 * cell}
      y={mask.y0 * cell}
      width={mask.canvas.width * cell}
      height={mask.canvas.height * cell}
      globalCompositeOperation="destination-out"
    />
  )
}

/** Ícone de condição em pixel art, desenhado como retângulos: fica nítido em qualquer zoom e não pesa. */
function PixelIcon({ name, size }: { name: string; size: number }) {
  const runs = condRuns(name)
  const pad = size * 0.1
  const u = (size - pad * 2) / 10
  return (
    <Shape
      x={pad}
      y={pad}
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(ctx) => {
        for (const r of runs) {
          ctx.setAttr('fillStyle', r.c)
          ctx.fillRect(r.x * u, r.y * u, r.w * u + 0.3, u + 0.3) // 0,3: sem frestas entre os pixels no zoom
        }
      }}
    />
  )
}
