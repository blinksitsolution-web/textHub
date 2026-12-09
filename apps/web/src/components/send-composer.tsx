'use client';

import { useMemo, useState } from 'react';
import { estimateSegments } from '@texthub/shared';
import { sendSmsAction } from '@/lib/actions';
import { ActionForm } from './action-form';

export function SendComposer({ senders }: { senders: Array<{ value: string; status: string }> }) {
  const [body, setBody] = useState('Hello {{name}}, your order is ready.');
  const estimate = useMemo(() => estimateSegments(body), [body]);
  const approved = senders.filter((sender) => sender.status === 'approved');

  return (
    <ActionForm action={sendSmsAction} submitLabel="Send or schedule">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Sender ID</span>
            <select
              name="senderId"
              required
              className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm"
            >
              {approved.length === 0 ? <option value="">No approved sender ID</option> : null}
              {approved.map((sender) => (
                <option key={sender.value} value={sender.value}>
                  {sender.value}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Campaign name</span>
            <input
              name="campaignName"
              className="h-10 w-full rounded-md border border-line px-3 text-sm"
              placeholder="Optional"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Recipients</span>
            <textarea
              name="recipients"
              required
              rows={4}
              placeholder="One Ghana number per line"
              className="w-full rounded-md border border-line px-3 py-2 text-sm"
              defaultValue="0241234567"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium">Message</span>
            <textarea
              name="body"
              required
              rows={6}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              className="w-full rounded-md border border-line px-3 py-2 text-sm"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">
              <span className="mb-1.5 block font-medium">Schedule</span>
              <input
                type="datetime-local"
                name="scheduleAt"
                className="h-10 w-full rounded-md border border-line px-3 text-sm"
              />
            </label>
            <label className="text-sm">
              <span className="mb-1.5 block font-medium">Repeat</span>
              <select
                name="recurrence"
                className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm"
                defaultValue="none"
              >
                <option value="none">Once</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1.5 block font-medium">Class</span>
              <select
                name="classification"
                className="h-10 w-full rounded-md border border-line bg-white px-3 text-sm"
                defaultValue="transactional"
              >
                <option value="transactional">Transactional</option>
                <option value="marketing">Marketing</option>
              </select>
            </label>
          </div>
        </div>
        <aside className="h-fit rounded-xl border border-line bg-white p-4 text-sm shadow-card">
          <p className="font-medium text-ink-950">Before you send</p>
          <dl className="mt-3 space-y-2 text-slate-600">
            <div className="flex justify-between">
              <dt>Encoding</dt>
              <dd>{estimate.encoding === 'gsm7' ? 'GSM-7' : 'Unicode'}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Segments</dt>
              <dd className="font-mono">{estimate.segments}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Units</dt>
              <dd className="font-mono">{estimate.units}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            The API removes duplicates, invalid numbers, and STOP opt-outs, then shows the GHS cost
            on the campaign after submit. {'{{name}}'} and {'{{phone}}'} come from contacts.
          </p>
        </aside>
      </div>
    </ActionForm>
  );
}
