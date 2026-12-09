import type {EventCity} from './events-config';
import {todayMadrid} from './agenda-utils';
import {getEvents as getTicketmaster, ticketmasterConfigured, type EventItem} from './ticketmaster';
import {getAgendaCultural} from './agenda-cultural';
import {getManualEvents} from './manual-events';

export type Agenda = {events: EventItem[]; ticketmaster: 'ok' | 'off' | 'error'};

/** Agenda de la ciudad: eventos manuales + Junta de Andalucía + Ticketmaster, ordenados por la próxima fecha en la que ocurren. */
export async function getAgenda(city: EventCity): Promise<Agenda> {
  const [manual, junta, tm] = await Promise.all([getManualEvents(city.id), getAgendaCultural(city), getTicketmaster(city)]);
  const today = todayMadrid();
  // Un evento de varios días que ya empezó cuenta como «hoy»
  const when = (e: EventItem) => (e.date < today ? today : e.date);
  // Las actividades de larga duración que ya han empezado van detrás de las que ocurren ese mismo día
  const rank = (e: EventItem) => (e.date < today ? 1 : 0);
  const events = [...manual, ...junta, ...(tm ?? [])].sort((a, b) => when(a).localeCompare(when(b)) || rank(a) - rank(b) || (a.time ?? '99').localeCompare(b.time ?? '99') || a.name.localeCompare(b.name));
  return {events, ticketmaster: !ticketmasterConfigured() ? 'off' : tm === null ? 'error' : 'ok'};
}
