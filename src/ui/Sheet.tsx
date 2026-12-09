import { useState } from 'react'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch, intent } from '../core/net'
import { GM, canEditChar } from '../core/reducer'
import { ATTRS, SKILLS, defense, halfLevel, newCharacter, newToken, sign, skillBonus, trainingBonus } from '../core/rules'
import { setSession, toast, useSession } from '../core/store'
import type { Character } from '../core/types'
import { viewCenter } from './MapView'
import { Field, Sigil } from './ui'
import { useEditCampaign } from './useMap'
import { DEFAULT_VISION } from '../core/vision'
import { BagTab, CombatTab, NotesTab, SpellsTab } from './SheetTabs'

export default function Sheet() {
  const c = useSession((s) => s.campaign!)
  const me = useSession((s) => s.me)
  const charId = useSession((s) => s.charId)
  const isGm = me === GM
  const mine = Object.values(c.characters).filter((ch) => isGm || ch.owner === me)
  const ch = mine.find((x) => x.id === charId) ?? mine[0]

  return (
    <div className="flex flex-col min-h-0 h-full">
      <div className="flex items-center gap-2 p-3 border-b border-ferro bg-pedra shrink-0">
        {mine.length > 0 ? (
          <select className="field min-h-8 flex-1" value={ch?.id} onChange={(e) => setSession({ charId: e.target.value })} aria-label="Ficha aberta">
            {mine.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {isGm ? (x.npc ? ' (NPC)' : x.owner ? ` (${c.players[x.owner]?.name ?? 'jogador'})` : ' (livre)') : ''}
              </option>
            ))}
          </select>
        ) : (
          <h2 className="text-lg flex-1">Ficha</h2>
        )}
        {isGm && (
          <button
            className="btn min-h-8 text-sm"
            onClick={() => {
              const n = newCharacter('Novo personagem')
              dispatch({ type: 'char/upsert', char: n })
              setSession({ charId: n.id })
            }}
          >
            Nova ficha
          </button>
        )}
      </div>
      {ch ? (
        <CharacterSheet key={ch.id} ch={ch} />
      ) : isGm ? (
        <p className="p-4 text-cinza">Nenhuma ficha ainda. Crie com “Nova ficha” ou espere os jogadores criarem as deles.</p>
      ) : (
        <PickCharacter />
      )}
    </div>
  )
}

/** Jogador sem ficha: escolhe uma livre ou cria a sua. */
function PickCharacter() {
  const c = useSession((s) => s.campaign!)
  const me = useSession((s) => s.me)
  const [name, setName] = useState('')
  const free = Object.values(c.characters).filter((ch) => !ch.owner && !ch.npc)
  const create = () => {
    if (!name.trim()) return toast('Dê um nome ao personagem.')
    const n = newCharacter(name.trim(), me)
    dispatch({ type: 'char/upsert', char: n })
    setSession({ charId: n.id })
  }
  return (
    <div className="p-4 flex flex-col gap-4 overflow-y-auto">
      <h2 className="text-2xl">Escolha sua ficha</h2>
      {free.length > 0 && (
        <ul className="flex flex-col gap-2">
          {free.map((ch) => (
            <li key={ch.id} className="frame p-3 flex items-center gap-2">
              <span className="flex-1">
                <span className="gotica text-lg">{ch.name}</span> <span className="text-cinza text-sm">nível {ch.level}</span>
              </span>
              <button className="btn" onClick={() => (dispatch({ type: 'char/patch', id: ch.id, patch: { owner: me } }), setSession({ charId: ch.id }))}>
                Usar esta
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sigil variant={0} />
      <form className="flex flex-col gap-2" onSubmit={(e) => (e.preventDefault(), create())}>
        <label>
          <span className="label">Ou crie um personagem</span>
          <input className="field" placeholder="Nome do personagem" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn btn-lamp">Criar personagem</button>
        <p className="text-sm text-cinza">A ficha nova fica livre para você preencher até o Mestre travar.</p>
      </form>
    </div>
  )
}

type Tab = 'status' | 'pericias' | 'combate' | 'magias' | 'mochila' | 'notas'

function CharacterSheet({ ch }: { ch: Character }) {
  const c = useSession((s) => s.campaign!)
  const me = useSession((s) => s.me)
  const portrait = useSession((s) => (ch.portrait ? s.assets[ch.portrait] : undefined))
  const isGm = me === GM
  const [tab, setTab] = useState<Tab>('status')
  const can = (k: keyof Character) => canEditChar(ch, me, k)
  const patch = (p: Partial<Character>) => dispatch({ type: 'char/patch', id: ch.id, patch: p })
  const ec = useEditCampaign() // mapa aberto (o Mestre pode estar preparando outro)
  const token = Object.values(ec.tokens).find((t) => t.characterId === ch.id)
  const rollTest = (label: string, bonus: number, init = false) =>
    intent({ type: 'roll', formula: `1d20${sign(bonus)}`, label: `${ch.name}: ${label}`, init: init ? { name: ch.name, tokenId: token?.id } : undefined })

  const changePortrait = async () => {
    const f = await pickFile('image/png,image/jpeg,image/webp')
    if (!f) return
    try {
      patch({ portrait: addAsset(await compressImage(f, 256)) })
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const placeToken = () => {
    const { x, y } = viewCenter()
    dispatch({ type: 'token/upsert', token: { ...newToken(ch.name, Math.round(x), Math.round(y), ch.portrait), characterId: ch.id, showBars: !ch.npc } })
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="paper flex-1 min-h-0 overflow-y-auto">
        <div className="p-4 flex gap-3 items-start">
          <button
            className="w-16 h-16 shrink-0 border border-tinta/50 bg-tinta/10 overflow-hidden disabled:cursor-default"
            onClick={changePortrait}
            disabled={!can('portrait')}
            aria-label="Trocar retrato"
            title={can('portrait') ? 'Trocar retrato' : undefined}
          >
            {portrait ? <img src={portrait} alt="" className="w-full h-full object-cover" /> : <span className="gotica text-3xl text-tinta/50">{ch.name[0]}</span>}
          </button>
          <div className="flex-1 min-w-0">
            <Field value={ch.name} onCommit={(name) => patch({ name })} disabled={!can('name')} className="paper-field gotica text-2xl" aria-label="Nome" />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm">
              <label className="flex items-center gap-1">
                Nível <Field numeric value={ch.level} onCommit={(v) => patch({ level: Math.max(1, Math.min(20, Math.round(v))) })} disabled={!can('level')} className="paper-field num w-10 text-center" />
              </label>
              <span className="text-tinta-clara">metade do nível {sign(halfLevel(ch))}</span>
              {ch.locked && !isGm && <span className="text-tinta-clara">Ficha travada pelo Mestre</span>}
            </div>
          </div>
        </div>

        {isGm && (
          <div className="px-4 pb-3 flex flex-wrap gap-2 text-sm">
            <button className="btn min-h-7" onClick={() => patch({ locked: !ch.locked })}>{ch.locked ? 'Destravar ficha' : 'Travar ficha'}</button>
            <select className="paper-field w-auto min-h-7" value={ch.npc ? 'npc' : ch.owner ?? ''} onChange={(e) => patch(e.target.value === 'npc' ? { npc: true, owner: undefined } : { npc: false, owner: e.target.value || undefined })} aria-label="Dono da ficha">
              <option value="">Livre (qualquer jogador pega)</option>
              <option value="npc">NPC (só o Mestre vê)</option>
              {Object.values(c.players).map((p) => (
                <option key={p.id} value={p.id}>De {p.name}</option>
              ))}
            </select>
            {!token && <button className="btn min-h-7" onClick={placeToken}>Colocar no mapa</button>}
            <button
              className="btn min-h-7 btn-danger"
              onClick={() => confirm(`Excluir a ficha "${ch.name}"? Isso não tem volta.`) && dispatch({ type: 'char/remove', id: ch.id })}
            >
              Excluir
            </button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-px bg-tinta/25 border-y border-tinta/30" role="tablist">
          {(
            [
              ['status', 'Status'],
              ['pericias', 'Perícias'],
              ['combate', 'Combate'],
              ['magias', 'Magias'],
              ['mochila', 'Mochila'],
              ['notas', 'Notas'],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              className={`py-2 text-sm ${tab === t ? "bg-ocre text-abismo font-bold" : "bg-papel hover:bg-pedra-claro"}`}
              onClick={() => setTab(t)}
            >
              {label}
            </button>
          ))}
        </div>

        {
          {
            status: <StatusTab ch={ch} can={can} patch={patch} rollTest={rollTest} />,
            pericias: <SkillsTab ch={ch} can={can} patch={patch} rollTest={rollTest} />,
            combate: <CombatTab ch={ch} can={can} patch={patch} rollTest={rollTest} />,
            magias: <SpellsTab ch={ch} can={can} patch={patch} rollTest={rollTest} />,
            mochila: <BagTab ch={ch} can={can} patch={patch} rollTest={rollTest} />,
            notas: <NotesTab ch={ch} can={can} patch={patch} rollTest={rollTest} />,
          }[tab]
        }
      </div>
    </div>
  )
}

export type TabProps = {
  ch: Character
  can: (k: keyof Character) => boolean
  patch: (p: Partial<Character>) => void
  rollTest: (label: string, bonus: number, init?: boolean) => void
}

function Resource({ label, color, cur, max, temp, keys, can, patch }: TabProps & { label: string; color: string; cur: number; max: number; temp: number; keys: [keyof Character, keyof Character, keyof Character] }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (cur / max) * 100)) : 0
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="gotica text-lg">{label}</span>
        {temp > 0 && <span className="text-sm text-tinta-clara num">+{temp} temporários</span>}
      </div>
      <div className="h-2 bg-tinta/20 mt-1" aria-hidden="true">
        <div className="h-full" style={{ width: `${pct}%`, background: color }} />
      </div>
      <div className="grid grid-cols-3 gap-2 mt-1">
        {(['Atuais', 'Máximos', 'Temporários'] as const).map((l, i) => (
          <label key={l}>
            <span className="label">{l}</span>
            <Field numeric value={[cur, max, temp][i]} onCommit={(v) => patch({ [keys[i]]: Math.round(v) })} disabled={!can(keys[i])} className="paper-field num text-lg font-bold" />
          </label>
        ))}
      </div>
      {can(keys[0]) && (
        <div className="flex gap-1 mt-1">
          {[-5, -1, 1, 5].map((d) => (
            <button key={d} className="btn min-h-7 px-2 text-sm num flex-1" onClick={() => patch({ [keys[0]]: Math.min(max, cur + d) })}>
              {sign(d)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Visão do personagem: alcance e visão no escuro. É o que define o tamanho do cone do token ligado a esta ficha. */
function VisionBlock({ ch, can, patch }: TabProps) {
  const scene = useEditCampaign().scene
  const range = ch.visionRange ?? DEFAULT_VISION.range
  const fmt = (m: number) => `${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m`
  return (
    <div>
      <span className="gotica text-lg">Visão</span>
      <div className="grid grid-cols-2 gap-3 mt-1">
        <label>
          <span className="label">Alcance (m)</span>
          <Field numeric value={range} onCommit={(v) => patch({ visionRange: Math.max(0, v) })} disabled={!can('visionRange')} className="paper-field num text-2xl font-bold" />
        </label>
        <fieldset>
          <legend className="label">Visão no escuro</legend>
          <div className="flex gap-1 mt-1" role="radiogroup">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                role="radio"
                aria-checked={!!ch.darkvision === v}
                disabled={!can('darkvision')}
                className={`btn min-h-8 flex-1 ${!!ch.darkvision === v ? 'bg-ocre text-abismo font-bold border-ocre' : ''}`}
                onClick={() => patch({ darkvision: v })}
              >
                {v ? 'Sim' : 'Não'}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="text-xs text-tinta-clara mt-1">
        {scene.dark
          ? ch.darkvision
            ? `Mapa escuro: com visão no escuro, enxerga os ${fmt(range)} inteiros.`
            : `Mapa escuro: sem visão no escuro, enxerga só ${fmt(range / 3)} (1/3).`
          : 'Em mapa escuro, sem visão no escuro, o alcance cai para 1/3.'}
      </p>
    </div>
  )
}

function StatusTab(props: TabProps) {
  const { ch, can, patch, rollTest } = props
  return (
    <div className="p-4 flex flex-col gap-4">
      <Resource {...props} label="Pontos de vida" color="#a62c2b" cur={ch.pv} max={ch.pvMax} temp={ch.pvTemp} keys={['pv', 'pvMax', 'pvTemp']} />
      <Resource {...props} label="Pontos de mana" color="#4a9b8e" cur={ch.pm} max={ch.pmMax} temp={ch.pmTemp} keys={['pm', 'pmMax', 'pmTemp']} />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className="label">Defesa</span>
          <div className="flex items-baseline gap-2">
            <span className="num text-3xl font-bold">{defense(ch)}</span>
            <span className="text-sm text-tinta-clara">10 + Des {sign(ch.attrs.des)} +</span>
            <Field numeric value={ch.defenseBonus} onCommit={(v) => patch({ defenseBonus: Math.round(v) })} disabled={!can('defenseBonus')} className="paper-field num w-10 text-center" aria-label="Bônus de Defesa (armadura, escudo e outros)" title="Armadura, escudo e outros" />
          </div>
        </div>
        <label>
          <span className="label">Deslocamento (m)</span>
          <Field numeric value={ch.speed} onCommit={(v) => patch({ speed: v })} disabled={!can('speed')} className="paper-field num text-2xl font-bold" />
        </label>
      </div>

      <VisionBlock {...props} />

      <div>
        <span className="gotica text-lg">Atributos</span>
        <p className="text-xs text-tinta-clara">Toque no nome para rolar um teste de atributo.</p>
        <div className="grid grid-cols-3 gap-2 mt-2">
          {ATTRS.map((a) => (
            <div key={a.key} className="border border-tinta/40 p-2 text-center">
              <button className="text-sm underline decoration-tinta/30 underline-offset-2 hover:decoration-tinta" onClick={() => rollTest(a.name, ch.attrs[a.key])}>
                {a.name}
              </button>
              <Field
                numeric
                value={ch.attrs[a.key]}
                onCommit={(v) => patch({ attrs: { ...ch.attrs, [a.key]: Math.round(v) } })}
                disabled={!can('attrs')}
                className="paper-field num text-2xl font-bold text-center"
                aria-label={a.name}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function SkillsTab({ ch, can, patch, rollTest }: TabProps) {
  const set = (name: string, p: Partial<{ trained: boolean; other: number }>) =>
    patch({ skills: { ...ch.skills, [name]: { ...{ trained: false, other: 0 }, ...ch.skills[name], ...p } } })
  return (
    <div className="p-3">
      <p className="text-xs text-tinta-clara px-1 mb-2">
        Total = atributo + metade do nível + treino ({sign(trainingBonus(ch.level))} se treinado) + outros. Toque no nome para rolar.
      </p>
      <table className="w-full text-sm">
        <thead className="text-tinta-clara text-xs">
          <tr>
            <th className="text-left font-normal pb-1">Perícia</th>
            <th className="font-normal">Treinada</th>
            <th className="font-normal">Outros</th>
            <th className="font-normal text-right pr-1">Total</th>
          </tr>
        </thead>
        <tbody>
          {SKILLS.map((s) => {
            const st = ch.skills[s.name] ?? { trained: false, other: 0 }
            const total = skillBonus(ch, s.name)
            return (
              <tr key={s.name} className="border-t border-tinta/15">
                <td className="py-0.5">
                  <button className="text-left hover:underline underline-offset-2" onClick={() => rollTest(s.name, total, s.name === 'Iniciativa')}>
                    {s.name} <span className="text-tinta-clara text-xs">{ATTRS.find((a) => a.key === s.attr)!.short}</span>
                  </button>
                </td>
                <td className="text-center">
                  <input type="checkbox" checked={st.trained} onChange={(e) => set(s.name, { trained: e.target.checked })} disabled={!can('skills')} aria-label={`${s.name} treinada`} className="accent-tinta" />
                </td>
                <td className="text-center">
                  <Field numeric value={st.other} onCommit={(v) => set(s.name, { other: Math.round(v) })} disabled={!can('skills')} className="paper-field num w-10 text-center" aria-label={`${s.name}: outros bônus`} />
                </td>
                <td className="text-right pr-1 num font-bold">{sign(total)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

