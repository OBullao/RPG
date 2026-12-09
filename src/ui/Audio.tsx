// Som da mesa: música enviada pelo Mestre e ambientes gerados no navegador.
// O Mestre controla o que toca; cada pessoa ajusta só o próprio volume.
import { useEffect, useRef, useState } from 'react'
import { AMBIENTS, setAmbients, stopAmbients, unlockAudio } from '../core/ambient'
import { addAsset, dispatch } from '../core/net'
import { GM } from '../core/reducer'
import { getSession, setSession, setVolume, toast, useSession } from '../core/store'
import type { Audio } from '../core/types'

const MAX_MB = 12
let musicEl: HTMLAudioElement | null = null

/** Toca o que o Mestre mandou. Fica montado enquanto a mesa está aberta. */
export function AudioEngine() {
  const audio = useSession((s) => s.campaign!.audio)
  const src = useSession((s) => (s.campaign!.audio.track ? s.assets[s.campaign!.audio.track] : undefined))
  const volume = useSession((s) => s.volume)
  const el = useRef<HTMLAudioElement>(null)

  // primeiro clique em qualquer lugar libera o som
  useEffect(() => {
    const go = () => {
      unlockAudio().then((ok) => {
        if (ok && getSession().audioBlocked) setSession({ audioBlocked: false })
        if (ok && el.current && getSession().campaign?.audio.playing && el.current.paused) el.current.play().catch(() => {})
      })
    }
    window.addEventListener('pointerdown', go)
    window.addEventListener('keydown', go)
    return () => {
      window.removeEventListener('pointerdown', go)
      window.removeEventListener('keydown', go)
      stopAmbients()
      musicEl = null
    }
  }, [])

  // ambientes
  useEffect(() => {
    setAmbients(audio.ambient, volume)
    const any = Object.values(audio.ambient).some((v) => (v ?? 0) > 0)
    if (any) unlockAudio().then((ok) => !ok && setSession({ audioBlocked: true }))
  }, [audio.ambient, volume])

  // música
  useEffect(() => {
    const a = el.current
    if (!a) return
    musicEl = a
    a.volume = Math.max(0, Math.min(1, audio.volume * volume))
    a.loop = audio.loop
  }, [audio.volume, audio.loop, volume])

  const lastStart = useRef(0)
  useEffect(() => {
    const a = el.current
    if (!a || !src) return
    if (!audio.playing) return void a.pause()
    // quem chega no meio entra mais ou menos no mesmo ponto da música
    const sync = () => {
      if (lastStart.current !== audio.startedAt && Number.isFinite(a.duration) && a.duration > 0) {
        lastStart.current = audio.startedAt
        const t = Math.max(0, (Date.now() - audio.startedAt) / 1000)
        a.currentTime = audio.loop ? t % a.duration : Math.min(t, a.duration)
      }
      a.play().then(
        () => setSession({ audioBlocked: false }),
        () => setSession({ audioBlocked: true }),
      )
    }
    if (a.readyState >= 1) sync()
    else a.addEventListener('loadedmetadata', sync, { once: true })
    return () => a.removeEventListener('loadedmetadata', sync)
  }, [src, audio.playing, audio.startedAt, audio.loop])

  return <audio ref={el} src={src} preload="auto" className="hidden" />
}

/** Botão na barra de cima: abre o painel de som. */
export function AudioButton() {
  const [open, setOpen] = useState(false)
  const blocked = useSession((s) => s.audioBlocked)
  const playing = useSession((s) => s.campaign!.audio.playing || Object.values(s.campaign!.audio.ambient).some((v) => (v ?? 0) > 0))
  return (
    <div className="relative">
      <button
        className={`btn text-sm min-h-8 max-sm:px-2 ${blocked ? 'btn-lamp' : ''}`}
        aria-expanded={open}
        aria-pressed={playing && !blocked ? true : undefined}
        onClick={() => {
          if (blocked) unlockAudio().then(() => setSession({ audioBlocked: false }))
          setOpen(!open)
        }}
        title={blocked ? 'Clique para ouvir o som da mesa' : 'Som'}
      >
        {blocked ? 'Ativar som' : 'Som'}
      </button>
      {open && <AudioPanel onClose={() => setOpen(false)} />}
    </div>
  )
}

function AudioPanel({ onClose }: { onClose: () => void }) {
  const isGm = useSession((s) => s.me === GM)
  const audio = useSession((s) => s.campaign!.audio)
  const volume = useSession((s) => s.volume)
  const set = (p: Partial<Audio>) => dispatch({ type: 'audio/set', audio: { ...audio, ...p } })
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const close = (e: PointerEvent) => !box.current?.parentElement?.contains(e.target as Node) && onClose()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [onClose])

  const upload = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'audio/*'
    input.onchange = () => {
      const f = input.files?.[0]
      if (!f) return
      if (!f.type.startsWith('audio/')) return toast('Escolha um arquivo de som (.mp3, .ogg, .m4a).')
      if (f.size > MAX_MB * 1024 * 1024) return toast(`Arquivo grande demais: o limite é ${MAX_MB} MB. Prefira trilhas curtas que se repetem.`)
      const r = new FileReader()
      r.onload = () => {
        const id = addAsset(String(r.result))
        set({ track: id, trackName: f.name.replace(/\.[^.]+$/, '').slice(0, 60), playing: false, startedAt: Date.now() })
        toast('Música carregada. Os jogadores recebem em seguida.')
      }
      r.readAsDataURL(f)
    }
    input.click()
  }

  const play = () => {
    unlockAudio()
    const pos = musicEl && Number.isFinite(musicEl.currentTime) ? musicEl.currentTime : 0
    set({ playing: true, startedAt: Date.now() - pos * 1000 })
  }

  return (
    <div ref={box} className="frame absolute right-0 top-10 z-50 w-[min(300px,calc(100vw-24px))] p-3 flex flex-col gap-3 text-sm" role="dialog" aria-label="Som">
      <label>
        <span className="label">Seu volume (só neste aparelho)</span>
        <input type="range" className="w-full" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Seu volume" />
      </label>

      {isGm ? (
        <>
          <section className="flex flex-col gap-2">
            <h3 className="text-lg">Música</h3>
            {audio.track ? (
              <>
                <p className="truncate" title={audio.trackName}>{audio.trackName || 'Música'}</p>
                <div className="flex gap-1">
                  {audio.playing ? (
                    <button className="btn flex-1" onClick={() => set({ playing: false })}>Pausar</button>
                  ) : (
                    <button className="btn btn-lamp flex-1" onClick={play}>Tocar</button>
                  )}
                  <button className="btn" onClick={() => (musicEl && (musicEl.currentTime = 0), set({ playing: true, startedAt: Date.now() }))}>Do começo</button>
                </div>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={audio.loop} onChange={(e) => set({ loop: e.target.checked })} /> Repetir
                </label>
                <label>
                  <span className="label">Volume da música para a mesa</span>
                  <input type="range" className="w-full" min={0} max={1} step={0.05} value={audio.volume} onChange={(e) => set({ volume: Number(e.target.value) })} />
                </label>
                <div className="flex gap-1">
                  <button className="btn flex-1" onClick={upload}>Trocar</button>
                  <button className="btn" onClick={() => set({ track: undefined, trackName: undefined, playing: false })}>Tirar</button>
                </div>
              </>
            ) : (
              <>
                <button className="btn" onClick={upload}>Escolher música do PC</button>
                <p className="text-xs text-cinza">Até {MAX_MB} MB. Vai para cada jogador uma vez; trilhas curtas que se repetem chegam mais rápido.</p>
              </>
            )}
          </section>
          <section className="flex flex-col gap-1.5">
            <h3 className="text-lg">Ambiente</h3>
            <p className="text-xs text-cinza">Gerado no aparelho de cada um: não pesa na conexão. Dá para misturar.</p>
            {AMBIENTS.map(({ key, name }) => (
              <label key={key} className="grid grid-cols-[5rem_1fr] items-center gap-2">
                <span>{name}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.ambient[key] ?? 0}
                  onChange={(e) => {
                    unlockAudio()
                    set({ ambient: { ...audio.ambient, [key]: Number(e.target.value) } })
                  }}
                  aria-label={`Volume de ${name}`}
                />
              </label>
            ))}
            {Object.values(audio.ambient).some((v) => (v ?? 0) > 0) && (
              <button className="btn mt-1" onClick={() => set({ ambient: {} })}>Silenciar ambiente</button>
            )}
          </section>
        </>
      ) : (
        <p className="text-cinza">
          {audio.playing && audio.trackName ? `Tocando: ${audio.trackName}. ` : ''}
          O Mestre escolhe o que toca. Aqui você ajusta só o seu volume.
        </p>
      )}
    </div>
  )
}
