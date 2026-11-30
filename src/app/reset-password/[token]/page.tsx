import { AuthNote } from "../../../components/auth/auth-note";
import { ResetPasswordForm } from "./_components/reset-password-form";

export const instant = false;

/**
 * The password-reset landing page (auth hardening pass, ad hoc
 * post-§3ff) — reached only via the emailed reset link
 * (`src/server/auth/password-reset.ts`'s `requestPasswordReset`), never
 * linked anywhere in the app's own navigation. Deliberately does NOT
 * validate the token server-side at render time — `POST
 * /api/auth/reset-password` is the single source of truth for
 * valid/expired/consumed, so an email scanner's link-prefetch (a real,
 * known failure mode for GET-based single-use links) can't burn the
 * token just by rendering this page.
 */
export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  return (
    <AuthNote title="Set a new password" subtitle="Choose one you haven’t used here before.">
      <ResetPasswordForm token={token} />
    </AuthNote>
  );
}
