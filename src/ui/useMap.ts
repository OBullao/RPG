import { useMemo } from 'react'
import { GM, asActive, viewFor } from '../core/reducer'
import { getSession, useSession, type Session } from '../core/store'

/** Campanha com o mapa que o Mestre está preparando no lugar do ao vivo (para jogadores, a de sempre). */
export const editCampaign = (s: Session = getSession()) => asActive(s.campaign!, s.me === GM ? s.editScene : undefined)

export function useEditCampaign() {
  const c = useSession((s) => s.campaign)!
  const edit = useSession((s) => (s.me === GM ? s.editScene : undefined))
  return useMemo(() => asActive(c, edit), [c, edit])
}

/** O que o mapa desenha: na "visão do jogador" do Mestre, exatamente a versão que aquele jogador recebe. */
export function useMapCampaign() {
  const c = useEditCampaign()
  const viewAs = useSession((s) => (s.me === GM ? s.viewAs : undefined))
  return useMemo(() => (viewAs ? viewFor(c, viewAs) : c), [c, viewAs])
}
