// Salva a campanha no navegador do Mestre (IndexedDB, cabe imagens grandes) e exporta/importa .json.
import type { Campaign, Id } from './types'

let dbp: Promise<IDBDatabase> | null = null
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('mesa-t20', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  return dbp
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const store = (await db()).transaction('kv', mode).objectStore('kv')
  return new Promise((res, rej) => {
    const r = fn(store)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}

export const saveCampaign = (c: Campaign) => run('readwrite', (s) => s.put(c, 'campaign'))
export const saveAsset = (id: Id, data: string) => run('readwrite', (s) => s.put(data, 'asset:' + id))

export async function loadAll(): Promise<{ campaign: Campaign | null; assets: Record<Id, string> }> {
  const campaign = ((await run('readonly', (s) => s.get('campaign'))) as Campaign | undefined) ?? null
  const keys = (await run('readonly', (s) => s.getAllKeys())) as string[]
  const assets: Record<Id, string> = {}
  for (const k of keys) if (k.startsWith('asset:')) assets[k.slice(6)] = (await run('readonly', (s) => s.get(k))) as string
  return { campaign, assets }
}

export async function replaceAll(campaign: Campaign, assets: Record<Id, string>) {
  await run('readwrite', (s) => s.clear())
  await saveCampaign(campaign)
  for (const [id, data] of Object.entries(assets)) await saveAsset(id, data)
}

/** Cópias automáticas no navegador: uma a cada 20 minutos, guardando as últimas 3 horas (9 vagas que se revezam). */
const BACKUP_EVERY = 20 * 60_000
export const saveBackup = (c: Campaign) =>
  run('readwrite', (s) => s.put({ at: Date.now(), campaign: c }, `backup:${Math.floor(Date.now() / BACKUP_EVERY) % 9}`))
export async function listBackups(): Promise<{ at: number; campaign: Campaign }[]> {
  const keys = ((await run('readonly', (s) => s.getAllKeys())) as string[]).filter((k) => k.startsWith('backup:'))
  const out = await Promise.all(keys.map((k) => run('readonly', (s) => s.get(k)) as Promise<{ at: number; campaign: Campaign }>))
  return out.filter(Boolean).sort((a, b) => b.at - a.at)
}

/** Quando foi baixada a última cópia .json desta campanha (para lembrar o Mestre). */
export const lastExport = (id: Id) => Number(localStorage.getItem('mesa-t20:export:' + id) || 0)

export function exportFile(campaign: Campaign, assets: Record<Id, string>) {
  try {
    localStorage.setItem('mesa-t20:export:' + campaign.id, String(Date.now()))
  } catch {
    /* sem localStorage: só não lembra */
  }
  const blob = new Blob([JSON.stringify({ app: 'mesa-t20', v: 1, campaign, assets })], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${campaign.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'campanha'}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export async function readFile(file: File) {
  let data: { app?: string; campaign?: Campaign; assets?: Record<Id, string> }
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('Esse arquivo não é um .json válido.')
  }
  if (data.app !== 'mesa-t20' || !data.campaign?.scene || !data.campaign?.tokens) throw new Error('Esse arquivo não é uma campanha desta mesa.')
  return { campaign: data.campaign, assets: data.assets ?? {} }
}
