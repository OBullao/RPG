import { useEffect, useState } from 'react'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch, replaceCampaign } from '../core/net'
import { leaveTable } from './Lobby'
import { exportFile, listBackups, readFile, replaceAll, saveCampaign } from '../core/persist'
import { CLASSES, CLASS_TABLE, migrate } from '../core/rules'
import { getSession, toast, useSession } from '../core/store'
import type { Grid, Perms } from '../core/types'
import { Field, Sigil } from './ui'
import { useEditCampaign } from './useMap'

/** Gaveta do Mestre: mapa, grade, campanha e jogadores. */
export default function GmSettings({ onClose, onCalibrate }: { onClose: () => void; onCalibrate: () => void }) {
  const c = useEditCampaign()
  const online = useSession((s) => s.online)
  const g = c.scene.grid
  const setGrid = (p: Partial<Grid>) => dispatch({ type: 'scene/patch', patch: { grid: { ...g, ...p } } })

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const loadMap = async () => {
    const f = await pickFile('image/png,image/jpeg,image/webp')
    if (!f) return
    toast('Preparando o mapa…')
    try {
      dispatch({ type: 'scene/patch', patch: { mapAsset: addAsset(await compressImage(f, 4096)), mapScale: 1 } })
      toast('Mapa carregado.')
    } catch (e) {
      toast((e as Error).message)
    }
  }

  const importJson = async () => {
    const f = await pickFile('.json,application/json')
    if (!f) return
    try {
      const { campaign, assets } = await readFile(f)
      if (!confirm(`Trocar "${c.name}" por "${campaign.name}"? Exporte antes se quiser guardar a atual.`)) return
      const next = migrate({ ...campaign, code: c.code }) // mesmo código: quem está na sala continua
      await replaceAll(next, assets)
      replaceCampaign(next, assets)
      toast('Campanha importada.')
    } catch (e) {
      toast((e as Error).message)
    }
  }

  const leave = () => {
    if (!confirm('Fechar a mesa? Os jogadores perdem a conexão até você abrir de novo. A campanha continua salva.')) return
    leaveTable()
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Configurar mesa"
        className="frame w-[min(400px,100vw)] h-full overflow-y-auto p-5 flex flex-col gap-4 pillars"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center">
          <h2 className="text-2xl flex-1">Configurar mesa</h2>
          <button className="btn px-3" onClick={onClose} aria-label="Fechar">×</button>
        </div>

        <section className="flex flex-col gap-2">
          <h3 className="text-lg">Mapa: {c.sceneName}</h3>
          <div className="flex gap-2">
            <button className="btn btn-lamp flex-1" onClick={loadMap}>{c.scene.mapAsset ? 'Trocar mapa' : 'Carregar mapa'}</button>
            {c.scene.mapAsset && <button className="btn" onClick={() => dispatch({ type: 'scene/patch', patch: { mapAsset: undefined } })}>Tirar</button>}
          </div>
          <label>
            <span className="label">Escala do mapa (1 = tamanho original)</span>
            <Field numeric value={c.scene.mapScale} onCommit={(v) => v > 0 && dispatch({ type: 'scene/rescale', k: v / c.scene.mapScale })} />
          </label>
          {c.scene.mapAsset && (
            <button className="btn" onClick={onCalibrate} title="Você arrasta sobre um quadradinho desenhado no mapa e ele fica do tamanho da grade">
              Ajustar pela grade do desenho
            </button>
          )}
          <p className="text-xs text-cinza">Paredes, portas, névoa e a posição dos tokens acompanham quando o mapa muda de tamanho.</p>
        </section>

        <Sigil variant={0} />

        <section className="flex flex-col gap-2">
          <h3 className="text-lg">Grade</h3>
          <div className="flex gap-1">
            {(['square', 'hex'] as const).map((t) => (
              <button key={t} className="btn flex-1" aria-pressed={g.type === t} onClick={() => setGrid({ type: t })}>
                {t === 'square' ? 'Quadrada' : 'Hexagonal'}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <label className="flex items-center gap-2"><input type="checkbox" checked={g.show} onChange={(e) => setGrid({ show: e.target.checked })} /> Mostrar grade</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={g.snap} onChange={(e) => setGrid({ snap: e.target.checked })} /> Alinhar marcadores de chão à grade</label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="label">Tamanho do quadrado (px)</span>
              <Field numeric value={g.size} onCommit={(v) => v >= 10 && setGrid({ size: v })} />
            </label>
            <label>
              <span className="label">Metros por quadrado</span>
              <Field numeric value={g.meters} onCommit={(v) => v > 0 && setGrid({ meters: v })} />
            </label>
            <label>
              <span className="label">Deslocar grade, horizontal</span>
              <Field numeric value={g.offsetX} onCommit={(v) => setGrid({ offsetX: v })} />
            </label>
            <label>
              <span className="label">Deslocar grade, vertical</span>
              <Field numeric value={g.offsetY} onCommit={(v) => setGrid({ offsetY: v })} />
            </label>
            <label>
              <span className="label">Cor</span>
              <input type="color" className="field p-0.5" value={g.color} onChange={(e) => setGrid({ color: e.target.value })} />
            </label>
            <label>
              <span className="label">Espessura</span>
              <Field numeric value={g.width} onCommit={(v) => v > 0 && setGrid({ width: v })} />
            </label>
          </div>
          <label>
            <span className="label">Opacidade</span>
            <input type="range" className="w-full" min={0.05} max={1} step={0.05} value={g.opacity} onChange={(e) => setGrid({ opacity: Number(e.target.value) })} />
          </label>
          <p className="text-xs text-cinza">Dica: ajuste o tamanho e o deslocamento até a grade bater com os quadrados desenhados no mapa.</p>
        </section>

        <Sigil variant={1} />

        <section className="flex flex-col gap-2">
          <h3 className="text-lg">Jogadores</h3>
          {Object.values(c.players).length === 0 ? (
            <p className="text-sm text-cinza">Ninguém entrou ainda. Use “Copiar convite” na barra de cima.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {Object.values(c.players).map((p) => {
                const chars = Object.values(c.characters).filter((ch) => ch.owner === p.id)
                return (
                  <li key={p.id} className="flex items-center gap-2 text-sm">
                    <span className={`w-2 h-2 ${online.includes(p.id) ? 'bg-lamparina' : 'bg-ferro'}`} aria-hidden="true" />
                    <span className="font-bold">{p.name}</span>
                    <span className="text-cinza truncate">{chars.map((ch) => ch.name).join(', ') || 'sem ficha'}</span>
                    <span className="sr-only">{online.includes(p.id) ? 'conectado' : 'desconectado'}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <Sigil variant={0} />

        <Permissions />

        <Sigil variant={2} />

        <ClassNotes />

        <Sigil variant={0} />

        <section className="flex flex-col gap-2">
          <h3 className="text-lg">Campanha</h3>
          <label>
            <span className="label">Nome</span>
            <Field value={c.name} onCommit={(name) => name.trim() && dispatch({ type: 'campaign/patch', patch: { name: name.trim() } })} />
          </label>
          <p className="text-sm text-cinza">
            Código da sala: <span className="num tracking-widest text-osso">{c.code}</span>. Tudo é salvo sozinho neste navegador.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn" onClick={() => exportFile(getSession().campaign!, getSession().assets)}>Exportar .json</button>
            <button className="btn" onClick={importJson}>Importar .json</button>
          </div>
          <Backups />
          <button className="btn btn-danger" onClick={leave}>Fechar mesa</button>
        </section>
      </div>
    </div>
  )
}

/** Cópias automáticas que o navegador guarda (últimas 3 horas, de 20 em 20 minutos). */
function Backups() {
  const [list, setList] = useState<Awaited<ReturnType<typeof listBackups>> | null>(null)
  const restore = async (b: NonNullable<typeof list>[number]) => {
    const cur = getSession().campaign!
    const when = new Date(b.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    if (!confirm(`Voltar a campanha para como estava às ${when}? O que mudou depois disso se perde.`)) return
    const next = migrate({ ...b.campaign, code: cur.code, log: cur.log, players: cur.players, secrets: cur.secrets })
    replaceCampaign(next, getSession().assets)
    await saveCampaign(next)
    toast(`Campanha de volta às ${when}.`)
  }
  if (!list)
    return (
      <button className="btn" onClick={() => listBackups().then(setList)} title="O navegador guarda uma cópia a cada 20 minutos, das últimas 3 horas">
        Ver cópias automáticas
      </button>
    )
  return (
    <div className="flex flex-col gap-1">
      <span className="label">Cópias automáticas (a cada 20 minutos)</span>
      {list.length === 0 && <p className="text-sm text-cinza">Ainda não tem nenhuma. A primeira aparece um minuto depois de você mexer na mesa.</p>}
      {list.map((b) => (
        <div key={b.at} className="flex items-center gap-2 text-sm">
          <span className="flex-1 truncate">
            <span className="num">{new Date(b.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span> {b.campaign.name}
          </span>
          <button className="btn min-h-7 text-xs" onClick={() => restore(b)}>Voltar para esta</button>
        </div>
      ))}
    </div>
  )
}

const PERM_LABELS: [keyof Perms, string][] = [
  ['ping', 'Fazer ping no mapa'],
  ['ruler', 'Usar a régua e mostrá-la à mesa'],
  ['markers', 'Pôr marcadores de chão (áreas de magia etc.)'],
  ['conditions', 'Marcar condições no próprio token'],
  ['hiddenRolls', 'Rolar escondido (só o Mestre vê)'],
]

/** O que os jogadores podem fazer, e quem move cada token. */
function Permissions() {
  const c = useEditCampaign()
  const perms = c.perms
  const players = Object.values(c.players)
  const tokens = Object.values(c.tokens).filter((t) => t.layer !== 'gm').sort((a, b) => a.name.localeCompare(b.name))
  const toggleMove = (tid: string, pid: string, on: boolean) => {
    const t = c.tokens[tid]
    dispatch({ type: 'token/patch', id: tid, patch: { controlledBy: on ? [...t.controlledBy, pid] : t.controlledBy.filter((x) => x !== pid) } })
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg">Permissões</h3>
      <fieldset className="flex flex-col gap-1">
        <legend className="label">Os jogadores podem</legend>
        {PERM_LABELS.map(([k, label]) => (
          <label key={k} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={perms[k]} onChange={(e) => dispatch({ type: 'perms/set', perms: { ...perms, [k]: e.target.checked } })} />
            {label}
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-cinza">
        Sempre valem: cada jogador move o token da própria ficha, mexe só na própria ficha e, com ela travada, só em PV, PM, mochila, dinheiro e notas.
      </p>
      {players.length > 0 && tokens.length > 0 && (
        <div>
          <span className="label">Quem mais pode mover cada token</span>
          <div className="overflow-x-auto border border-ferro">
            <table className="text-sm w-full">
              <thead>
                <tr className="bg-pedra-claro">
                  <th className="text-left font-normal px-2 py-1">Token</th>
                  {players.map((p) => (
                    <th key={p.id} className="font-normal px-2 py-1 max-w-20 truncate" title={p.name}>{p.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => {
                  const owner = t.characterId ? c.characters[t.characterId]?.owner : undefined
                  return (
                    <tr key={t.id} className="border-t border-ferro">
                      <td className="px-2 py-1 truncate max-w-32" title={t.name}>{t.name}</td>
                      {players.map((p) => (
                        <td key={p.id} className="text-center">
                          {owner === p.id ? (
                            <span className="text-cinza text-xs" title="Dono da ficha ligada">dono</span>
                          ) : (
                            <input type="checkbox" checked={t.controlledBy.includes(p.id)} onChange={(e) => toggleMove(t.id, p.id, e.target.checked)} aria-label={`${p.name} pode mover ${t.name}`} />
                          )}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}

/** O que cada classe ganha por nível, anotado pela mesa a partir da tabela do livro. A janela de subida de nível usa isto. */
function ClassNotes() {
  const notes = useSession((s) => s.campaign!.classNotes)
  const [cls, setCls] = useState(Object.keys(CLASSES)[0])
  const filled = Object.values(notes?.[cls] ?? {}).filter(Boolean).length
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg">Progressão das classes</h3>
      <p className="text-xs text-cinza">
        {CLASS_TABLE[cls]
          ? 'Esta classe já tem a tabela do livro (aparece em cinza e na subida de nível). Escreva só se a sua mesa quiser trocar algum nível.'
          : 'Anote o que cada classe ganha em cada nível, a partir da tabela do livro. Na subida de nível isso já aparece preenchido. O que os jogadores escreverem ao subir também fica guardado aqui.'}
      </p>
      <label>
        <span className="label">Classe</span>
        <select className="field" value={cls} onChange={(e) => setCls(e.target.value)}>
          {Object.keys(CLASSES).map((k) => (
            <option key={k} value={k}>{k}</option>
          ))}
        </select>
      </label>
      {!CLASS_TABLE[cls] && <p className="text-xs text-cinza num">{filled}/20 níveis anotados</p>}
      <div className="flex flex-col gap-1 max-h-72 overflow-y-auto pr-1">
        {Array.from({ length: 20 }, (_, i) => i + 1).map((l) => (
          <label key={`${cls}-${l}`} className="grid grid-cols-[2.5rem_1fr] items-center gap-2">
            <span className="num text-sm text-cinza">{l}º</span>
            <Field
              value={notes?.[cls]?.[l] ?? ''}
              onCommit={(text) => dispatch({ type: 'classNotes/set', cls, level: l, text: text.trim() })}
              className="field min-h-8"
              placeholder={CLASS_TABLE[cls]?.[l - 1]}
              aria-label={`${cls}, ${l}º nível`}
            />
          </label>
        ))}
      </div>
    </section>
  )
}
