import Link from "next/link";
import { AuthNote } from "../../components/auth/auth-note";
import { isRegistrationOpen } from "../../server/env";
import { LoginForm } from "./_components/login-form";

export const instant = false;

function firstString(value: string | string[] | undefined, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const from = firstString(params.from, "/dashboard");
  const accountDeleted = params.deleted === "1";

  return (
    <AuthNote
      title="Sign in"
      subtitle="Your accounts, in one place."
      footer={
        /* Only while sign-up is open (REGISTRATION_OPEN, env.ts): otherwise the link leads to a closed page. */
        isRegistrationOpen() ? (
          <>
            No account?{" "}
            <Link
              href="/register"
              className="text-accent underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Register
            </Link>
          </>
        ) : undefined
      }
    >
      {accountDeleted && (
        <p role="status" className="mt-4 rounded-md border border-engrave/30 bg-note-deep px-3 py-2 text-center text-sm text-fg">
          Your account and its data were deleted.
        </p>
      )}
      <LoginForm redirectTo={from} />
    </AuthNote>
  );
}
