import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { fireRoutine } from '@/lib/relance/wake';

// "Demander à Claude" in Objectifs: a project described in a sentence. The
// request is saved in plan_asks; the routine reads the season (plan_overview)
// and proposes a project in retroplanning (plan_create_project), which Greg
// keeps or drops.

export const maxDuration = 30;

function instructions(id: string, prompt: string) {
  return `Demande de Greg depuis le CRM (Objectifs → Demander à Claude), id de demande : ${id}.

« ${prompt} »

Ne fais QUE cette demande (pas la veille habituelle du radar). Il s'agit de préparer un projet en rétroplanning pour KRUZBERG, groupe émergent de musiques actuelles basé à Lyon.

1. Appelle plan_overview : date du jour, équipe, modèles de projet, projets en cours, objectifs, dates confirmées.
2. Si utile, vérifie sur le web les délais réels (distributeur, pitch éditorial, dates limites d'un dispositif ou d'un festival nommé dans la demande).
3. Appelle plan_create_project avec ask_id = "${id}" : pars du modèle le plus proche et adapte-le (étapes en plus ou en moins, dates réalistes, pas de collision avec les dates confirmées ni avec les autres projets, étapes réparties entre les personnes de l'équipe si la demande le permet, dépendances « after » cohérentes, check-lists concrètes). Si un objectif chiffré existant est concerné, mets son id dans goal_ids. answer = ton explication en français pour Greg (5 à 15 lignes, listes « - » bienvenues) : la date du jour J et pourquoi, les risques, ce qu'il doit confirmer.
4. Si la demande est trop floue ou impossible, n'invente pas : appelle plan_answer_ask avec ask_id = "${id}" et answer (tes questions ou ta réponse) ou error.`;
}

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Session expirée : reconnecte-toi au CRM.' }, { status: 401 });
  if (user.id !== process.env.MCP_OWNER_ID) return NextResponse.json({ error: 'Compte non autorisé.' }, { status: 403 });
  if (!process.env.VEILLE_ROUTINE_ID || !process.env.VEILLE_ROUTINE_TOKEN)
    return NextResponse.json({ error: 'Routine Claude non configurée (VEILLE_ROUTINE_ID / VEILLE_ROUTINE_TOKEN).' }, { status: 503 });

  const body = (await request.json().catch(() => ({}))) as { prompt?: string };
  const prompt = String(body.prompt ?? '').trim().slice(0, 1500);
  if (prompt.length < 5) return NextResponse.json({ error: 'Décris le projet.' }, { status: 400 });

  const { data: ask, error: wErr } = await supabase.from('plan_asks').insert({ user_id: user.id, prompt }).select('id').single();
  if (wErr || !ask) return NextResponse.json({ error: wErr?.message ?? 'Enregistrement impossible' }, { status: 500 });

  const fired = await fireRoutine(process.env.VEILLE_ROUTINE_ID, process.env.VEILLE_ROUTINE_TOKEN, instructions(ask.id, prompt)).catch(() => ({ ok: false as const, status: undefined, sessionUrl: undefined }));
  if (!fired.ok) {
    const error = fired.status === 401 || fired.status === 403 ? 'Jeton de la routine refusé : régénère-le.' : fired.status === 429 ? 'Trop de lancements, réessaie plus tard.' : 'Impossible de joindre Claude.';
    await supabase.from('plan_asks').update({ error, done_at: new Date().toISOString() }).eq('id', ask.id);
    return NextResponse.json({ error }, { status: 502 });
  }
  await supabase.from('plan_asks').update({ session_url: fired.sessionUrl ?? null }).eq('id', ask.id);
  return NextResponse.json({ id: ask.id });
}
