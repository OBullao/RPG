import { memo, useState } from 'react'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch, intent } from '../core/net'
import { GM, canEditChar } from '../core/reducer'
import { AMNESIC_NOTE, SIZE_RULES, sizeRule, ATTRS, CLASSES, CLASS_TABLE, DEITIES, ORIGIN_BENEFITS, ORIGINS, RACES, REST, SIZES, modsText, SKILLS, defense, halfLevel, newCharacter, newToken, restGains, sign, skillBonus, skillUsable, trainingBonus, xpForLevel, type RestKind } from '../core/rules'
import { setSession, toast, useSession } from '../core/store'
import type { Attr, Character } from '../core/types'
import { viewCenter } from './MapView'
import { Field, Sigil, TextArea } from './ui'
import { editCampaign } from './useMap'
import { DARK_LEFT, DEFAULT_TORCH, DEFAULT_VISION } from '../core/vision'
import { BagTab, CombatTab, NotesTab, SpellsTab } from './SheetTabs'

export default memo(function Sheet() {
  const characters = useSession((s) => s.campaign!.characters)
  const players = useSession((s) => s.campaign!.players)
  const me = useSession((s) => s.me)
  const charId = useSession((s) => s.charId)
  const isGm = me === GM
  const mine = Object.values(characters).filter((ch) => isGm || ch.owner === me)
  const ch = mine.find((x) => x.id === charId) ?? mine[0]

  return (
    <div className="flex flex-col min-h-0 h-full">
      <div className="flex items-center gap-2 p-3 border-b border-ferro bg-pedra shrink-0">
        {mine.length > 0 ? (
          <select className="field min-h-8 flex-1" value={ch?.id} onChange={(e) => setSession({ charId: e.target.value })} aria-label="Ficha aberta">
            {mine.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {isGm ? (x.npc ? ' (NPC)' : x.owner ? ` (${players[x.owner]?.name ?? 'jogador'})` : ' (livre)') : ''}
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
})

/** Jogador sem ficha: escolhe uma livre ou cria a sua. */
function PickCharacter() {
  const characters = useSession((s) => s.campaign!.characters)
  const me = useSession((s) => s.me)
  const [name, setName] = useState('')
  const free = Object.values(characters).filter((ch) => !ch.owner && !ch.npc)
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
  const players = useSession((s) => s.campaign!.players)
  const me = useSession((s) => s.me)
  const portrait = useSession((s) => (ch.portrait ? s.assets[ch.portrait] : undefined))
  const isGm = me === GM
  const [tab, setTab] = useState<Tab>('status')
  const can = (k: keyof Character) => canEditChar(ch, me, k)
  const patch = (p: Partial<Character>) => dispatch({ type: 'char/patch', id: ch.id, patch: p })
  // só o id do token (mapa aberto: o Mestre pode estar preparando outro); girar o token não redesenha a ficha
  const tokenId = useSession((s) => Object.values(editCampaign(s).tokens).find((t) => t.characterId === ch.id)?.id)
  const rollTest = (label: string, bonus: number, init = false) =>
    intent({ type: 'roll', formula: `1d20${sign(bonus)}`, label: `${ch.name}: ${label}`, init: init ? { name: ch.name, tokenId } : undefined })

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
    dispatch({ type: 'token/upsert', token: { ...newToken(ch.name, Math.round(x), Math.round(y), ch.portrait), characterId: ch.id, showBars: !ch.npc, size: sizeRule(ch).squares } })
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
              {ch.owner && players[ch.owner] && <span className="text-tinta-clara">Jogador: {players[ch.owner].name}</span>}
              {ch.locked && !isGm && <span className="text-tinta-clara">Ficha travada pelo Mestre</span>}
            </div>
          </div>
        </div>
        <Identity ch={ch} can={can} patch={patch} />
        <Reminders ch={ch} can={can} patch={patch} />
        {ch.pendingLevelUp && (isGm || ch.owner === me) && (
          <div className="mx-4 mb-3 lit border px-3 py-2 flex items-center gap-2 text-sm">
            <span className="flex-1">Subiu para o {ch.pendingLevelUp.to}º nível! Os ganhos ainda não foram aplicados.</span>
            <button className="btn btn-lamp min-h-7" onClick={() => setSession({ levelUpFor: ch.id })}>Ver ganhos</button>
          </div>
        )}

        {isGm && (
          <div className="px-4 pb-3 flex flex-wrap gap-2 text-sm">
            <button className="btn min-h-7" onClick={() => patch({ locked: !ch.locked })}>{ch.locked ? 'Destravar ficha' : 'Travar ficha'}</button>
            <select className="paper-field w-auto min-h-7" value={ch.npc ? 'npc' : ch.owner ?? ''} onChange={(e) => patch(e.target.value === 'npc' ? { npc: true, owner: undefined } : { npc: false, owner: e.target.value || undefined })} aria-label="Dono da ficha">
              <option value="">Livre (qualquer jogador pega)</option>
              <option value="npc">NPC (só o Mestre vê)</option>
              {Object.values(players).map((p) => (
                <option key={p.id} value={p.id}>De {p.name}</option>
              ))}
            </select>
            {!tokenId && <button className="btn min-h-7" onClick={placeToken}>Colocar no mapa</button>}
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

function Resource({ label, color, cur, max, temp, keys, can, patch, auto }: TabProps & { label: string; color: string; cur: number; max: number; temp: number; keys: [keyof Character, keyof Character, keyof Character]; auto: boolean }) {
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
            <Field
              numeric
              value={[cur, max, temp][i]}
              onCommit={(v) => patch({ [keys[i]]: Math.round(v) })}
              disabled={!can(keys[i]) || (i === 1 && auto)}
              title={i === 1 && auto ? 'Calculado pela classe, nível e Constituição' : undefined}
              className="paper-field num text-lg font-bold"
            />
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

/** Cabeçalho da ficha oficial: raça, origem, classe, divindade, tamanho e experiência. */
function Identity({ ch, can, patch }: Pick<TabProps, 'ch' | 'can' | 'patch'>) {
  // origem e divindade: lista do livro para escolher, mas dá para digitar outra (suplementos, deuses menores)
  const listed = (k: 'origin' | 'deity', label: string, ph: string, options: string[]) => (
    <label>
      <span className="label">{label}</span>
      <Field
        value={ch[k] ?? ''}
        onCommit={(v) => {
          const val = v.trim()
          if (k !== 'origin') return patch({ [k]: val })
          if (ch.originPicks?.length && !confirm(`Trocar a origem desfaz os benefícios de ${ch.origin} (${ch.originPicks.map((x) => x.split(':')[1]).join(', ')}). Continuar?`)) return
          patch({ origin: val }) // o resto (desfazer a anterior) acontece no Mestre
        }}
        disabled={!can(k)}
        className="paper-field"
        placeholder={can(k) ? ph : ''}
        list={`t20-${k}`}
        autoComplete="off"
      />
      <datalist id={`t20-${k}`}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </label>
  )
  return (
    <div className="px-4 pb-3 grid grid-cols-3 gap-x-3 gap-y-1 text-sm">
      <RaceField ch={ch} can={can} patch={patch} />
      {listed('origin', 'Origem', 'escolha ou digite', ORIGINS)}
      <ClassField ch={ch} can={can} patch={patch} />
      {listed('deity', 'Divindade', 'nenhuma', DEITIES)}
      <label>
        <span className="label">Tamanho</span>
        <select className="paper-field" value={ch.size ?? 'Médio'} onChange={(e) => patch({ size: e.target.value })} disabled={!can('size')} title="Tabela 1-21: espaço no mapa e modificadores de Furtividade e manobras">
          {SIZES.map((x) => (
            <option key={x} value={x}>
              {x} (Furt. {sign(SIZE_RULES[x].stealth)}, manobras {sign(SIZE_RULES[x].maneuver)})
            </option>
          ))}
        </select>
      </label>
      <XpField ch={ch} can={can} patch={patch} />
      {ch.origin && ORIGIN_BENEFITS[ch.origin] && <OriginBenefits ch={ch} can={can} />}
      {ch.deity && (
        <label className="col-span-3">
          <span className="label">Devoto de {ch.deity}: obrigações e restrições (com suas palavras)</span>
          <TextArea value={ch.devotion ?? ''} onCommit={(devotion) => patch({ devotion })} disabled={!can('devotion')} className="paper-field min-h-12 resize-y" rows={2} />
        </label>
      )}
    </div>
  )
}

/** Benefícios da origem (Tabela 1-19): dois à escolha, entre perícias e poderes. Perícia já treinada por outro motivo fica apagada. */
function OriginBenefits({ ch, can }: Pick<TabProps, 'ch' | 'can'>) {
  const b = ORIGIN_BENEFITS[ch.origin!]
  const picks = ch.originPicks ?? []
  const editable = can('skills') && can('powers')
  const chip = (kind: 'pericia' | 'poder', name: string) => {
    const on = picks.includes(`${kind}:${name}`)
    const sk = name.replace(/ \(.+\)$/, '')
    const taken = kind === 'pericia' && !on && !!ch.skills[sk]?.trained
    const full = !on && picks.length >= 2
    return (
      <button
        key={kind + name}
        className={`btn min-h-7 px-2 text-xs ${on ? 'bg-ocre text-abismo font-bold border-ocre' : ''}`}
        aria-pressed={on}
        disabled={!editable || taken || full}
        title={taken ? 'Já é treinada por outro motivo' : full ? 'Já escolheu os dois' : undefined}
        onClick={() => dispatch({ type: 'char/originPick', id: ch.id, kind, benefit: name })}
      >
        {name}
      </button>
    )
  }
  return (
    <div className="col-span-3 mt-1">
      <span className="label">
        Benefícios de {ch.origin}: escolha 2 <span className="num">({picks.length}/2)</span>
      </span>
      {ch.origin === 'Amnésico' && <p className="text-xs text-tinta-clara mb-1">{AMNESIC_NOTE}</p>}
      <div className="flex flex-wrap gap-1 items-center">
        {b.skills.length > 0 && <span className="text-xs text-tinta-clara">perícias</span>}
        {b.skills.map((n) => chip('pericia', n))}
        <span className="text-xs text-tinta-clara ml-1">poderes</span>
        {b.powers.map((n) => chip('poder', n))}
      </div>
    </div>
  )
}

/** Raça da Tabela 1-2: escolher muda os atributos (e desfaz a raça anterior). "Outra" deixa digitar. */
function RaceField({ ch, can, patch }: Pick<TabProps, 'ch' | 'can' | 'patch'>) {
  const def = RACES.find((r) => r.name === ch.race)
  const known = !!def
  const [custom, setCustom] = useState(!known && !!ch.race)
  return (
    <label>
      <span className="label">Raça</span>
      {custom ? (
        <Field value={ch.race ?? ''} onCommit={(v) => patch({ race: v.trim() })} disabled={!can('race')} className="paper-field" placeholder="outra raça" onBlur={(e) => !e.target.value && setCustom(false)} />
      ) : (
        <select
          className="paper-field"
          value={known ? ch.race : ''}
          disabled={!can('race')}
          onChange={(e) => (e.target.value === '*' ? setCustom(true) : patch({ race: e.target.value }))}
>
          <option value="">Escolha…</option>
          {RACES.map((r) => (
            <option key={r.name} value={r.name}>
              {r.name} ({r.choose ? `+1 em ${r.choose.count} à escolha${Object.keys(r.mods).length ? `, ${modsText(r.mods)}` : ''}` : modsText(r.mods)})
            </option>
          ))}
          <option value="*">Outra (digitar)</option>
        </select>
      )}
      {def && (
        <span className="block text-[11px] leading-tight text-tinta-clara mt-0.5">
          {def.choose ? `+1 em ${def.choose.count} à escolha${def.choose.except ? ` (menos ${ATTRS.find((a) => a.key === def.choose!.except)!.short})` : ''}` : ''}
          {def.choose && Object.keys(def.mods).length ? ', ' : ''}
          {modsText(def.mods)}
        </span>
      )}
    </label>
  )
}

/** Recados no canto inferior esquerdo: +1 da raça de escolha e perícias que faltam escolher da classe. */
function Reminders({ ch, can, patch }: Pick<TabProps, 'ch' | 'can' | 'patch'>) {
  const race = ch.raceChoice && can('attrs') ? RACES.find((r) => r.name === ch.race) : undefined
  const klass = ch.classChoice && can('skills') ? CLASSES[ch.className ?? ''] : undefined
  const origin = ch.originChoice && can('skills') && ch.origin && ORIGIN_BENEFITS[ch.origin] ? ch.origin : undefined
  if (!race?.choose && !klass && !origin) return null
  return (
    <div className="fixed left-3 bottom-4 max-lg:bottom-16 z-40 flex flex-col gap-2 w-[min(304px,calc(100vw-24px))]" role="status" aria-live="polite">
      {race?.choose && <RaceChoice key={ch.id + ch.race} ch={ch} count={race.choose.count} except={race.choose.except} patch={patch} />}
      {origin && (
        <div className="frame lit p-3 text-sm levelup-in">
          <p className="gotica text-lg">{ch.name}: benefícios de {origin}</p>
          <p className="mt-1">
            {origin === 'Amnésico'
              ? AMNESIC_NOTE
              : 'Escolha 2 benefícios da origem, no topo da ficha: duas perícias, dois poderes ou um de cada. Perícia vira treinada e poder entra na ficha.'}
          </p>
          <div className="flex mt-2">
            <button className="btn min-h-7 ml-auto" onClick={() => patch({ originChoice: undefined })}>Entendi</button>
          </div>
        </div>
      )}
      {klass && (
        <div className="frame lit p-3 text-sm levelup-in">
          <p className="gotica text-lg">{ch.name}: perícias de {ch.className}</p>
          <p className="mt-1">
            Já marquei {klass.skills.join(' e ')} como treinada{klass.skills.length > 1 ? 's' : ''}. Falta escolher{' '}
            {klass.choice ? `${klass.choice.join(' ou ')} e ` : ''}mais {klass.more} perícias{ch.attrs.int > 0 ? ` (+${ch.attrs.int} pela Inteligência)` : ''} na aba Perícias.
          </p>
          <div className="flex flex-wrap gap-1 mt-2">
            {klass.choice?.map((sk) => (
              <button
                key={sk}
                className="btn min-h-7"
                aria-pressed={!!ch.skills[sk]?.trained}
                onClick={() => patch({ skills: { ...ch.skills, [sk]: { other: ch.skills[sk]?.other ?? 0, trained: !ch.skills[sk]?.trained } } })}
              >
                Treinar {sk}
              </button>
            ))}
            <button className="btn min-h-7 ml-auto" onClick={() => patch({ classChoice: undefined })}>Entendi</button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Raça que dá +1 em atributos à escolha: pergunta se já colocou e deixa escolher ali mesmo. */
function RaceChoice({ ch, count, except, patch }: { ch: Character; count: number; except?: Attr; patch: TabProps['patch'] }) {
  const [pick, setPick] = useState<Attr[]>([])
  const toggle = (a: Attr) => setPick((p) => (p.includes(a) ? p.filter((x) => x !== a) : p.length < count ? [...p, a] : p))
  const apply = () => {
    const attrs = { ...ch.attrs }
    const applied = { ...ch.raceApplied }
    for (const a of pick) {
      attrs[a] += 1
      applied[a] = (applied[a] ?? 0) + 1
    }
    patch({ attrs, raceApplied: applied, raceChoice: undefined })
  }
  const exceptName = except && ATTRS.find((a) => a.key === except)!.name
  return (
    <div className="frame lit p-3 text-sm levelup-in">
      <p className="gotica text-lg">{ch.name}: atributos da raça</p>
      <p className="mt-1">
        {ch.race} ganha +1 em {count} atributos diferentes{exceptName ? ` (menos ${exceptName})` : ''}. Você já colocou esses pontos a mais?
      </p>
      <div className="grid grid-cols-3 gap-1 mt-2" role="group" aria-label="Escolha os atributos">
        {ATTRS.map((a) => (
          <button
            key={a.key}
            className="btn min-h-7 px-1 text-xs"
            aria-pressed={pick.includes(a.key)}
            disabled={a.key === except || (!pick.includes(a.key) && pick.length >= count)}
            onClick={() => toggle(a.key)}
          >
            {a.name} +1
          </button>
        ))}
      </div>
      <div className="flex gap-2 mt-2">
        <button className="btn btn-lamp flex-1 min-h-8" disabled={pick.length !== count} onClick={apply}>
          {pick.length === count ? 'Somar agora' : `Escolha ${count - pick.length}`}
        </button>
        <button className="btn min-h-8" onClick={() => patch({ raceChoice: undefined })}>Já coloquei</button>
      </div>
    </div>
  )
}

/** Classe do livro (calcula PV/PM) ou outra digitada à mão. */
function ClassField({ ch, can, patch }: Pick<TabProps, 'ch' | 'can' | 'patch'>) {
  const known = !!CLASSES[ch.className ?? '']
  const [custom, setCustom] = useState(!known && !!ch.className)
  return (
    <label>
      <span className="label">Classe</span>
      {custom ? (
        <Field value={ch.className ?? ''} onCommit={(v) => patch({ className: v.trim() })} disabled={!can('className')} className="paper-field" placeholder="multiclasse, outra…" onBlur={(e) => !e.target.value && setCustom(false)} />
      ) : (
        <select
          className="paper-field"
          value={known ? ch.className : ''}
          disabled={!can('className')}
          onChange={(e) => (e.target.value === '*' ? setCustom(true) : patch({ className: e.target.value }))}
        >
          <option value="">Escolha…</option>
          {Object.keys(CLASSES).map((k) => (
            <option key={k} value={k}>{k}</option>
          ))}
          <option value="*">Outra (digitar)</option>
        </select>
      )}
    </label>
  )
}

/** XP: digitar o total ou somar o que ganhou. O nível acompanha sozinho. */
function XpField({ ch, can, patch }: Pick<TabProps, 'ch' | 'can' | 'patch'>) {
  const [add, setAdd] = useState('')
  const xp = ch.xp ?? 0
  const next = ch.level < 20 ? xpForLevel(ch.level + 1) : undefined
  const sum = () => {
    const n = Math.round(Number(add.replace(',', '.')))
    if (Number.isFinite(n) && n) patch({ xp: Math.max(0, xp + n) })
    setAdd('')
  }
  return (
    <div className="col-span-3 grid grid-cols-[1fr_1fr] gap-x-3 items-end">
      <label>
        <span className="label">Experiência (XP)</span>
        <Field numeric value={xp} onCommit={(v) => patch({ xp: Math.max(0, Math.round(v)) })} disabled={!can('xp')} className="paper-field num" />
      </label>
      {can('xp') && (
        <div className="flex gap-1 items-end">
          <label className="flex-1">
            <span className="label">Somar XP</span>
            <input className="paper-field num" inputMode="numeric" value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sum()} placeholder="+1000" aria-label="XP a somar" />
          </label>
          <button className="btn min-h-8 px-2" onClick={sum}>Somar</button>
        </div>
      )}
      <p className="col-span-2 text-xs text-tinta-clara num mt-0.5">
        {next !== undefined ? `Próximo nível em ${next.toLocaleString('pt-BR')} XP (faltam ${Math.max(0, next - xp).toLocaleString('pt-BR')}).` : 'Nível máximo.'}
      </p>
    </div>
  )
}

/** Armadura e escudo, como na ficha oficial: bônus na Defesa e penalidade nas perícias marcadas. */
function ArmorBlock({ ch, can, patch }: TabProps) {
  const row = (nameKey: 'armorName' | 'shieldName', bonusKey: 'armorBonus' | 'shieldBonus', label: string, ph: string) => (
    <div className="grid grid-cols-[1fr_4.5rem] gap-2">
      <label>
        <span className="label">{label}</span>
        <Field value={ch[nameKey] ?? ''} onCommit={(v) => patch({ [nameKey]: v.trim() })} disabled={!can(nameKey)} className="paper-field" placeholder={can(nameKey) ? ph : '—'} />
      </label>
      <label>
        <span className="label">Defesa</span>
        <Field numeric value={ch[bonusKey] ?? 0} onCommit={(v) => patch({ [bonusKey]: Math.round(v) })} disabled={!can(bonusKey)} className="paper-field num text-center" />
      </label>
    </div>
  )
  return (
    <div>
      <span className="gotica text-lg">Armadura e escudo</span>
      <div className="flex flex-col gap-1 mt-1">
        {row('armorName', 'armorBonus', 'Armadura', 'couro batido')}
        {row('shieldName', 'shieldBonus', 'Escudo', 'escudo leve')}
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className="label">Outros bônus na Defesa</span>
            <Field numeric value={ch.defenseBonus} onCommit={(v) => patch({ defenseBonus: Math.round(v) })} disabled={!can('defenseBonus')} className="paper-field num" />
          </label>
          <label>
            <span className="label">Penalidade de armadura</span>
            <Field numeric value={ch.armorPenalty ?? 0} onCommit={(v) => patch({ armorPenalty: Math.abs(Math.round(v)) })} disabled={!can('armorPenalty')} className="paper-field num" title="Tirada de Acrobacia, Furtividade e Ladinagem" />
          </label>
        </div>
      </div>
    </div>
  )
}

/** Visão do personagem: alcance e visão no escuro. É o que define o tamanho do cone do token ligado a esta ficha. */
function VisionBlock({ ch, can, patch }: TabProps) {
  const scene = useSession((s) => editCampaign(s).scene)
  const range = ch.visionRange ?? DEFAULT_VISION.range
  const torchM = ch.torchRange ?? DEFAULT_TORCH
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
            : ch.torch
              ? `Mapa escuro: com a tocha, enxerga ${fmt(Math.max(range * DARK_LEFT, Math.min(range, torchM)))}.`
              : `Mapa escuro: sem visão no escuro, enxerga só ${fmt(range * DARK_LEFT)} (20%).`
          : 'Em mapa escuro, sem visão no escuro, sobra só 20% do alcance; a tocha ilumina até o alcance dela.'}
      </p>
      <div className="grid grid-cols-2 gap-3 mt-2">
        <fieldset>
          <legend className="label">Segurando tocha</legend>
          <div className="flex gap-1 mt-1" role="radiogroup">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                role="radio"
                aria-checked={!!ch.torch === v}
                disabled={!can('torch')}
                className={`btn min-h-8 flex-1 ${!!ch.torch === v ? 'bg-ocre text-abismo font-bold border-ocre' : ''}`}
                onClick={() => patch({ torch: v })}
              >
                {v ? 'Sim' : 'Não'}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          <span className="label">Alcance da tocha (m)</span>
          <Field numeric value={torchM} onCommit={(v) => patch({ torchRange: Math.max(0, v) })} disabled={!can('torchRange')} className="paper-field num text-2xl font-bold" />
        </label>
      </div>
    </div>
  )
}

/** Tabela da classe: o que ganha em cada nível, com o nível atual aceso e o próximo à vista. */
function ClassTable({ cls, level }: { cls: string; level: number }) {
  const rows = CLASS_TABLE[cls]
  const next = rows[level] // índice = próximo nível
  return (
    <details className="mt-1">
      <summary className="cursor-pointer">
        Tabela do {cls}
        {next && (
          <span className="text-tinta">
            {' '}· no {level + 1}º nível: {next}
          </span>
        )}
      </summary>
      <ol className="mt-1 border border-tinta/30">
        {rows.map((r, i) => (
          <li key={i} className={`flex gap-2 px-2 py-0.5 ${i + 1 === level ? 'bg-ocre/25 font-bold text-tinta' : i % 2 ? 'bg-tinta/5' : ''}`}>
            <span className="num w-8 shrink-0">{i + 1}º</span>
            <span>{r}</span>
          </li>
        ))}
      </ol>
    </details>
  )
}

/** Uma noite de descanso: escolhe a qualidade, vê quanto recupera e aplica (a mesa fica sabendo). */
function RestBox({ ch }: { ch: Character }) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<RestKind>('normal')
  const [care, setCare] = useState(false)
  if (!open)
    return (
      <button className="btn self-start" onClick={() => setOpen(true)} title="Uma noite de sono (8 horas): recupera PV e PM pelo nível e pela qualidade do descanso">
        Descansar
      </button>
    )
  const g = restGains(ch.level, kind, care)
  return (
    <div className="border border-tinta/40 p-2 flex flex-col gap-2 text-sm">
      <span className="gotica text-lg">Noite de descanso</span>
      <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="Qualidade do descanso">
        {(Object.keys(REST) as RestKind[]).map((k) => (
          <button key={k} role="radio" aria-checked={kind === k} className={`btn min-h-8 px-1 ${kind === k ? 'bg-ocre text-abismo font-bold border-ocre' : ''}`} onClick={() => setKind(k)}>
            {REST[k]}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={care} onChange={(e) => setCare(e.target.checked)} /> Cuidados prolongados (alguém passou no teste de Cura): +1 PV por nível
      </label>
      <p className="text-xs text-tinta-clara">
        Ruim (ao relento): metade do nível. Normal (estalagem comum): o nível. Confortável: o dobro. Luxuoso: o triplo.
      </p>
      <div className="flex gap-2">
        <button className="btn btn-lamp flex-1" onClick={() => (intent({ type: 'rest', charId: ch.id, kind, care }), setOpen(false))}>
          Recuperar <span className="num">+{Math.min(g.pv, Math.max(0, ch.pvMax - ch.pv))} PV, +{Math.min(g.pm, Math.max(0, ch.pmMax - ch.pm))} PM</span>
        </button>
        <button className="btn" onClick={() => setOpen(false)}>Cancelar</button>
      </div>
    </div>
  )
}

function StatusTab(props: TabProps) {
  const { ch, can, patch, rollTest } = props
  const klass = CLASSES[ch.className ?? '']
  return (
    <div className="p-4 flex flex-col gap-4">
      <Resource {...props} auto={!!klass} label="Pontos de vida" color="#a62c2b" cur={ch.pv} max={ch.pvMax} temp={ch.pvTemp} keys={['pv', 'pvMax', 'pvTemp']} />
      <Resource {...props} auto={!!klass} label="Pontos de mana" color="#4a9b8e" cur={ch.pm} max={ch.pmMax} temp={ch.pmTemp} keys={['pm', 'pmMax', 'pmTemp']} />
      {can('pv') && <RestBox ch={ch} />}
      {klass && (
        <div className="text-xs text-tinta-clara -mt-2">
          <p>
            Pela classe ({ch.className}): {klass.pv1} PV + Con no 1º nível, +{klass.pv} PV + Con por nível; {klass.pm} PM por nível.
          </p>
          {CLASS_TABLE[ch.className!] && <ClassTable cls={ch.className!} level={ch.level} />}
          <div className="grid grid-cols-2 gap-3 mt-1">
            <label>
              <span className="label">PV extras (raça, poderes)</span>
              <Field numeric value={ch.pvBonus ?? 0} onCommit={(v) => patch({ pvBonus: Math.round(v) })} disabled={!can('pvBonus')} className="paper-field num" />
            </label>
            <label>
              <span className="label">PM extras</span>
              <Field numeric value={ch.pmBonus ?? 0} onCommit={(v) => patch({ pmBonus: Math.round(v) })} disabled={!can('pmBonus')} className="paper-field num" />
            </label>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className="label">Defesa</span>
          <div className="flex items-baseline gap-2">
            <span className="num text-3xl font-bold">{defense(ch)}</span>
            <span className="text-xs text-tinta-clara num">
              10 + Des {sign(ch.attrs.des)} + arm. {ch.armorBonus ?? 0} + esc. {ch.shieldBonus ?? 0} + outros {ch.defenseBonus}
            </span>
          </div>
        </div>
        <label>
          <span className="label">Deslocamento (m)</span>
          <Field numeric value={ch.speed} onCommit={(v) => patch({ speed: v })} disabled={!can('speed')} className="paper-field num text-2xl font-bold" />
        </label>
      </div>

      <ArmorBlock {...props} />

      <VisionBlock {...props} />

      <label>
        <span className="gotica text-lg block">Proficiências e outras características</span>
        <TextArea
          value={ch.proficiencies ?? ''}
          onCommit={(proficiencies) => patch({ proficiencies })}
          disabled={!can('proficiencies')}
          className="paper-field min-h-16 resize-y"
          rows={2}
          placeholder="Armas simples e marciais, armaduras leves, escudos…"
        />
      </label>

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
        Total = atributo + metade do nível + treino ({sign(trainingBonus(ch.level))} se treinado) + outros
        {ch.armorPenalty ? ` − penalidade de armadura (${ch.armorPenalty}) nas marcadas com ◆` : ''}
        {sizeRule(ch).stealth ? `; Furtividade ${sign(sizeRule(ch).stealth)} pelo tamanho (${ch.size})` : ''}. Toque no nome para rolar. ✦ = só treinada; ◆ = sofre penalidade de armadura.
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
            const usable = skillUsable(ch, s.name)
            const label = s.name === 'Ofício' && ch.craftName ? `Ofício (${ch.craftName})` : s.name
            return (
              <tr key={s.name} className="border-t border-tinta/15">
                <td className="py-0.5">
                  <button
                    className="text-left hover:underline underline-offset-2 disabled:no-underline disabled:opacity-60 disabled:cursor-not-allowed"
                    onClick={() => rollTest(label, total, s.name === 'Iniciativa')}
                    disabled={!usable}
                    title={usable ? undefined : 'Só pode usar se for treinado'}
                  >
                    {label} <span className="text-tinta-clara text-xs">{ATTRS.find((a) => a.key === s.attr)!.short}</span>
                    {s.trainedOnly && <span className="text-tinta-clara text-xs" aria-label="só treinada"> ✦</span>}
                    {s.armor && <span className="text-tinta-clara text-xs" aria-label="sofre penalidade de armadura"> ◆</span>}
                  </button>
                  {s.name === 'Ofício' && can('craftName') && (
                    <Field value={ch.craftName ?? ''} onCommit={(craftName) => patch({ craftName: craftName.trim() })} className="paper-field text-xs min-h-6 w-full" placeholder="qual ofício? (ex: ferreiro)" aria-label="Qual ofício" />
                  )}
                </td>
                <td className="text-center">
                  <input type="checkbox" checked={st.trained} onChange={(e) => set(s.name, { trained: e.target.checked })} disabled={!can('skills')} aria-label={`${s.name} treinada`} className="accent-tinta" />
                </td>
                <td className="text-center">
                  <Field numeric value={st.other} onCommit={(v) => set(s.name, { other: Math.round(v) })} disabled={!can('skills')} className="paper-field num w-10 text-center" aria-label={`${s.name}: outros bônus`} />
                </td>
                <td className="text-right pr-1 num font-bold">{usable ? sign(total) : <span title="Só pode usar se for treinado">—</span>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

