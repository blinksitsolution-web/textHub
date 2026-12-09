import { cookies } from 'next/headers';
import { Sidebar } from '@/components/shell';
import { StatusBanner, Topbar } from '@/components/topbar';
import { requireSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const impersonating = Boolean((await cookies()).get('texthub_restore')?.value);
  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <Sidebar session={session} />
      <div className="min-w-0">
        <Topbar session={session} />
        <main id="main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <StatusBanner session={session} impersonating={impersonating} />
          {children}
        </main>
      </div>
    </div>
  );
}
