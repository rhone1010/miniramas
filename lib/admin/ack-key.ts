// lib/admin/ack-key.ts
//
// The shape of an incident key that may be acknowledged. Keys come from lib/admin/attention.ts:
//   order:<id> | purchase:<id> | gift:<session>:<product>:<effect> | incident:<id> | orders-in-error-older
// Anything else is refused, so the acknowledgement table can only ever hold keys the Admin itself produces.
export const INCIDENT_KEY = /^(?:(?:order|purchase|gift|incident):[A-Za-z0-9_.:\-]{1,200}|orders-in-error-older)$/
export const isIncidentKey = (k: unknown): k is string => typeof k === 'string' && INCIDENT_KEY.test(k)
