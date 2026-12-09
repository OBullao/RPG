import { useEffect, useRef, useState } from 'react'
import { useSession } from '../core/store'
import type { LogEntry } from '../core/types'

/**
 * 20 natural: asas de anjo, raios de luz e relâmpagos amarelos no centro da tela.
 * 1 natural: uma caveira atrás do número. Aparece para todos que receberam a rolagem
 * (a oculta, só o Mestre recebe).
 */
export default function CritBurst() {
  const log = useSession((s) => s.campaign!.log)
  const seen = useRef<Set<string> | null>(null)
  seen.current ??= new Set(log.map((e) => e.id)) // o que já estava no log ao abrir não toca
  const [show, setShow] = useState<{ e: LogEntry; key: number } | null>(null)

  useEffect(() => {
    const fresh = log.filter((e) => !seen.current!.has(e.id))
    fresh.forEach((e) => seen.current!.add(e.id))
    const hit = [...fresh].reverse().find((e) => e.kind === 'roll' && (e.roll?.nat === 20 || e.roll?.nat === 1))
    if (hit) setShow({ e: hit, key: Date.now() })
  }, [log])

  useEffect(() => {
    if (!show) return
    const t = setTimeout(() => setShow(null), 3000)
    return () => clearTimeout(t)
  }, [show])

  if (!show) return null
  const { e } = show
  const win = e.roll!.nat === 20
  return (
    <div key={show.key} className="crit-burst fixed inset-0 z-50 pointer-events-none flex flex-col items-center justify-center" role="alert" aria-live="assertive">
      <div className={`absolute inset-0 ${win ? 'crit-veil-win' : 'crit-veil-fail'}`} />
      <svg className="crit-art relative w-[min(92vw,760px)] h-auto" viewBox="0 0 600 400" aria-hidden="true">
        {win ? <Glory /> : <Skull />}
        <text
          x="300"
          y={win ? 236 : 262}
          textAnchor="middle"
          className="gotica"
          fontSize={win ? 150 : 170}
          fontWeight={700}
          fill={win ? '#e6c675' : '#e0635a'}
          stroke="#0e1012"
          strokeWidth={10}
          paintOrder="stroke"
          style={{ filter: `drop-shadow(0 0 18px ${win ? '#f7d44acc' : '#a62c2bcc'})` }}
        >
          {win ? '20' : '1'}
        </text>
      </svg>
      <div className="relative text-center -mt-2 px-4">
        <p className={`gotica text-[clamp(1.8rem,5vw,3rem)] leading-none ${win ? 'text-critico' : 'text-seiva-claro'}`} style={{ textShadow: '0 2px 0 #0e1012, 0 0 24px #0e1012' }}>
          {win ? 'Sucesso crítico' : 'Falha crítica'}
        </p>
        <p className="mt-2 text-osso text-lg" style={{ textShadow: '0 1px 0 #0e1012, 0 0 12px #0e1012' }}>
          <strong>{e.author}</strong>
          {e.label ? `: ${e.label.replace(`${e.author}: `, '')}` : ''} <span className="num">({e.roll!.formula} = {e.roll!.total})</span>
        </p>
      </div>
    </div>
  )
}

/** Raios de luz girando, relâmpagos e asas abertas. Desenho próprio. */
function Glory() {
  const rays = Array.from({ length: 20 }, (_, i) => (i * 360) / 20)
  const bolts = [20, 80, 150, 200, 265, 330]
  // penas: um leque saindo do ombro; as de baixo são mais longas
  const feathers = Array.from({ length: 9 }, (_, i) => ({ theta: 6 + i * 9, len: 250 - i * 14, w: 15 - i * 0.6 }))
  const wing = (
    <>
      {feathers.map((f, i) => (
        <ellipse key={`p${i}`} cx={-f.len / 2} cy={0} rx={f.len / 2} ry={f.w} transform={`rotate(${f.theta})`} fill="#f2eee6" stroke="#c9a94e" strokeWidth={2} />
      ))}
      {feathers.map((f, i) => (
        <ellipse key={`c${i}`} cx={-f.len * 0.3} cy={0} rx={f.len * 0.3} ry={f.w * 0.9} transform={`rotate(${f.theta + 4})`} fill="#fbf7ee" stroke="#d9bf6a" strokeWidth={1.5} />
      ))}
      <path d="M0 0 C -40 -70 -110 -95 -170 -88" stroke="#e6c675" strokeWidth={9} fill="none" strokeLinecap="round" />
    </>
  )
  return (
    <>
      <defs>
        <radialGradient id="crit-fade-g">
          <stop offset="0.25" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask id="crit-fade">
          <rect width="600" height="400" fill="url(#crit-fade-g)" />
        </mask>
        <radialGradient id="crit-halo">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#f7d44a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#f7d44a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g mask="url(#crit-fade)">
      <g className="crit-rays" style={{ transformOrigin: '300px 200px' }}>
        {rays.map((a, i) => (
          <polygon key={a} points="300,200 690,186 690,214" fill={i % 2 ? '#f7d44a' : '#e6c675'} opacity={i % 2 ? 0.55 : 0.35} transform={`rotate(${a} 300 200)`} />
        ))}
      </g>
      </g>
      <circle cx="300" cy="200" r="190" fill="url(#crit-halo)" />
      <g className="crit-wings" style={{ transformOrigin: '300px 200px' }}>
        <g transform="translate(262 196)">{wing}</g>
        <g transform="translate(338 196) scale(-1 1)">{wing}</g>
      </g>
      <g className="crit-bolts">
        {bolts.map((a) => (
          <path key={a} d="M0 -10 L 14 6 L 4 8 L 20 30 L -2 10 L 8 8 Z" fill="#f7d44a" stroke="#0e1012" strokeWidth={2} transform={`rotate(${a} 300 200) translate(300 26) scale(1.6)`} />
        ))}
      </g>
    </>
  )
}

/** Caveira rachada e carrancuda, com brasas vermelhas nos olhos. Desenho próprio. */
function Skull() {
  const upper = 'M222 300 L 234 318 L 246 300 L 258 320 L 270 300 L 282 322 L 294 300 L 306 322 L 318 300 L 330 320 L 342 300 L 354 320 L 366 300 L 378 318'
  return (
    <>
      <defs>
        <radialGradient id="crit-blood">
          <stop offset="0" stopColor="#a62c2b" stopOpacity="0.75" />
          <stop offset="0.6" stopColor="#5a1312" stopOpacity="0.35" />
          <stop offset="1" stopColor="#0e1012" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="crit-bone" cx="0.45" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#d9d0bd" />
          <stop offset="0.65" stopColor="#a99f8a" />
          <stop offset="1" stopColor="#5f574a" />
        </radialGradient>
      </defs>
      <circle cx="300" cy="190" r="200" fill="url(#crit-blood)" />
      <g className="crit-skull" style={{ transformOrigin: '300px 200px' }} stroke="#0e1012" strokeWidth={5} strokeLinejoin="round">
        <path
          d="M300 30 C 210 30 150 92 150 170 C 150 206 162 230 180 250 C 192 263 194 278 192 292 L 214 306 L 222 352 L 378 352 L 386 306 L 408 292 C 406 278 408 263 420 250 C 438 230 450 206 450 170 C 450 92 390 30 300 30 Z"
          fill="url(#crit-bone)"
        />
        {/* sombras das maçãs do rosto */}
        <path d="M186 236 C 206 252 226 256 244 250 L 236 280 C 214 280 196 268 186 236 Z" fill="#0e1012" opacity={0.35} stroke="none" />
        <path d="M414 236 C 394 252 374 256 356 250 L 364 280 C 386 280 404 268 414 236 Z" fill="#0e1012" opacity={0.35} stroke="none" />
        {/* órbitas inclinadas para dentro: cara de raiva */}
        <path d="M204 150 L 284 176 C 290 202 276 224 248 226 C 218 228 200 204 204 150 Z" fill="#0e1012" />
        <path d="M396 150 L 316 176 C 310 202 324 224 352 226 C 382 228 400 204 396 150 Z" fill="#0e1012" />
        <circle cx="252" cy="196" r="8" fill="#e0635a" stroke="none" className="crit-eye" style={{ filter: 'drop-shadow(0 0 8px #e0635a)' }} />
        <circle cx="348" cy="196" r="8" fill="#e0635a" stroke="none" className="crit-eye" style={{ filter: 'drop-shadow(0 0 8px #e0635a)' }} />
        <path d="M300 234 L 282 270 C 290 276 297 272 300 264 C 303 272 310 276 318 270 Z" fill="#0e1012" />
        <path d="M214 300 L 386 300" fill="none" strokeWidth={4} />
        <path d={upper} fill="#d9d0bd" strokeWidth={3} />
        <path d="M232 334 L 368 334 M256 322 L 256 352 M280 324 L 280 352 M300 324 L 300 352 M320 324 L 320 352 M344 322 L 344 352" fill="none" strokeWidth={3} />
        <path d="M300 32 L 288 66 L 310 92 L 292 124 L 306 148" fill="none" strokeWidth={4} />
        <path d="M418 118 L 392 132 L 402 156 L 388 166" fill="none" strokeWidth={3} />
      </g>
    </>
  )
}
