import Link from 'next/link';
import { registerAction } from '@/lib/actions';
import { ActionForm } from '@/components/action-form';
import { Field, Logo } from '@/components/ui';

export const metadata = { title: 'Create an account' };

export default function RegisterPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,0.8fr)_minmax(460px,1.1fr)]">
      <section className="hidden flex-col justify-between bg-ink-900 px-12 py-10 text-white lg:flex">
        <Logo light />
        <div>
          <h1 className="max-w-sm text-3xl font-semibold tracking-tight">
            Open a TextHub organisation.
          </h1>
          <p className="mt-4 max-w-sm text-sm leading-6 text-slate-300">
            Direct businesses send for themselves. Resellers can add child customers and, in a later
            phase, set their own retail prices. Blinks IT Solution approves new organisations before
            they can operate.
          </p>
        </div>
        <p className="text-sm text-slate-400">Currency: Ghana cedi (GHS)</p>
      </section>
      <main id="main" className="px-6 py-12">
        <div className="mx-auto w-full max-w-lg">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink-950">
            Create an organisation
          </h2>
          <div className="mt-8">
            <ActionForm
              action={registerAction}
              submitLabel="Create organisation"
              pendingLabel="Creating…"
            >
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium text-ink-900">Account type</legend>
                <label className="flex cursor-pointer gap-3 rounded-md border border-line p-3 has-[:checked]:border-ink-900 has-[:checked]:bg-slate-50">
                  <input
                    type="radio"
                    name="accountType"
                    value="direct"
                    defaultChecked
                    className="mt-1"
                  />
                  <span>
                    <span className="block text-sm font-medium">Direct business</span>
                    <span className="block text-sm text-slate-600">
                      One organisation, one wallet, your own traffic.
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer gap-3 rounded-md border border-line p-3 has-[:checked]:border-ink-900 has-[:checked]:bg-slate-50">
                  <input type="radio" name="accountType" value="reseller" className="mt-1" />
                  <span>
                    <span className="block text-sm font-medium">Reseller</span>
                    <span className="block text-sm text-slate-600">
                      Create child customers under your account.
                    </span>
                  </span>
                </label>
              </fieldset>
              <Field
                label="Organisation name"
                name="organisationName"
                autoComplete="organization"
                required
              />
              <Field label="Your name" name="fullName" autoComplete="name" required />
              <Field label="Work email" name="email" type="email" autoComplete="email" required />
              <Field
                label="Ghana phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                hint="Optional. Use 024… or +233…"
              />
              <Field
                label="Password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                hint="At least 10 characters, with upper case, lower case, and a number."
              />
            </ActionForm>
          </div>
          <p className="mt-6 text-sm text-slate-600">
            Already registered?{' '}
            <Link href="/login" className="font-medium text-ink-900 underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
