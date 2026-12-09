'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import {
  ArrowLeftRight,
  BadgeCheck,
  BarChart3,
  Building2,
  Code2,
  Landmark,
  LayoutDashboard,
  Megaphone,
  Menu,
  Network,
  Palette,
  PieChart,
  ScrollText,
  Send,
  Settings,
  Tags,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { Session } from '@/lib/types';
import { Logo } from './ui';

const icons = {
  overview: LayoutDashboard,
  send: Send,
  campaigns: Megaphone,
  contacts: Users,
  reports: BarChart3,
  wallet: Wallet,
  sender: BadgeCheck,
  developer: Code2,
  settings: Settings,
  tenants: Building2,
  audit: ScrollText,
  finance: Landmark,
  children: Network,
  transfers: ArrowLeftRight,
  prices: Tags,
  margins: PieChart,
  branding: Palette,
};

type IconName = keyof typeof icons;

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  permission?: string;
}

interface NavSection {
  label: string;
  items: NavItem[];
}

function navigation(session: Session): NavSection[] {
  if (session.tenant.type === 'platform') {
    const sections: Array<NavSection & { items: Array<NavItem & { permission?: string }> }> = [
      {
        label: 'Overview',
        items: [{ href: '/admin', label: 'Operations', icon: 'overview', permission: 'admin:ops' }],
      },
      {
        label: 'Customers',
        items: [
          {
            href: '/admin/tenants',
            label: 'Tenants',
            icon: 'tenants',
            permission: 'admin:tenants:read',
          },
          {
            href: '/admin/accounts',
            label: 'Managers and notes',
            icon: 'contacts',
            permission: 'admin:tenants:read',
          },
          { href: '/admin/messages', label: 'Messages', icon: 'send', permission: 'admin:ops' },
          {
            href: '/admin/moderation',
            label: 'Approval queue',
            icon: 'campaigns',
            permission: 'admin:ops',
          },
          { href: '/admin/dnd', label: 'DND and opt-out', icon: 'audit', permission: 'admin:ops' },
          {
            href: '/admin/sender-ids',
            label: 'Sender IDs',
            icon: 'sender',
            permission: 'sender-ids:review',
          },
        ],
      },
      {
        label: 'Routing',
        items: [
          {
            href: '/admin/providers',
            label: 'Provider balances',
            icon: 'finance',
            permission: 'admin:providers:read',
          },
          {
            href: '/admin/least-cost',
            label: 'Least-cost routes',
            icon: 'prices',
            permission: 'admin:providers:read',
          },
          {
            href: '/admin/routing',
            label: 'Routing rules',
            icon: 'children',
            permission: 'admin:providers:read',
          },
          {
            href: '/admin/prefixes',
            label: 'Prefixes',
            icon: 'children',
            permission: 'admin:providers:read',
          },
        ],
      },
      {
        label: 'Finance',
        items: [
          {
            href: '/admin/finance',
            label: 'Payments',
            icon: 'wallet',
            permission: 'admin:finance',
          },
          {
            href: '/admin/invoices',
            label: 'Invoices',
            icon: 'audit',
            permission: 'admin:finance',
          },
          {
            href: '/admin/refunds',
            label: 'Refunds',
            icon: 'transfers',
            permission: 'admin:finance',
          },
          {
            href: '/admin/reconciliation',
            label: 'Reconciliation',
            icon: 'margins',
            permission: 'admin:finance',
          },
          {
            href: '/admin/rate-cards',
            label: 'Rate cards',
            icon: 'prices',
            permission: 'admin:finance',
          },
          {
            href: '/admin/promotions',
            label: 'Promotions',
            icon: 'prices',
            permission: 'admin:finance',
          },
        ],
      },
      {
        label: 'Reports',
        items: [
          {
            href: '/admin/reports',
            label: 'Analytics',
            icon: 'reports',
            permission: 'admin:analytics',
          },
        ],
      },
      {
        label: 'Support',
        items: [
          {
            href: '/admin/support',
            label: 'Tickets',
            icon: 'contacts',
            permission: 'admin:support',
          },
          {
            href: '/admin/announcements',
            label: 'Announcements',
            icon: 'campaigns',
            permission: 'admin:support',
          },
          {
            href: '/admin/templates',
            label: 'Templates',
            icon: 'send',
            permission: 'admin:settings',
          },
        ],
      },
      {
        label: 'Security',
        items: [
          {
            href: '/admin/security',
            label: 'Sessions',
            icon: 'developer',
            permission: 'audit:read:platform',
          },
          { href: '/admin/roles', label: 'Roles', icon: 'tenants', permission: 'admin:settings' },
          {
            href: '/admin/security/mfa',
            label: 'Two-factor policy',
            icon: 'sender',
            permission: 'admin:settings',
          },
          {
            href: '/admin/security/ips',
            label: 'IP allowlist',
            icon: 'children',
            permission: 'admin:settings',
          },
          {
            href: '/admin/audit',
            label: 'Audit',
            icon: 'audit',
            permission: 'audit:read:platform',
          },
        ],
      },
      {
        label: 'System',
        items: [
          {
            href: '/admin/flags',
            label: 'Feature flags',
            icon: 'settings',
            permission: 'admin:settings',
          },
          {
            href: '/admin/maintenance',
            label: 'Maintenance',
            icon: 'settings',
            permission: 'admin:settings',
          },
          {
            href: '/admin/retention',
            label: 'Data retention',
            icon: 'audit',
            permission: 'admin:settings',
          },
          {
            href: '/admin/webhooks',
            label: 'Webhook monitor',
            icon: 'developer',
            permission: 'admin:ops',
          },
          {
            href: '/admin/system',
            label: 'Jobs and SMTP',
            icon: 'settings',
            permission: 'admin:settings',
          },
        ],
      },
    ];
    return sections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) => !item.permission || session.permissions.includes(item.permission),
        ),
      }))
      .filter((section) => section.items.length > 0);
  }

  const workspace: NavSection = {
    label: 'Workspace',
    items: [
      { href: '/dashboard', label: 'Overview', icon: 'overview' },
      { href: '/send', label: 'Send SMS', icon: 'send' },
      { href: '/campaigns', label: 'Campaigns', icon: 'campaigns' },
      { href: '/contacts', label: 'Contacts', icon: 'contacts' },
      { href: '/birthday', label: 'Birthday SMS', icon: 'campaigns' },
      { href: '/services', label: 'Request a service', icon: 'sender' },
      { href: '/reports', label: 'Reports', icon: 'reports' },
      { href: '/inbox', label: 'Inbox', icon: 'children' },
      { href: '/wallet', label: 'Wallet & billing', icon: 'wallet' },
      { href: '/sender-ids', label: 'Sender IDs', icon: 'sender' },
      { href: '/developer', label: 'Developer', icon: 'developer' },
      { href: '/settings', label: 'Settings', icon: 'settings' },
    ],
  };

  if (session.tenant.type !== 'reseller') return [workspace];
  return [
    workspace,
    {
      label: 'Reseller',
      items: [
        { href: '/reseller/children', label: 'Child accounts', icon: 'children' },
        { href: '/reseller/transfers', label: 'Credit transfers', icon: 'transfers' },
        { href: '/reseller/prices', label: 'Price plans', icon: 'prices' },
        { href: '/reseller/margins', label: 'Usage & margins', icon: 'margins' },
        { href: '/reseller/branding', label: 'Branding', icon: 'branding' },
      ],
    },
  ];
}

export function Sidebar({ session }: { session: Session }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const sections = navigation(session);

  const nav = (
    <nav aria-label="Primary" className="flex flex-1 flex-col gap-6 px-3 py-4">
      {sections.map((section) => (
        <div key={section.label}>
          <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
            {section.label}
          </p>
          <ul className="space-y-1">
            {section.items.map((item) => {
              const Icon = icons[item.icon];
              const active =
                item.href === '/admin'
                  ? pathname === '/admin'
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-2.5 rounded-md border-l-2 px-3 py-2 text-sm ${
                      active
                        ? 'border-signal-500 bg-ink-800 text-white'
                        : 'border-transparent text-slate-300 hover:bg-ink-800 hover:text-white'
                    }`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      <div className="flex items-center justify-between border-b border-line bg-white px-4 py-3 lg:hidden">
        <Logo />
        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-line"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={18} /> : <Menu size={18} />}
          <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
        </button>
      </div>
      {open ? (
        <div
          id="mobile-nav"
          className="border-b border-ink-800 bg-ink-900 text-slate-200 lg:hidden"
        >
          {nav}
        </div>
      ) : null}
      <aside className="hidden max-h-screen flex-col overflow-y-auto bg-ink-900 text-slate-200 lg:flex">
        <div className="border-b border-white/10 px-5 py-5">
          <Logo light />
        </div>
        {nav}
        <p className="px-6 py-5 text-xs leading-5 text-slate-400">
          One Platform. Multiple Networks. Unlimited Possibilities.
        </p>
      </aside>
    </>
  );
}
