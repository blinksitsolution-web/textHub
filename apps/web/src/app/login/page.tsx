import Link from 'next/link';
import { loginAction } from '@/lib/actions';
import { ActionForm } from '@/components/action-form';
import { Field, Logo } from '@/components/ui';

export const metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,0.9fr)_minmax(420px,1fr)]">
      <section className="hidden flex-col justify-between bg-ink-900 px-12 py-10 text-white lg:flex">
        <Logo light />
        <div className="max-w-md">
          <p className="text-sm font-medium uppercase tracking-[0.18em] text-signal-500">
            Bulk SMS & Messaging API
          </p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight">
            One Platform. Multiple Networks. Unlimited Possibilities.
          </h1>
          <ul className="mt-8 space-y-3 text-sm leading-6 text-slate-300">
            <li>Direct businesses and resellers, each with their own organisation.</li>
            <li>A GHS wallet, kept separate from provider cost and platform revenue.</li>
            <li>Hubtel first. Further networks only after their documentation is verified.</li>
          </ul>
        </div>
        <p className="text-sm text-slate-400">Blinks IT Solution · Ghana</p>
      </section>
      <main id="main" className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink-950">Sign in</h2>
          <p className="mt-1 text-sm text-slate-600">
            Use the organisation account issued for your workspace.
          </p>
          <div className="mt-8">
            <ActionForm action={loginAction} submitLabel="Sign in" pendingLabel="Signing in…">
              <Field label="Email" name="email" type="email" autoComplete="username" required />
              <Field
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </ActionForm>
          </div>
          <p className="mt-6 text-sm text-slate-600">
            New organisation?{' '}
            <Link href="/register" className="font-medium text-ink-900 underline">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
