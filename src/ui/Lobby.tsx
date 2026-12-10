import { useEffect, useState } from 'react'
import { startHost, startPlayer, stop } from '../core/net'
import { loadAll, readFile, replaceAll } from '../core/persist'
import { GM } from '../core/reducer'
import { migrate, newCampaign } from '../core/rules'
import { getSession, localMe, saveMe, setSession, toast, useSession } from '../core/store'
import type { Campaign, Id } from '../core/types'
import { pickFile } from '../core/image'
import { Sigil } from './ui'

export function leaveTable() {
  stop()
  history.replaceState(null, '', location.pathname)
  setSession({ role: null, campaign: null, status: 'idle', statusText: undefined, online: [] })
}

/** Natal: de 1º de dezembro a 6 de janeiro (Dia de Reis) o menu ganha neve e o cordão de luzes. */
const isChristmas = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6)

function openAsGm(saved: Campaign, assets: Record<Id, string>) {
  const campaign = migrate(saved)
  setSession({ role: 'gm', me: GM, campaign, assets })
  history.replaceState(null, '', location.pathname)
  startHost(campaign.code)
}

export default function Lobby({ waiting }: { waiting: boolean }) {
  const params = new URLSearchParams(location.search)
  const [saved, setSaved] = useState<{ campaign: Campaign | null; assets: Record<Id, string> } | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState(params.get('sala')?.toUpperCase() ?? '')
  const [player, setPlayer] = useState(() => localMe().name)
  const statusText = useSession((s) => s.statusText)
  const [natal] = useState(() => isChristmas())

  useEffect(() => {
    loadAll().then(setSaved, () => setSaved({ campaign: null, assets: {} }))
    // voltou pelo link (recarregou a página): entra de novo sozinho
    if (params.get('sala') && localMe().name && getSession().role === null) join()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const create = async () => {
    if (saved?.campaign && !confirm(`Isso substitui a campanha salva "${saved.campaign.name}". Exporte antes se quiser guardar. Continuar?`)) return
    const c = newCampaign(name.trim() || 'Nova campanha')
    await replaceAll(c, {})
    openAsGm(c, {})
  }

  const importJson = async () => {
    const file = await pickFile('.json,application/json')
    if (!file) return
    try {
      const { campaign, assets } = await readFile(file)
      if (saved?.campaign && !confirm(`Isso substitui a campanha salva "${saved.campaign.name}". Continuar?`)) return
      await replaceAll(campaign, assets)
      openAsGm(campaign, assets)
    } catch (e) {
      toast((e as Error).message)
    }
  }

  const join = () => {
    const c = code.trim().toUpperCase()
    if (!c) return toast('Digite o código da mesa que o Mestre passou.')
    if (!player.trim()) return toast('Digite seu nome.')
    const me = { ...localMe(), name: player.trim() }
    saveMe(me)
    setSession({ role: 'player', me: me.pid, campaign: null, assets: {} })
    history.replaceState(null, '', `${location.pathname}?sala=${c}`)
    startPlayer(c)
  }

  const cancel = () => {
    leaveTable()
    setCode('')
  }

  return (
    <main className="relative min-h-full overflow-hidden bg-abismo">
      <Megastructure natal={natal} />
      {natal && <Snow />}
      <div className="relative z-10 min-h-full flex items-center px-6 sm:px-12 lg:px-24 py-12">
        <section className="w-full max-w-[460px]">
          <h1 className="text-[clamp(3rem,8vw,5.5rem)] leading-[0.9] text-osso">Mesa Tormenta</h1>
          <p className="text-cinza mt-4 max-w-[42ch]">
            Mesa virtual para Tormenta 20. O navegador do Mestre é a sala: até 10 jogadores entram pelo código, sem instalar nada.
          </p>
          {natal && <p className="gotica text-2xl text-critico mt-4">Boas festas! Que o seu d20 caia no 20.</p>}
          <div className="my-6">
            <Sigil variant={1} />
          </div>

          <div className="frame p-5">
            <h2 className="text-2xl mb-3">Sou o Mestre</h2>
            {saved === null ? (
              <p className="text-cinza">Procurando campanha salva…</p>
            ) : saved.campaign ? (
              <div className="flex flex-col gap-2">
                <button className="btn btn-lamp" onClick={() => openAsGm(saved.campaign!, saved.assets)}>
                  Continuar “{saved.campaign.name}”
                </button>
                <div className="flex gap-2 items-end">
                  <label className="flex-1">
                    <span className="label">Ou comece outra</span>
                    <input className="field" placeholder="Nome da campanha" value={name} onChange={(e) => setName(e.target.value)} />
                  </label>
                  <button className="btn" onClick={create}>Criar</button>
                </div>
                <button className="btn" onClick={importJson}>Importar campanha (.json)</button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <label>
                  <span className="label">Nome da campanha</span>
                  <input className="field" placeholder="A Flecha de Fogo" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
                </label>
                <button className="btn btn-lamp" onClick={create}>Criar mesa</button>
                <button className="btn" onClick={importJson}>Importar campanha (.json)</button>
              </div>
            )}
          </div>

          <div className="frame p-5 mt-4">
            <h2 className="text-2xl mb-3">Sou jogador</h2>
            {waiting ? (
              <div className="flex flex-col gap-3">
                <p aria-live="polite">{statusText ?? 'Conectando…'}</p>
                <button className="btn" onClick={cancel}>Cancelar</button>
              </div>
            ) : (
              <form className="flex flex-col gap-2" onSubmit={(e) => (e.preventDefault(), join())}>
                <div className="grid grid-cols-[8rem_1fr] gap-2">
                  <label>
                    <span className="label">Código da mesa</span>
                    <input className="field num uppercase tracking-widest" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" />
                  </label>
                  <label>
                    <span className="label">Seu nome</span>
                    <input className="field" value={player} onChange={(e) => setPlayer(e.target.value)} autoComplete="nickname" />
                  </label>
                </div>
                <button className="btn btn-lamp">Entrar na mesa</button>
              </form>
            )}
          </div>
          <p className="text-xs text-ferro-claro mt-6">A campanha fica salva no navegador do Mestre. Exporte o .json de vez em quando como cópia de segurança.</p>
        </section>
      </div>
    </main>
  )
}

/** Neve caindo devagar sobre a megaestrutura (parada, se a pessoa pediu menos movimento). */
function Snow() {
  const [flakes] = useState(() =>
    Array.from({ length: 110 }, (_, i) => ({
      left: Math.random() * 100,
      top: Math.random() * 100,
      size: 2 + Math.random() * 3.5,
      dur: 10 + Math.random() * 14,
      delay: -Math.random() * 24,
      drift: (Math.random() - 0.5) * 60,
      o: 0.35 + Math.random() * 0.55,
      key: i,
    })),
  )
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.key}
          className="snowflake"
          style={{
            left: `${f.left}%`,
            top: `${f.top}vh`,
            ['--t' as string]: `${f.top}vh`,
            width: f.size,
            height: f.size,
            opacity: f.o,
            animationDuration: `${f.dur}s`,
            animationDelay: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}px`,
          }}
        />
      ))}
    </div>
  )
}

/** Ponto de uma curva que pende entre dois apoios (para pendurar as lâmpadas). */
const sag = (x0: number, y0: number, x1: number, y1: number, dip: number, t: number) => {
  const [cx, cy] = [(x0 + x1) / 2, Math.max(y0, y1) + dip]
  return [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1]
}
const BULBS = ['#e6c675', '#a62c2b', '#4a9b8e', '#e5a94c']

/** Cordão de luzes do posto avançado: fios pendurados entre os pilares, lâmpadas piscando nas cores da mesa. */
function Garland() {
  const spans: [number, number, number, number, number][] = [
    [560, -6, 1060, -6, 70], // no alto (é o que aparece no celular)
    [1100, 300, 1260, 300, 46],
    [1410, 300, 1600, 280, 52],
    [760, 470, 980, 470, 40],
    [1100, 760, 1260, 760, 34],
  ]
  return (
    <g>
      {spans.map(([x0, y0, x1, y1, dip], s) => {
        const [cx, cy] = [(x0 + x1) / 2, Math.max(y0, y1) + dip]
        const n = Math.round((x1 - x0) / 22)
        return (
          <g key={s}>
            <path d={`M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}`} stroke="#0b0a09" strokeWidth="1.6" fill="none" />
            {Array.from({ length: n - 1 }, (_, i) => {
              const [x, y] = sag(x0, y0, x1, y1, dip, (i + 1) / n)
              const color = BULBS[(i + s) % BULBS.length]
              return (
                <g key={i} className="bulb" style={{ animationDelay: `${((i * 7 + s * 3) % 11) * 0.37}s` }}>
                  <circle cx={x} cy={y + 6} r="11" fill={color} opacity="0.22" />
                  <ellipse cx={x} cy={y + 6} rx="3.2" ry="4.6" fill={color} />
                  <rect x={x - 1.6} y={y - 0.5} width="3.2" height="2.6" fill="#3d372d" />
                </g>
              )
            })}
          </g>
        )
      })}
    </g>
  )
}

/** Cenário: pilares colossais, escadaria para o abismo, galhos secos e uma janela acesa, o posto avançado. */
function Megastructure({ natal }: { natal: boolean }) {
  return (
    <svg className="absolute inset-0 w-full h-full" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="lamp" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#e5a94c" stopOpacity="0.55" />
          <stop offset="0.35" stopColor="#d9822b" stopOpacity="0.18" />
          <stop offset="1" stopColor="#d9822b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="abyss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.45" stopColor="#0b0a09" stopOpacity="0" />
          <stop offset="1" stopColor="#050607" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="haze" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0b0a09" stopOpacity="0.96" />
          <stop offset="0.42" stopColor="#0b0a09" stopOpacity="0.55" />
          <stop offset="1" stopColor="#0b0a09" stopOpacity="0" />
        </linearGradient>
        <pattern id="fine" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0 V24 M0 24 H24" stroke="#ffffff" strokeOpacity="0.025" fill="none" />
        </pattern>
      </defs>
      <rect width="1600" height="1000" fill="#0b0a09" />
      <rect width="1600" height="1000" fill="url(#fine)" />
      {/* pilares distantes */}
      <g fill="#16140f">
        {[620, 760, 905, 1040, 1180, 1330, 1470].map((x, i) => (
          <rect key={x} x={x} y={-20} width={34 + (i % 3) * 10} height={1040} />
        ))}
      </g>
      {/* vigas entre eles */}
      <g stroke="#1a1813" strokeWidth="10">
        <path d="M620 210 H1520 M760 470 H1380 M905 690 H1600" />
      </g>
      {/* neve acumulada em cima das vigas */}
      {natal && (
        <g stroke="#cfd8dc" strokeOpacity="0.32" strokeWidth="3" strokeLinecap="round">
          <path d="M620 204 H1520 M760 464 H1380 M905 684 H1600" />
        </g>
      )}
      {/* pilares próximos, com sulcos */}
      <g>
        {[
          [980, 120],
          [1260, 150],
        ].map(([x, w]) => (
          <g key={x}>
            <rect x={x} y={-20} width={w} height={1040} fill="#181510" />
            <path d={`M${x + 18} -20 V1020 M${x + w - 18} -20 V1020 M${x} 300 H${x + w} M${x} 304 H${x + w} M${x} 760 H${x + w}`} stroke="#2c2720" strokeWidth="1.5" />
          </g>
        ))}
      </g>
      {/* escadaria descendo para o escuro */}
      <path
        d="M1600 520 h-60 v26 h-60 v26 h-60 v26 h-60 v26 h-60 v26 h-60 v26 h-60 v26 h-60 v26 h-60 v26 h-60 v26 h-60 v26 h-60 v26"
        stroke="#3a3329" strokeWidth="2" fill="none"
      />
      <path d="M1600 548 L880 860" stroke="#25211b" strokeWidth="1" />
      {/* o posto avançado: uma janela acesa no pilar */}
      <g style={{ animation: 'flicker 5s ease-in-out infinite' }}>
        <circle cx="1320" cy="420" r="230" fill="url(#lamp)" />
      </g>
      <rect x="1308" y="398" width="24" height="38" fill="#e5a94c" />
      <path d="M1308 417 H1332 M1320 398 V436" stroke="#5a3d17" strokeWidth="2" />
      {/* galhos secos entrando pelo alto */}
      <g stroke="#23282e" strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M1600 40 C1490 70 1430 40 1360 90 C1320 118 1290 108 1250 140" />
        <path d="M1440 62 C1420 30 1395 24 1370 8" />
        <path d="M1360 90 C1350 130 1330 150 1300 170" strokeWidth="2" />
      </g>
      {natal && (
        <>
          {/* frutinhas de azevinho nas pontas dos galhos */}
          <g fill="#a62c2b">
            {[
              [1252, 140], [1258, 146], [1246, 147], [1302, 170], [1296, 176], [1371, 9], [1376, 15],
            ].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="4" />
            ))}
          </g>
          <Garland />
        </>
      )}
      <rect width="1600" height="1000" fill="url(#abyss)" />
      <rect width="1600" height="1000" fill="url(#haze)" />
    </svg>
  )
}
