// Conexão ao vivo sem servidor próprio: o navegador do Mestre é a sala (PeerJS / WebRTC).
// Jogadores mandam pedidos; o Mestre confere permissão, aplica e devolve a cada um só o que ele pode ver.
import Peer, { type DataConnection, type PeerOptions } from 'peerjs'
import { roll } from './dice'
import { applyPatches, diff, type Patch } from './diff'
import { saveAsset, saveCampaign } from './persist'
import { GM, allowed, assetRefs, canMove, reduce, viewFor } from './reducer'
import { uid } from './rules'
import { emitLocal, getSession, localMe, setSession, toast, type Ev } from './store'
import type { Action, Campaign, Id, LogEntry } from './types'

const PREFIX = 'mesa-t20-'
const env = import.meta.env
// Servidor de salas próprio é opcional; sem nada configurado usa o gratuito do PeerJS.
const PEER_OPTS: PeerOptions = env.VITE_PEER_HOST
  ? { host: env.VITE_PEER_HOST, port: Number(env.VITE_PEER_PORT || 443), path: env.VITE_PEER_PATH || '/', secure: env.VITE_PEER_SECURE !== 'false' }
  : {}

export type Intent =
  | { type: 'roll'; formula: string; label?: string; hidden?: boolean; init?: { name: string; tokenId?: Id } }
  | { type: 'chat'; text: string }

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
let flushTimer = 0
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
    const e = cleanEvent(m.e, pid, c.players[pid]?.name ?? 'Jogador')
    if (e) {
      emitLocal(e)
      relay(e, link)
    }
  } else if (m.t === 'asset') {
    if (typeof m.data === 'string' && m.data.startsWith('data:image/') && m.data.length < 3_000_000 && /^a_\w{1,40}$/.test(m.id)) storeAsset(m.id, m.data)
  }
}

function cleanEvent(e: Ev, pid: Id, name: string): Ev | null {
  if (e?.t === 'ping' && Number.isFinite(e.x) && Number.isFinite(e.y)) return { t: 'ping', x: e.x, y: e.y, by: name }
  if (e?.t === 'ruler' && Array.isArray(e.points) && e.points.length <= 400 && e.points.every(Number.isFinite))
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
  setSession({ campaign: reduce(c, a) })
  flushTimer ||= window.setTimeout(() => {
    flushTimer = 0
    links.forEach(flush)
  }, 33)
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    const cur = getSession().campaign
    if (cur) saveCampaign(cur).catch((e) => toast('Não consegui salvar no navegador: ' + e))
  }, 800)
}

function handleIntent(pid: Id, i: Intent) {
  const c = getSession().campaign
  if (!c || typeof i !== 'object' || !i) return
  const author = pid === GM ? 'Mestre' : c.players[pid]?.name ?? 'Jogador'
  const push = (e: Partial<LogEntry>) =>
    hostDispatch({ type: 'log/push', entry: { id: uid('l_'), at: Date.now(), authorId: pid, author, kind: 'chat', ...e } })
  if (i.type === 'chat') {
    const text = String(i.text ?? '').trim().slice(0, 500)
    if (text) push({ kind: 'chat', text })
    return
  }
  if (i.type !== 'roll') return
  let r
  try {
    r = roll(String(i.formula ?? ''))
  } catch (e) {
    return reply(pid, (e as Error).message)
  }
  push({ kind: 'roll', roll: r, label: i.label ? String(i.label).slice(0, 60) : undefined, hidden: !!i.hidden || undefined })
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
  if (isGm()) hostDispatch(a)
  else send(hostConn, { t: 'act', a })
}

export function intent(i: Intent) {
  if (isGm()) handleIntent(GM, i)
  else send(hostConn, { t: 'intent', i })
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
  setSession({ campaign: c, assets })
  for (const l of links) {
    l.sent.clear()
    flush(l)
  }
}
