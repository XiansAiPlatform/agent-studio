import { ACTIVATION_SHARE_AUDIENCES, type UpdateActivationShareRequest } from '@/lib/xians/types'

const MAX_DOMAINS = 20
/** The platform checks the format; this only bounds what Studio forwards. */
const MAX_DOMAIN_LENGTH = 253

/** Returns the validated request, or an error message. */
export function parseUpdate(raw: unknown): UpdateActivationShareRequest | string {
  if (!raw || typeof raw !== 'object') return 'A JSON body is required'
  const { audience, domains, enabled } = raw as Record<string, unknown>

  if (typeof audience !== 'string' || !ACTIVATION_SHARE_AUDIENCES.includes(audience as never)) {
    return `audience must be one of: ${ACTIVATION_SHARE_AUDIENCES.join(', ')}`
  }
  if (typeof enabled !== 'boolean') return 'enabled must be true or false'

  const list = domains ?? []
  if (!Array.isArray(list) || list.some((d) => typeof d !== 'string')) {
    return 'domains must be a list of strings'
  }
  if (list.length > MAX_DOMAINS) return `A share can list at most ${MAX_DOMAINS} domains`
  if (list.some((d) => d.length > MAX_DOMAIN_LENGTH)) return `A domain can be at most ${MAX_DOMAIN_LENGTH} characters`

  return {
    audience: audience as UpdateActivationShareRequest['audience'],
    domains: list as string[],
    enabled,
  }
}
