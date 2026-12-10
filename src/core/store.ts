// Estado da sessão em memória + eventos passageiros (ping, régua). Sem biblioteca: useSyncExternalStore basta.
import { useSyncExternalStore } from 'react'
import type { Campaign, Id } from './types'

export type Session = {
  role: 'gm' | 'player' | null
  me: Id // 'gm' para o Mestre
  campaign: Campaign | null
  assets: Record<Id, string> // imagens (data URL)
  status: 'idle' | 'connecting' | 'online' | 'offline'
  statusText?: string
  online: Id[] // jogadores conectados agora
  charId?: Id // ficha aberta na barra direita
  hidden: boolean // rolagens ocultas (vale para o rolador e para a ficha)
  volume: number // volume geral deste navegador (0 a 1)
  audioBlocked: boolean // o navegador ainda não liberou o som (falta um clique)
  toasts: { id: number; text: string }[]
  editScene?: Id // Mestre preparando outro mapa (vazio = o ao vivo)
  viewAs?: Id // Mestre vendo como um jogador ('*': todos; 'tok:<id>': pelos olhos de um token)
  levelUpFor?: Id // ficha com a janela de subida de nível aberta
  undos?: number // quantas ações do Mestre dá para desfazer
  aim?: { charId: Id; attackId: Id } // escolhendo no mapa o alvo deste ataque
}

const savedVolume = () => {
  try {
    const v = Number(localStorage.getItem('mesa-t20:volume') ?? '0.8')
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8
  } catch {
    return 0.8
  }
}

let s: Session = {
  role: null, me: '', campaign: null, assets: {}, status: 'idle', online: [], hidden: false,
  volume: savedVolume(), audioBlocked: false, toasts: [],
}

export function setVolume(volume: number) {
  setSession({ volume })
  try {
    localStorage.setItem('mesa-t20:volume', String(volume))
  } catch {
    /* ignora */
  }
}
const subs = new Set<() => void>()
const sub = (f: () => void) => {
  subs.add(f)
  return () => void subs.delete(f)
}

export const getSession = () => s
export function setSession(p: Partial<Session> | ((cur: Session) => Partial<Session>)) {
  s = { ...s, ...(typeof p === 'function' ? p(s) : p) }
  subs.forEach((f) => f())
}
/** O seletor deve devolver algo estável (valor simples ou pedaço existente do estado). */
export const useSession = <T,>(sel: (s: Session) => T) => useSyncExternalStore(sub, () => sel(s))

let toastId = 0
export function toast(text: string) {
  const id = ++toastId
  setSession((c) => ({ toasts: [...c.toasts, { id, text }] }))
  setTimeout(() => setSession((c) => ({ toasts: c.toasts.filter((t) => t.id !== id) })), 4500)
}

export type Ev =
  | { t: 'ping'; x: number; y: number; by: string }
  | { t: 'ruler'; by: Id; name: string; points: number[] }

const evSubs = new Set<(e: Ev) => void>()
export const onEvent = (f: (e: Ev) => void) => {
  evSubs.add(f)
  return () => void evSubs.delete(f)
}
export const emitLocal = (e: Ev) => evSubs.forEach((f) => f(e))

/** Identidade do jogador neste navegador. */
export function localMe(): { pid: Id; secret: string; name: string } {
  const KEY = 'mesa-t20:me'
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (saved?.pid && saved?.secret) return saved
  } catch {
    /* sem localStorage: segue com identidade nova */
  }
  const me = { pid: 'p_' + crypto.randomUUID().slice(0, 8), secret: crypto.randomUUID(), name: '' }
  saveMe(me)
  return me
}
export function saveMe(me: { pid: Id; secret: string; name: string }) {
  try {
    localStorage.setItem('mesa-t20:me', JSON.stringify(me))
  } catch {
    /* ignora */
  }
}
