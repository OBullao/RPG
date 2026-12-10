// Abas da ficha: combate (ataques e poderes), magias por círculo, mochila e notas.
import { startAttack } from './ActionBar'
import { useState } from 'react'
import { intent } from '../core/net'
import { ATTACK_SKILLS, ATTRS, attackBonus, carryLimit, newAttack, newItem, newPower, newSpell, pmLimit, sign, sizeRule, spellCost, spellDC, uid } from '../core/rules'
import { BOOKS, POWERS, SPELLS, powerTag } from '../core/catalog'
import { toast } from '../core/store'
import type { Attack, Attr, Item, Power, Spell } from '../core/types'
import type { TabProps } from './Sheet'
import { Field, TextArea } from './ui'

/** Muda um elemento de uma lista da ficha pelo id. */
function useList<T extends { id: string }>(list: T[], save: (l: T[]) => void) {
  return {
    set: (id: string, p: Partial<T>) => save(list.map((x) => (x.id === id ? { ...x, ...p } : x))),
    remove: (id: string, name: string) => confirm(`Apagar "${name}"?`) && save(list.filter((x) => x.id !== id)),
    add: (x: T) => save([...list, x]),
  }
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-tinta-clara">{children}</p>
}

function EditToggle({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return (
    <button className="btn min-h-7 px-2 text-sm" onClick={onClick} aria-expanded={open} aria-label={`${open ? 'Fechar edição de' : 'Editar'} ${label}`}>
      {open ? 'Pronto' : 'Editar'}
    </button>
  )
}

// ---------- Combate ----------

export function CombatTab({ ch, can, patch }: TabProps) {
  const atk = useList(ch.attacks, (attacks) => patch({ attacks }))
  const pow = useList(ch.powers, (powers) => patch({ powers }))
  return (
    <div className="p-4 flex flex-col gap-4">
      <section>
        <div className="flex items-center justify-between">
          <h3 className="text-lg">Ataques</h3>
          {can('attacks') && <button className="btn min-h-7 text-sm" onClick={() => atk.add(newAttack())}>Novo ataque</button>}
        </div>
        <p className="text-xs text-tinta-clara">
          O teste soma a perícia escolhida. No crítico, os dados de dano são multiplicados.
          {sizeRule(ch).maneuver ? ` Manobras de combate (agarrar, derrubar, empurrar…): ${sign(sizeRule(ch).maneuver)} pelo tamanho (${ch.size}).` : ''}
        </p>
        <div className="flex flex-col gap-2 mt-2">
          {ch.attacks.length === 0 && <Empty>Nenhum ataque ainda.</Empty>}
          {ch.attacks.map((a) => (
            <AttackRow key={a.id} a={a} bonus={attackBonus(ch, a)} editable={can('attacks')} onChange={(p) => atk.set(a.id, p)} onRemove={() => atk.remove(a.id, a.name)} onRoll={() => startAttack(ch.id, a.id)} />
          ))}
        </div>
      </section>

      {(
        [
          ['raca', 'Habilidades de raça e origem', 'Nova habilidade', 'Nenhuma habilidade de raça ou origem ainda.'],
          ['classe', 'Habilidades de classe e poderes', 'Novo poder', 'Nenhum poder ainda.'],
        ] as const
      ).map(([group, title, addLabel, empty]) => {
        const list = ch.powers.filter((p) => (group === 'raca' ? p.group === 'raca' : p.group !== 'raca'))
        return (
          <section key={group}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg">{title}</h3>
              {can('powers') && (
                <button className="btn min-h-7 text-sm" onClick={() => pow.add(group === 'raca' ? { ...newPower(), name: 'Nova habilidade', group: 'raca' } : newPower())}>
                  {addLabel}
                </button>
              )}
            </div>
            {group === 'classe' && (
              <>
                {can('powers') && (
                  <Pick
                    id="t20-poderes"
                    label="Poder geral do livro"
                    placeholder="Digite: Esquiva, Foco em Arma…"
                    options={POWERS.map((p) => ({ value: p.name, label: [powerTag(p), BOOKS[p.book]].filter(Boolean).join(' · ') }))}
                    onPick={(name) => {
                      const p = POWERS.find((x) => x.name === name)!
                      if (ch.powers.some((x) => x.name === name)) return toast(`${name} já está na ficha.`)
                      pow.add({ ...newPower(), name, tag: powerTag(p) })
                    }}
                  />
                )}
                <p className="text-xs text-tinta-clara">Escolha da lista ou cadastre os seus; o que cada um faz, anote com suas palavras. Usar gasta os PM e avisa a mesa.</p>
              </>
            )}
            <div className="flex flex-col gap-2 mt-2">
              {list.length === 0 && <Empty>{empty}</Empty>}
              {list.map((p) => (
                <PowerRow key={p.id} p={p} editable={can('powers')} onChange={(x) => pow.set(p.id, x)} onRemove={() => pow.remove(p.id, p.name)} onUse={() => intent({ type: 'use', charId: ch.id, kind: 'power', id: p.id })} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function AttackRow({ a, bonus, editable, onChange, onRemove, onRoll }: { a: Attack; bonus: number; editable: boolean; onChange: (p: Partial<Attack>) => void; onRemove: () => void; onRoll: () => void }) {
  const [edit, setEdit] = useState(false)
  const critText = `${a.crit < 20 ? `${a.crit}–20` : '20'}/×${a.mult}`
  return (
    <div className="border border-tinta/40 p-2">
      <div className="flex items-center gap-2">
        <button className="btn min-h-8 px-2 text-sm num shrink-0" onClick={onRoll} title="Rolar ataque e dano">
          Atacar {sign(bonus)}
        </button>
        <div className="flex-1 min-w-0">
          <div className="gotica text-lg leading-tight truncate">{a.name}</div>
          <div className="text-xs text-tinta-clara num truncate">
            {[a.damage || 'sem dano', a.type, `crítico ${critText}`, a.range].filter(Boolean).join(', ')}
          </div>
        </div>
        {editable && <EditToggle open={edit} onClick={() => setEdit(!edit)} label={a.name} />}
      </div>
      {edit && (
        <div className="grid grid-cols-6 gap-2 mt-2 text-sm">
          <label className="col-span-6">
            <span className="label">Nome</span>
            <Field value={a.name} onCommit={(name) => onChange({ name })} className="paper-field" />
          </label>
          <label className="col-span-3">
            <span className="label">Perícia do teste</span>
            <select className="paper-field" value={a.skill} onChange={(e) => onChange({ skill: e.target.value })}>
              {ATTACK_SKILLS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="col-span-3">
            <span className="label">Outros bônus</span>
            <Field numeric value={a.bonus} onCommit={(v) => onChange({ bonus: Math.round(v) })} className="paper-field num" />
          </label>
          <label className="col-span-3">
            <span className="label">Dano</span>
            <Field value={a.damage} onCommit={(damage) => onChange({ damage: damage.trim() })} className="paper-field num" placeholder="1d8+4" />
          </label>
          <label className="col-span-3">
            <span className="label">Tipo</span>
            <Field value={a.type} onCommit={(type) => onChange({ type: type.trim() })} className="paper-field" placeholder="corte" />
          </label>
          <label className="col-span-6">
            <span className="label">Alcance</span>
            <Field value={a.range ?? ''} onCommit={(range) => onChange({ range: range.trim() })} className="paper-field" placeholder="corpo a corpo, curto, médio…" />
          </label>
          <label className="col-span-3">
            <span className="label">Margem de ameaça</span>
            <Field numeric value={a.crit} onCommit={(v) => onChange({ crit: Math.max(2, Math.min(20, Math.round(v))) })} className="paper-field num" title="Valor natural mínimo para crítico (19 = 19–20)" />
          </label>
          <label className="col-span-3">
            <span className="label">Multiplicador</span>
            <Field numeric value={a.mult} onCommit={(v) => onChange({ mult: Math.max(2, Math.min(10, Math.round(v))) })} className="paper-field num" />
          </label>
          <button className="btn btn-danger min-h-7 col-span-6" onClick={onRemove}>Apagar ataque</button>
        </div>
      )}
    </div>
  )
}

function PowerRow({ p, editable, onChange, onRemove, onUse }: { p: Power; editable: boolean; onChange: (x: Partial<Power>) => void; onRemove: () => void; onUse: () => void }) {
  const [edit, setEdit] = useState(false)
  const [open, setOpen] = useState(false)
  return (
    <div className="border border-tinta/40 p-2">
      <div className="flex items-center gap-2">
        <button className="btn min-h-8 px-2 text-sm shrink-0" onClick={onUse}>
          Usar{p.cost > 0 && <span className="num"> · {p.cost} PM</span>}
        </button>
        <button className="flex-1 min-w-0 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="gotica text-lg leading-tight block truncate">{p.name}</span>
          {p.tag && <span className="text-xs text-tinta-clara block truncate">{p.tag}</span>}
        </button>
        {editable && <EditToggle open={edit} onClick={() => setEdit(!edit)} label={p.name} />}
      </div>
      {open && !edit && p.text && <p className="text-sm whitespace-pre-wrap mt-1">{p.text}</p>}
      {edit && (
        <div className="grid grid-cols-4 gap-2 mt-2 text-sm">
          <label className="col-span-3">
            <span className="label">Nome</span>
            <Field value={p.name} onCommit={(name) => onChange({ name })} className="paper-field" />
          </label>
          <label>
            <span className="label">PM</span>
            <Field numeric value={p.cost} onCommit={(v) => onChange({ cost: Math.max(0, Math.round(v)) })} className="paper-field num" />
          </label>
          <label className="col-span-4">
            <span className="label">O que faz (com suas palavras)</span>
            <TextArea value={p.text} onCommit={(text) => onChange({ text })} className="paper-field min-h-20 resize-y" rows={3} />
          </label>
          <button className="btn btn-danger min-h-7 col-span-4" onClick={onRemove}>Apagar poder</button>
        </div>
      )}
    </div>
  )
}

/** Campo com a lista do livro: digita, escolhe, entra na ficha. */
function Pick({ id, label, placeholder, options, onPick }: { id: string; label: string; placeholder: string; options: { value: string; label: string }[]; onPick: (value: string) => void }) {
  const [v, setV] = useState('')
  const names = new Set(options.map((o) => o.value))
  const choose = (x: string) => {
    if (!names.has(x)) return false
    onPick(x)
    setV('')
    return true
  }
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input
        className="paper-field"
        list={id}
        value={v}
        placeholder={placeholder}
        onChange={(e) => (choose(e.target.value) ? undefined : setV(e.target.value))}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), choose(v) || toast('Escolha um nome da lista (ou use o botão de criar).'))}
        autoComplete="off"
      />
      <datalist id={id}>
        {options.map((o) => (
          <option key={o.value} value={o.value} label={o.label} />
        ))}
      </datalist>
    </label>
  )
}

// ---------- Magias ----------

export function SpellsTab({ ch, can, patch }: TabProps) {
  const sp = useList(ch.spells, (spells) => patch({ spells }))
  const circles = [1, 2, 3, 4, 5]
  return (
    <div className="p-4 flex flex-col gap-4">
      <div className="flex items-end gap-3">
        <label>
          <span className="label">Atributo-chave das magias</span>
          <select className="paper-field w-auto" value={ch.spellAttr ?? 'int'} onChange={(e) => patch({ spellAttr: e.target.value as Attr })} disabled={!can('spellAttr')}>
            {ATTRS.map((a) => (
              <option key={a.key} value={a.key}>{a.name}</option>
            ))}
          </select>
        </label>
        <div>
          <span className="label">CD de resistência</span>
          <span className="num text-2xl font-bold" title="10 + metade do nível + atributo-chave">{spellDC(ch)}</span>
        </div>
      </div>
      <p className="text-xs text-tinta-clara">
        Custo padrão por círculo: 1º 1 PM, 2º 3 PM, 3º 6 PM, 4º 10 PM, 5º 15 PM (dá para mudar em cada magia). Lançar gasta os PM e avisa a mesa.
      </p>
      {can('spells') && (
        <Pick
          id="t20-magias"
          label="Magia do livro"
          placeholder="Digite: Bola de Fogo, Curar Ferimentos…"
          options={SPELLS.map((s) => ({ value: s.name, label: [`${s.circle}º`, s.trad, s.school, s.exec, BOOKS[s.book]].filter(Boolean).join(' · ') }))}
          onPick={(name) => {
            const s = SPELLS.find((x) => x.name === name)!
            if (ch.spells.some((x) => x.name === name)) return toast(`${name} já está na ficha.`)
            sp.add({ ...newSpell(s.circle), name, school: s.school, exec: s.exec, trad: s.trad, cost: spellCost(s.circle) })
            toast(`${name} entrou no ${s.circle}º círculo. Anote alcance, área e o que faz com suas palavras.`)
          }}
        />
      )}
      {circles.map((n) => {
        const list = ch.spells.filter((s) => s.circle === n)
        if (!list.length && !can('spells')) return null
        return (
          <section key={n}>
            <div className="flex items-center justify-between border-b border-tinta/30 pb-1">
              <h3 className="text-lg">{n}º círculo</h3>
              {can('spells') && <button className="btn min-h-7 text-sm" onClick={() => sp.add(newSpell(n))}>Nova magia</button>}
            </div>
            <div className="flex flex-col gap-2 mt-2">
              {list.length === 0 && <Empty>Nenhuma.</Empty>}
              {list.map((s) => (
                <SpellRow key={s.id} s={s} level={ch.level} editable={can('spells')} onChange={(x) => sp.set(s.id, x)} onRemove={() => sp.remove(s.id, s.name)} onCast={(aprims) => intent({ type: 'use', charId: ch.id, kind: 'spell', id: s.id, aprims })} />
              ))}
            </div>
          </section>
        )
      })}
      {ch.spells.length === 0 && !can('spells') && <Empty>Nenhuma magia.</Empty>}
    </div>
  )
}

function SpellRow({ s, level, editable, onChange, onRemove, onCast }: { s: Spell; level: number; editable: boolean; onChange: (x: Partial<Spell>) => void; onRemove: () => void; onCast: (aprims?: Record<string, number>) => void }) {
  const [edit, setEdit] = useState(false)
  const [open, setOpen] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [picks, setPicks] = useState<Record<string, number>>({})
  const aprims = s.aprims ?? []
  const total = s.cost + aprims.reduce((t, a) => t + (picks[a.id] ?? 0) * a.cost, 0)
  const limit = pmLimit(level, s.cost)
  const setAprims = (list: typeof aprims) => onChange({ aprims: list })
  const info = [s.trad, s.school, s.exec, s.range, s.area, s.duration, s.resist && `resistência: ${s.resist}`].filter(Boolean).join(', ')
  return (
    <div className="border border-tinta/40 p-2">
      <div className="flex items-center gap-2">
        <button className="btn min-h-8 px-2 text-sm shrink-0" onClick={() => (aprims.length ? setChoosing(!choosing) : onCast())} aria-expanded={aprims.length ? choosing : undefined}>
          Lançar<span className="num"> · {s.cost} PM</span>
        </button>
        <button className="flex-1 min-w-0 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="gotica text-lg leading-tight block truncate">{s.name}</span>
          {info && <span className="text-xs text-tinta-clara block truncate">{info}</span>}
        </button>
        {editable && <EditToggle open={edit} onClick={() => setEdit(!edit)} label={s.name} />}
      </div>
      {choosing && (
        <div className="mt-2 border-t border-tinta/30 pt-2 flex flex-col gap-1 text-sm">
          <span className="label mb-0">Aprimoramentos (cada clique soma uma vez)</span>
          {aprims.map((a) => (
            <div key={a.id} className="flex items-center gap-2">
              <button className="btn min-h-7 px-2 num" onClick={() => setPicks({ ...picks, [a.id]: Math.max(0, (picks[a.id] ?? 0) - 1) })} aria-label={`Tirar ${a.text}`}>−</button>
              <span className="num w-5 text-center">{picks[a.id] ?? 0}</span>
              <button className="btn min-h-7 px-2 num" onClick={() => setPicks({ ...picks, [a.id]: (picks[a.id] ?? 0) + 1 })} aria-label={`Somar ${a.text}`}>+</button>
              <span className="flex-1 min-w-0 truncate" title={a.text}>
                <span className="num">+{a.cost} PM</span> {a.text}
              </span>
            </div>
          ))}
          <div className="flex items-center gap-2 mt-1">
            <span className={`num flex-1 ${total > limit ? 'text-seiva font-bold' : ''}`}>
              Total {total} PM (limite no {level}º nível: {limit})
            </span>
            <button className="btn btn-lamp min-h-8" disabled={total > limit} onClick={() => (onCast(picks), setChoosing(false), setPicks({}))}>
              Lançar
            </button>
          </div>
        </div>
      )}
      {open && !edit && s.text && <p className="text-sm whitespace-pre-wrap mt-1">{s.text}</p>}
      {edit && (
        <div className="grid grid-cols-6 gap-2 mt-2 text-sm">
          <label className="col-span-6">
            <span className="label">Nome</span>
            <Field value={s.name} onCommit={(name) => onChange({ name })} className="paper-field" />
          </label>
          <label className="col-span-2">
            <span className="label">Círculo</span>
            <select className="paper-field" value={s.circle} onChange={(e) => onChange({ circle: Number(e.target.value), cost: spellCost(Number(e.target.value)) })}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>{n}º</option>
              ))}
            </select>
          </label>
          <label className="col-span-2">
            <span className="label">PM</span>
            <Field numeric value={s.cost} onCommit={(v) => onChange({ cost: Math.max(0, Math.round(v)) })} className="paper-field num" />
          </label>
          <label className="col-span-2">
            <span className="label">Escola</span>
            <Field value={s.school} onCommit={(school) => onChange({ school: school.trim() })} className="paper-field" />
          </label>
          <label className="col-span-3">
            <span className="label">Execução</span>
            <Field value={s.exec} onCommit={(exec) => onChange({ exec: exec.trim() })} className="paper-field" />
          </label>
          <label className="col-span-3">
            <span className="label">Alcance</span>
            <Field value={s.range} onCommit={(range) => onChange({ range: range.trim() })} className="paper-field" />
          </label>
          <label className="col-span-2">
            <span className="label">Alvo ou área</span>
            <Field value={s.area ?? ''} onCommit={(area) => onChange({ area: area.trim() })} className="paper-field" />
          </label>
          <label className="col-span-2">
            <span className="label">Duração</span>
            <Field value={s.duration ?? ''} onCommit={(duration) => onChange({ duration: duration.trim() })} className="paper-field" />
          </label>
          <label className="col-span-2">
            <span className="label">Resistência</span>
            <Field value={s.resist ?? ''} onCommit={(resist) => onChange({ resist: resist.trim() })} className="paper-field" placeholder="Vontade anula" />
          </label>
          <label className="col-span-6">
            <span className="label">O que faz (com suas palavras)</span>
            <TextArea value={s.text} onCommit={(text) => onChange({ text })} className="paper-field min-h-20 resize-y" rows={3} />
          </label>
          <div className="col-span-6 flex flex-col gap-1">
            <span className="label mb-0">Aprimoramentos (PM a mais e o que muda)</span>
            {aprims.map((a) => (
              <div key={a.id} className="flex items-center gap-1">
                <span className="text-xs">+</span>
                <Field numeric value={a.cost} onCommit={(v) => setAprims(aprims.map((x) => (x.id === a.id ? { ...x, cost: Math.max(0, Math.round(v)) } : x)))} className="paper-field num w-12" aria-label="PM do aprimoramento" />
                <span className="text-xs">PM</span>
                <Field value={a.text} onCommit={(text) => setAprims(aprims.map((x) => (x.id === a.id ? { ...x, text } : x)))} className="paper-field flex-1" placeholder="aumenta o dano em +1d6" aria-label="O que o aprimoramento faz" />
                <button className="btn min-h-7 px-2" onClick={() => setAprims(aprims.filter((x) => x.id !== a.id))} aria-label="Apagar aprimoramento">×</button>
              </div>
            ))}
            <button className="btn min-h-7 self-start" onClick={() => setAprims([...aprims, { id: uid('ap_'), cost: 1, text: '' }])}>Novo aprimoramento</button>
          </div>
          <button className="btn btn-danger min-h-7 col-span-6" onClick={onRemove}>Apagar magia</button>
        </div>
      )}
    </div>
  )
}

// ---------- Mochila ----------

export function BagTab({ ch, can, patch }: TabProps) {
  const it = useList(ch.items, (items) => patch({ items }))
  const used = ch.items.reduce((sum, x) => sum + x.slots * x.qty, 0)
  const limit = carryLimit(ch)
  const ok = can('items')
  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="flex items-end gap-3">
        <label className="w-32">
          <span className="label">Dinheiro (T$)</span>
          <Field numeric value={ch.money} onCommit={(v) => patch({ money: Math.max(0, v) })} disabled={!can('money')} className="paper-field num text-xl font-bold" />
        </label>
        <div className="flex-1 text-right">
          <span className="label">Carga (espaços)</span>
          <span className={`num text-xl font-bold ${used > limit ? 'text-seiva' : ''}`}>
            {used.toLocaleString('pt-BR')} / {limit}
          </span>
          {used > limit && <span className="block text-xs text-seiva">Sobrecarregado</span>}
        </div>
      </div>
      <table className="w-full text-sm">
        <thead className="text-tinta-clara text-xs">
          <tr>
            <th className="text-left font-normal">Item</th>
            <th className="font-normal w-12">Qtd.</th>
            <th className="font-normal w-12" title="Espaços que cada um ocupa">Esp.</th>
            {ok && <th className="w-6"><span className="sr-only">Apagar</span></th>}
          </tr>
        </thead>
        <tbody>
          {ch.items.map((x: Item) => (
            <tr key={x.id} className="border-t border-tinta/15 align-top">
              <td className="py-0.5">
                <Field value={x.name} onCommit={(name) => it.set(x.id, { name })} disabled={!ok} className="paper-field" aria-label="Nome do item" />
                {(ok || x.notes) && (
                  <Field value={x.notes} onCommit={(notes) => it.set(x.id, { notes })} disabled={!ok} className="paper-field text-xs min-h-6 text-tinta-clara" placeholder="observação" aria-label={`Observação de ${x.name}`} />
                )}
              </td>
              <td>
                <Field numeric value={x.qty} onCommit={(v) => it.set(x.id, { qty: Math.max(0, Math.round(v)) })} disabled={!ok} className="paper-field num text-center" aria-label={`Quantidade de ${x.name}`} />
              </td>
              <td>
                <Field numeric value={x.slots} onCommit={(v) => it.set(x.id, { slots: Math.max(0, v) })} disabled={!ok} className="paper-field num text-center" aria-label={`Espaços de ${x.name}`} />
              </td>
              {ok && (
                <td className="text-center">
                  <button className="text-tinta-clara hover:text-seiva px-1" onClick={() => it.remove(x.id, x.name)} aria-label={`Apagar ${x.name}`}>×</button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {ch.items.length === 0 && <Empty>Mochila vazia.</Empty>}
      {ok && <button className="btn min-h-8" onClick={() => it.add(newItem())}>Adicionar item</button>}
      <p className="text-xs text-tinta-clara">Limite: 10 espaços + 2 por ponto de Força. A mochila e o dinheiro continuam editáveis com a ficha travada.</p>
    </div>
  )
}

// ---------- Notas ----------

export function NotesTab({ ch, can, patch }: TabProps) {
  return (
    <div className="p-4 flex flex-col gap-2">
      <p className="text-xs text-tinta-clara">Só você e o Mestre leem estas notas.</p>
      <TextArea
        value={ch.notes}
        onCommit={(notes) => patch({ notes })}
        disabled={!can('notes')}
        className="paper-field min-h-80 resize-y leading-7"
        placeholder="História, objetivos, nomes de NPCs, pistas…"
        aria-label="Anotações do personagem"
      />
    </div>
  )
}
