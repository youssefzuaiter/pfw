import Link from "next/link";
import { AuthNote } from "../../components/auth/auth-note";
import { ForgotPasswordForm } from "./_components/forgot-password-form";

export const instant = false;

export default function ForgotPasswordPage() {
  return (
    <AuthNote
      title="Reset your password"
      subtitle="Enter your email and we’ll send you a reset link."
      footer={
        <Link
          href="/login"
          className="text-accent underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Back to sign in
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthNote>
  );
}
