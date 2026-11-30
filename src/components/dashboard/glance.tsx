'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useDeals } from '@/hooks/use-deals';
import { buildEvents } from '@/lib/calendar/events';

const today = () => new Date().toISOString().slice(0, 10);

function SectionTitle({ children, href, more }: { children: React.ReactNode; href?: string; more?: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <h2 className="font-display text-[20px] font-semibold">{children}</h2>
      {href && (
        <Link href={href} className="text-[13px] text-primary hover:underline">
          {more ?? 'Tout voir'}
        </Link>
      )}
    </div>
  );
}

/** The next concerts and tour days (confirmed only). */
export function NextDates() {
  const { data: deals } = useDeals();
  // Only dates confirmed in the pipeline — not the stops of tours being planned.
  const next = useMemo(() => {
    const t = today();
    return buildEvents({ deals })
      .filter((e) => e.date >= t && e.kind === 'concert')
      .slice(0, 5);
  }, [deals]);

  return (
    <section>
      <SectionTitle href="/calendrier" more="Calendrier">
        Prochaines dates
      </SectionTitle>
      <div className="mt-2 divide-y border-y">
        {next.length === 0 && <p className="py-4 text-[15px] text-muted-foreground">Aucune date confirmée.</p>}
        {next.map((e) => {
          const d = new Date(`${e.date}T12:00:00`);
          return (
            <Link key={e.id} href={e.href} className="-mx-3 flex items-center gap-4 rounded-lg px-3 py-2.5 transition-colors hover:bg-secondary">
              <span className="w-10 shrink-0 text-center leading-none">
                <span className="block text-[11px] font-semibold uppercase text-[hsl(var(--status-urgent))]">
                  {d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}
                </span>
                <span className="font-display nums block text-[22px] font-semibold">{d.getDate()}</span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px]">{e.title}</span>
                <span className="block truncate text-[13px] text-muted-foreground">
                  {[d.toLocaleDateString('fr-FR', { weekday: 'long' }), e.sub, e.time && `set ${e.time}`].filter(Boolean).join(' · ')}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
