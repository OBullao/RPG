import Konva from 'konva'
import { useEffect, useRef, useState } from 'react'
import { Circle, Group, Image as KImage, Label, Layer, Line, Rect, Shape, Stage, Tag, Text } from 'react-konva'
import { hexCenter, metersText, pathCells, snapPoint } from '../core/grid'
import { dispatch, sendEvent } from '../core/net'
import { GM, canMove } from '../core/reducer'
import { tokenBars } from '../core/rules'
import { onEvent, setSession, useSession } from '../core/store'
import type { FogOp, Grid, Id, Token } from '../core/types'
import { useImage } from './ui'

Konva.dragButtons = [0, 1] // botão do meio também arrasta o mapa

export type Tool = 'select' | 'ruler' | 'ping' | 'fog'
export type FogSettings = { mode: 'reveal' | 'hide'; kind: 'brush' | 'rect' | 'poly'; cells: number }
export type View = { x: number; y: number; scale: number; w: number; h: number }

/** Enquadramento atual do mapa, para criar tokens no centro da tela. */
export const viewport: { current: View } = { current: { x: 0, y: 0, scale: 1, w: 0, h: 0 } }
export const viewCenter = () => {
  const v = viewport.current
  return { x: (v.w / 2 - v.x) / v.scale, y: (v.h / 2 - v.y) / v.scale }
}

const LAMP = '#e0a34a'
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Tira pontos repetidos seguidos (sobram do duplo clique). */
const dedupe = (p: number[]) => {
  const out: number[] = []
  for (let i = 0; i + 1 < p.length; i += 2)
    if (out[out.length - 2] !== p[i] || out[out.length - 1] !== p[i + 1]) out.push(p[i], p[i + 1])
  return out
}

type Props = {
  tool: Tool
  fog: FogSettings
  selected: Id | null
  onSelect: (id: Id | null) => void
  shareRuler: boolean
}

export default function MapView({ tool, fog, selected, onSelect, shareRuler }: Props) {
  const c = useSession((s) => s.campaign)!
  const me = useSession((s) => s.me)
  const assets = useSession((s) => s.assets)
  const isGm = me === GM
  const myName = isGm ? 'Mestre' : c.players[me]?.name ?? 'Jogador'
  const g = c.scene.grid
  const wrap = useRef<HTMLDivElement>(null)
  const stage = useRef<Konva.Stage>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const mapImg = useImage(c.scene.mapAsset ? assets[c.scene.mapAsset] : undefined)
  const mapW = mapImg ? mapImg.width * c.scene.mapScale : 2100
  const mapH = mapImg ? mapImg.height * c.scene.mapScale : 1400
  viewport.current = { ...view, ...size }

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(wrap.current!)
    return () => ro.disconnect()
  }, [])

  // enquadra o mapa quando ele muda
  const fitted = useRef('')
  const fitKey = `${c.scene.mapAsset}|${mapW}|${mapH}`
  useEffect(() => {
    if (!size.w || fitted.current === fitKey) return
    fitted.current = fitKey
    const k = Math.min(size.w / mapW, size.h / mapH) * 0.95
    setView({ scale: k, x: (size.w - mapW * k) / 2, y: (size.h - mapH * k) / 2 })
  }, [fitKey, size.w, size.h, mapW, mapH])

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
  const down = useRef<{ x: number; y: number } | null>(null)
  const drawing = useRef(false)
  const rel = () => stage.current!.getRelativePointerPosition()!

  useEffect(() => {
    setRuler(null)
    setDraft(null)
  }, [tool])

  // régua compartilhada com a mesa
  const lastRuler = useRef(0)
  useEffect(() => {
    if (!shareRuler) return
    const now = Date.now()
    if (ruler?.live && now - lastRuler.current < 80) return
    lastRuler.current = now
    sendEvent({ t: 'ruler', by: me, name: myName, points: ruler?.points ?? [] })
  }, [ruler, shareRuler, me, myName])

  const commitFog = (op: FogOp) => {
    if (op.kind === 'poly' && op.points.length < 6) return
    dispatch({ type: 'fog/op', op: { ...op, points: op.points.map((n) => Math.round(n)) } })
  }

  const onDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const btn = 'button' in e.evt ? e.evt.button : 0
    if (btn !== 0 || space.current) return
    const p = rel()
    if (('altKey' in e.evt && e.evt.altKey) || tool === 'ping') return sendEvent({ t: 'ping', x: p.x, y: p.y, by: myName })
    if (tool === 'ruler') {
      down.current = p
      if (!ruler?.live) setRuler({ points: [p.x, p.y, p.x, p.y], live: true })
    } else if (tool === 'fog' && isGm) {
      if (fog.kind === 'poly') setDraft((d) => (d ? { ...d, points: [...d.points.slice(0, -2), p.x, p.y, p.x, p.y] } : { mode: fog.mode, kind: 'poly', points: [p.x, p.y, p.x, p.y] }))
      else {
        drawing.current = true
        setDraft({ mode: fog.mode, kind: fog.kind, points: [p.x, p.y, p.x, p.y], size: fog.cells * g.size })
      }
    } else if (tool === 'select' && e.target === stage.current) onSelect(null)
  }

  const onMove = () => {
    if (!stage.current?.getPointerPosition()) return
    const p = rel()
    if (ruler?.live) setRuler((r) => r && { ...r, points: [...r.points.slice(0, -2), p.x, p.y] })
    if (!draft) return
    if (draft.kind === 'brush' && drawing.current) setDraft((d) => d && { ...d, points: [...d.points, p.x, p.y] })
    else if (draft.kind === 'rect' && drawing.current) setDraft((d) => d && { ...d, points: [d.points[0], d.points[1], p.x, p.y] })
    else if (draft.kind === 'poly') setDraft((d) => d && { ...d, points: [...d.points.slice(0, -2), p.x, p.y] })
  }

  const onUp = () => {
    if (tool === 'ruler' && ruler?.live && down.current) {
      const p = rel()
      const moved = Math.hypot(p.x - down.current.x, p.y - down.current.y) * view.scale > 6
      if (moved && ruler.points.length === 4) setRuler({ ...ruler, live: false }) // arrastou: régua reta
      else if (!moved) setRuler({ ...ruler, points: [...ruler.points, p.x, p.y] }) // clicou: novo ponto do caminho
      down.current = null
    }
    if (draft && drawing.current) {
      commitFog(draft)
      setDraft(null)
    }
    drawing.current = false
  }

  const onDbl = () => {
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
  useEffect(() => {
    if (!drag?.done) return
    const t = c.tokens[drag.id]
    if (!t || (t.x === drag.x && t.y === drag.y)) return setDrag(null)
    const tm = setTimeout(() => setDrag(null), 1500)
    return () => clearTimeout(tm)
  }, [drag, c.tokens])

  const activeTokenId = c.initiative.entries[c.initiative.turn]?.tokenId
  const tokens = Object.values(c.tokens).sort((a, b) => (a.id === selected ? 1 : b.id === selected ? -1 : b.size - a.size))
  const fogFill = isGm ? '#0c1a16' : '#0a0a09'
  const cursor = { select: 'default', ruler: 'crosshair', ping: 'pointer', fog: 'crosshair' }[tool]

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden bg-abismo" style={{ cursor, touchAction: 'none' }}>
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
            const ev = e.evt as MouseEvent | undefined
            const middle = !!ev && 'buttons' in ev && (ev.buttons & 4) !== 0
            if (tool !== 'select' && !space.current && !middle) stage.current!.stopDrag()
          }}
          onDragMove={(e) => e.target === stage.current && setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() }))}
          onDragEnd={(e) => e.target === stage.current && setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() }))}
          onWheel={onWheel}
          onMouseDown={onDown}
          onTouchStart={(e) => e.evt.touches.length === 1 && onDown(e)}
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
            {mapImg ? <KImage image={mapImg} width={mapW} height={mapH} /> : <Rect width={mapW} height={mapH} fill="#191916" />}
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

          <Layer>
            {tokens.map((t) => {
              const pos = drag?.id === t.id ? drag : t
              const movable = tool === 'select' && canMove(c, me, t)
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
                  showBars={t.showBars || canMove(c, me, t)}
                  selected={t.id === selected}
                  active={t.id === activeTokenId}
                  draggable={movable}
                  onDown={() => tool === 'select' && onSelect(t.id)}
                  onOpen={() => t.characterId && setSession({ charId: t.characterId })}
                  onDragMove={(x, y) => {
                    setDrag({ id: t.id, x, y })
                    if (Date.now() - lastSend.current > 60) {
                      lastSend.current = Date.now()
                      dispatch({ type: 'token/patch', id: t.id, patch: { x: Math.round(x), y: Math.round(y) } })
                    }
                  }}
                  onDragEnd={(x0, y0) => {
                    const [x, y] = (g.snap ? snapPoint(g, x0, y0, t.size) : [x0, y0]).map(Math.round)
                    setDrag({ id: t.id, x, y, done: true })
                    dispatch({ type: 'token/patch', id: t.id, patch: { x, y } })
                  }}
                />
              )
            })}
          </Layer>

          <Layer listening={false} visible={c.fog.enabled} opacity={isGm ? 0.55 : 1}>
            <Rect x={-50000} y={-50000} width={100000} height={100000} fill={fogFill} />
            {c.fog.ops.map((op, i) => (
              <FogShape key={i} op={op} fill={fogFill} />
            ))}
            {draft && <FogShape op={draft} fill={fogFill} />}
          </Layer>

          <Layer listening={false}>
            {draft && (
              <Line points={draft.points} closed={draft.kind !== 'brush'} stroke="#7fb4a4" strokeWidth={1.5} dash={[6, 4]} strokeScaleEnabled={false} />
            )}
            {Object.entries(rulers).map(([by, r]) => (
              <RulerShape key={by} points={r.points} color="#a6a194" label={`${r.name}: ${metersText(pathCells(g, r.points), g)}`} scale={view.scale} />
            ))}
            {ruler && <RulerShape points={ruler.points} color={LAMP} label={metersText(pathCells(g, ruler.points), g)} scale={view.scale} />}
            {pings.map((p) => (
              <Ping key={p.id} x={p.x} y={p.y} by={p.by} scale={view.scale} />
            ))}
          </Layer>
        </Stage>
      )}
      {/* escuridão nas bordas: a mesa é iluminada só pela lamparina */}
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 50%, transparent 55%, #00000099 100%)' }} />
      {!c.scene.mapAsset && (
        <p className="pointer-events-none absolute inset-x-0 top-1/2 text-center text-cinza px-6">
          {isGm ? 'Carregue um mapa em “Configurar mesa”, ou use a grade vazia.' : 'O Mestre ainda não carregou um mapa.'}
        </p>
      )}
    </div>
  )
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
        <Tag fill="#121311" stroke={color} strokeWidth={1} pointerDirection="down" pointerWidth={10} pointerHeight={6} />
        <Text text={label} padding={6} fontSize={14} fill="#e3dccb" fontFamily="Alegreya Sans" />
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
      <Text text={by} y={10 / scale} x={-60 / scale} width={120 / scale} align="center" fontSize={13 / scale} fill="#e3dccb" />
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
  onDown: () => void
  onOpen: () => void
  onDragMove: (x: number, y: number) => void
  onDragEnd: (x: number, y: number) => void
}

function TokenNode({ t, x, y, cell, scale, img, bars, showBars, selected, active, draggable, onDown, onOpen, onDragMove, onDragEnd }: TokenProps) {
  const image = useImage(img)
  const r = ((t.size * cell) / 2) * 0.92
  const side = image ? Math.min(image.width, image.height) : 0
  const crop = image ? { x: (image.width - side) / 2, y: (image.height - side) / 2, width: side, height: side } : undefined
  const bar = (yy: number, v: number, max: number, color: string) =>
    max > 0 && (
      <>
        <Rect x={-r} y={yy} width={r * 2} height={5} fill="#0a0a09" />
        <Rect x={-r} y={yy} width={r * 2 * clamp(v / max, 0, 1)} height={5} fill={color} />
      </>
    )
  return (
    <Group
      x={x}
      y={y}
      draggable={draggable}
      onMouseDown={onDown}
      onTouchStart={onDown}
      onDblClick={onOpen}
      onDblTap={onOpen}
      onDragMove={(e) => onDragMove(e.target.x(), e.target.y())}
      onDragEnd={(e) => onDragEnd(e.target.x(), e.target.y())}
    >
      {active && (
        <Circle
          radius={r * 2.6}
          listening={false}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={r * 2.6}
          fillRadialGradientColorStops={[0, 'rgba(224,163,74,0.55)', 0.4, 'rgba(224,163,74,0.18)', 1, 'rgba(224,163,74,0)']}
        />
      )}
      <Circle radius={r} fill="#24231f" stroke={selected ? LAMP : t.color} strokeWidth={selected ? 4 : 3} shadowColor="#000" shadowBlur={10} shadowOpacity={0.7} />
      {image ? (
        <Group clipFunc={(ctx) => ctx.arc(0, 0, r - 2, 0, Math.PI * 2)}>
          <KImage image={image} x={-r} y={-r} width={r * 2} height={r * 2} crop={crop} />
        </Group>
      ) : (
        <Text text={initials(t.name)} x={-r} y={-r * 0.42} width={r * 2} align="center" fontSize={r * 0.85} fontFamily="Grenze Gotisch" fill="#e3dccb" listening={false} />
      )}
      {showBars && (
        <Group y={r + 4} listening={false}>
          {bar(0, bars.pv, bars.pvMax, '#b8432e')}
          {bar(7, bars.pm, bars.pmMax, '#6a7fa8')}
        </Group>
      )}
      <Text
        text={t.name}
        x={-r * 2}
        y={r + (showBars ? 18 : 5)}
        width={r * 4}
        align="center"
        fontSize={Math.min(13 / scale, r * 0.75)}
        fill="#e3dccb"
        shadowColor="#000"
        shadowBlur={4}
        shadowOpacity={1}
        listening={false}
      />
    </Group>
  )
}
