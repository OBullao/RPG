import { useEffect, useState, type ReactNode } from 'react'
import { reachOf } from '../core/aim'
import { intent } from '../core/net'
import { canMove } from '../core/reducer'
import { CONDITIONS, SKILLS, attackBonus, pmLimit, sign, skillBonus, skillUsable } from '../core/rules'
import { getSession, setSession, useSession } from '../core/store'
import { editCampaign } from './useMap'
import type { Character, Spell } from '../core/types'

type Tab = 'ataques' | 'magias' | 'poderes' | 'testes'
const TABS: [Tab, string][] = [
  ['ataques', 'Ataques'],
  ['magias', 'Magias'],
  ['poderes', 'Poderes'],
  ['testes', 'Testes'],
]
const COND = Object.fromEntries(CONDITIONS.map((k) => [k.name, k]))
/** Testes que todo mundo usa em jogo; depois deles, as perícias treinadas. */
const QUICK = ['Iniciativa', 'Percepção', 'Furtividade', 'Fortitude', 'Reflexos', 'Vontade']

// ícones desenhados à mão (traço), na cor de cada tipo de ação
const ICON: Record<string, ReactNode> = {
  espada: <path d="M5 19 19 5M15 5h4v4M7 13l4 4M4 20l3-1-2-2z" />,
  arco: <path d="M6 4c7 2 12 7 14 14M6 4v14h14M10 14l9-9M16 5h3v3" />,
  magia: <path d="M12 3l1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8zM18.5 3.5l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5L16.5 5.5l1.5-.5z" />,
  poder: <path d="M12 3l7 9-7 9-7-9zM12 7v10M8.5 12h7" />,
  teste: <path d="M12 3l8 4.6v8.8L12 21l-8-4.6V7.6zM12 3v6M4 7.6 12 9l8-1.4M12 9l-5 7.4h10z" />,
}

/** Atacar: com o personagem no mapa, primeiro escolhe o alvo (mostra alcance e cobertura); sem token, rola direto. */
export function startAttack(charId: string, attackId: string) {
  const onMap = Object.values(editCampaign(getSession()).tokens).some((t) => t.characterId === charId)
  if (onMap) setSession({ aim: { charId, attackId } })
  else intent({ type: 'attack', charId, attackId })
}

/** Aviso enquanto escolhe o alvo: o que fazer, alcance da arma, rolar sem alvo ou cancelar (Esc). */
export function AimBanner() {
  const aim = useSession((s) => s.aim)
  const a = useSession((s) => (s.aim ? s.campaign?.characters[s.aim.charId]?.attacks.find((x) => x.id === s.aim!.attackId) : undefined))
  useEffect(() => {
    if (!aim) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSession({ aim: undefined })
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [aim])
  if (!aim || !a) return null
  const r = reachOf(a)
  const fmt = (m: number) => `${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m`
  const reach = r.m === undefined ? (r.ranged ? 'alcance não está na ficha' : '') : r.ranged ? `alcance ${fmt(r.m)} (até ${fmt(2 * r.m)} com −5)` : `alcance ${fmt(r.m)}`
  return (
    <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 w-[min(560px,calc(100%-24px))]">
      <div className="frame lit flex flex-wrap items-center justify-center gap-2 px-3 py-2 text-sm" role="status">
        <span>
          Clique no alvo de <strong>{a.name}</strong>
          {reach && ` (${reach})`}. Passe o mouse num token para ver a distância e o que está no caminho.
        </span>
        <button className="btn min-h-7" onClick={() => (setSession({ aim: undefined }), intent({ type: 'attack', charId: aim.charId, attackId: aim.attackId }))}>Rolar sem alvo</button>
        <button className="btn min-h-7" onClick={() => setSession({ aim: undefined })}>Cancelar (Esc)</button>
      </div>
    </div>
  )
}

/**
 * Barra de ações do jogador, no espírito da de Baldur's Gate 3: retrato com PV e PM à esquerda, ações em quadrinhos
 * no meio (ataques, magias, poderes, testes) e o botão redondo de terminar a vez à direita.
 */
export default function ActionBar() {
  const c = useSession((s) => s.campaign!)
  const me = useSession((s) => s.me)
  const openId = useSession((s) => s.charId)
  const portraits = useSession((s) => s.assets)
  const [tab, setTab] = useState<Tab>('ataques')
  const [open, setOpen] = useState(true)
  const [spell, setSpell] = useState<Spell | null>(null)
  const mine = Object.values(c.characters).filter((ch) => ch.owner === me)
  const ch = mine.find((x) => x.id === openId) ?? mine[0]
  if (!ch) return null
  const token = Object.values(c.tokens).find((t) => t.characterId === ch.id) ?? Object.values(c.tokens).find((t) => canMove(c, me, t))
  const active = c.initiative.entries[c.initiative.turn]
  const myTurn = !!active?.tokenId && active.tokenId === token?.id
  const inCombat = c.initiative.entries.length > 0
  const img = ch.portrait ? portraits[ch.portrait] : undefined
  const test = (label: string, bonus: number, init = false) =>
    intent({ type: 'roll', formula: `1d20${sign(bonus)}`, label: `${ch.name}: ${label}`, init: init ? { name: ch.name, tokenId: token?.id } : undefined })

  if (!open)
    return (
      <div className="ironbar border-t border-ferro px-3 py-1 shrink-0 flex items-center gap-2">
        <button className="btn min-h-7 text-sm" onClick={() => setOpen(true)} aria-expanded={false}>
          Ações de {ch.name}
        </button>
        <span className="num text-sm text-cinza">PV {ch.pv}/{ch.pvMax} · PM {ch.pm}/{ch.pmMax}</span>
        {myTurn && <span className="text-lamparina gotica">Sua vez!</span>}
      </div>
    )

  const tiles: ReactNode[] = []
  if (tab === 'ataques')
    for (const a of ch.attacks)
      tiles.push(
        <Tile
          key={a.id}
          icon={a.skill === 'Pontaria' ? 'arco' : 'espada'}
          color="#e0635a"
          name={a.name}
          badge={sign(attackBonus(ch, a))}
          title={`${a.name}: ataque ${sign(attackBonus(ch, a))}, dano ${a.damage || '—'}${a.type ? ` (${a.type})` : ''}`}
          onClick={() => startAttack(ch.id, a.id)}
        />,
      )
  if (tab === 'magias')
    for (const s of [...ch.spells].sort((a, b) => a.circle - b.circle))
      tiles.push(
        <Tile
          key={s.id}
          icon="magia"
          color="#4a9b8e"
          name={s.name}
          badge={`${s.cost}`}
          badgeTeal
          title={`${s.name} (${s.circle}º círculo, ${s.cost} PM)${s.aprims?.length ? ': escolha aprimoramentos' : ''}`}
          disabled={ch.pm + ch.pmTemp < s.cost}
          onClick={() => (s.aprims?.length ? setSpell(spell?.id === s.id ? null : s) : intent({ type: 'use', charId: ch.id, kind: 'spell', id: s.id }))}
        />,
      )
  if (tab === 'poderes')
    for (const p of ch.powers)
      tiles.push(
        <Tile
          key={p.id}
          icon="poder"
          color="#e5a94c"
          name={p.name}
          badge={p.cost ? `${p.cost}` : undefined}
          badgeTeal
          title={`${p.name}${p.cost ? ` (${p.cost} PM)` : ''}${p.tag ? ` · ${p.tag}` : ''}`}
          disabled={p.cost > ch.pm + ch.pmTemp}
          onClick={() => intent({ type: 'use', charId: ch.id, kind: 'power', id: p.id })}
        />,
      )
  if (tab === 'testes') {
    const trained = SKILLS.filter((s) => !QUICK.includes(s.name) && ch.skills[s.name]?.trained).map((s) => s.name)
    for (const name of [...QUICK, ...trained]) {
      const b = skillBonus(ch, name)
      tiles.push(
        <Tile
          key={name}
          icon="teste"
          color="#e6e1d6"
          name={name}
          badge={sign(b)}
          title={`Teste de ${name}: 1d20${sign(b)}${name === 'Iniciativa' ? ' (entra na ordem de iniciativa)' : ''}`}
          disabled={!skillUsable(ch, name)}
          onClick={() => test(name, b, name === 'Iniciativa')}
        />,
      )
    }
  }

  return (
    <section className="relative border-t border-ferro pillars shrink-0 flex items-stretch gap-3 px-3 py-2" aria-label={`Ações de ${ch.name}`}>
      {spell && <AprimPicker ch={ch} s={spell} onClose={() => setSpell(null)} />}
      <Portrait ch={ch} img={img} conditions={token?.conditions ?? []} onOpen={() => setSession({ charId: ch.id })} />

      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <div className="flex flex-wrap content-start gap-1 overflow-y-auto h-[132px] pr-1" role="toolbar" aria-label={TABS.find((t) => t[0] === tab)![1]}>
          {tiles.length ? tiles : <p className="self-center text-sm text-cinza max-w-80">{EMPTY[tab]}</p>}
        </div>
        <div className="flex gap-1" role="tablist" aria-label="Tipo de ação">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={`btn min-h-7 px-3 text-sm ${tab === k ? 'lit text-lamparina' : ''}`} onClick={() => (setTab(k), setSpell(null))}>
              {label}
            </button>
          ))}
          <button className="btn min-h-7 px-2 text-sm ml-auto" onClick={() => setOpen(false)} aria-label="Recolher a barra de ações" title="Recolher">
            ▾
          </button>
        </div>
      </div>

      <EndTurn myTurn={myTurn} inCombat={inCombat} who={active?.name} round={c.initiative.round} />
    </section>
  )
}

const EMPTY: Record<Tab, string> = {
  ataques: 'Nenhum ataque na ficha ainda. Cadastre na aba Combate da ficha.',
  magias: 'Nenhuma magia na ficha. Escolha no campo "Magia do livro", na aba Magias.',
  poderes: 'Nenhum poder ou habilidade na ficha ainda.',
  testes: '',
}

function Tile({ icon, color, name, badge, badgeTeal, title, disabled, onClick }: { icon: string; color: string; name: string; badge?: string; badgeTeal?: boolean; title: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button className="action-tile" onClick={onClick} disabled={disabled} title={title} aria-label={title}>
      <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        {ICON[icon]}
      </svg>
      <span className="action-tile-name">{name}</span>
      {badge && <span className={`action-tile-badge num ${badgeTeal ? 'teal' : ''}`}>{badge}</span>}
    </button>
  )
}

/** Retrato redondo com o anel de PV (como no BG3), PV e PM em números e as condições do token. */
function Portrait({ ch, img, conditions, onOpen }: { ch: Character; img?: string; conditions: string[]; onOpen: () => void }) {
  const pct = ch.pvMax > 0 ? Math.max(0, Math.min(1, ch.pv / ch.pvMax)) : 0
  const ring = pct > 0.5 ? '#4a9b8e' : pct > 0.25 ? '#e5a94c' : '#e0635a'
  return (
    <div className="flex items-center gap-2 shrink-0">
      <button
        className="relative w-[84px] h-[84px] rounded-full p-[5px] shrink-0"
        style={{ background: `conic-gradient(${ring} ${pct * 360}deg, #2e343d 0)` }}
        onClick={onOpen}
        title="Abrir a ficha"
        aria-label={`Abrir a ficha de ${ch.name}`}
      >
        <span className="block w-full h-full rounded-full overflow-hidden bg-abismo border-2 border-abismo flex items-center justify-center">
          {img ? <img src={img} alt="" className="w-full h-full object-cover" /> : <span className="gotica text-3xl text-osso">{ch.name[0]}</span>}
        </span>
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 bg-abismo border border-ferro px-1.5 num text-xs leading-5 whitespace-nowrap" style={{ color: ring }}>
          {ch.pv}/{ch.pvMax}
        </span>
      </button>
      <div className="flex flex-col gap-1 w-28 max-sm:hidden">
        <span className="gotica text-lg leading-tight truncate">{ch.name}</span>
        <div className="text-xs text-cinza num">PM {ch.pm}/{ch.pmMax}{ch.pmTemp ? ` +${ch.pmTemp}` : ''}</div>
        <div className="h-1.5 bg-abismo" aria-hidden="true">
          <div className="h-full bg-eter" style={{ width: `${ch.pmMax > 0 ? Math.max(0, Math.min(100, (ch.pm / ch.pmMax) * 100)) : 0}%` }} />
        </div>
        <div className="flex flex-wrap gap-0.5 min-h-4" title={conditions.join(', ')}>
          {conditions.slice(0, 6).map((n) => (
            <span key={n} className="text-[10px] px-1 font-bold text-osso" style={{ background: COND[n]?.color ?? '#333' }}>{COND[n]?.short ?? n.slice(0, 2)}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Botão redondo de terminar a vez: aceso quando é a sua vez. */
function EndTurn({ myTurn, inCombat, who, round }: { myTurn: boolean; inCombat: boolean; who?: string; round: number }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 shrink-0 w-[104px]">
      <button className={`end-turn ${myTurn ? 'mine' : ''}`} disabled={!myTurn} onClick={() => intent({ type: 'endTurn' })} aria-label="Terminar a minha vez">
        <span className="gotica text-lg leading-none">{myTurn ? 'Terminar' : inCombat ? 'Aguarde' : 'Fora de'}</span>
        <span className="text-xs">{myTurn ? 'a vez' : inCombat ? 'sua vez' : 'combate'}</span>
      </button>
      <span className="text-[11px] text-cinza text-center leading-tight truncate w-full">
        {myTurn ? <span className="text-lamparina">Sua vez! rodada {round}</span> : inCombat ? `Vez de ${who ?? '…'}` : 'Sem iniciativa'}
      </span>
    </div>
  )
}

/** Escolher aprimoramentos antes de lançar (o total não passa do limite de PM). */
function AprimPicker({ ch, s, onClose }: { ch: Character; s: Spell; onClose: () => void }) {
  const [picks, setPicks] = useState<Record<string, number>>({})
  const aprims = s.aprims ?? []
  const total = s.cost + aprims.reduce((t, a) => t + (picks[a.id] ?? 0) * a.cost, 0)
  const limit = pmLimit(ch.level, s.cost)
  return (
    <div className="frame lit absolute bottom-full left-28 mb-2 z-20 p-3 w-80 text-sm flex flex-col gap-1" role="dialog" aria-label={`Aprimoramentos de ${s.name}`}>
      <div className="flex items-center gap-2">
        <span className="gotica text-lg flex-1">{s.name}</span>
        <button className="btn px-2 min-h-7" onClick={onClose} aria-label="Fechar">×</button>
      </div>
      {aprims.map((a) => (
        <div key={a.id} className="flex items-center gap-2">
          <button className="btn min-h-7 px-2 num" onClick={() => setPicks({ ...picks, [a.id]: Math.max(0, (picks[a.id] ?? 0) - 1) })} aria-label={`Tirar ${a.text}`}>−</button>
          <span className="num w-4 text-center">{picks[a.id] ?? 0}</span>
          <button className="btn min-h-7 px-2 num" onClick={() => setPicks({ ...picks, [a.id]: (picks[a.id] ?? 0) + 1 })} aria-label={`Somar ${a.text}`}>+</button>
          <span className="flex-1 min-w-0 truncate" title={a.text}>
            <span className="num">+{a.cost}</span> {a.text}
          </span>
        </div>
      ))}
      <div className="flex items-center gap-2 mt-1">
        <span className={`num flex-1 ${total > limit ? 'text-seiva-claro font-bold' : 'text-cinza'}`}>
          {total} PM (limite {limit})
        </span>
        <button className="btn btn-lamp min-h-8" disabled={total > limit || total > ch.pm + ch.pmTemp} onClick={() => (intent({ type: 'use', charId: ch.id, kind: 'spell', id: s.id, aprims: picks }), onClose())}>
          Lançar
        </button>
      </div>
    </div>
  )
}
