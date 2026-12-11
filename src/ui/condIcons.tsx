// Condições em pixel art (10 × 10): um ícone para cada condição de Tormenta 20, legível no mapa e na ficha.
// O resumo do efeito é escrito com nossas palavras, para lembrar na mesa; a regra completa fica no livro.
import { CONDITIONS } from '../core/rules'
import { dataUrl, overlay, type Palette, type Sprite } from './pixel'

const K = '#0b0a09'

const FLAME: Sprite = ['....k.....', '...kok....', '...kook.k.', '..kooyokok', '.kooyyook.', 'kooyyyyok.', 'koyywwyok.', 'koyywwyok.', '.kooyyook.', '..kkkkkk..']
const DROP: Sprite = ['....kk....', '...kRRk...', '...kRRk...', '..kRRRRk..', '.kRwRRRRk.', '.kRwRRRRk.', '.kRRRRRrk.', '.kRRRRrrk.', '..krrrrk..', '...kkkk...']
const VIAL: Sprite = ['...kkkk...', '...kssk...', '...kssk...', '..kkGGkk..', '.kGGGGGGk.', 'kGwGGGGGGk', 'kGGGGGGGgk', 'kgGGGGGGgk', '.kggggggk.', '..kkkkkk..']
const EYE: Sprite = ['..........', '..kkkkkk..', '.kwwwwwwk.', 'kwwiiiiwwk', 'kwiikkiiwk', 'kwiikkiiwk', 'kwwiiiiwwk', '.kwwwwwwk.', '..kkkkkk..', '..........']
const EYE_DREAD: Sprite = ['.R......R.', '..kkkkkk..', '.kwRwwRwk.', 'kwwiiiiwwk', 'kwiikkiiwk', 'kRiikkiiRk', 'kwwiiiiwwk', '.kwRwwRwk.', '..kkkkkk..', '.R......R.']
const SLASH: Sprite = ['RR........', '.RR.......', '..RR......', '...RR.....', '....RR....', '.....RR...', '......RR..', '.......RR.', '........RR', '.........R']
const CHAIN: Sprite = ['.kkk......', 'kIhIk.....', 'kI.Ik.....', 'kIIIkkk...', '.kkkIhIk..', '...kI.Ik..', '...kIIIkkk', '....kkkIhI', '......kI.I', '......kIII']
const VINE: Sprite = ['k.....kk..', 'Gk...kGGk.', '.Gk.kG..k.', '..GkG.....', '...GG.kk..', '..kGGkGGk.', '.kG.GG..k.', 'kG...Gk...', 'G....kGk..', '.......G..']
const FALLEN: Sprite = ['...kaak...', '...kaak...', '.kkaaaakk.', '..kaaaak..', '...kaak...', '....kk....', '..........', 'kk.kkkkkk.', 'kwkwwwwwwk', 'kk.kkkkkk.']
const BOLT: Sprite = ['.....kkkk.', '....kBBk..', '...kBBk...', '..kBBkkkk.', '.kBBBBBBk.', '.kkkkBBk..', '....kBk...', '...kBk....', '..kBk.....', '..kk......']
const ZZ: Sprite = ['kkkkkk....', 'kyyyyk....', 'kkkyk.....', '..kyk.....', '.kyk.kkkk.', 'kyykkkyyk.', 'kyyyykyk..', 'kkkkkyk...', '....kyyyk.', '....kkkkk.']
const SHUT: Sprite = ['..........', '..........', '..........', 'k........k', '.k......k.', '..kkkkkk..', '.k.k..k.k.', '..........', '...kyk....', '..kyyyk...']
const STARS: Sprite = ['..k.......', '.kyk...k..', 'kyyyk.kyk.', '.kyk.kyyyk', '..k...kyk.', '.......k..', '...k......', '..kyk.....', '.kyyyk....', '..kyk.....']
const QMARK: Sprite = ['..kkkkk...', '.kpppppk..', 'kppkkkppk.', 'kkk..kppk.', '....kppk..', '...kppk...', '...kppk...', '...kkkk...', '...kppk...', '...kkkk...']
const BANG: Sprite = ['...kkkk...', '...kaak...', '...kaak...', '...kaak...', '...kaak...', '...kaak...', '....kk....', '...kkkk...', '...kaak...', '...kkkk...']
const SHIELD: Sprite = ['kkkkkkkkkk', 'kSSSSSSSSk', 'kSssssssSk', 'kSssssssSk', 'kSssssssSk', '.kSssssSk.', '.kSssssSk.', '..kSssSk..', '...kSSk...', '....kk....']
const CRACK: Sprite = ['..........', '....R.....', '.....R....', '....R.....', '.....R....', '....R.....', '.....R....', '..........', '..........', '..........']
const SPLIT: Sprite = ['....kk....', '....kk....', '...kRk....', '....kRk...', '...kRk....', '....kRk...', '...kRk....', '....kk....', '....k.....', '..........']
const MARK: Sprite = ['..........', '..........', '....aa....', '....aa....', '....aa....', '....aa....', '..........', '....aa....', '..........', '..........']
const STONE: Sprite = ['.kkkkkkkk.', 'kIIIkIIIIk', 'kIhIkIhIIk', 'kkkkkkkkkk', 'kIIkIIIIIk', 'kIhkIhIIIk', 'kkkkkkkkkk', 'kIIIIkIIIk', 'kIhIIkIhIk', '.kkkkkkkk.']
const SNAIL: Sprite = ['k.k.......', 'ky.yk.....', '.kyk.kkk..', '..kykbbbk.', '..kkbkkbbk', '..kbkbkbbk', '..kbbkbbbk', '..kkbbbbk.', 'kyyyyyyyyk', '.kkkkkkkk.']
const EAR: Sprite = ['..kkkk....', '.kwwwwk...', 'kwwkkwwk..', 'kwk..kwk..', 'kwk.kwwk..', 'kwwkwwk...', '.kwwwk....', '..kwwk....', '...kwk....', '....k.....']
const SUN: Sprite = ['....k.....', '.k..y..k..', '..k.y.k...', '...kyyk...', 'kyyywwyyyk', '...kyyk...', '..k.y.k...', '.k..y..k..', '....k.....', '..........']
const CRYSTAL: Sprite = ['....kk....', '...kTtk...', '..kTTttk..', '.kTTtttk..', 'kTTkRtttk.', 'kTtttRttk.', '.kTtRttk..', '..kttRk...', '...ktk....', '....k.....']
const CANDLE: Sprite = ['....k.....', '...kfk....', '...kfk....', '....k.....', '...kkkk...', '...kwwk...', '...kwwk...', '...kwwk...', '.kkkkkkkk.', '.kIIIIIIk.']
const CLOUD: Sprite = ['..........', '...kkk....', '..kGGGkk..', '.kGGGGGGk.', 'kGGGGGGGGk', 'kGGGGGGGGk', '.kkkkkkkk.', '..k..k..k.', '.k..k..k..', '..........']
const SWORD: Sprite = ['.......kk.', '......kIhk', '.....kIhk.', '....kIhk..', '...k.kk...', '..kIk.....', '.kkIk.....', 'kbbk......', '.kk.......', '..........']
const BONE: Sprite = ['..........', '..........', '..........', 'kk......kk', 'kwkkkkkkwk', '.kwwwRwwk.', 'kwkkkkkkwk', 'kk......kk', '..........', '..........']

type Art = { s: Sprite; p: Palette; info: string }

const iron = { I: '#8a887c', h: '#c8c4b8' }
const rust = { I: '#8a4a2a', h: '#d0844e' }
const shield = { S: '#c8c4b8', s: '#6b6a61', R: '#e0635a', a: '#f0b040' }

/** Ícone e resumo de cada condição (pelo nome em CONDITIONS). */
const ART: Record<string, Art> = {
  Abalado: { s: EYE, p: { w: '#e9e0cc', i: '#c9a040' }, info: '−2 nos testes de perícia. Abalado de novo fica apavorado.' },
  Agarrado: { s: CHAIN, p: iron, info: 'Desprevenido e imóvel; −2 nos ataques e só usa armas leves.' },
  Alquebrado: { s: CRYSTAL, p: { T: '#7fd0c0', t: '#2a8f84', R: '#e0635a' }, info: 'Habilidades custam +1 PM.' },
  Apavorado: { s: EYE_DREAD, p: { w: '#f2e6d0', i: '#a62c2b', R: '#e0635a' }, info: '−5 nos testes de perícia e precisa fugir da fonte do medo.' },
  Atordoado: { s: STARS, p: { y: '#f5d040' }, info: 'Desprevenido e não pode fazer ações.' },
  Caído: { s: FALLEN, p: { a: '#e5a94c', w: '#c8c4b8' }, info: 'No chão: −5 nos ataques corpo a corpo e deslocamento de 1,5 m. Levantar é ação de movimento.' },
  Cego: { s: overlay(EYE, SLASH), p: { w: '#9a968a', i: '#55544c', R: '#e0635a' }, info: 'Desprevenido e lento; tudo tem camuflagem total para ele e falha em Percepção pela visão.' },
  Confuso: { s: QMARK, p: { p: '#b08ae0' }, info: 'Age ao acaso a cada rodada.' },
  Debilitado: { s: BONE, p: { w: '#e9e0cc', R: '#e0635a' }, info: '−5 nos testes de Força, Destreza e Constituição e perícias deles.' },
  Desprevenido: { s: overlay(SHIELD, MARK), p: shield, info: '−5 na Defesa e em Reflexos.' },
  'Em chamas': { s: FLAME, p: { o: '#e0652c', y: '#f5b342', w: '#fff1b0' }, info: 'Sofre dano de fogo no começo de cada turno até apagar (ação padrão).' },
  Enjoado: { s: DROP, p: { R: '#7fb04a', r: '#3f6a24', w: '#d8f0a0' }, info: 'Só faz uma ação padrão ou de movimento por rodada.' },
  Enredado: { s: VINE, p: { G: '#6aa04a' }, info: 'Lento, vulnerável e −2 nos ataques.' },
  Envenenado: { s: VIAL, p: { s: '#9aa8a0', G: '#7fd04a', g: '#2f6b2a', w: '#d8ffb0' }, info: 'O efeito depende do veneno.' },
  Esmorecido: { s: CANDLE, p: { f: '#7a6c56', w: '#c8c4b8', I: '#55544c' }, info: '−5 nos testes de Inteligência, Sabedoria e Carisma e perícias deles.' },
  Exausto: { s: ZZ, p: { y: '#e0635a' }, info: 'Debilitado, lento e vulnerável.' },
  Fascinado: { s: EYE, p: { w: '#e9e0cc', i: '#b06ad0' }, info: '−5 em Percepção; só observa o que o fascina.' },
  Fatigado: { s: ZZ, p: { y: '#e5c060' }, info: 'Fraco e vulnerável.' },
  Fraco: { s: SWORD, p: { ...iron, b: '#6b4a2e' }, info: '−2 nos testes de Força, Destreza e Constituição e perícias deles.' },
  Frustrado: { s: CLOUD, p: { G: '#7a7a8e' }, info: '−2 nos testes de Inteligência, Sabedoria e Carisma e perícias deles.' },
  Imóvel: { s: CHAIN, p: rust, info: 'Deslocamento zero.' },
  Inconsciente: { s: SHUT, p: { y: '#8a8aa0' }, info: 'Indefeso e não faz ações.' },
  Indefeso: { s: overlay(SHIELD, SPLIT), p: shield, info: 'Desprevenido e −10 na Defesa; pode sofrer golpe de misericórdia.' },
  Lento: { s: SNAIL, p: { y: '#c8b070', b: '#8a5a2e' }, info: 'Deslocamento pela metade; não corre nem faz investida.' },
  Ofuscado: { s: SUN, p: { y: '#f5d040', w: '#ffffff' }, info: '−2 nos ataques e em Percepção.' },
  Paralisado: { s: BOLT, p: { B: '#9fd0ff' }, info: 'Imóvel e indefeso; só faz ações puramente mentais.' },
  Pasmo: { s: STARS, p: { y: '#e9e0cc' }, info: 'Não pode fazer ações.' },
  Petrificado: { s: STONE, p: iron, info: 'Virou pedra: inconsciente e com redução de dano.' },
  Sangrando: { s: DROP, p: { R: '#d8433a', r: '#8e1f1d', w: '#f2a094' }, info: 'No começo do turno, teste de Constituição: falha perde PV; sucesso estanca.' },
  Surdo: { s: overlay(EAR, SLASH), p: { w: '#d8b89a', R: '#e0635a' }, info: 'Não ouve; −5 na Iniciativa e dificuldade para lançar magias.' },
  Surpreendido: { s: BANG, p: { a: '#f0b040' }, info: 'Desprevenido e não age na rodada de surpresa.' },
  Vulnerável: { s: overlay(SHIELD, CRACK), p: shield, info: '−2 na Defesa.' },
}

const COLOR = Object.fromEntries(CONDITIONS.map((c) => [c.name, c.color]))

/** Resumo para o tooltip: nome e o que faz (com as rodadas restantes, se o Mestre marcou). */
export function condTip(name: string, turns?: number) {
  const a = ART[name]
  return `${name}${turns ? ` (${turns} rod.)` : ''}${a ? `: ${a.info}` : ''}`
}

export const condColor = (name: string) => COLOR[name] ?? '#6b6a61'

const urls = new Map<string, string>()
/** url(...) do ícone para usar em CSS. */
export function condUrl(name: string): string | undefined {
  const a = ART[name]
  if (!a) return undefined
  if (!urls.has(name)) urls.set(name, dataUrl(a.s, { k: K, ...a.p }))
  return urls.get(name)
}

export type Run = { x: number; y: number; w: number; c: string }
const runCache = new Map<string, Run[]>()
/** Retângulos do ícone (para o mapa desenhar nítido em qualquer zoom). */
export function condRuns(name: string): Run[] {
  const hit = runCache.get(name)
  if (hit) return hit
  const a = ART[name]
  const out: Run[] = []
  if (a) {
    const pal: Palette = { k: K, ...a.p }
    a.s.forEach((row, y) => {
      let x = 0
      while (x < row.length) {
        const ch = row[x]
        let end = x + 1
        while (end < row.length && row[end] === ch) end++
        if (ch !== '.' && pal[ch]) out.push({ x, y, w: end - x, c: pal[ch] })
        x = end
      }
    })
  }
  runCache.set(name, out)
  return out
}

/** Ícone da condição em HTML (ficha, barra de ações, inspetor), com o resumo ao passar o mouse. */
export function CondIcon({ name, turns, size = 20 }: { name: string; turns?: number; size?: number }) {
  const url = condUrl(name)
  return (
    <span
      className="cond-icon"
      style={{ width: size, height: size, borderColor: condColor(name), backgroundImage: url }}
      title={condTip(name, turns)}
      role="img"
      aria-label={condTip(name, turns)}
    >
      {!url && name.slice(0, 2)}
    </span>
  )
}

/** Para os testes: toda condição tem ícone, e todo ícone é 10 × 10 com cores da paleta. */
export function condArtProblems(): string[] {
  const out: string[] = []
  for (const c of CONDITIONS) if (!ART[c.name]) out.push(`${c.name}: sem ícone`)
  for (const [n, a] of Object.entries(ART)) {
    if (a.s.length !== 10 || a.s.some((r) => r.length !== 10)) out.push(`${n}: não é 10 × 10`)
    const pal: Palette = { k: K, ...a.p }
    for (const ch of a.s.join('')) if (ch !== '.' && !pal[ch]) out.push(`${n}: cor "${ch}" fora da paleta`)
  }
  return out
}
