// app/my-treasures/page.tsx
//
// My Treasures — the customer's personal gallery of completed creations.
//
// SSR shell: authenticates the user via cookie, redirects to sign-in if
// unauthenticated, then hands off to TreasuresView (client component) which
// polls the creation-jobs API and renders the batch progress panels.
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { redirect }     from 'next/navigation'
import { getUser }      from '@/lib/store/auth'
import TreasuresView    from './TreasuresView'

export const dynamic = 'force-dynamic'

export default async function MyTreasuresPage() {
  const user = await getUser()
  if (!user) redirect('/?signin=1&next=/my-treasures')
  return <TreasuresView userId={user.id} />
}
