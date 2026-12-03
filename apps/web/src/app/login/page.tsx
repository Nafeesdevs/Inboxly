import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, FlaskConical } from "@/components/icons";
import { isProviderConfigured } from "@inboxly/providers";
import { env } from "@inboxly/shared";
import { Logo } from "@/components/logo";
import { Button, buttonStyles, Card, cn } from "@/components/ui";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  access_denied: "You cancelled the sign-in.",
  invalid_state: "That sign-in link expired. Please try again.",
  login_failed: "Sign-in failed. Please try again.",
  google_not_configured: "Google sign-in isn't configured on this server yet (set GOOGLE_CLIENT_ID / SECRET).",
  microsoft_not_configured: "Microsoft sign-in isn't configured on this server yet (set MICROSOFT_CLIENT_ID / SECRET).",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getCurrentUser()) redirect("/app");
  const { error } = await searchParams;
  const google = isProviderConfigured("google");
  const microsoft = isProviderConfigured("microsoft");

  return (
    <div className="paper-grain grid min-h-screen place-items-center bg-paper px-6 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <Card className="p-8 shadow-raised">
          <h1 className="text-[26px] leading-tight font-semibold text-ink-950">Welcome to Inboxly</h1>
          <p className="mt-1 text-sm text-ink-500">Sign in, then connect the mailbox you want to send from.</p>

          {error && (
            <div className="mt-5 flex items-start gap-2 rounded-[10px] bg-rose-50 p-3 text-sm text-rose-800 shadow-[inset_0_0_0_1px_var(--color-rose-200)]">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              {ERRORS[error] ?? "Something went wrong."}
            </div>
          )}

          <div className="mt-6 space-y-3">
            <a
              href="/api/auth/login/google"
              aria-disabled={!google}
              className={buttonStyles({ variant: "secondary", size: "lg", className: cn("w-full", !google && "pointer-events-none opacity-50") })}
            >
              <GoogleIcon /> Continue with Google
            </a>
            <a
              href="/api/auth/login/microsoft"
              aria-disabled={!microsoft}
              className={buttonStyles({ variant: "secondary", size: "lg", className: cn("w-full", !microsoft && "pointer-events-none opacity-50") })}
            >
              <MicrosoftIcon /> Continue with Microsoft
            </a>
            {!google && !microsoft && (
              <p className="text-center text-xs text-ink-500">Add Google or Microsoft sign-in keys to .env to use a real mailbox.</p>
            )}
          </div>

          {env().DEMO_MODE && (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-ink-400">
                <span className="h-px flex-1 bg-ink-200" /> or <span className="h-px flex-1 bg-ink-200" />
              </div>
              <form action="/api/auth/demo" method="post">
                <Button type="submit" size="lg" className="w-full">
                  <FlaskConical className="size-4" /> Try the demo (no sign-up)
                </Button>
              </form>
              <p className="mt-2 text-center text-xs text-ink-500">Sandbox mailbox with sample contacts. Nothing is really sent.</p>
            </>
          )}
        </Card>
        <p className="mt-6 text-center text-xs text-ink-500">
          Inboxly asks only for <b>send</b> permission. It can't read your inbox unless you opt in.{" "}
          <Link href="/#security" className="font-medium text-brand-700 hover:underline">
            Security
          </Link>
        </p>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}

function MicrosoftIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <rect x="2" y="2" width="9.5" height="9.5" fill="#F25022" />
      <rect x="12.5" y="2" width="9.5" height="9.5" fill="#7FBA00" />
      <rect x="2" y="12.5" width="9.5" height="9.5" fill="#00A4EF" />
      <rect x="12.5" y="12.5" width="9.5" height="9.5" fill="#FFB900" />
    </svg>
  );
}
