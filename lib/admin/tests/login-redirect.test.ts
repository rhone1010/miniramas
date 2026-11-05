import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { ADMIN_HOME, ADMIN_LOGIN } from '../paths'

const root = path.resolve(__dirname, '../../..')
const routeFile = (route: string) => path.join(root, 'app', ...route.split('/').filter(Boolean), 'page.tsx')

describe('admin login redirect', () => {
  it('sends a signed-in operator to the control panel', () => {
    expect(ADMIN_HOME).toBe('/admin')
  })
  it('the redirect target and the login page are real routes', () => {
    expect(fs.existsSync(routeFile(ADMIN_HOME))).toBe(true)
    expect(fs.existsSync(routeFile(ADMIN_LOGIN))).toBe(true)
  })
  it('the login page uses the constant, not the deleted /admin/store route', () => {
    const src = fs.readFileSync(path.join(path.dirname(routeFile(ADMIN_LOGIN)), 'login-form.tsx'), 'utf8')
    expect(src).toContain('router.push(ADMIN_HOME)')
    expect(src).not.toContain('/admin/store')
  })
  it('no stale bundle-catalog or miniRama wording', () => {
    const src = fs.readFileSync(path.join(path.dirname(routeFile(ADMIN_LOGIN)), 'login-form.tsx'), 'utf8')
    expect(src).not.toMatch(/bundle catalog|mini<em>Rama/i)
  })
})
