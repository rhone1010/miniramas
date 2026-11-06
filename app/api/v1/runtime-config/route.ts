import { freeBetaMode } from '@/lib/free-beta.next'
export const dynamic = 'force-dynamic'
export function GET() {
  return Response.json({ freeBetaMode: freeBetaMode() }, { headers: { 'Cache-Control': 'no-store' } })
}
