'use client';

import { TodayList } from '@/components/dashboard/today';
import { NextDates } from '@/components/dashboard/glance';
import { AnalyticsSection } from '@/components/dashboard/analytics';

// Dashboard : ce qu'il faut faire aujourd'hui et les prochaines dates, puis
// les statistiques du booking (l'ancienne page Analytics).
export default function DashboardPage() {
  const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="mx-auto max-w-6xl space-y-14 pb-16 pt-2 md:pt-6">
      <div>
        <header>
          <p className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{date}</p>
          <h1 className="font-display mt-0.5 text-[34px] font-bold leading-tight">Dashboard</h1>
        </header>

        <div className="mt-8 grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <TodayList />
          <NextDates />
        </div>
      </div>

      <AnalyticsSection />
    </div>
  );
}
