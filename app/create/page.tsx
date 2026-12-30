// app/create/page.tsx
//
// Mixed-cabinet creation basket — SSR auth shell.
//
// Checks authentication and resolves the creation digitalSkuId before
// rendering the client CreateView. The SKU ID must be an active 'single'
// kind SKU in the public.skus table (requires migration 050 applied).
//
// ENV: CREATION_DIGITAL_SKU_ID — override the default SKU ID.
//      Defaults to 'sku_single_399'. Set this to your active SKU in Supabase.
//
// Rev 16 / dev-only. Not active in production until commercial approval.

import { redirect } from 'next/navigation'
import { getUser }  from '@/lib/store/auth'
import CreateView   from './CreateView'

export const metadata = {
  title: 'Create — miniRamas',
  robots: { index: false },   // keep out of search until commercially approved
}

export default async function CreatePage() {
  const user = await getUser()
  if (!user) redirect('/auth')

  // The SKU ID is configured via environment variable so it can be updated
  // without a code change when the commercial SKU is provisioned.
  const digitalSkuId = process.env.CREATION_DIGITAL_SKU_ID ?? 'sku_single_399'

  return <CreateView digitalSkuId={digitalSkuId} />
}
