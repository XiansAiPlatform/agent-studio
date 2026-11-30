import { NextRequest, NextResponse } from 'next/server'
import { encodeSafePathSegment } from '@/lib/api/path-segment'
import { handleApiError } from '@/lib/api/error-handler'
import { xiansAdminHeaders } from '@/lib/xians/client'
import { shareHeaders, shareTenantMessagingPath, withShareVisit, type ShareVisitContext } from '@/lib/api/with-share'

type Params = { secret: string; fileId: string }

/**
 * GET /api/share/{secret}/files/{fileId}
 * Streams a file from the visitor's own conversation. The platform checks that
 * the file belongs to the visitor.
 */
export const GET = withShareVisit<Params>(
  async (_request: NextRequest, { share, secret, params }: ShareVisitContext<Params>) => {
    try {
      const fileId = encodeSafePathSegment(params.fileId)
      if (!fileId) {
        return NextResponse.json({ error: 'fileId is required and must be a valid identifier' }, { status: 400 })
      }

      const baseUrl = process.env.XIANS_SERVER_URL
      if (!baseUrl || !process.env.XIANS_APIKEY) {
        return NextResponse.json({ error: 'Server messaging configuration is missing' }, { status: 500 })
      }

      const url = `${baseUrl.replace(/\/$/, '')}${shareTenantMessagingPath(share, `files/${fileId}`)}`
      const upstream = await fetch(url, { method: 'GET', headers: xiansAdminHeaders(shareHeaders(secret)) })

      if (!upstream.ok || !upstream.body) {
        return NextResponse.json(
          { error: 'File not found' },
          { status: upstream.status === 403 || upstream.status === 404 ? 404 : upstream.status || 502 }
        )
      }

      const headers = new Headers()
      for (const name of ['content-type', 'content-length', 'content-disposition']) {
        const value = upstream.headers.get(name)
        if (value) headers.set(name, value)
      }
      headers.set('Cache-Control', 'private, no-store')
      return new NextResponse(upstream.body, { status: 200, headers })
    } catch (error) {
      return handleApiError(error, 'Share file')
    }
  }
)
