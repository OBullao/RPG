import { useEffect, useRef } from 'react'
import { addAsset, systemDispatch } from '../core/net'
import { activeData } from '../core/reducer'
import { toast, useSession } from '../core/store'
import type { MapTiles } from '../core/types'

const SIZE = 512 // lado de cada pedaço, em px da imagem

/** Corta a imagem do mapa em pedaços de 512 px (um por vez, para a tela não travar). */
async function cut(src: string): Promise<Omit<MapTiles, 'of'>> {
  const img = new Image()
  img.src = src
  await img.decode()
  const [w, h] = [img.naturalWidth, img.naturalHeight]
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const ids: string[] = []
  for (let y = 0; y < h; y += SIZE)
    for (let x = 0; x < w; x += SIZE) {
      canvas.width = Math.min(SIZE, w - x)
      canvas.height = Math.min(SIZE, h - y)
      ctx.drawImage(img, x, y, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height)
      const webp = canvas.toDataURL('image/webp', 0.82)
      ids.push(addAsset(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85)))
      await new Promise((r) => setTimeout(r))
    }
  return { w, h, size: SIZE, ids }
}

/** Mestre: todo mapa (ao vivo ou guardado) ganha seus pedaços assim que é carregado. */
export function useMapTiles() {
  const c = useSession((s) => (s.role === 'gm' ? s.campaign : null))
  const assets = useSession((s) => s.assets)
  const busy = useRef(new Set<string>()) // cortando agora, ou não deu certo (não tenta de novo)
  useEffect(() => {
    if (!c) return
    for (const d of [activeData(c), ...Object.values(c.scenes)]) {
      const a = d.scene.mapAsset
      if (!a || d.scene.tiles?.of === a || busy.current.has(a) || !assets[a]) continue
      busy.current.add(a)
      cut(assets[a])
        .then((t) => systemDispatch({ type: 'scene/patch', scene: d.id, patch: { tiles: { of: a, ...t } } }))
        .then(() => busy.current.delete(a))
        .catch(() => toast('Não consegui preparar o mapa em pedaços; os jogadores recebem a imagem inteira.'))
    }
  }, [c, assets])
}
