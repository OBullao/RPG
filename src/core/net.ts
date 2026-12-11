// Conexão ao vivo sem servidor próprio: o navegador do Mestre é a sala (PeerJS / WebRTC).
// Jogadores mandam pedidos; o Mestre confere permissão, aplica e devolve a cada um só o que ele pode ver.
import Peer, { type DataConnection, type PeerOptions } from 'peerjs'
import { EXEC, GENERAL, canSpend, convert, execOf, inCombat, spend, type Exec } from './actions'
import { aimAt, aimMods, aimProblem } from './aim'
import { roll } from './dice'
import { applyPatches, diff, type Patch } from './diff'
import { saveAsset, saveBackup, saveCampaign } from './persist'
import { GM, allowed, assetRefs, canMove, reduce, viewFor } from './reducer'
import { CLASS_TABLE, REST, attackBonus, defense, levelGains, multiplyDice, pmLimit, restGains, sign, uid, type RestKind } from './rules'
import { blockers } from './vision'
import { emitLocal, getSession, localMe, setSession, toast, type Ev } from './store'
import { SCENE_ACTIONS, type Action, type Attack, type Campaign, type Character, type Id, type LogEntry, type SceneAction, type Spell } from './types'

const PREFIX = 'mesa-t20-'
export const MAX_PLAYERS = 10
const env = import.meta.env
// Servidor de salas próprio é opcional; sem nada configurado usa o gratuito do PeerJS.
const PEER_OPTS: PeerOptions = env.VITE_PEER_HOST
  ? { host: env.VITE_PEER_HOST, port: Number(env.VITE_PEER_PORT || 443), path: env.VITE_PEER_PATH || '/', secure: env.VITE_PEER_SECURE !== 'false' }
  : {}

export type Intent =
  | { type: 'roll'; formula: string; label?: string; hidden?: boolean; init?: { name: string; tokenId?: Id } }
  | { type: 'chat'; text: string; to?: Id }
  | { type: 'attack'; charId: Id; attackId: Id; hidden?: boolean; targetId?: Id }
  | { type: 'use'; charId: Id; kind: 'power' | 'spell'; id: Id; hidden?: boolean; aprims?: Record<Id, number> }
  | { type: 'threatAttack'; tokenId: Id; attackId: Id; hidden?: boolean }
  | { type: 'rest'; charId: Id; kind: RestKind; care?: boolean }
  | { type: 'endTurn' }
  | { type: 'act'; charId: Id; what: string } // ação geral (investida, levantar…), 'converter' ou 'resetar'
  | { type: 'levelup'; charId: Id; abilities: Record<number, string> }

type Msg =
  | { t: 'hello'; pid: Id; secret: string; name: string }
  | { t: 'act'; a: Action }
  | { t: 'intent'; i: Intent }
  | { t: 'ev'; e: Ev }
  | { t: 'asset'; id: Id; data: string }
  | { t: 'p'; p: Patch[] }
  | { t: 'online'; ids: Id[] }
  | { t: 'error'; text: string }

type Link = { conn: DataConnection; pid?: Id; last?: Campaign; sent: Set<Id> }

let peer: Peer | null = null
let gen = 0 // invalida tentativas antigas ao trocar de sala
const links = new Set<Link>()
let hostConn: DataConnection | null = null
let saveTimer = 0

const send = (conn: DataConnection | null, m: Msg) => {
  try {
    if (conn?.open) conn.send(m)
  } catch (e) {
    console.warn('falha ao enviar', e)
  }
}
const isGm = () => getSession().role === 'gm'

export function stop() {
  gen++
  peer?.destroy()
  peer = null
  links.clear()
  hostConn = null
}

// ---------- Mestre ----------

export function startHost(code: string) {
  stop()
  const my = gen
  let tries = 0
  setSession({ status: 'connecting', statusText: 'Abrindo a sala…' })
  const open = () => {
    if (my !== gen) return
    const p = new Peer(PREFIX + code, PEER_OPTS)
    peer = p
    p.on('open', () => setSession({ status: 'online', statusText: undefined }))
    p.on('connection', (conn) => {
      const link: Link = { conn, sent: new Set() }
      conn.on('data', (d) => {
        try {
          onHostMsg(link, d as Msg)
        } catch (e) {
          console.warn('mensagem recusada', e)
        }
      })
      const drop = () => {
        links.delete(link)
        sendOnline()
      }
      conn.on('close', drop)
      conn.on('error', drop)
    })
    p.on('disconnected', () => setTimeout(() => my === gen && !p.destroyed && p.disconnected && p.reconnect(), 2000))
    p.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        p.destroy()
        tries++
        setSession({
          status: 'connecting',
          statusText: tries > 2 ? 'Essa mesa parece aberta em outra aba ou outro PC. Feche lá para abrir aqui.' : 'Reabrindo a sala…',
        })
        setTimeout(open, 3000)
      } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        setSession({ status: 'offline', statusText: 'Sem conexão com o servidor de salas. Tentando de novo…' })
      }
    })
  }
  open()
}

function onHostMsg(link: Link, m: Msg) {
  const c = getSession().campaign
  if (!c || typeof m !== 'object' || !m) return
  if (m.t === 'hello') {
    if (typeof m.pid !== 'string' || !/^p_[\w-]{1,40}$/.test(m.pid) || typeof m.secret !== 'string') return
    const known = c.secrets?.[m.pid]
    if (known && known !== m.secret) return send(link.conn, { t: 'error', text: 'Esse jogador já entrou por outro navegador.' })
    const name = String(m.name ?? '').trim().slice(0, 40) || 'Jogador'
    const others = new Set([...links].map((l) => l.pid).filter((x) => x && x !== m.pid))
    if (others.size >= MAX_PLAYERS) return send(link.conn, { t: 'error', text: `A mesa está cheia: são ${MAX_PLAYERS} jogadores no máximo.` })
    hostDispatch({ type: 'player/upsert', player: { id: m.pid, name }, secret: m.secret })
    Object.assign(link, { pid: m.pid, last: undefined, sent: new Set() })
    links.add(link)
    flush(link)
    sendOnline()
    return
  }
  const pid = link.pid
  if (!pid) return
  if (m.t === 'act') {
    if (allowed(c, pid, m.a)) hostDispatch(m.a)
    else send(link.conn, { t: 'error', text: 'Você não tem permissão para isso. Peça ao Mestre.' })
  } else if (m.t === 'intent') handleIntent(pid, m.i)
  else if (m.t === 'ev') {
    const e = cleanEvent(m.e, pid, c.players[pid]?.name ?? 'Jogador', c)
    if (e) {
      emitLocal(e)
      relay(e, link)
    }
  } else if (m.t === 'asset') {
    if (typeof m.data === 'string' && m.data.startsWith('data:image/') && m.data.length < 3_000_000 && /^a_\w{1,40}$/.test(m.id)) storeAsset(m.id, m.data)
  }
}

function cleanEvent(e: Ev, pid: Id, name: string, c: Campaign): Ev | null {
  if (e?.t === 'ping' && c.perms.ping && Number.isFinite(e.x) && Number.isFinite(e.y)) return { t: 'ping', x: e.x, y: e.y, by: name }
  // régua vazia sempre passa: é como o jogador apaga a dele
  if (e?.t === 'ruler' && (c.perms.ruler || e.points?.length === 0) && Array.isArray(e.points) && e.points.length <= 400 && e.points.every(Number.isFinite))
    return { t: 'ruler', by: pid, name, points: e.points }
  return null
}

function relay(e: Ev, from: Link | null) {
  for (const l of links) if (l !== from && l.pid) send(l.conn, { t: 'ev', e })
}

function flush(link: Link) {
  const { campaign, assets } = getSession()
  if (!campaign || !link.pid) return
  const v = viewFor(campaign, link.pid)
  const p: Patch[] = link.last ? diff(link.last, v) : [[[], v]]
  link.last = v
  if (p.length) send(link.conn, { t: 'p', p })
  for (const id of assetRefs(v))
    if (!link.sent.has(id) && assets[id]) {
      link.sent.add(id)
      send(link.conn, { t: 'asset', id, data: assets[id] })
    }
}

function sendOnline() {
  const ids = [...new Set([...links].map((l) => l.pid).filter((x): x is Id => !!x))]
  setSession({ online: ids })
  for (const l of links) send(l.conn, { t: 'online', ids })
}

function hostDispatch(a: Action) {
  const c = getSession().campaign
  if (!c) return
  const next = reduce(c, a)
  queueFlush() // agendado antes do redesenho da tela do Mestre: o jogador recebe sem esperar
  setSession({ campaign: next })
  changed()
}

let flushQueued = false
function queueFlush() {
  if (flushQueued) return
  flushQueued = true
  queueMicrotask(() => {
    flushQueued = false
    links.forEach(flush)
  })
}

let lastBackup = 0
/** Campanha mudou no Mestre: manda aos jogadores logo e salva no navegador logo depois. */
function changed() {
  queueFlush()
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    const cur = getSession().campaign
    if (!cur) return
    saveCampaign(cur).catch((e) => toast('Não consegui salvar no navegador: ' + e))
    if (Date.now() - lastBackup > 60_000) {
      lastBackup = Date.now()
      saveBackup(cur).catch(() => {})
    }
  }, 800)
}

// Desfazer do Mestre: guarda a campanha antes de cada ação dele. Ações em sequência rápida (arrastar, "ocultar todos") viram um passo só.
const undoStack: Campaign[] = []
let lastSnap = 0
function snapshot(c: Campaign) {
  if (Date.now() - lastSnap > 600 || !undoStack.length) undoStack.push(c)
  lastSnap = Date.now()
  if (undoStack.length > 60) undoStack.shift()
  setSession({ undos: undoStack.length })
}
export function undo() {
  const cur = getSession().campaign
  let prev = undoStack.pop()
  while (prev && cur && prev.id !== cur.id) prev = undoStack.pop() // de outra campanha: descarta
  setSession({ undos: undoStack.length })
  if (!prev || !cur) return toast('Nada para desfazer.')
  // conversa, rolagens e jogadores seguem como estão: desfazer é só para o que o Mestre mexeu
  setSession({ campaign: { ...prev, log: cur.log, players: cur.players, secrets: cur.secrets } })
  lastSnap = 0
  changed()
  toast('Desfeito.')
}

function handleIntent(pid: Id, i: Intent) {
  const c = getSession().campaign
  if (!c || typeof i !== 'object' || !i) return
  const author = pid === GM ? 'Mestre' : c.players[pid]?.name ?? 'Jogador'
  const push = (e: Partial<LogEntry>) =>
    hostDispatch({ type: 'log/push', entry: { id: uid('l_'), at: Date.now(), authorId: pid, author, kind: 'chat', ...e } })
  if (i.type === 'chat') {
    const text = String(i.text ?? '').trim().slice(0, 500)
    const to = typeof i.to === 'string' && (i.to === GM || c.players[i.to]) && i.to !== pid ? i.to : undefined
    if (text) push({ kind: 'chat', text, to })
    return
  }
  // rolagem só para o Mestre: o Mestre pode tirar essa opção dos jogadores
  if ('hidden' in i && i.hidden && pid !== GM && !c.perms.hiddenRolls) return reply(pid, 'O Mestre desligou as rolagens ocultas dos jogadores.')
  const hidden = ('hidden' in i && !!i.hidden) || undefined
  if (i.type === 'levelup') return applyLevelUp(pid, i.charId, i.abilities)
  if (i.type === 'rest') return doRest(pid, i.charId, i.kind, !!i.care)
  if (i.type === 'endTurn') {
    // só quem está na vez (ou o Mestre) passa a vez
    const ini = c.initiative
    const cur = ini.entries[ini.turn]
    const tok = cur?.tokenId ? c.tokens[cur.tokenId] : undefined
    if (!cur || (pid !== GM && !(tok && canMove(c, pid, tok)))) return
    const turn = (ini.turn + 1) % ini.entries.length
    hostDispatch({ type: 'init/set', initiative: { ...ini, turn, round: turn === 0 ? ini.round + 1 : ini.round } })
    return push({ kind: 'system', text: `${cur.name} terminou a vez.` })
  }
  if (i.type === 'threatAttack') {
    const t = c.tokens[i.tokenId]
    const a = t?.threat?.attacks.find((x) => x.id === i.attackId)
    if (pid !== GM || !t || !a) return
    return rollAttack(pid, `${t.name}: ${a.name}`, a.bonus, a, !!hidden, push)
  }
  if (i.type === 'act') {
    const ch = c.characters[i.charId]
    if (!ch || (pid !== GM && ch.owner !== pid)) return
    return doAct(pid, c, ch, String(i.what ?? ''), push)
  }
  if (i.type === 'attack' || i.type === 'use') {
    const ch = c.characters[i.charId]
    if (!ch || (pid !== GM && ch.owner !== pid)) return
    // em combate, a ação gasta o tipo dela no turno; sem ela, o jogador não age (o Mestre sempre pode)
    const x = i.type === 'attack' ? ch.attacks.find((a) => a.id === i.attackId) : i.kind === 'spell' ? ch.spells.find((s) => s.id === i.id) : ch.powers.find((p) => p.id === i.id)
    const exec = execOf(x && 'exec' in x ? x.exec : undefined)
    const fight = inCombat(c, ch.id)
    if (fight && pid !== GM && !canSpend(ch.turn, exec)) return reply(pid, `${ch.name} já gastou a ação ${EXEC[exec].name.toLowerCase()} neste turno.`)
    const last = c.log[c.log.length - 1]?.id
    if (i.type === 'attack') doAttack(pid, c, ch, i.attackId, !!hidden, push, i.targetId)
    else doUse(pid, ch, i.kind, i.id, !!hidden, push, i.aprims)
    // só gasta se a ação aconteceu (entrou algo no log)
    if (fight) spendTurn(ch.id, exec, last)
    return
  }
  if (i.type !== 'roll') return
  let r
  try {
    r = roll(String(i.formula ?? ''))
  } catch (e) {
    return reply(pid, (e as Error).message)
  }
  push({ kind: 'roll', roll: r, label: i.label ? String(i.label).slice(0, 60) : undefined, hidden })
  if (i.init && typeof i.init.name === 'string') {
    const cur = getSession().campaign!
    let tokenId = i.init.tokenId
    const tok = tokenId ? cur.tokens[tokenId] : undefined
    if (!tok || !canMove(cur, pid, tok)) tokenId = undefined
    const name = i.init.name.slice(0, 40)
    const activeId = cur.initiative.entries[cur.initiative.turn]?.id
    const entries = cur.initiative.entries.filter((e) => (tokenId ? e.tokenId !== tokenId : e.name !== name))
    entries.push({ id: uid('i_'), name, value: r.total, tokenId })
    entries.sort((a, b) => b.value - a.value)
    hostDispatch({ type: 'init/set', initiative: { ...cur.initiative, entries, turn: Math.max(0, entries.findIndex((e) => e.id === activeId)) } })
  }
}

type Push = (e: Partial<LogEntry>) => void

/** Marca a ação como gasta, se algo entrou no log depois de `before` (a ação de fato aconteceu). */
function spendTurn(charId: Id, exec: Exec, before: Id | undefined) {
  const cur = getSession().campaign!
  if (cur.log[cur.log.length - 1]?.id === before || exec === 'livre') return
  const ch = cur.characters[charId]
  const next = ch && spend(ch.turn, exec)
  if (next) hostDispatch({ type: 'char/patch', id: charId, patch: { turn: next } })
}

/** Ação geral do turno (investida, levantar-se…), trocar a padrão por movimento ou resetar o turno. */
function doAct(pid: Id, c: Campaign, ch: Character, what: string, push: Push) {
  if (what === 'resetar') {
    hostDispatch({ type: 'char/patch', id: ch.id, patch: { turn: undefined } })
    return push({ kind: 'system', text: `${ch.name}: ações do turno renovadas.` })
  }
  if (what === 'converter') {
    const next = convert(ch.turn)
    if (!next) return reply(pid, `${ch.name} já gastou a ação padrão.`)
    hostDispatch({ type: 'char/patch', id: ch.id, patch: { turn: next } })
    return push({ kind: 'system', text: `${ch.name} troca a ação padrão por um movimento.` })
  }
  const g = GENERAL.find((x) => x.id === what)
  if (!g) return
  const fight = inCombat(c, ch.id)
  const next = spend(ch.turn, g.exec)
  if (fight && !next && pid !== GM) return reply(pid, `${ch.name} não tem ação ${EXEC[g.exec].name.toLowerCase()} sobrando neste turno.`)
  if (fight && next && g.exec !== 'livre') hostDispatch({ type: 'char/patch', id: ch.id, patch: { turn: next } })
  if (what !== 'mover' && g.exec !== 'livre') push({ kind: 'system', text: `${ch.name} ${g.text} (ação ${EXEC[g.exec].name.toLowerCase()}).` })
}

/** Ataque: teste com a perícia da ficha e, em seguida, o dano (dados multiplicados no crítico). */
function doAttack(pid: Id, c: Campaign, ch: Character, attackId: Id, hidden: boolean, push: Push, targetId?: Id) {
  const a = ch.attacks.find((x) => x.id === attackId)
  if (!a) return
  const label = `${ch.name}: ${a.name}`
  const to = targetId ? c.tokens[targetId] : undefined
  const from = to && Object.values(c.tokens).find((t) => t.characterId === ch.id && t.layer !== 'gm' && t.id !== to.id)
  if (!to || !from) return rollAttack(pid, label, attackBonus(ch, a), a, hidden, push)
  // alcance e o que está no caminho, com as paredes e portas de verdade (o jogador não as recebe)
  const x = aimAt(
    { grid: c.scene.grid, walls: blockers(c), tokens: Object.values(c.tokens).filter((t) => t.layer !== 'gm'), characters: c.characters, terrain: c.scene.terrain, noCover: c.noCover, noFlank: c.noFlank },
    a,
    from,
    to,
  )
  const problem = aimProblem(x, to.name, a.name)
  if (problem) return reply(pid, problem)
  const tch = to.characterId ? c.characters[to.characterId] : undefined
  const def = tch ? defense(tch) : to.threat?.defense
  const mods = aimMods(x)
  rollAttack(pid, `${label} → ${to.name}`, attackBonus(ch, a), a, hidden, push, { id: to.id, name: to.name, def: def === undefined ? undefined : def + mods.def, atk: mods.atk, notes: mods.notes })
}

/** Alvo do ataque: Defesa (com cobertura) e ajustes no teste; sem Defesa conhecida, o Mestre decide. */
type Vs = { id: Id; name: string; def?: number; atk: number; notes: string[] }

/** Teste de ataque com o bônus pronto (ficha ou ameaça) e, em seguida, o dano. Contra um alvo, o dano só sai se acertar. */
function rollAttack(pid: Id, label: string, bonus: number, a: Attack, hidden: boolean, push: Push, vs?: Vs) {
  let r
  try {
    r = roll(`1d20${sign(bonus + (vs?.atk ?? 0))}`)
  } catch (e) {
    return reply(pid, (e as Error).message)
  }
  const hit = vs?.def === undefined ? undefined : r.total >= vs.def
  const crit = r.nat !== undefined && r.nat >= Math.max(2, Math.min(20, a.crit)) && hit !== false // crítico só vale se acertar
  // contra um alvo, o crítico só aparece junto com o resultado, para não estragar o suspense
  push({ kind: 'roll', roll: r, label: label.slice(0, 60), hidden: hidden || undefined, crit: (crit && !vs) || undefined })
  if (!vs) return rollDamage(pid, a, crit, hidden, push, DAMAGE_DELAY)
  // suspense: o "Acertou" ou "Errou" só aparece 1,3 s depois do dado; o dano, 1,5 s depois disso
  window.setTimeout(() => {
    const why = vs.notes.length ? ` (${vs.notes.join('; ')})` : ''
    const text = hit === undefined ? `Defesa de ${vs.name} desconhecida: o Mestre decide se acertou${why}.` : hit ? `Acertou ${vs.name}${crit ? ' com um crítico' : ''}!${why}` : `Errou ${vs.name}.${why}`
    push({ kind: 'system', text: text.slice(0, 160), hidden: hidden || undefined })
    // o número da Defesa fica só com o Mestre
    if (vs.def !== undefined) push({ kind: 'system', text: `${r.total} contra Defesa ${vs.def} de ${vs.name}.`.slice(0, 120), to: GM, authorId: GM, author: 'Mesa', hidden: hidden || undefined })
    if (hit !== false) rollDamage(pid, a, crit, hidden, push, DAMAGE_DELAY, hit ? vs : undefined)
  }, REVEAL_DELAY)
}

/** Dano: dados multiplicados no crítico. Com alvo acertado, desconta os PV dele na hora em que o dado aparece. */
function rollDamage(pid: Id, a: Attack, crit: boolean, hidden: boolean, push: Push, delay: number, target?: Vs) {
  if (!a.damage.trim()) return
  const mult = Math.max(2, Math.round(a.mult) || 2)
  let d: ReturnType<typeof roll>
  try {
    d = roll(crit ? multiplyDice(a.damage, mult) : a.damage)
  } catch {
    return reply(pid, `O dano de "${a.name}" não é uma fórmula válida (use algo como 1d8+4).`)
  }
  const dmg = `${a.name}: dano${crit ? ` crítico ×${mult}` : ''}${a.type ? ` (${a.type})` : ''}${target ? ` em ${target.name}` : ''}`
  window.setTimeout(() => {
    push({ kind: 'roll', roll: { ...d, nat: undefined }, label: dmg.slice(0, 60), hidden: hidden || undefined })
    if (target) applyDamage(target.id, d.total, hidden, push)
  }, delay)
}
const REVEAL_DELAY = 1300
const DAMAGE_DELAY = 1500

/**
 * Tira PV do alvo: a RD da ficha de ameaça desconta antes; na ficha de personagem, os PV temporários vão primeiro.
 * Personagem pode ficar negativo (regra de PV abaixo de 0); token sem ficha para no 0.
 */
function applyDamage(id: Id, total: number, hidden: boolean, push: Push) {
  const c = getSession().campaign
  const t = c?.tokens[id]
  if (!c || !t) return
  const ch = t.characterId ? c.characters[t.characterId] : undefined
  const rd = ch ? 0 : Math.max(0, Math.round(t.threat?.rd ?? 0))
  const dmg = Math.max(0, Math.round(total) - rd)
  const before = ch ? ch.pv : t.bars.pv
  let after = before
  if (ch) {
    const fromTemp = Math.min(Math.max(0, ch.pvTemp), dmg)
    after = ch.pv - (dmg - fromTemp)
    if (dmg) hostDispatch({ type: 'char/patch', id: ch.id, patch: { pvTemp: ch.pvTemp - fromTemp, pv: after } })
  } else {
    after = Math.max(0, t.bars.pv - dmg)
    if (dmg) hostDispatch({ type: 'token/patch', id, patch: { bars: { ...t.bars, pv: after } } })
  }
  const max = ch ? ch.pvMax : t.bars.pvMax
  const fell = max > 0 && before > 0 && after <= 0
  const text = !dmg ? `A RD ${rd} de ${t.name} segura todo o dano.` : `${t.name} sofre ${dmg} de dano${rd ? ` (RD ${rd})` : ''}${fell ? ' e cai!' : '.'}`
  push({ kind: 'system', text: text.slice(0, 120), hidden: hidden || undefined })
}

/**
 * Usar poder ou lançar magia: gasta os PM (temporários primeiro) e registra no log.
 * Aprimoramentos somam ao custo; o total não passa do limite de PM (o nível), mas o custo básico sempre pode.
 */
function doUse(pid: Id, ch: Character, kind: 'power' | 'spell', id: Id, hidden: boolean, push: Push, aprims?: Record<Id, number>) {
  const x = kind === 'spell' ? ch.spells.find((s) => s.id === id) : ch.powers.find((p) => p.id === id)
  if (!x) return
  const base = Math.max(0, Math.round(x.cost) || 0)
  const picked = kind === 'spell' && aprims && typeof aprims === 'object'
    ? ((x as Spell).aprims ?? []).map((a) => ({ a, n: Math.max(0, Math.min(20, Math.round(Number(aprims[a.id]) || 0))) })).filter((p) => p.n > 0)
    : []
  const cost = base + picked.reduce((s, p) => s + p.n * Math.max(0, Math.round(p.a.cost) || 0), 0)
  if (cost > pmLimit(ch.level, base)) return reply(pid, `Limite de PM: no ${ch.level}º nível, ${ch.name} gasta até ${pmLimit(ch.level, base)} PM numa habilidade (esta ficou em ${cost}).`)
  if (cost > 0) {
    if (ch.pm + ch.pmTemp < cost) return reply(pid, `PM insuficientes: ${x.name} custa ${cost} PM e ${ch.name} tem ${ch.pm + ch.pmTemp}.`)
    const fromTemp = Math.min(ch.pmTemp, cost)
    hostDispatch({ type: 'char/patch', id: ch.id, patch: { pmTemp: ch.pmTemp - fromTemp, pm: ch.pm - (cost - fromTemp) } })
  }
  const what = kind === 'spell' ? `lança ${x.name}` : `usa ${x.name}`
  const extras = picked.map((p) => `${p.a.text.split('\n')[0].slice(0, 50) || `+${p.a.cost} PM`}${p.n > 1 ? ` ×${p.n}` : ''}`).join('; ')
  const detail = [extras && `Aprimoramentos: ${extras}`, x.text].filter(Boolean).join('\n\n')
  push({ kind: 'system', text: `${ch.name} ${what}${cost ? ` (${cost} PM)` : ''}${extras ? ' com aprimoramentos' : ''}`.slice(0, 120), detail: detail.slice(0, 1500) || undefined, hidden: hidden || undefined })
}

/** Uma noite de descanso: PV e PM conforme o nível e a qualidade (cuidados prolongados: +1 PV por nível). */
function doRest(pid: Id, charId: Id, kind: RestKind, care: boolean) {
  const ch = getSession().campaign!.characters[charId]
  if (!ch || (pid !== GM && ch.owner !== pid) || !(kind in REST)) return
  const g = restGains(ch.level, kind, care)
  const pv = Math.min(ch.pvMax, ch.pv + g.pv)
  const pm = Math.min(ch.pmMax, ch.pm + g.pm)
  hostDispatch({ type: 'char/patch', id: ch.id, patch: { pv, pm } })
  hostDispatch({
    type: 'log/push',
    entry: { id: uid('l_'), at: Date.now(), authorId: pid, author: ch.name, kind: 'system', text: `descansou (${REST[kind].toLowerCase()}${care ? ', com cuidados' : ''}): +${pv - ch.pv} PV, +${pm - ch.pm} PM.` },
  })
}

/** Aplica a subida de nível pendente: PV/PM atuais sobem o que foi ganho, habilidades viram poderes, a mesa fica sabendo. */
function applyLevelUp(pid: Id, charId: Id, abilities: unknown) {
  const c = getSession().campaign!
  const ch = c.characters[charId]
  if (!ch?.pendingLevelUp || (pid !== GM && ch.owner !== pid)) return
  const { from, to } = ch.pendingLevelUp
  const g = levelGains(ch, from, to)
  const texts = Object.entries(typeof abilities === 'object' && abilities ? abilities : {})
    .map(([lvl, t]) => [Number(lvl), String(t ?? '').trim().slice(0, 300)] as const)
    .filter(([lvl, t]) => t && Number.isInteger(lvl) && lvl > from && lvl <= to)
    .sort((a, b) => a[0] - b[0])
  const powers = [...ch.powers, ...texts.map(([lvl, t]) => ({ id: uid('po_'), name: `Nível ${lvl}: ${t.split('\n')[0].slice(0, 60)}`, cost: 0, text: t }))]
  hostDispatch({ type: 'char/patch', id: ch.id, patch: { pv: Math.min(ch.pvMax, ch.pv + g.pv), pm: Math.min(ch.pmMax, ch.pm + g.pm), powers, pendingLevelUp: undefined } })
  // a mesa aprende: o que foi anotado para este nível da classe aparece pronto para o próximo personagem
  if (ch.className && g.known && !CLASS_TABLE[ch.className]) // classe com tabela do livro não precisa aprender
    for (const [lvl, t] of texts) if (!c.classNotes?.[ch.className]?.[lvl]) hostDispatch({ type: 'classNotes/set', cls: ch.className, level: lvl, text: t })
  hostDispatch({
    type: 'log/push',
    entry: { id: uid('l_'), at: Date.now(), authorId: pid, author: ch.name, kind: 'system', text: `subiu para o ${to}º nível!${g.known ? ` +${g.pv} PV, +${g.pm} PM.` : ''}` },
  })
}

function reply(pid: Id, text: string) {
  if (pid === GM) return toast(text)
  for (const l of links) if (l.pid === pid) send(l.conn, { t: 'error', text })
}

function storeAsset(id: Id, data: string) {
  setSession((s) => ({ assets: { ...s.assets, [id]: data } }))
  saveAsset(id, data).catch(() => toast('Não consegui salvar a imagem no navegador.'))
}

// ---------- Jogador ----------

export function startPlayer(code: string) {
  stop()
  const my = gen
  const me = localMe()
  let retry = 0
  setSession({ status: 'connecting', statusText: 'Procurando a mesa…' })
  const p = new Peer(PEER_OPTS)
  peer = p
  const again = (text: string) => {
    if (my !== gen) return
    setSession({ status: 'offline', statusText: text })
    clearTimeout(retry)
    retry = window.setTimeout(connect, 3000)
  }
  const connect = () => {
    if (my !== gen || p.destroyed || hostConn?.open) return
    if (p.disconnected) return void p.reconnect() // ao reabrir, 'open' chama connect de novo
    const conn = p.connect(PREFIX + code, { reliable: true })
    hostConn = conn
    conn.on('open', () => {
      setSession({ status: 'online', statusText: undefined })
      send(conn, { t: 'hello', pid: me.pid, secret: me.secret, name: me.name })
    })
    conn.on('data', (d) => onPlayerMsg(d as Msg))
    conn.on('close', () => hostConn === conn && again('O Mestre saiu da mesa. Tentando reconectar…'))
  }
  p.on('open', connect)
  // perder o servidor de salas não derruba a conexão com o Mestre; só reconecta em silêncio
  p.on('disconnected', () => setTimeout(() => my === gen && !p.destroyed && p.disconnected && p.reconnect(), 2000))
  p.on('error', (err) => {
    if (err.type === 'peer-unavailable') again('Mesa não encontrada. Confira o código ou peça ao Mestre para abrir a mesa.')
    else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) again('Sem conexão. Tentando de novo…')
  })
}

function onPlayerMsg(m: Msg) {
  if (m.t === 'p') setSession((s) => ({ campaign: applyPatches(s.campaign, m.p) }))
  else if (m.t === 'asset') setSession((s) => ({ assets: { ...s.assets, [m.id]: m.data } }))
  else if (m.t === 'ev') emitLocal(m.e)
  else if (m.t === 'online') setSession({ online: m.ids })
  else if (m.t === 'error') toast(m.text)
}

// ---------- Usado pelas telas (Mestre e jogador) ----------

export function dispatch(a: Action) {
  // ação de mapa sem mapa definido: vale para o que o Mestre está preparando agora
  if (isGm() && SCENE_ACTIONS.has(a.type) && !(a as SceneAction).scene && getSession().editScene)
    a = { ...a, scene: getSession().editScene } as Action
  if (isGm()) {
    const c = getSession().campaign
    if (c) snapshot(c)
    hostDispatch(a)
    return
  }
  send(hostConn, { t: 'act', a })
  // girar e andar com o próprio token aparecem na hora (o Mestre confirma em seguida); o cone vem do Mestre
  const s = getSession()
  if (a.type === 'token/patch' && s.campaign && allowed(s.campaign, s.me, a) && !('conditions' in a.patch)) {
    const t = s.campaign.tokens[a.id]
    setSession({ campaign: { ...s.campaign, tokens: { ...s.campaign.tokens, [a.id]: { ...t, ...a.patch } } } })
  }
}

export function intent(i: Intent) {
  if (i.type !== 'chat' && i.type !== 'levelup' && i.type !== 'rest' && i.type !== 'endTurn' && i.type !== 'act' && i.hidden === undefined) {
    const s = getSession()
    if (s.hidden && (isGm() || s.campaign?.perms.hiddenRolls)) {
      i = { ...i, hidden: true }
      if (!isGm()) toast('Rolagem enviada só ao Mestre.')
    }
  }
  if (isGm()) handleIntent(GM, i)
  else send(hostConn, { t: 'intent', i })
}

/** Mudança feita pelo próprio sistema no Mestre (ex.: cortar o mapa em pedaços): não entra no desfazer. */
export function systemDispatch(a: Action) {
  if (isGm()) hostDispatch(a)
}

export function sendEvent(e: Ev) {
  emitLocal(e)
  if (isGm()) relay(e, null)
  else send(hostConn, { t: 'ev', e })
}

export function addAsset(data: string): Id {
  const id = uid('a_')
  if (isGm()) storeAsset(id, data)
  else {
    setSession((s) => ({ assets: { ...s.assets, [id]: data } }))
    send(hostConn, { t: 'asset', id, data })
  }
  return id
}

/** Mestre troca a campanha inteira (importar). Mantém o código da sala para ninguém cair. */
export function replaceCampaign(c: Campaign, assets: Record<Id, string>) {
  undoStack.length = 0
  setSession({ campaign: c, assets, undos: 0 })
  for (const l of links) {
    l.sent.clear()
    flush(l)
  }
}
