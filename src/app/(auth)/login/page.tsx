import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { SignInForm } from "./sign-in-form"
import { useTenantProvider } from "@/lib/tenant"
import { shareCallbackPath } from "./callback-url"

// NextAuth redirects here with ?error=AccessDenied when the signIn callback refuses a user.
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: "Your email address could not be verified. Contact your administrator.",
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; reason?: string | string[]; callbackUrl?: string | string[] }>
}) {
  const { error, reason, callbackUrl } = await searchParams
  // A share link works without a tenant, so it skips the tenant check below.
  const shareReturn = shareCallbackPath(callbackUrl, process.env.NEXTAUTH_URL)
  const authError =
    typeof error === "string"
      ? AUTH_ERROR_MESSAGES[error] ?? null
      : (Array.isArray(reason) ? reason[0] : reason) === "expired"
        ? "Your session has expired. Please sign in again."
        : null

  const session = await getServerSession(authOptions)
  
  if (session && shareReturn) {
    redirect(shareReturn)
  }

  if (session) {
    // Determine destination based on tenant access. Note: redirect() throws a
    // NEXT_REDIRECT control-flow signal, so it must be called OUTSIDE the
    // try/catch - otherwise the catch swallows it and logs a false error.
    let destination = '/dashboard'
    try {
      const tenantProvider = useTenantProvider()
      const userTenants = await tenantProvider.getUserTenants(
        session.user.id,
        session.accessToken,
        session.user.email ?? undefined
      )

      if (userTenants.length === 0) {
        destination = '/no-access'
      }
    } catch (error) {
      console.error('[Login] Error checking tenant access:', error)
      // Fall back to dashboard and let client-side validation handle it
    }

    redirect(destination)
  }
  
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <SignInForm initialError={authError} callbackUrl={shareReturn ?? undefined} />
    </div>
  )
}
