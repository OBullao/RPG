import { useState } from 'react'
import { dispatch, intent } from '../core/net'
import { newAttack, newThreat, sign } from '../core/rules'
import type { Attack, Threat, Token } from '../core/types'
import { Field, TextArea } from './ui'

/**
 * Ficha de ameaça (Mestre): o essencial de um monstro no próprio token. PV fica nas barras do token;
 * vai junto para o bestiário. Os jogadores não recebem nada disto.
 */
export default function ThreatPanel({ t }: { t: Token }) {
  const [open, setOpen] = useState(!!t.threat)
  const th = t.threat
  const set = (p: Partial<Threat>) => dispatch({ type: 'token/patch', id: t.id, patch: { threat: { ...(th ?? newThreat()), ...p } } })
  const setAtk = (id: string, p: Partial<Attack>) => set({ attacks: th!.attacks.map((a) => (a.id === id ? { ...a, ...p } : a)) })
  const save = (label: string, bonus: number) => intent({ type: 'roll', formula: `1d20${sign(bonus)}`, label: `${t.name}: ${label}` })

  if (!th)
    return (
      <button className="btn self-start" onClick={() => (set({}), setOpen(true))} title="ND, Defesa, resistências, redução de dano e ataques do monstro, direto no token">
        Criar ficha de ameaça
      </button>
    )
  const num = (k: 'defense' | 'fort' | 'ref' | 'will' | 'rd', label: string, title?: string) => (
    <label title={title}>
      <span className="label">{label}</span>
      <Field numeric value={th[k]} onCommit={(v) => set({ [k]: Math.round(v) })} className="field num" />
    </label>
  )
  return (
    <div className="border-t border-ferro pt-2 flex flex-col gap-2">
      <button className="label flex items-center gap-1 hover:text-osso self-start" onClick={() => setOpen(!open)} aria-expanded={open}>
        Ficha de ameaça <span className="text-lamparina num">ND {th.nd} · Defesa {th.defense}</span> <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <>
          <div className="grid grid-cols-6 gap-1">
            <label>
              <span className="label">ND</span>
              <Field value={th.nd} onCommit={(nd) => set({ nd: nd.trim() || '1' })} className="field num" placeholder="1/2" />
            </label>
            {num('defense', 'Defesa')}
            {num('fort', 'Fort')}
            {num('ref', 'Ref')}
            {num('will', 'Von')}
            {num('rd', 'RD', 'Redução de dano')}
          </div>
          <div className="flex flex-wrap gap-1">
            <button className="btn min-h-7 text-xs" onClick={() => save('Fortitude', th.fort)}>Fortitude {sign(th.fort)}</button>
            <button className="btn min-h-7 text-xs" onClick={() => save('Reflexos', th.ref)}>Reflexos {sign(th.ref)}</button>
            <button className="btn min-h-7 text-xs" onClick={() => save('Vontade', th.will)}>Vontade {sign(th.will)}</button>
            <label className="flex items-center gap-1 text-xs ml-auto">
              Desloc.
              <Field value={th.speed} onCommit={(speed) => set({ speed })} className="field min-h-7 py-0 w-16" />
            </label>
          </div>
          <span className="label mb-0">Ataques</span>
          {th.attacks.map((a) => (
            <div key={a.id} className="flex flex-col gap-1 border border-ferro p-1.5">
              <div className="flex items-center gap-1">
                <button className="btn min-h-7 px-2 text-xs num shrink-0" onClick={() => intent({ type: 'threatAttack', tokenId: t.id, attackId: a.id })} title="Rola o ataque e o dano">
                  Atacar {sign(a.bonus)}
                </button>
                <Field value={a.name} onCommit={(name) => setAtk(a.id, { name })} className="field min-h-7 py-0 flex-1" aria-label="Nome do ataque" />
                <button className="btn min-h-7 px-2" onClick={() => set({ attacks: th.attacks.filter((x) => x.id !== a.id) })} aria-label={`Apagar ${a.name}`}>×</button>
              </div>
              <div className="grid grid-cols-4 gap-1 text-xs">
                <label>
                  bônus
                  <Field numeric value={a.bonus} onCommit={(v) => setAtk(a.id, { bonus: Math.round(v) })} className="field num min-h-7 py-0" />
                </label>
                <label>
                  dano
                  <Field value={a.damage} onCommit={(damage) => setAtk(a.id, { damage: damage.trim() })} className="field num min-h-7 py-0" placeholder="1d8+4" />
                </label>
                <label>
                  ameaça
                  <Field numeric value={a.crit} onCommit={(v) => setAtk(a.id, { crit: Math.max(2, Math.min(20, Math.round(v))) })} className="field num min-h-7 py-0" />
                </label>
                <label>
                  ×
                  <Field numeric value={a.mult} onCommit={(v) => setAtk(a.id, { mult: Math.max(2, Math.min(10, Math.round(v))) })} className="field num min-h-7 py-0" />
                </label>
              </div>
            </div>
          ))}
          <button className="btn min-h-7 self-start text-xs" onClick={() => set({ attacks: [...th.attacks, { ...newAttack(), name: 'Ataque', skill: '', bonus: 0 }] })}>
            Novo ataque
          </button>
          <label>
            <span className="label">Habilidades e anotações (com suas palavras)</span>
            <TextArea value={th.notes} onCommit={(notes) => set({ notes })} className="field min-h-14 resize-y" rows={2} />
          </label>
          <button className="btn btn-danger min-h-7 self-start text-xs" onClick={() => confirm('Apagar a ficha de ameaça deste token?') && dispatch({ type: 'token/patch', id: t.id, patch: { threat: undefined } })}>
            Apagar ficha de ameaça
          </button>
        </>
      )}
    </div>
  )
}
