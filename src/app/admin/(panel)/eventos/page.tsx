import {requireAdmin} from '@/lib/admin';
import {listEvents} from '@/lib/events-admin';
import {todayMadrid} from '@/lib/agenda-utils';
import EventsEditor from './EventsEditor';

export default async function EventsPage() {
  await requireAdmin();
  const events = await listEvents();
  return (
    <main>
      <h1 className="font-display text-2xl font-bold">Eventos</h1>
      <p className="mt-1 text-sm text-muted">
        Eventos que añades tú (ferias, conciertos, fiestas, planes gratis). Se mezclan en la agenda pública con los de la Junta de Andalucía y Ticketmaster. Los cambios pueden tardar unos segundos en verse.
      </p>
      <EventsEditor events={events} today={todayMadrid()} />
    </main>
  );
}
