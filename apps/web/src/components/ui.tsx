import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from 'react';

export function Logo({ light = false }: { light?: boolean }) {
  const ink = light ? '#f4f7fb' : '#102033';
  const mark = '#c9841a';
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect x="2" y="16" width="5" height="8" rx="1" fill={mark} />
        <rect x="11" y="10" width="5" height="14" rx="1" fill={mark} />
        <rect x="20" y="4" width="5" height="20" rx="1" fill={ink} />
      </svg>
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold tracking-tight" style={{ color: ink }}>
          TextHub
        </span>
        <span className={`block text-[11px] ${light ? 'text-slate-300' : 'text-slate-500'}`}>
          Blinks IT Solution
        </span>
      </span>
    </span>
  );
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-ink-900 text-white hover:bg-ink-800',
    secondary: 'border border-line bg-white text-ink-900 hover:bg-slate-50',
    danger: 'border border-red-200 bg-white text-red-800 hover:bg-red-50',
  }[variant];
  return (
    <button
      className={`inline-flex h-10 items-center justify-center rounded-md px-3.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 ${styles} ${className}`}
      {...props}
    />
  );
}

export function Field({
  label,
  name,
  type = 'text',
  autoComplete,
  required,
  defaultValue,
  hint,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  required?: boolean;
  defaultValue?: string;
  hint?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-ink-900">{label}</span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        defaultValue={defaultValue}
        className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm outline-none ring-ink-900/15 focus:border-ink-700 focus:ring-2"
      />
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-10 w-full rounded-md border border-line bg-white px-3 text-sm outline-none ring-ink-900/15 focus:border-ink-700 focus:ring-2 ${props.className ?? ''}`}
    />
  );
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`h-10 w-full rounded-md border border-line bg-white px-3 text-sm outline-none ring-ink-900/15 focus:border-ink-700 focus:ring-2 ${props.className ?? ''}`}
    />
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-white shadow-card ${className}`}>
      {children}
    </section>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <header className="mb-6">
      {eyebrow ? (
        <p className="mb-1 text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="text-2xl font-semibold tracking-tight text-ink-950">{title}</h1>
      {description ? (
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>
      ) : null}
    </header>
  );
}

export function SampleNotice({ children }: { children: ReactNode }) {
  return (
    <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      <strong className="font-semibold">Sample data. </strong>
      {children}
    </p>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const tone = ['active', 'delivered', 'approved', 'succeeded', 'posted', 'completed'].includes(
    normalized,
  )
    ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
    : ['pending', 'queued', 'accepted', 'scheduled', 'running', 'unknown'].includes(normalized)
      ? 'bg-amber-50 text-amber-900 ring-amber-200'
      : ['suspended', 'undelivered', 'rejected', 'failed'].includes(normalized)
        ? 'bg-red-50 text-red-800 ring-red-200'
        : 'bg-slate-100 text-slate-700 ring-slate-200';
  const label = status.replaceAll('_', ' ');
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}
    >
      {label}
    </span>
  );
}

export function DataTable({ columns, rows }: { columns: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-4 py-3 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-line">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-4 py-3 align-middle text-slate-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <Card className="px-6 py-10 text-center">
      <h2 className="text-base font-semibold text-ink-950">{title}</h2>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">{body}</p>
    </Card>
  );
}
