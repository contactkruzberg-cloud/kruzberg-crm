import { redirect } from 'next/navigation';

// Les statistiques sont maintenant sur le Dashboard.
export default function AnalyticsRedirect() {
  redirect('/#statistiques');
}
