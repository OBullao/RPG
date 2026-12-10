import { useRef, useState } from 'react'
import { intent } from '../core/net'
import { GM } from '../core/reducer'
import { CLASSES, CLASS_TABLE, levelGains, sign, trainingBonus } from '../core/rules'
import { setSession, useSession } from '../core/store'
import type { Character } from '../core/types'

/**
 * Janela de subida de nível. Abre sozinha para o dono da ficha (e para o Mestre nas fichas sem dono).
 * Mostra PV, PM, metade do nível e treino; as habilidades de cada nível vêm do que a mesa anotou da classe.
 */
export default function LevelUp() {
  const c = useSession((s) => s.campaign!)
  const me = useSession((s) => s.me)
  const openFor = useSession((s) => s.levelUpFor)
  const dismissed = useRef(new Set<string>())
  const [, refresh] = useState(0)
  const isGm = me === GM
  const asked = openFor ? c.characters[openFor] : undefined
  const auto = Object.values(c.characters).find(
    (ch) => ch.pendingLevelUp && (ch.owner === me || (isGm && (!ch.owner || ch.npc))) && !dismissed.current.has(`${ch.id}:${ch.pendingLevelUp.to}`),
  )
  const ch = asked?.pendingLevelUp ? asked : auto
  if (!ch?.pendingLevelUp || (!isGm && ch.owner !== me)) return null
  const later = () => {
    dismissed.current.add(`${ch.id}:${ch.pendingLevelUp!.to}`)
    setSession({ levelUpFor: undefined })
    refresh((n) => n + 1)
  }
  return <LevelUpDialog key={`${ch.id}:${ch.pendingLevelUp.to}`} ch={ch} notes={c.classNotes?.[ch.className ?? '']} onLater={later} />
}

function LevelUpDialog({ ch, notes, onLater }: { ch: Character; notes?: Record<number, string>; onLater: () => void }) {
  const { from, to } = ch.pendingLevelUp!
  const g = levelGains(ch, from, to)
  const levels = Array.from({ length: to - from }, (_, i) => from + 1 + i)
  const book = CLASS_TABLE[ch.className ?? '']
  // o que a mesa anotou vale mais; senão, a linha da tabela do livro
  const [texts, setTexts] = useState<Record<number, string>>(() => Object.fromEntries(levels.map((l) => [l, notes?.[l] || book?.[l - 1] || ''])))
  const k = CLASSES[ch.className ?? '']
  const halfFrom = Math.floor(from / 2), halfTo = Math.floor(to / 2)
  const trainFrom = trainingBonus(from), trainTo = trainingBonus(to)
  const apply = () => {
    intent({ type: 'levelup', charId: ch.id, abilities: texts })
    setSession({ levelUpFor: undefined })
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="lvl-title">
      <div className="frame lit levelup-in w-[min(520px,100%)] max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-3">
        <div className="text-center">
          <p className="text-sm text-cinza">{ch.name} subiu de nível</p>
          <h2 id="lvl-title" className="text-5xl text-critico leading-tight" style={{ textShadow: '0 0 24px #e6c67566' }}>
            {to}º nível
          </h2>
          {ch.className && <p className="text-cinza">{ch.className}{to - from > 1 ? `, do ${from}º ao ${to}º` : ''}</p>}
        </div>

        <ul className="grid grid-cols-2 gap-2 text-sm">
          <Gain label="Pontos de vida" value={g.known ? `+${g.pv}` : '—'} hint={k ? `${k.pv} + Con ${sign(ch.attrs.con)} por nível` : 'Classe fora do livro: ajuste à mão'} />
          <Gain label="Pontos de mana" value={g.known ? `+${g.pm}` : '—'} hint={k ? `${k.pm} por nível` : ''} />
          <Gain label="Metade do nível" value={sign(halfTo)} hint={halfTo > halfFrom ? `antes ${sign(halfFrom)}: todas as perícias sobem` : 'sem mudança'} />
          <Gain label="Treino em perícias" value={sign(trainTo)} hint={trainTo > trainFrom ? `antes ${sign(trainFrom)}: perícias treinadas sobem` : 'sem mudança'} />
        </ul>

        <div className="flex flex-col gap-2">
          <h3 className="text-lg">Habilidades e poderes de classe</h3>
          <p className="text-xs text-cinza">
            {book
              ? `Já vem a linha da tabela do ${ch.className}. Onde diz “poder de ${(ch.className ?? "").toLowerCase()}”, troque pelo poder que escolheu (ele vira um poder na ficha).`
              : `Confira a tabela da classe no livro. Quando ela disser “Poder de ${ch.className || 'classe'}”, escolha um da lista e escreva aqui. O que a mesa já anotou para este nível aparece pronto.`}
          </p>
          {levels.map((l) => (
            <label key={l}>
              <span className="label">
                {l}º nível{book && <span className="normal-case text-cinza"> · tabela: {book[l - 1]}</span>}
              </span>
              <textarea
                className="field min-h-14 resize-y"
                rows={2}
                value={texts[l] ?? ''}
                onChange={(e) => setTexts({ ...texts, [l]: e.target.value })}
                placeholder="ex.: poder de classe à escolha"
              />
            </label>
          ))}
        </div>

        <div className="flex gap-2">
          <button className="btn btn-lamp flex-1" onClick={apply}>Aplicar na ficha</button>
          <button className="btn" onClick={onLater}>Depois</button>
        </div>
        <p className="text-xs text-cinza">
          Aplicar soma os PV e PM ganhos aos atuais (os máximos já foram recalculados), guarda as habilidades na aba Combate e avisa a mesa.
        </p>
      </div>
    </div>
  )
}

function Gain({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <li className="border border-ferro bg-abismo/60 p-2">
      <span className="label">{label}</span>
      <span className="num text-2xl font-bold text-lamparina">{value}</span>
      {hint && <span className="block text-xs text-cinza">{hint}</span>}
    </li>
  )
}
