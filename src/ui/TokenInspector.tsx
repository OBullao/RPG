import { useState } from 'react'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch, intent } from '../core/net'
import { GM, TOKEN_VIEW, canRotate } from '../core/reducer'
import { CONDITIONS, sign, skillBonus, tokenBars, uid } from '../core/rules'
import { setSession, toast, useSession } from '../core/store'
import { DEFAULT_FACING, DEFAULT_TORCH, DEFAULT_VISION, visionRange } from '../core/vision'
import { useEditCampaign } from './useMap'
import type { Bars, Id, Token } from '../core/types'
import { Field } from './ui'
import ThreatPanel from './ThreatPanel'
import { CondIcon, condTip } from './condIcons'

const fmtM = (m: number) => `${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m`

/** Painel do token selecionado. O Mestre vê tudo; o jogador, só as condições do próprio token. */
export default function TokenInspector({ id, onClose }: { id: Id; onClose: () => void }) {
  const c = useEditCampaign()
  const me = useSession((s) => s.me)
  const isGm = me === GM
  const t = c.tokens[id]
  if (!t) return null
  const patch = (p: Partial<Token>) => dispatch({ type: 'token/patch', id, patch: p })
  const ch = t.characterId ? c.characters[t.characterId] : undefined
  const players = Object.values(c.players)
  const canCond = isGm || c.perms.conditions

  const changeImage = async () => {
    const f = await pickFile('image/png,image/jpeg,image/webp')
    if (!f) return
    try {
      patch({ asset: addAsset(await compressImage(f, 256)) })
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const toInitiative = () => {
    const bonus = ch ? skillBonus(ch, 'Iniciativa') : 0
    intent({ type: 'roll', formula: `1d20${sign(bonus)}`, label: `${t.name}: Iniciativa`, init: { name: t.name, tokenId: t.id } })
  }
  const saveBeast = () => {
    const name = t.name.replace(/\s+\d+$/, '').trim() || t.name
    const old = Object.values(c.bestiary ?? {}).find((b) => b.name === name)
    if (old && !confirm(`Já existe "${name}" no bestiário. Trocar pelo deste token?`)) return
    const { id: _i, x: _x, y: _y, controlledBy: _cb, characterId: _ch, conditions: _co, condTurns: _ct, facing: _f, ...rest } = t
    const b = tokenBars(c, t)
    const bid = old?.id ?? uid('b_')
    dispatch({ type: 'bestiary/set', id: bid, beast: { id: bid, name, token: { ...rest, name, bars: { ...b, pv: b.pvMax, pm: b.pmMax } } } })
    toast(`"${name}" guardado no bestiário (barra de inimigos).`)
  }
  const setBar = (k: keyof Bars, v: number) => patch({ bars: { ...t.bars, [k]: Math.round(v) } })
  const facing = t.facing ?? DEFAULT_FACING
  const vis = t.vision ?? DEFAULT_VISION
  const turn = (d: number) => patch({ facing: facing + d })
  // tocha: com ficha ligada, liga e desliga a da ficha; sem ficha, a do próprio token
  const holder = ch ?? t
  const setTorch = (on: boolean) => (ch ? dispatch({ type: 'char/patch', id: ch.id, patch: { torch: on } }) : patch({ torch: on || undefined }))
  const torch = c.scene.vision && (
    <div className="flex items-center gap-2">
      <label className="flex items-center gap-2 flex-1" title="Em mapa escuro, a tocha ilumina em volta e o token enxerga até onde ela alcança">
        <input type="checkbox" checked={!!holder.torch} onChange={(e) => setTorch(e.target.checked)} /> Segurando tocha
      </label>
      {isGm && !ch ? (
        <label className="flex items-center gap-1 text-xs">
          alcance
          <Field numeric value={t.torchRange ?? DEFAULT_TORCH} onCommit={(n) => patch({ torchRange: Math.max(0, n) })} className="field num w-14 min-h-7 py-0" aria-label="Alcance da tocha em metros" />
          m
        </label>
      ) : (
        <span className="text-xs text-cinza num">{fmtM(holder.torchRange ?? DEFAULT_TORCH)}</span>
      )}
    </div>
  )
  const rotate = c.scene.vision && canRotate(c, me, t) && (
    <div className="flex items-center gap-1">
      <span className="label mb-0 flex-1">Para onde olha</span>
      <button className="btn min-h-7 px-2" onClick={() => turn(-15)} aria-label="Girar a visão para a esquerda">↺</button>
      <button className="btn min-h-7 px-2" onClick={() => turn(15)} aria-label="Girar a visão para a direita">↻</button>
    </div>
  )

  if (!isGm)
    return (
      <div className="frame absolute left-2 right-2 bottom-2 lg:right-auto lg:bottom-3 lg:left-14 lg:w-[320px] p-3 text-sm flex flex-col gap-2 max-h-[60%] overflow-y-auto z-10">
        <div className="flex items-center gap-2">
          <h2 className="text-lg flex-1 truncate">{t.name}</h2>
          <button className="btn px-2" onClick={onClose} aria-label="Fechar painel do token">×</button>
        </div>
        {rotate}
        {rotate && <p className="text-xs text-cinza">Ou arraste a bolinha no mapa (teclas Q e E).</p>}
        {torch}
        {canCond ? <Conditions t={t} onChange={(conditions) => patch({ conditions })} /> : <p className="text-cinza">O Mestre cuida das condições.</p>}
      </div>
    )

  return (
    <div className="frame absolute left-2 right-2 bottom-2 lg:right-auto lg:bottom-3 lg:left-14 lg:w-[340px] p-3 text-sm flex flex-col gap-2 max-h-[70%] overflow-y-auto z-10">
      <div className="flex items-center gap-2">
        <Field value={t.name} onCommit={(name) => patch({ name })} className="field gotica text-lg" aria-label="Nome do token" />
        <button className="btn px-2" onClick={onClose} aria-label="Fechar painel do token">×</button>
      </div>
      <div className="grid grid-cols-[1fr_auto_auto] gap-2 items-end">
        <label>
          <span className="label">Ficha ligada</span>
          <select className="field" value={t.characterId ?? ''} onChange={(e) => patch({ characterId: e.target.value || undefined })}>
            <option value="">Nenhuma (PV/PM do token)</option>
            {Object.values(c.characters).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} {x.npc ? '(NPC)' : x.owner ? `(${c.players[x.owner]?.name ?? 'jogador'})` : '(livre)'}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Quadrados</span>
          <Field numeric value={t.size} onCommit={(v) => patch({ size: Math.max(1, Math.min(10, Math.round(v))) })} className="field num w-14" />
        </label>
        <label>
          <span className="label">Borda</span>
          <input type="color" className="field w-12 p-0.5" value={t.color} onChange={(e) => patch({ color: e.target.value })} />
        </label>
      </div>
      {!ch && (
        <div className="grid grid-cols-4 gap-1">
          {(['pv', 'pvMax', 'pm', 'pmMax'] as const).map((k) => (
            <label key={k}>
              <span className="label">{{ pv: 'PV', pvMax: 'PV máx', pm: 'PM', pmMax: 'PM máx' }[k]}</span>
              <Field numeric value={t.bars[k]} onCommit={(v) => setBar(k, v)} className="field num" />
            </label>
          ))}
        </div>
      )}
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={t.showBars} onChange={(e) => patch({ showBars: e.target.checked })} /> Jogadores veem PV e PM
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={t.layer === 'gm'} onChange={(e) => patch({ layer: e.target.checked ? 'gm' : undefined })} />
        Na Camada do Mestre (os jogadores não recebem)
      </label>
      {c.scene.vision && (
        <fieldset className="grid grid-cols-3 gap-1 border-t border-ferro pt-2">
          <legend className="label float-left w-full">Cone de visão</legend>
          <label>
            <span className="label">Abertura (°)</span>
            <Field numeric value={vis.angle} onCommit={(n) => patch({ vision: { ...vis, angle: Math.max(10, Math.min(360, Math.round(n))) } })} className="field num" />
          </label>
          {ch ? (
            <div>
              <span className="label">Alcance (m)</span>
              <p className="num min-h-[34px] flex items-center" title="Vem da ficha ligada (aba Status)">{fmtM(visionRange(c, t))}</p>
            </div>
          ) : (
            <label>
              <span className="label">Alcance (m)</span>
              <Field numeric value={vis.range} onCommit={(n) => patch({ vision: { ...vis, range: Math.max(0, n) } })} className="field num" />
            </label>
          )}
          <label>
            <span className="label">Direção (°)</span>
            <Field numeric value={Math.round(facing)} onCommit={(n) => patch({ facing: n })} className="field num" />
          </label>
          {ch ? (
            <p className="col-span-3 text-xs text-cinza">Alcance, visão no escuro e alcance da tocha vêm da ficha de {ch.name}.{c.scene.dark && !ch.darkvision ? ' Mapa escuro: sobra 20% do alcance (a tocha ajuda).' : ''}</p>
          ) : (
            <label className="col-span-3 flex items-center gap-2">
              <input type="checkbox" checked={!!t.darkvision} onChange={(e) => patch({ darkvision: e.target.checked || undefined })} />
              Visão no escuro{c.scene.dark && !t.darkvision ? ' (sem ela, mapa escuro deixa só 20% do alcance)' : ''}
            </label>
          )}
          <label className="col-span-3 flex items-center gap-2">
            <input type="checkbox" checked={!t.lockFacing} onChange={(e) => patch({ lockFacing: e.target.checked ? undefined : true })} />
            Quem move o token também gira a visão
          </label>
          <div className="col-span-3">{torch}</div>
        </fieldset>
      )}
      {!ch && <ThreatPanel t={t} />}
      <Conditions t={t} onChange={(conditions) => patch({ conditions })} />
      {(t.conditions?.length ?? 0) > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 items-center">
          <span className="label mb-0 w-full">Rodadas (vazio = até tirar; some no começo do turno dele)</span>
          {t.conditions!.map((k) => (
            <label key={k} className="flex items-center gap-1 text-xs">
              {k}
              <Field
                numeric
                value={t.condTurns?.[k] || ''}
                placeholder="—"
                onCommit={(n) => {
                  const { [k]: _old, ...rest } = t.condTurns ?? {}
                  const v = Math.max(0, Math.round(n))
                  patch({ condTurns: v ? { ...rest, [k]: v } : rest })
                }}
                className="field num w-10 min-h-6 py-0 px-1 text-center"
                aria-label={`Rodadas de ${k}`}
              />
            </label>
          ))}
        </div>
      )}
      {players.length > 0 && (
        <fieldset>
          <legend className="label">Quem pode mover {ch?.owner ? `(além de ${c.players[ch.owner]?.name ?? 'dono da ficha'})` : ''}</legend>
          <div className="flex flex-wrap gap-x-3">
            {players.map((p) => (
              <label key={p.id} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={t.controlledBy.includes(p.id)}
                  onChange={(e) => patch({ controlledBy: e.target.checked ? [...t.controlledBy, p.id] : t.controlledBy.filter((x) => x !== p.id) })}
                />
                {p.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex flex-wrap gap-1">
        <button className="btn" onClick={changeImage} title="A imagem do token é só dele: não muda com o retrato da ficha">Trocar imagem do token</button>
        <button className="btn" onClick={toInitiative}>Rolar iniciativa</button>
        <button className="btn" onClick={() => setSession({ viewAs: TOKEN_VIEW + id })} title="O mapa passa a mostrar só o que este token vê">Ver pelos olhos dele</button>
        <button className="btn" onClick={saveBeast} title="Guarda este token (imagem, PV, visão, luz) para colocar vários de uma vez pela barra de inimigos">Salvar no bestiário</button>
        <button className="btn btn-danger" onClick={() => (dispatch({ type: 'token/remove', id }), onClose())}>Excluir token</button>
      </div>
    </div>
  )
}

function Conditions({ t, onChange }: { t: Token; onChange: (c: string[]) => void }) {
  const cur = t.conditions ?? []
  const [open, setOpen] = useState(cur.length > 0)
  const toggle = (n: string) => onChange(cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n])
  return (
    <div>
      <button className="label flex items-center gap-1 hover:text-osso" onClick={() => setOpen(!open)} aria-expanded={open}>
        Condições {cur.length > 0 && <span className="text-lamparina">({cur.length})</span>} <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {cur.length > 0 && !open && <p className="text-xs">{cur.join(', ')}</p>}
      {open && (
        <div className="flex flex-wrap gap-1">
          {CONDITIONS.map((k) => {
            const on = cur.includes(k.name)
            return (
              <button
                key={k.name}
                className={`cond-chip ${on ? 'is-on' : ''}`}
                style={on ? { borderColor: k.color } : undefined}
                aria-pressed={on}
                onClick={() => toggle(k.name)}
                title={condTip(k.name)}
              >
                <CondIcon name={k.name} size={16} />
                {k.name}
              </button>
            )
          })}
          {cur.length > 0 && (
            <button className="border border-ferro px-1.5 py-0.5 text-xs text-seiva-claro" onClick={() => onChange([])}>
              Limpar
            </button>
          )}
        </div>
      )}
    </div>
  )
}
