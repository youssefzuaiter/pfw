import { AuthNote } from "../../../components/auth/auth-note";
import { VerifyEmailConfirm } from "./_components/verify-email-confirm";

export const instant = false;

/**
 * The email-verification landing page (auth hardening pass, ad hoc
 * post-§3ff) — reached only via the emailed verification link
 * (`src/server/auth/email-verification.ts`'s `sendEmailVerification`),
 * never linked from the app's own navigation. Confirmation happens
 * client-side, not at render time — same "don't burn a single-use token
 * on a GET/prefetch" reasoning `reset-password/[token]/page.tsx`'s own
 * doc comment gives.
 */
export default async function VerifyEmailPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  return (
    <AuthNote title="Verify your email">
      <VerifyEmailConfirm token={token} />
    </AuthNote>
  );
}
