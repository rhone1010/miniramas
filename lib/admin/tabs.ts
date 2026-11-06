// lib/admin/tabs.ts
//
// The Admin tabs, in one place so the shell, the alert links and the tests agree. No imports: safe for the client bundle.

export type AdminTab = 'overview' | 'engine' | 'marketing' | 'customers' | 'fulfilment' | 'health' | 'controls'

export const ADMIN_TABS: ReadonlyArray<readonly [AdminTab, string]> = [
  ['overview', 'Overview'], ['engine', 'Engine'], ['marketing', 'Marketing'],
  ['customers', 'Customers'], ['fulfilment', 'Fulfilment'], ['health', 'Health'],
  ['controls', 'Controls'],
]

export const tabLabel = (t: AdminTab): string => ADMIN_TABS.find(([id]) => id === t)?.[1] ?? t
