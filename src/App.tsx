import { useSession } from './core/store'
import Lobby from './ui/Lobby'
import Table from './ui/Table'
import { Toasts } from './ui/ui'

export default function App() {
  const inTable = useSession((s) => s.role !== null && s.campaign !== null)
  const waiting = useSession((s) => s.role === 'player' && s.campaign === null)
  return (
    <>
      {inTable ? <Table /> : <Lobby waiting={waiting} />}
      <Toasts />
    </>
  )
}
