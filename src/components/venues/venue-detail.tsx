'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUpdateVenue, useDeleteVenue } from '@/hooks/use-venues';
import { useDeals, useCreateDeal } from '@/hooks/use-deals';
import { useCreateContact } from '@/hooks/use-contacts';
import { KindPicker } from '@/components/contacts/contact-kind';
import { contactKind, kindFromRole } from '@/lib/contacts/roles';
import { useVenueActivities } from '@/hooks/use-activities';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { VENUE_TYPES, STAGES, STYLE_FITS, type Venue, type Contact, type VenueType } from '@/types/database';
import { applicationWindow, formatMonthDay, parseMonthDay } from '@/lib/application-dates';
import { BOOKING_LEAD_SOURCE_LABELS } from '@/lib/booking-lead';
import { cn, formatDate, formatRelativeDate } from '@/lib/utils';
import { geocodeAddress } from '@/lib/geocode';
import { MapPin, Globe, AtSign, Phone, Mail, Star, Trash2, ExternalLink, User, Plus, Send, History, ArrowRightLeft, StickyNote, Music, Locate, Target, CalendarClock, Ban } from 'lucide-react';
import { toast } from 'sonner';
import dynamic from 'next/dynamic';

const VenueLocationMap = dynamic(() => import('./venue-location-map').then((m) => m.VenueLocationMap), { ssr: false });

interface VenueDetailProps {
  venue: Venue;
  contacts: Contact[];
  /** Opens the contact's mail conversation. */
  onOpenContact?: (id: string) => void;
}

export function VenueDetail({ venue, contacts, onOpenContact }: VenueDetailProps) {
  const updateVenue = useUpdateVenue();
  const deleteVenue = useDeleteVenue();
  const createDeal = useCreateDeal();
  const createContact = useCreateContact();
  const { data: deals } = useDeals();
  const { data: venueActivities } = useVenueActivities(venue.id);
  const [notes, setNotes] = useState(venue.notes || '');
  const [geocoding, setGeocoding] = useState(false);
  const [showAddContact, setShowAddContact] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactRole, setNewContactRole] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactTone, setNewContactTone] = useState<'tu' | 'vous'>('vous');

  const venueContacts = contacts.filter((c) => c.venue_id === venue.id);
  const venueDeals = (deals || []).filter((d) => d.venue_id === venue.id);

  useEffect(() => {
    setNotes(venue.notes || '');
  }, [venue.id, venue.notes]);

  const saveField = useCallback(
    (field: string, value: string | number | null) => {
      updateVenue.mutate({ id: venue.id, [field]: value } as Partial<Venue> & { id: string });
    },
    [venue.id, updateVenue]
  );

  // Debounced notes save
  useEffect(() => {
    const timer = setTimeout(() => {
      if (notes !== (venue.notes || '')) {
        saveField('notes', notes);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [notes, venue.notes, saveField]);

  const appWindow = applicationWindow(venue.application_opens, venue.application_deadline);
  const blockedUntil =
    venue.do_not_contact_until && venue.do_not_contact_until > new Date().toISOString().slice(0, 10) ? venue.do_not_contact_until : null;

  const saveMonthDay = (field: 'application_opens' | 'application_deadline', input: string) => {
    const value = parseMonthDay(input);
    if (value === undefined) {
      toast.error('Date attendue au format JJ/MM, ex. 15/01');
      return;
    }
    if (value !== (venue[field] ?? null)) saveField(field, value);
  };

  const hasActiveDeal = venueDeals.some((d) => !['confirme', 'termine', 'refuse'].includes(d.stage));

  const handleAddToPipeline = () => {
    const mainContact = venueContacts[0];
    createDeal.mutate(
      {
        venue_id: venue.id,
        contact_id: mainContact?.id || null,
        stage: 'a_contacter',
        priority: venue.fit_score >= 4 ? 'high' : 'medium',
      },
      {
        onSuccess: () => toast.success(`"${venue.name}" ajouté au pipeline`),
        onError: () => toast.error('Erreur lors de l\'ajout'),
      }
    );
  };

  const handleDelete = () => {
    deleteVenue.mutate(venue.id);
  };

  const handleGeocode = async () => {
    setGeocoding(true);
    try {
      const result = await geocodeAddress({
        address: venue.address,
        postal_code: venue.postal_code,
        city: venue.city,
        country: venue.country,
      });
      if (!result) {
        toast.error('Adresse introuvable. Précisez la rue / le code postal / la ville.');
        return;
      }
      updateVenue.mutate(
        { id: venue.id, latitude: result.lat, longitude: result.lng },
        {
          onSuccess: () => toast.success('Lieu localisé sur la carte'),
          onError: () => toast.error('Erreur lors de la sauvegarde des coordonnées'),
        }
      );
    } catch {
      toast.error('Erreur de géocodage');
    } finally {
      setGeocoding(false);
    }
  };

  return (
    <section>
      <div className="flex flex-row items-start justify-between pb-5">
        <div>
          <h2 className="font-display text-[26px] font-bold leading-tight">{venue.name}</h2>
          <div className="mt-1 text-[15px] text-muted-foreground">
            {venue.city}, {venue.country}
          </div>
        </div>
        <div className="flex gap-2">
          <ConfirmDialog
            title={`Supprimer « ${venue.name} » ?`}
            description="Ses contacts, opportunités et tâches passent à la corbeille avec lui. Récupérable dans Réglages → Corbeille (et via « Annuler » juste après)."
            confirmLabel="Supprimer"
            onConfirm={handleDelete}
          >
            <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" title="Supprimer">
              <Trash2 className="h-4 w-4" />
            </Button>
          </ConfirmDialog>
        </div>
      </div>
      <div className="space-y-6">
        {/* Quick actions */}
        <div className="flex gap-2 flex-wrap">
          {hasActiveDeal && (
            <Badge variant="success" className="text-xs py-1">
              Déjà dans le pipeline
            </Badge>
          )}
          <Button
            size="sm"
            variant={hasActiveDeal ? 'outline' : 'default'}
            className="gap-2"
            onClick={handleAddToPipeline}
            disabled={createDeal.isPending}
          >
            <Plus className="h-4 w-4" />
            {createDeal.isPending ? 'Ajout...' : hasActiveDeal ? 'Nouvelle opportunité' : 'Ajouter au pipeline'}
          </Button>
        </div>

        {/* Quick info */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Type</Label>
            <Select
              value={venue.type}
              onValueChange={(v) => saveField('type', v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VENUE_TYPES.map((t) => (
                  <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Capacité</Label>
            <Input
              type="number"
              defaultValue={venue.capacity ?? ''}
              onBlur={(e) => saveField('capacity', e.target.value ? parseInt(e.target.value) : null)}
              placeholder="200"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Fit Score</Label>
            <div className="flex items-center gap-1 pt-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <button
                  key={i}
                  onClick={() => saveField('fit_score', i + 1)}
                  className="focus:outline-none"
                >
                  <Star
                    className={cn(
                      'h-5 w-5 transition-colors cursor-pointer',
                      i < venue.fit_score
                        ? 'text-yellow-500 fill-yellow-500'
                        : 'text-muted-foreground/30 hover:text-yellow-300'
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Prospection */}
        <div className="space-y-3 border-y py-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <Label className="text-xs flex items-center gap-1">
              <Target className="h-3 w-3" /> Prospection & candidatures
            </Label>
            <div className="flex gap-1.5 flex-wrap">
              {blockedUntil && (
                <Badge variant="destructive" className="text-[10px] gap-1">
                  <Ban className="h-3 w-3" /> Ne pas recontacter avant le {formatDate(blockedUntil)}
                </Badge>
              )}
              {appWindow && appWindow.days_left <= 60 && (
                <Badge variant={appWindow.status === 'open' ? 'warning' : 'secondary'} className="text-[10px] gap-1">
                  <CalendarClock className="h-3 w-3" />
                  {appWindow.status === 'open'
                    ? `Candidatures ouvertes — clôture dans ${appWindow.days_left} j`
                    : `Ouverture le ${formatDate(appWindow.opens!)}`}
                </Badge>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Notre style ?</Label>
              <Select value={venue.style_fit ?? 'unknown'} onValueChange={(v) => saveField('style_fit', v === 'unknown' ? null : v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unknown">Non évalué</SelectItem>
                  {STYLE_FITS.map((f) => (
                    <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Programme à l&apos;avance (mois)</Label>
              <Input
                key={`${venue.id}-lead`}
                type="number"
                min={0}
                max={24}
                defaultValue={venue.booking_lead_months ?? ''}
                onBlur={(e) => saveField('booking_lead_months', e.target.value ? Math.min(24, Math.max(0, parseInt(e.target.value))) : null)}
                placeholder="6"
              />
              {venue.booking_lead_source && (
                <p className="text-[11px] text-muted-foreground">
                  {BOOKING_LEAD_SOURCE_LABELS[venue.booking_lead_source]}
                  {venue.booking_lead_url && (
                    <>
                      {' · '}
                      <a href={venue.booking_lead_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">
                        source
                      </a>
                    </>
                  )}
                </p>
              )}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs">Groupes similaires déjà programmés</Label>
              <Input
                key={`${venue.id}-similar`}
                defaultValue={venue.similar_bands ?? ''}
                onBlur={(e) => e.target.value !== (venue.similar_bands ?? '') && saveField('similar_bands', e.target.value || null)}
                placeholder="Lebanon Hanover, Rendez-Vous…"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Ne pas recontacter avant</Label>
              <Input
                key={`${venue.id}-dnc`}
                type="date"
                defaultValue={venue.do_not_contact_until ?? ''}
                onBlur={(e) => e.target.value !== (venue.do_not_contact_until ?? '') && saveField('do_not_contact_until', e.target.value || null)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Lien de candidature</Label>
              <Input
                key={`${venue.id}-appurl`}
                defaultValue={venue.application_url ?? ''}
                onBlur={(e) => e.target.value !== (venue.application_url ?? '') && saveField('application_url', e.target.value || null)}
                placeholder="https://…"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Candidatures : ouverture (JJ/MM, chaque année)</Label>
              <Input
                key={`${venue.id}-opens-${venue.application_opens}`}
                defaultValue={formatMonthDay(venue.application_opens)}
                onBlur={(e) => saveMonthDay('application_opens', e.target.value)}
                placeholder="01/10"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Candidatures : clôture (JJ/MM, chaque année)</Label>
              <Input
                key={`${venue.id}-deadline-${venue.application_deadline}`}
                defaultValue={formatMonthDay(venue.application_deadline)}
                onBlur={(e) => saveMonthDay('application_deadline', e.target.value)}
                placeholder="15/01"
              />
            </div>
          </div>
        </div>

        {/* Address */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs flex items-center gap-1"><MapPin className="h-3 w-3" /> Adresse</Label>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              onClick={handleGeocode}
              disabled={geocoding || (!venue.address && !venue.postal_code && !venue.city)}
              title="Calcule les coordonnées GPS depuis l'adresse"
            >
              <Locate className="h-3 w-3" />
              {geocoding ? 'Localisation...' : 'Localiser sur la carte'}
            </Button>
          </div>
          <Input
            defaultValue={venue.address || ''}
            onBlur={(e) => saveField('address', e.target.value || null)}
            placeholder="12 rue de la Musique"
          />
          <div className="grid grid-cols-3 gap-2">
            <Input
              defaultValue={venue.postal_code || ''}
              onBlur={(e) => saveField('postal_code', e.target.value || null)}
              placeholder="Code postal"
              className="col-span-1"
            />
            <Input
              defaultValue={venue.city || ''}
              onBlur={(e) => saveField('city', e.target.value || null)}
              placeholder="Ville"
              className="col-span-1"
            />
            <Input
              defaultValue={venue.country || ''}
              onBlur={(e) => saveField('country', e.target.value || null)}
              placeholder="Pays"
              className="col-span-1"
            />
          </div>
          {venue.latitude && venue.longitude && (
            <VenueLocationMap latitude={venue.latitude} longitude={venue.longitude} name={venue.name} />
          )}
        </div>

        {/* Contact info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1"><Mail className="h-3 w-3" /> Email</Label>
            <Input
              defaultValue={venue.email || ''}
              onBlur={(e) => saveField('email', e.target.value || null)}
              placeholder="contact@venue.com"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1"><Phone className="h-3 w-3" /> Téléphone</Label>
            <Input
              defaultValue={venue.phone || ''}
              onBlur={(e) => saveField('phone', e.target.value || null)}
              placeholder="06..."
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1"><Globe className="h-3 w-3" /> Site web</Label>
            <Input
              defaultValue={venue.website || ''}
              onBlur={(e) => saveField('website', e.target.value || null)}
              placeholder="https://..."
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1"><AtSign className="h-3 w-3" /> Instagram</Label>
            <Input
              defaultValue={venue.instagram || ''}
              onBlur={(e) => saveField('instagram', e.target.value || null)}
              placeholder="@venue"
            />
          </div>
        </div>

        {/* Notes */}
        <div className="space-y-1.5">
          <Label className="text-xs">Notes</Label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes sur ce lieu..."
            className="min-h-[80px]"
          />
        </div>

        <Separator />

        {/* Linked contacts */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium flex items-center gap-2">
              <User className="h-4 w-4" />
              Contacts ({venueContacts.length})
            </h3>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs h-7"
              onClick={() => setShowAddContact(!showAddContact)}
            >
              <Plus className="h-3 w-3" />
              Ajouter
            </Button>
          </div>

          {/* Inline add contact form */}
          {showAddContact && (
            <div className="mb-3 space-y-3 rounded-xl bg-secondary p-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Nom *</Label>
                  <Input
                    value={newContactName}
                    onChange={(e) => setNewContactName(e.target.value)}
                    placeholder="Jean Dupont"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Intitulé (ex. programmateur, promoteur, booker)</Label>
                  <Input
                    value={newContactRole}
                    onChange={(e) => setNewContactRole(e.target.value)}
                    placeholder="Programmateur"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Email</Label>
                  <Input
                    value={newContactEmail}
                    onChange={(e) => setNewContactEmail(e.target.value)}
                    placeholder="email@venue.com"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Téléphone</Label>
                  <Input
                    value={newContactPhone}
                    onChange={(e) => setNewContactPhone(e.target.value)}
                    placeholder="06..."
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setNewContactTone('tu')}
                    className={cn(
                      'px-2.5 py-1 rounded text-xs font-medium border transition-all',
                      newContactTone === 'tu' ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground'
                    )}
                  >
                    Tu
                  </button>
                  <button
                    onClick={() => setNewContactTone('vous')}
                    className={cn(
                      'px-2.5 py-1 rounded text-xs font-medium border transition-all',
                      newContactTone === 'vous' ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground'
                    )}
                  >
                    Vous
                  </button>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs h-7"
                    onClick={() => {
                      setShowAddContact(false);
                      setNewContactName('');
                      setNewContactRole('');
                      setNewContactEmail('');
                      setNewContactPhone('');
                      setNewContactTone('vous');
                    }}
                  >
                    Annuler
                  </Button>
                  <Button
                    size="sm"
                    className="text-xs h-7"
                    disabled={!newContactName.trim() || createContact.isPending}
                    onClick={() => {
                      createContact.mutate(
                        {
                          venue_id: venue.id,
                          name: newContactName.trim(),
                          role: newContactRole.trim() || null,
                          email: newContactEmail.trim() || null,
                          phone: newContactPhone.trim() || null,
                          tone: newContactTone,
                        },
                        {
                          onSuccess: () => {
                            toast.success('Contact ajouté');
                            setShowAddContact(false);
                            setNewContactName('');
                            setNewContactRole('');
                            setNewContactEmail('');
                            setNewContactPhone('');
                            setNewContactTone('vous');
                          },
                        }
                      );
                    }}
                  >
                    {createContact.isPending ? '...' : 'Créer'}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {venueContacts.length === 0 && !showAddContact ? (
            <p className="text-xs text-muted-foreground">Aucun contact lié</p>
          ) : (
            <div className="divide-y border-y">
              {venueContacts.map((c) => (
                <div
                  key={c.id}
                  onClick={() => onOpenContact?.(c.id)}
                  title={onOpenContact ? 'Voir les messages' : undefined}
                  className={cn('-mx-2 flex items-center justify-between rounded-lg px-2 py-2.5', onOpenContact && 'cursor-pointer hover:bg-secondary')}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{c.name}</p>
                    <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <KindPicker contact={{ ...c, venue }} />
                      {c.role && kindFromRole(c.role) !== contactKind({ ...c, venue }).kind && <span className="truncate">· {c.role}</span>}
                      {c.email && <span className="truncate">· {c.email}</span>}
                    </p>
                  </div>
                  <Badge variant={c.tone === 'tu' ? 'default' : 'secondary'} className="text-[10px]">
                    {c.tone}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <Separator />

        {/* Pipeline deals */}
        <div>
          <h3 className="text-sm font-medium mb-2">Pipeline ({venueDeals.length})</h3>
          {venueDeals.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucune opportunité</p>
          ) : (
            <div className="divide-y border-y">
              {venueDeals.map((d) => {
                const stageInfo = STAGES.find((s) => s.key === d.stage);
                return (
                  <div key={d.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: `hsl(var(--${stageInfo?.color}))` }} />
                      <span className="shrink-0 text-sm">{stageInfo?.label}</span>
                      {d.title?.trim() && <span className="truncate text-sm text-muted-foreground">· {d.title}</span>}
                    </div>
                    {d.concert_date && (
                      <span className="text-xs text-muted-foreground">
                        {formatDate(d.concert_date)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Separator />

        {/* Historique */}
        <div>
          <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
            <History className="h-4 w-4" />
            Historique ({venueActivities?.length || 0})
          </h3>
          {!venueActivities || venueActivities.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucun historique pour le moment</p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {venueActivities.map((activity) => {
                const Icon =
                  activity.type === 'email_sent' || activity.type === 'reply_received'
                    ? Mail
                    : activity.type === 'status_change'
                    ? ArrowRightLeft
                    : activity.type === 'concert_played'
                    ? Music
                    : StickyNote;
                return (
                  <div key={activity.id} className="flex items-start gap-3">
                    <div className="rounded-full bg-muted p-1.5 shrink-0">
                      <Icon className="h-3 w-3 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs whitespace-pre-wrap break-words">{activity.content}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {formatRelativeDate(activity.created_at)}
                        {activity.contact?.name && ` · ${activity.contact.name}`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
