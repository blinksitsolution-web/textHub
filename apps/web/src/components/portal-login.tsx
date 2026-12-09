import Link from 'next/link';
import { loginAction } from '@/lib/actions';
import { ActionForm } from './action-form';
import { Field, Logo } from './ui';

export function PortalLogin({
  portal,
  eyebrow,
  title,
  lede,
  points,
  accent = '#c9841a',
  panel = '#102033',
  alternate,
  showRegister = false,
}: {
  portal: 'platform' | 'customer' | 'reseller';
  eyebrow: string;
  title: string;
  lede: string;
  points: string[];
  accent?: string;
  panel?: string;
  alternate: Array<{ href: string; label: string }>;
  showRegister?: boolean;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,0.9fr)_minmax(420px,1fr)]">
      <section
        className="hidden flex-col justify-between px-12 py-10 text-white lg:flex"
        style={{ background: panel }}
      >
        <Logo light />
        <div className="max-w-md">
          <p className="text-sm font-medium uppercase tracking-[0.18em]" style={{ color: accent }}>
            {eyebrow}
          </p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight">{title}</h1>
          <ul className="mt-8 space-y-3 text-sm leading-6 text-slate-300">
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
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
          <p className="mt-1 text-sm text-slate-600">{lede}</p>
          <div className="mt-8">
            <ActionForm action={loginAction} submitLabel="Sign in" pendingLabel="Signing in…">
              <input type="hidden" name="portal" value={portal} />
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
          {showRegister ? (
            <p className="mt-6 text-sm text-slate-600">
              New organisation?{' '}
              <Link href="/register" className="font-medium text-ink-900 underline">
                Create an account
              </Link>
            </p>
          ) : null}
          <ul className="mt-6 space-y-1 text-sm text-slate-600">
            {alternate.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="underline">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
