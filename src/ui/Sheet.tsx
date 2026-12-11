import { memo, useState } from 'react'
import { compressImage, pickFile } from '../core/image'
import { addAsset, dispatch, intent } from '../core/net'
import { GM, ONCE_KEYS, canEditChar, onceLocked } from '../core/reducer'
import { SIZE_RULES, sizeRule, ATTRS, CLASSES, CLASS_TABLE, DEITIES, ORIGIN_BENEFITS, ORIGINS, RACES, REST, SIZES, modsText, SKILLS, defense, halfLevel, newCharacter, newToken, restGains, sign, skillBonus, skillUsable, trainingBonus, type RestKind } from '../core/rules'
import { setSession, toast, useSession } from '../core/store'
import type { Character } from '../core/types'
import { viewCenter } from './MapView'
import { Field, Sigil, TextArea } from './ui'
import { editCampaign } from './useMap'
import { DARK_LEFT, DEFAULT_TORCH, DEFAULT_VISION } from '../core/vision'
import { BagTab, CombatTab, NotesTab, SpellsTab } from './SheetTabs'
import { ornament, themeOf, type Ornament } from './ornaments'
import { CreationSteps } from './Creation'
import { EquipPanel } from './Equipment'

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
  const [ask, setAsk] = useState<'origin' | null>(null)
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

  const theme = themeOf(ch.className)
  const orn = ornament(theme)

  return (
    <div className="ornate flex-1 min-h-0 flex flex-col" data-theme={theme} style={{ '--band-bg': orn.band, '--orn-glow': orn.glow ?? 'none' } as React.CSSProperties}>
      <Ornaments o={orn} />
      <div className="paper flex-1 min-h-0 overflow-y-auto">
        <div className="sheet-hero px-5 pt-5 pb-3 flex gap-4 items-center">
          <button className="portrait-frame shrink-0" onClick={changePortrait} disabled={!can('portrait')} aria-label="Trocar retrato" title={can('portrait') ? 'Trocar retrato' : undefined}>
            <span className="portrait-face">
              {portrait ? <img src={portrait} alt="" className="w-full h-full object-cover" /> : <span className="gotica text-4xl text-tinta/60">{ch.name[0]}</span>}
            </span>
            <span className="level-badge num" aria-label={`Nível ${ch.level}`}>{ch.level}</span>
          </button>
          <div className="flex-1 min-w-0">
            <Field value={ch.name} onCommit={(name) => patch({ name })} disabled={!can('name')} className="paper-field gotica text-[1.7rem] leading-tight" aria-label="Nome" />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-sm text-tinta-clara">
              <label className="flex items-center gap-1 text-tinta">
                Nível <Field numeric value={ch.level} onCommit={(v) => patch({ level: Math.max(1, Math.min(20, Math.round(v))) })} disabled={!can('level')} className="paper-field num w-9 text-center min-h-6" />
              </label>
              <span className="flex items-center gap-1.5 gotica text-base text-tinta">
                {orn.emblem && <span className="emblem" style={{ backgroundImage: orn.emblem }} aria-hidden="true" />}
                {ch.className || 'sem classe'}
              </span>
              <span>metade do nível {sign(halfLevel(ch))}</span>
            </div>
            <div className="flex flex-wrap gap-x-3 text-xs text-tinta-clara mt-0.5">
              {ch.owner && players[ch.owner] && <span>Jogador: {players[ch.owner].name}</span>}
              {ch.locked && !isGm && <span>Ficha travada pelo Mestre</span>}
            </div>
          </div>
        </div>
        <div className="px-4 pb-3 flex flex-col gap-2">
          <Meter label="PV" tone="pv" icon={HEART} cur={ch.pv} max={ch.pvMax} temp={ch.pvTemp} />
          <Meter label="PM" tone="pm" icon={STAR} cur={ch.pm} max={ch.pmMax} temp={ch.pmTemp} />
        </div>
        <Identity ch={ch} can={can} patch={patch} onBenefits={() => setAsk('origin')} />
        <CreationSteps ch={ch} can={can} patch={patch} ask={ask} onAsked={() => setAsk(null)} />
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

        <div className="sheet-tabs grid grid-cols-3 gap-1.5 px-3 py-2.5" role="tablist" aria-label="Partes da ficha">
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
              className="py-1.5 text-sm"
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

const VITAL_ICON = {
  pv: <path d="M12 20.5s-7.5-4.6-7.5-10.1A4.1 4.1 0 0 1 12 7.9a4.1 4.1 0 0 1 7.5 2.5c0 5.5-7.5 10.1-7.5 10.1z" />,
  pm: <path d="M12 2.5c3.3 4 5.8 6.9 5.8 10.6A5.8 5.8 0 0 1 12 19a5.8 5.8 0 0 1-5.8-5.9c0-2.4 1.2-4.1 2.6-5.6.3 2 1.3 3.2 2.6 3.6-.6-2.9.4-5.6.6-8.6z" />,
}

/** PV ou PM: barra segmentada com o valor dentro, três caixas de ferro e os botões de ajuste rápido. */
function Resource({ label, tone, cur, max, temp, keys, can, patch, auto }: TabProps & { label: string; tone: 'pv' | 'pm'; cur: number; max: number; temp: number; keys: [keyof Character, keyof Character, keyof Character]; auto: boolean }) {
  const pct = (n: number) => (max > 0 ? Math.max(0, Math.min(100, (n / max) * 100)) : 0)
  const low = tone === 'pv' && max > 0 && cur / max <= 0.25
  return (
    <section className={`vital-card vital-${tone}`} aria-label={label}>
      <div className="flex items-center gap-2.5">
        <svg viewBox="0 0 24 24" className="vital-emblem" aria-hidden="true">{VITAL_ICON[tone]}</svg>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between">
            <span className="gotica text-base leading-tight">{label}</span>
            {temp > 0 && <span className="text-xs text-lamparina num">+{temp} temp.</span>}
          </div>
          <div className={`vital-track ${low ? 'is-low' : ''}`} aria-hidden="true">
            <i className="vital-fill" style={{ width: `${pct(cur)}%` }} />
            {temp > 0 && <i className="vital-temp" style={{ left: `${pct(cur)}%`, width: `${Math.min(100 - pct(cur), pct(temp))}%` }} />}
            <span className="vital-value num">{cur} / {max}</span>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 mt-2.5">
        {(['Atuais', 'Máximos', 'Temporários'] as const).map((l, i) => (
          <label key={l} className="iron-box">
            <span className="iron-box-label">{l}</span>
            <Field
              numeric
              value={[cur, max, temp][i]}
              onCommit={(v) => patch({ [keys[i]]: Math.round(v) })}
              disabled={!can(keys[i]) || (i === 1 && auto)}
              title={i === 1 && auto ? 'Calculado pela classe, nível e Constituição' : undefined}
              className="iron-box-field num"
              aria-label={`${label}: ${l.toLowerCase()}`}
            />
          </label>
        ))}
      </div>
      {can(keys[0]) && (
        <div className="grid grid-cols-4 gap-1.5 mt-2">
          {[-5, -1, 1, 5].map((d) => (
            <button key={d} className={`tap-btn num ${d < 0 ? 'is-minus' : 'is-plus'}`} onClick={() => patch({ [keys[0]]: Math.max(-99, Math.min(max, cur + d)) })} aria-label={`${d > 0 ? 'Somar' : 'Tirar'} ${Math.abs(d)} ${tone.toUpperCase()}`}>
              {d > 0 ? `+${d}` : `−${-d}`}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

/** Cabeçalho da ficha oficial: raça, origem, classe, divindade, tamanho e experiência. */
function Identity({ ch, can, patch, onBenefits }: Pick<TabProps, 'ch' | 'can' | 'patch'> & { onBenefits: () => void }) {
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
      <div className="flex items-end justify-end gap-1.5">
        {ch.origin && ORIGIN_BENEFITS[ch.origin] && (
          <button className={`btn min-h-8 px-2.5 text-sm w-full ${ch.originChoice ? 'lit' : ''}`} onClick={onBenefits} title={`Benefícios de ${ch.origin}`}>
            Benefícios <span className="num text-lamparina">{ch.originPicks?.length ?? 0}/{Math.min(2, ORIGIN_BENEFITS[ch.origin].skills.length + ORIGIN_BENEFITS[ch.origin].powers.length)}</span>
          </button>
        )}
      </div>
      {ONCE_KEYS.some((k) => onceLocked(ch, k) && !can(k)) && (
        <p className="col-span-3 flex items-center gap-1.5 text-xs text-tinta-clara" title="Raça, origem, classe, divindade e tamanho se escolhem uma vez, na criação. Para trocar, peça ao Mestre.">
          <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2 M3 7h10v7H3z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
          Escolhas de criação travadas. Só o Mestre troca.
        </p>
      )}
    </div>
  )
}


/** Raça da Tabela 1-2: escolher muda os atributos (e desfaz a raça anterior). "Outra" deixa digitar. */
function RaceField({ ch, can, patch }: Pick<TabProps, 'ch' | 'can' | 'patch'>) {
  const def = RACES.find((r) => r.name === ch.race)
  const known = !!def
  const [custom, setCustom] = useState(!known && !!ch.race)
  return (
    <label title={def ? `${def.choose ? `+1 em ${def.choose.count} à escolha${def.choose.except ? ` (menos ${ATTRS.find((a) => a.key === def.choose!.except)!.short})` : ''}` : ''}${def.choose && Object.keys(def.mods).length ? ', ' : ''}${modsText(def.mods)}` : undefined}>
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
    </label>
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



/** Visão do personagem: alcance e visão no escuro. É o que define o tamanho do cone do token ligado a esta ficha. */
function VisionBlock({ ch, can, patch }: TabProps) {
  const scene = useSession((s) => editCampaign(s).scene)
  const range = ch.visionRange ?? DEFAULT_VISION.range
  const torchM = ch.torchRange ?? DEFAULT_TORCH
  const fmt = (m: number) => `${m.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m`
  const yesNo = (key: 'darkvision' | 'torch', label: string) => (
    <div className="flex gap-1" role="radiogroup" aria-label={label}>
      {[true, false].map((v) => (
        <button key={String(v)} role="radio" aria-checked={!!ch[key] === v} aria-pressed={!!ch[key] === v} disabled={!can(key)} className="btn min-h-7 px-2.5 text-sm" onClick={() => patch({ [key]: v })}>
          {v ? 'Sim' : 'Não'}
        </button>
      ))}
    </div>
  )
  return (
    <div>
      <h3 className="ornament">Visão</h3>
      <div className="mt-1">
        <label className="sheet-row">
          <span>Visão</span>
          <span className="flex items-center gap-1">
            <Field numeric value={range} onCommit={(v) => patch({ visionRange: Math.max(0, v) })} disabled={!can('visionRange')} className="paper-field num text-right w-14 text-lg" aria-label="Alcance da visão em metros" />
            <span className="text-tinta-clara">m</span>
          </span>
        </label>
        <div className="sheet-row">
          <span>Visão no escuro</span>
          {yesNo('darkvision', 'Visão no escuro')}
        </div>
        <div className="sheet-row">
          <span>Tocha</span>
          <span className="flex items-center gap-2">
            {yesNo('torch', 'Segurando tocha')}
            <Field numeric value={torchM} onCommit={(v) => patch({ torchRange: Math.max(0, v) })} disabled={!can('torchRange')} className="paper-field num text-right w-12 text-lg" aria-label="Alcance da tocha em metros" />
            <span className="text-tinta-clara">m</span>
          </span>
        </div>
      </div>
      <p className="text-xs text-tinta-clara mt-1.5">
        {scene.dark
          ? ch.darkvision
            ? `Mapa escuro: com visão no escuro, enxerga os ${fmt(range)} inteiros.`
            : ch.torch
              ? `Mapa escuro: com a tocha, enxerga ${fmt(Math.max(range * DARK_LEFT, Math.min(range, torchM)))}.`
              : `Mapa escuro: sem visão no escuro, enxerga só ${fmt(range * DARK_LEFT)} (20%).`
          : 'Em mapa escuro, sem visão no escuro, sobra só 20% do alcance; a tocha ilumina até o alcance dela.'}
      </p>
    </div>
  )
}

/** Tabela da classe: o que ganha em cada nível, com o nível atual aceso e o próximo à vista. */
function ClassTable({ cls, level }: { cls: string; level: number }) {
  const rows = CLASS_TABLE[cls]
  const next = rows[level] // índice = próximo nível
  return (
    <details className="class-table mt-2 text-xs text-tinta-clara">
      <summary className="cursor-pointer">
        Tabela do {cls}
        {next && (
          <span className="text-tinta">
            {' '}· no {level + 1}º nível: {next}
          </span>
        )}
      </summary>
      <ol className="mt-1.5 border border-[#3d372d] bg-[#0e0d0b] text-xs">
        {rows.map((r, i) => (
          <li key={i} className={`flex gap-2 px-2 py-0.5 ${i + 1 === level ? 'class-row-now' : i % 2 ? 'bg-[#ffffff06]' : ''}`}>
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
      <div className="flex justify-center py-1">
        <button className="rest-btn" onClick={() => setOpen(true)} title="Uma noite de sono (8 horas): recupera PV e PM pelo nível e pela qualidade do descanso">
          Descansar
        </button>
      </div>
    )
  const g = restGains(ch.level, kind, care)
  return (
    <div className="vital-card flex flex-col gap-2 text-sm">
      <span className="gotica text-lg">Noite de descanso</span>
      <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="Qualidade do descanso">
        {(Object.keys(REST) as RestKind[]).map((k) => (
          <button key={k} role="radio" aria-checked={kind === k} className="btn min-h-8 px-1" onClick={() => setKind(k)}>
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
      <div>
        <div className="shield-row">
          <svg viewBox="0 0 24 24" className="w-7 h-7 shrink-0" aria-hidden="true">
            <path d="M12 2.5 20 5.5v6.2c0 4.6-3.3 8.3-8 9.8-4.7-1.5-8-5.2-8-9.8V5.5z" fill="#2a251e" stroke="#c9a45c" strokeWidth="1.4" />
            <path d="M12 6.5v11M7.5 9.5h9" stroke="#c9a45c" strokeWidth="1" opacity=".6" />
          </svg>
          <span className="gotica text-xl flex-1">Defesa</span>
          <span className="num text-3xl font-semibold" aria-label={`Defesa ${defense(ch)}`}>{defense(ch)}</span>
        </div>
        <p className="text-xs text-tinta-clara num mt-1 px-1">
          10 + Des {sign(ch.attrs.des)} + armadura {ch.armorBonus ?? 0} + escudo {ch.shieldBonus ?? 0} + outros {ch.defenseBonus}
        </p>
        <label className="sheet-row mt-2">
          <span>Deslocamento</span>
          <span className="flex items-center gap-1">
            <Field numeric value={ch.speed} onCommit={(v) => patch({ speed: v })} disabled={!can('speed')} className="paper-field num text-right w-14 text-lg" />
            <span className="text-tinta-clara">m</span>
          </span>
        </label>
      </div>

      <div>
        <h3 className="ornament">Atributos</h3>
        <div className="grid grid-cols-3 gap-2.5 mt-2">
          {ATTRS.map((a) => (
            <div key={a.key} className="attr-box">
              <span className="attr-abbr">{a.key.toUpperCase()}</span>
              <Field
                numeric
                value={ch.attrs[a.key]}
                onCommit={(v) => patch({ attrs: { ...ch.attrs, [a.key]: Math.round(v) } })}
                disabled={!can('attrs')}
                className="attr-value num"
                aria-label={a.name}
              />
              <button className="attr-roll" onClick={() => rollTest(a.name, ch.attrs[a.key])} title={`Rolar teste de ${a.name} (1d20${sign(ch.attrs[a.key])})`}>
                {a.name}
              </button>
            </div>
          ))}
        </div>
        <p className="text-xs text-tinta-clara mt-1.5 text-center">Toque no nome embaixo do valor para rolar o teste.</p>
      </div>

      <VisionBlock {...props} />

      <div className="flex flex-col gap-3">
        <h3 className="vitals-band">
          <span className="vitals-rune" aria-hidden="true" />
          Vida e mana
          <span className="vitals-rune" aria-hidden="true" />
        </h3>
        <Resource {...props} auto={!!klass} tone="pv" label="Pontos de vida" cur={ch.pv} max={ch.pvMax} temp={ch.pvTemp} keys={['pv', 'pvMax', 'pvTemp']} />
        <Resource {...props} auto={!!klass} tone="pm" label="Pontos de mana" cur={ch.pm} max={ch.pmMax} temp={ch.pmTemp} keys={['pm', 'pmMax', 'pmTemp']} />
        {can('pv') && <RestBox ch={ch} />}
        {klass && (
          <section className="class-card" aria-label={`Progressão do ${ch.className}`}>
            <h4 className="gotica text-base text-osso">Progressão do {ch.className}</h4>
            <dl className="class-gain num">
              <dt>1º nível</dt>
              <dd className="text-[#e89a8e]">{klass.pv1} PV + Con</dd>
              <dd className="text-[#7fd0c0]">{klass.pm} PM</dd>
              <dt>Cada nível</dt>
              <dd className="text-[#e89a8e]">+{klass.pv} PV + Con</dd>
              <dd className="text-[#7fd0c0]">+{klass.pm} PM</dd>
            </dl>
            {CLASS_TABLE[ch.className!] && <ClassTable cls={ch.className!} level={ch.level} />}
            <div className="grid grid-cols-2 gap-2 mt-2.5">
              <label className="iron-box">
                <span className="iron-box-label">PV extras (raça, poderes)</span>
                <Field numeric value={ch.pvBonus ?? 0} onCommit={(v) => patch({ pvBonus: Math.round(v) })} disabled={!can('pvBonus')} className="iron-box-field num" />
              </label>
              <label className="iron-box">
                <span className="iron-box-label">PM extras</span>
                <Field numeric value={ch.pmBonus ?? 0} onCommit={(v) => patch({ pmBonus: Math.round(v) })} disabled={!can('pmBonus')} className="iron-box-field num" />
              </label>
            </div>
          </section>
        )}
      </div>

      <EquipPanel ch={props.ch} can={props.can} patch={props.patch} />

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
    </div>
  )
}

const HEART = <path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z" />
const STAR = <path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9z" />

/** Barra de progresso da ficha: PV, PM ou XP, com o número à direita. Temporários aparecem como uma faixa clara por cima. */
function Meter({ label, tone, icon, cur, max, temp = 0, text }: { label: string; tone: 'pv' | 'pm' | 'xp'; icon?: React.ReactNode; cur: number; max: number; temp?: number; text?: string }) {
  const pct = (v: number) => (max > 0 ? Math.min(100, Math.max(0, (v / max) * 100)) : 0)
  return (
    <div className={`meter-row meter-${tone}`}>
      <div className="flex items-baseline gap-1.5">
        {icon && (
          <svg viewBox="0 0 24 24" className="meter-icon" aria-hidden="true">
            {icon}
          </svg>
        )}
        <span className="gotica text-base">{label}</span>
        <span className="flex-1" />
        <span className="num text-sm">{text ?? `${cur}/${max}`}</span>
        {temp > 0 && <span className="num text-xs text-tinta-clara">+{temp}</span>}
      </div>
      <div className="meter" role="meter" aria-label={label} aria-valuenow={cur} aria-valuemin={0} aria-valuemax={max}>
        <div className="meter-fill" style={{ width: `${pct(cur)}%` }} />
        {temp > 0 && <div className="meter-temp" style={{ width: `${pct(temp)}%` }} />}
      </div>
    </div>
  )
}

/** XP: do começo do nível atual até o próximo. */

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


/** Moldura de pixel art da classe: quatro cantos espelhados e as quatro faixas entre eles. Não pega clique. */
function Ornaments({ o }: { o: Ornament }) {
  const off = `calc(var(--px) * ${-(14 % o.edgeW)})` // a faixa continua o desenho do canto
  const h = { backgroundImage: o.edgeH, backgroundSize: `calc(var(--px) * ${o.edgeW}) var(--band)`, backgroundPositionX: off }
  const v = { backgroundImage: o.edgeV, backgroundSize: `var(--band) calc(var(--px) * ${o.edgeW})`, backgroundPositionY: off }
  return (
    <>
      <span className="orn orn-h orn-t" style={h} aria-hidden="true" />
      <span className="orn orn-h orn-b" style={h} aria-hidden="true" />
      <span className="orn orn-v orn-l" style={v} aria-hidden="true" />
      <span className="orn orn-v orn-r" style={v} aria-hidden="true" />
      {['tl', 'tr', 'bl', 'br'].map((p) => (
        <span key={p} className={`orn orn-c orn-${p}`} style={{ backgroundImage: o.corner }} aria-hidden="true" />
      ))}
    </>
  )
}
