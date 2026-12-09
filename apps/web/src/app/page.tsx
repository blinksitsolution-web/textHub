import Link from 'next/link';
import { Logo } from '@/components/ui';

export const metadata = { title: 'TextHub' };

const portals = [
  {
    href: '/admin/login',
    eyebrow: 'Operator',
    title: 'Blinks IT Solution',
    body: 'Platform owner and administrators. Tenants, routing, finance, and audit.',
  },
  {
    href: '/login',
    eyebrow: 'Customer',
    title: 'Direct and child accounts',
    body: 'Send SMS, manage a wallet, and request a sender ID. Child customers of a reseller use this portal.',
  },
  {
    href: '/reseller/login',
    eyebrow: 'Reseller',
    title: 'Agencies',
    body: 'Create child customers, fund their wallets, and track margin.',
  },
];

export default function HomePage() {
  return (
    <main id="main" className="min-h-screen bg-canvas px-6 py-12">
      <div className="mx-auto max-w-5xl">
        <Logo />
        <p className="mt-10 text-sm font-medium uppercase tracking-[0.16em] text-slate-500">
          TextHub
        </p>
        <h1 className="mt-2 max-w-2xl text-4xl font-semibold tracking-tight text-ink-950">
          One Platform. Multiple Networks. Unlimited Possibilities.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">
          Choose the portal for your role. An account can sign in only on the portal that matches
          it.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {portals.map((portal) => (
            <Link
              key={portal.href}
              href={portal.href}
              className="rounded-xl border border-line bg-white p-5 shadow-card hover:border-ink-700"
            >
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
                {portal.eyebrow}
              </p>
              <h2 className="mt-2 text-lg font-semibold text-ink-950">{portal.title}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{portal.body}</p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
