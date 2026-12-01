import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'

vi.mock('server-only', () => ({}))
vi.mock('@/app/api/auth/[...nextauth]/route', () => ({ authOptions: {} }))

const { getServerSession, redirect, getUserTenants } = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT ${url}`)
  }),
  getUserTenants: vi.fn(),
}))

vi.mock('next-auth', () => ({ getServerSession }))
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('@/lib/tenant', () => ({ useTenantProvider: () => ({ getUserTenants }) }))
vi.mock('./sign-in-form', () => ({ SignInForm: () => null }))

import LoginPage from './page'
import { SignInForm } from './sign-in-form'

const SHARE = '/share/AbCdEfGhIjKlMnOp_-12'

async function render(searchParams: Record<string, string>) {
  return (await LoginPage({ searchParams: Promise.resolve(searchParams) })) as ReactElement<{
    children: ReactElement<Record<string, unknown>>
  }>
}

describe('login page share return', () => {
  beforeEach(() => {
    getServerSession.mockReset()
    redirect.mockClear()
    getUserTenants.mockReset().mockResolvedValue([])
  })

  it('sends a signed-in user with no tenant back to the share link', async () => {
    getServerSession.mockResolvedValue({ user: { id: 'u1', email: 'v@example.com' } })

    await expect(render({ callbackUrl: SHARE })).rejects.toThrow(`REDIRECT ${SHARE}`)
    expect(getUserTenants).not.toHaveBeenCalled()
  })

  it('keeps /no-access for a user with no tenant and no share callback', async () => {
    getServerSession.mockResolvedValue({ user: { id: 'u1', email: 'v@example.com' } })

    await expect(render({ callbackUrl: 'https://evil.example.com/' })).rejects.toThrow('REDIRECT /no-access')
  })

  it('passes only a vetted share callback to the sign-in form', async () => {
    getServerSession.mockResolvedValue(null)

    const shared = await render({ callbackUrl: SHARE })
    const other = await render({ callbackUrl: '/settings' })

    expect(shared.props.children.type).toBe(SignInForm)
    expect(shared.props.children.props.callbackUrl).toBe(SHARE)
    expect(other.props.children.props.callbackUrl).toBeUndefined()
  })
})
