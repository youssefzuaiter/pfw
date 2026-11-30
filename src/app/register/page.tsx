import Link from "next/link";
import { AuthNote } from "../../components/auth/auth-note";
import { isRegistrationOpen } from "../../server/env";
import { RegisterForm } from "./_components/register-form";

export const instant = false;

function SignInLink() {
  return (
    <Link
      href="/login"
      className="text-accent underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Sign in
    </Link>
  );
}

/**
 * Sign-up is closed unless `REGISTRATION_OPEN=true` (env.ts). When it is
 * closed this page says so instead of showing a form whose submission the
 * route would refuse anyway — the route is the actual gate, this only
 * spares a visitor a form that cannot work.
 */
export default function RegisterPage() {
  const open = isRegistrationOpen();

  const footer = (
    <>
      Already have an account? <SignInLink />
    </>
  );

  return open ? (
    <AuthNote title="Create your account" subtitle="Takes a minute. You choose what to connect." footer={footer}>
      <RegisterForm />
    </AuthNote>
  ) : (
    <AuthNote title="Sign-up is closed" subtitle="This is a private app, and new accounts can’t be created here." footer={footer} />
  );
}
