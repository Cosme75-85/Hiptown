/**
 * TAUX D'OCCUPATION DES SALLES DE RÉUNION — lu dans le portail (Gestion > Statistiques).
 *
 * Source : les agendas des salles (le vrai registre des réservations).
 * Salles concernées : les espaces « salle classique » (une seule réservation à la fois,
 * capacity 1), retirées comprises si elles ont eu des réservations sur la période.
 *
 * Deux familles de réservations :
 *  - internes : coworkers et clients Hiptown (événements [COWORKING], réservés sur crédits)
 *    et réunions ajoutées à la main par l'équipe dans Google Agenda ;
 *  - externes : clients salle de réunion, demandes validées ([CONFIRMÉ]).
 * Les demandes encore en attente ([EN ATTENTE]) ne comptent pas.
 *
 * Taux d'un mois = heures réservées / heures possibles.
 *  - heures possibles : jours du lundi au vendredi du mois × heures d'ouverture
 *    (START_HOUR à END_HOUR), moins les jours ouvrés où la salle était indisponible ;
 *  - heures réservées : toutes les heures réservées entre START_HOUR et END_HOUR,
 *    samedi et dimanche compris (le taux peut donc dépasser 100 % en théorie).
 * Le nombre de réservations d'un mois compte chaque réservation dans le mois où elle commence.
 *
 * Réservé aux admins (admin général et admins de ville ; l'équipe de site n'y a pas accès). Chaque salle a une ville (Gestion > Salles de réunion,
 * Bordeaux par défaut) : le portail fait un graphique par ville. Un admin de ville ou de site
 * ne reçoit que les salles de sa ville ; l'admin général les reçoit toutes.
 */

const OCCUPANCY_DEFAULT_MONTHS = 12;
const OCCUPANCY_MAX_MONTHS = 24;
const OCCUPANCY_CACHE_SECONDS = 600; // 10 minutes

function getRoomOccupancy(idToken, months) {
  let profile;
  try {
    profile = getAdminProfile(idToken);
  } catch (err) {
    return { success: false, message: err.message };
  }
  // Admins seulement : admin général et admins de ville, pas l'équipe de site
  if (profile.adminLevel === 'site') return { success: false, message: 'Réservé aux admins.' };
  const city = adminCity(profile);
  const count = Math.min(OCCUPANCY_MAX_MONTHS, Math.max(1, parseInt(months, 10) || OCCUPANCY_DEFAULT_MONTHS));
  const cache = CacheService.getScriptCache();
  const cacheKey = 'OCCUPANCY:' + count + ':' + (city || '*');
  const cached = cache.get(cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (err) { /* recalcul */ }
  }
  let result;
  try {
    result = computeRoomOccupancy(count, new Date(), city);
  } catch (err) {
    return { success: false, message: 'Impossible de lire les agendas : ' + err.message };
  }
  try { cache.put(cacheKey, JSON.stringify(result), OCCUPANCY_CACHE_SECONDS); } catch (err) { /* trop gros : pas de cache */ }
  return result;
}

/** Calcul pur à partir des agendas : les « count » derniers mois, mois en cours compris (city : une seule ville). */
function computeRoomOccupancy(count, now, city) {
  const first = new Date(now.getFullYear(), now.getMonth() - count + 1, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const openHours = END_HOUR - START_HOUR;

  const months = [];
  for (let i = 0; i < count; i++) {
    const start = new Date(first.getFullYear(), first.getMonth() + i, 1);
    months.push({
      month: Utilities.formatDate(start, Session.getScriptTimeZone(), 'yyyy-MM'),
      weekdays: weekdaysBetween(start, new Date(start.getFullYear(), start.getMonth() + 1, 1)),
      rooms: {}
    });
  }
  const monthIndex = date => (date.getFullYear() - first.getFullYear()) * 12 + date.getMonth() - first.getMonth();

  const rooms = [];
  getAllSpaces().filter(s => Number(s.capacity || 1) === 1 && (!city || cityOf(s) === city)).forEach(space => {
    const stats = months.map(m => ({
      maxHours: (m.weekdays - closedWeekdays(space, m.month)) * openHours,
      internal: { bookings: 0, hours: 0 },
      external: { bookings: 0, hours: 0 }
    }));
    let used = false;
    listAllEvents(space, first, end).forEach(ev => {
      const kind = occupancyKind(ev.title);
      if (!kind) return;
      const startIdx = monthIndex(ev.start);
      if (startIdx >= 0 && startIdx < count) stats[startIdx][kind].bookings++;
      // Heures réservées, jour par jour, dans les heures d'ouverture
      const day = new Date(ev.start.getFullYear(), ev.start.getMonth(), ev.start.getDate());
      while (day < ev.end && day < end) {
        const idx = monthIndex(day);
        if (idx >= 0) {
          const open = setTime(day, START_HOUR);
          const close = setTime(day, END_HOUR);
          const from = Math.max(open.getTime(), ev.start.getTime());
          const to = Math.min(close.getTime(), ev.end.getTime());
          if (to > from) stats[idx][kind].hours += (to - from) / 3600000;
        }
        day.setDate(day.getDate() + 1);
      }
      used = true;
    });
    if (space.archived && !used) return;
    rooms.push({ id: space.id, name: space.name, city: cityOf(space), archived: !!space.archived });
    stats.forEach((s, i) => {
      s.internal.hours = Math.round(s.internal.hours * 10) / 10;
      s.external.hours = Math.round(s.external.hours * 10) / 10;
      months[i].rooms[space.id] = s;
    });
  });

  return {
    success: true,
    openHours: openHours,
    city: city,
    currentMonth: Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM'),
    rooms: rooms,
    months: months
  };
}

/** internal, external, ou null (demande en attente : pas comptée). */
function occupancyKind(title) {
  title = String(title || '');
  if (title.indexOf(PENDING_PREFIX) === 0) return null;
  if (title.indexOf(CONFIRMED_PREFIX) === 0) return 'external';
  return 'internal'; // [COWORKING] ou réunion ajoutée à la main par l'équipe
}

/** Nombre de jours du lundi au vendredi dans [from, to[. */
function weekdaysBetween(from, to) {
  let n = 0;
  for (const d = new Date(from); d < to; d.setDate(d.getDate() + 1)) {
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}

/** Jours du lundi au vendredi du mois ('AAAA-MM') où la salle était indisponible. */
function closedWeekdays(space, month) {
  const closures = space.closures || [];
  if (!closures.length) return 0;
  const parts = month.split('-').map(Number);
  let n = 0;
  for (const d = new Date(parts[0], parts[1] - 1, 1); d.getMonth() === parts[1] - 1; d.setDate(d.getDate() + 1)) {
    const wd = d.getDay();
    if (wd === 0 || wd === 6) continue;
    const ds = toDateString(d);
    if (closures.some(c => c.start <= ds && c.end >= ds)) n++;
  }
  return n;
}
