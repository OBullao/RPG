// Escolhas da criação num pop-up no centro da tela: +1 da raça, benefícios da origem e perícias da classe.
// Abre sozinho para o dono da ficha quando falta escolher; o botão no alto da ficha reabre os benefícios.
import { useState } from 'react'
import { dispatch } from '../core/net'
import { GM } from '../core/reducer'
import { AMNESIC_NOTE, ATTRS, CLASSES, ORIGIN_BENEFITS, RACES } from '../core/rules'
import { useSession } from '../core/store'
import type { Attr, Character } from '../core/types'
import { Modal } from './Modal'
import type { TabProps } from './Sheet'

type Step = 'race' | 'origin' | 'class'

export function CreationSteps({ ch, can, patch, ask, onAsked }: Pick<TabProps, 'ch' | 'can' | 'patch'> & { ask: Step | null; onAsked: () => void }) {
  const me = useSession((s) => s.me)
  const [later, setLater] = useState<Step[]>([])
  // abre sozinho só para quem joga com a ficha (o Mestre não leva pop-up das fichas dos outros)
  const mine = ch.owner === me || (me === GM && (!ch.owner || ch.npc))
  const race = RACES.find((r) => r.name === ch.race)
  const pending: Step[] = [
    ...(ch.raceChoice && race?.choose && can('attrs') ? (['race'] as const) : []),
    ...(ch.originChoice && ch.origin && ORIGIN_BENEFITS[ch.origin] && can('skills') ? (['origin'] as const) : []),
    ...(ch.classChoice && CLASSES[ch.className ?? ''] && can('skills') ? (['class'] as const) : []),
  ]
  const step = ask ?? (mine ? pending.find((s) => !later.includes(s)) : undefined)
  if (!step) return null
  const close = () => (ask ? onAsked() : setLater((l) => [...l, step]))
  if (step === 'race' && race?.choose) return <RaceStep key={ch.id} ch={ch} count={race.choose.count} except={race.choose.except} patch={patch} onClose={close} />
  if (step === 'origin' && ch.origin && ORIGIN_BENEFITS[ch.origin]) return <OriginStep key={ch.id + ch.origin} ch={ch} editable={can('skills') && can('powers')} onClose={close} />
  if (step === 'class' && CLASSES[ch.className ?? '']) return <ClassStep ch={ch} patch={patch} onClose={close} />
  return null
}

/** Benefícios da origem (Tabela 1-19): dois à escolha. Marca aqui e aplica ao confirmar. */
function OriginStep({ ch, editable, onClose }: { ch: Character; editable: boolean; onClose: () => void }) {
  const b = ORIGIN_BENEFITS[ch.origin!]
  const [picks, setPicks] = useState<string[]>(ch.originPicks ?? [])
  const options = [...b.skills.map((n) => `pericia:${n}`), ...b.powers.map((n) => `poder:${n}`)]
  const max = Math.min(2, options.length)
  const toggle = (k: string) => setPicks((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length < 2 ? [...p, k] : p))
  const confirm = () => {
    const had = ch.originPicks ?? []
    const send = (k: string) => {
      const [kind, ...rest] = k.split(':')
      dispatch({ type: 'char/originPick', id: ch.id, kind: kind as 'pericia' | 'poder', benefit: rest.join(':') })
    }
    had.filter((k) => !picks.includes(k)).forEach(send) // tirar antes de pôr: nunca passa de dois
    picks.filter((k) => !had.includes(k)).forEach(send)
    // origem com menos de duas opções (Amnésico): escolher todas já encerra
    if (picks.length >= max) dispatch({ type: 'char/patch', id: ch.id, patch: { originChoice: undefined } })
    onClose()
  }
  const card = (k: string) => {
    const [kind, ...rest] = k.split(':')
    const name = rest.join(':')
    const on = picks.includes(k)
    const sk = name.replace(/ \(.+\)$/, '')
    const taken = kind === 'pericia' && !on && !(ch.originPicks ?? []).includes(k) && !!ch.skills[sk]?.trained
    return (
      <button key={k} className={`pick-card ${on ? 'is-on' : ''}`} aria-pressed={on} disabled={!editable || taken || (!on && picks.length >= 2)} onClick={() => toggle(k)} title={taken ? 'Já é treinada por outro motivo' : undefined}>
        <span className="pick-kind">{kind === 'pericia' ? 'Perícia' : 'Poder'}</span>
        <span className="pick-name">{name}</span>
        <span className="pick-meta">{taken ? 'já treinada' : kind === 'pericia' ? 'fica treinada' : 'entra na ficha'}</span>
      </button>
    )
  }
  return (
    <Modal
      title={<>Benefícios de {ch.origin} <span className="text-cinza">— escolha {max}</span> <span className="num text-lamparina">({picks.length}/{max})</span></>}
      sub={ch.origin === 'Amnésico' ? AMNESIC_NOTE : 'Duas perícias, dois poderes ou um de cada.'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Depois</button>
          {editable && <button className="btn btn-lamp ml-auto" onClick={confirm}>Confirmar</button>}
        </>
      }
    >
      <div className="pick-grid">{options.map(card)}</div>
    </Modal>
  )
}

/** Raça que dá +1 em atributos à escolha. */
function RaceStep({ ch, count, except, patch, onClose }: { ch: Character; count: number; except?: Attr; patch: TabProps['patch']; onClose: () => void }) {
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
    onClose()
  }
  const exceptName = except && ATTRS.find((a) => a.key === except)!.name
  return (
    <Modal
      title={<>Atributos de {ch.race} <span className="num text-lamparina">({pick.length}/{count})</span></>}
      sub={`+1 em ${count} atributos diferentes${exceptName ? `, menos ${exceptName}` : ''}.`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => (patch({ raceChoice: undefined }), onClose())} title="Os pontos já estão nos atributos">Já coloquei</button>
          <button className="btn btn-lamp ml-auto" disabled={pick.length !== count} onClick={apply}>
            {pick.length === count ? 'Confirmar' : `Escolha mais ${count - pick.length}`}
          </button>
        </>
      }
    >
      <div className="pick-grid pick-grid-3">
        {ATTRS.map((a) => {
          const on = pick.includes(a.key)
          return (
            <button key={a.key} className={`pick-card items-center text-center ${on ? 'is-on' : ''}`} aria-pressed={on} disabled={a.key === except || (!on && pick.length >= count)} onClick={() => toggle(a.key)}>
              <span className="pick-kind">{a.key.toUpperCase()}</span>
              <span className="pick-name num">
                {ch.attrs[a.key] + (on ? 1 : 0)}
              </span>
              <span className="pick-meta">{a.name}</span>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

/** Perícias da classe: as fixas já vieram marcadas; aqui escolhe entre as opções. */
function ClassStep({ ch, patch, onClose }: { ch: Character; patch: TabProps['patch']; onClose: () => void }) {
  const k = CLASSES[ch.className!]
  const done = () => (patch({ classChoice: undefined }), onClose())
  return (
    <Modal
      title={`Perícias de ${ch.className}`}
      sub={`Já treinada${k.skills.length > 1 ? 's' : ''}: ${k.skills.join(', ')}. Escolha mais ${k.more}${ch.attrs.int > 0 ? ` (+${ch.attrs.int} pela Inteligência)` : ''} na aba Perícias.`}
      onClose={onClose}
      footer={<button className="btn btn-lamp ml-auto" onClick={done}>Pronto</button>}
    >
      {k.choice ? (
        <div className="pick-grid">
          {k.choice.map((sk) => {
            const on = !!ch.skills[sk]?.trained
            return (
              <button key={sk} className={`pick-card ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => patch({ skills: { ...ch.skills, [sk]: { other: ch.skills[sk]?.other ?? 0, trained: !on } } })}>
                <span className="pick-kind">Perícia</span>
                <span className="pick-name">{sk}</span>
                <span className="pick-meta">{on ? 'treinada' : 'treinar'}</span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="text-sm text-cinza">As outras perícias se marcam na aba Perícias.</p>
      )}
    </Modal>
  )
}
