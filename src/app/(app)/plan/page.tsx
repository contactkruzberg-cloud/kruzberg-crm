import { redirect } from 'next/navigation';

// Ancienne adresse (« Plan de route ») : la page s'appelle maintenant Objectifs.
export default function PlanRedirect() {
  redirect('/objectifs');
}
