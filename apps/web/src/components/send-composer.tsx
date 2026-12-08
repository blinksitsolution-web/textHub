'use client';

import { useMemo, useState } from 'react';
import { estimateSegments } from '@texthub/shared';

export function SendComposer() {
  const [body, setBody] = useState('Your appointment is confirmed for tomorrow at 10:00.');
  const estimate = useMemo(() => estimateSegments(body), [body]);

  return (
    <form
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]"
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="space-y-4 rounded-xl border border-line bg-white p-5 shadow-card">
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Sender ID</span>
          <select
            disabled
            className="h-10 w-full rounded-md border border-line bg-slate-50 px-3 text-sm"
            aria-describedby="sender-note"
          >
            <option>No approved sender ID</option>
          </select>
          <span id="sender-note" className="mt-1 block text-xs text-slate-500">
            Sender ID approval is not open in this phase.
          </span>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Recipients</span>
          <textarea
            disabled
            rows={3}
            placeholder="One Ghana number per line, or a saved contact group"
            className="w-full rounded-md border border-line bg-slate-50 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Message</span>
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={6}
            className="w-full rounded-md border border-line px-3 py-2 text-sm outline-none ring-ink-900/15 focus:border-ink-700 focus:ring-2"
            aria-describedby="segment-preview"
          />
        </label>
        <button
          type="button"
          disabled
          className="h-10 rounded-md bg-ink-900 px-4 text-sm font-medium text-white opacity-50"
        >
          Review and send
        </button>
        <p className="text-sm text-slate-600">
          Sending is disabled until the wallet, ledger, and provider phases are in place. This
          preview does not contact a network.
        </p>
      </div>
      <aside
        id="segment-preview"
        className="h-fit rounded-xl border border-line bg-white p-5 shadow-card"
        aria-live="polite"
      >
        <h2 className="text-sm font-semibold text-ink-950">Segment preview</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Encoding</dt>
            <dd className="font-mono text-ink-950">
              {estimate.encoding === 'gsm7' ? 'GSM-7' : 'Unicode'}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Units</dt>
            <dd className="font-mono text-ink-950">{estimate.units}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Segments</dt>
            <dd className="font-mono text-ink-950">{estimate.segments}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Estimated cost</dt>
            <dd className="text-ink-950">Shown before send in phase 2</dd>
          </div>
        </dl>
      </aside>
    </form>
  );
}
