/**
 * RÉSERVATION DEPUIS L'ESPACE COWORKING DU PORTAIL — Coworking.gs
 * ----------------------------------------------------------------
 * Les coworkers réservent les salles de réunion depuis le portail client
 * (tuile « Réserver une salle de réunion », fichier resa-coworking.js).
 * Ils ne paient pas : pas de prix, pas de devis, pas de validation par le gérant,
 * pas d'email de remerciement 3 jours après. La réservation est confirmée tout de
 * suite, dans le même agenda que les réservations externes : un créneau pris d'un
 * côté est aussitôt indisponible de l'autre.
 *
 * Qui a le droit de réserver ? Le portail envoie le jeton de connexion Firebase de
 * la personne. On relit sa fiche Firestore AVEC ce jeton : c'est Firestore qui
 * vérifie que le jeton est authentique (un jeton inventé ou expiré est refusé).
 * Seuls les comptes validés dont le rôle figure dans COWORKING.allowedRoles passent.
 *
 * Chacun peut ensuite annuler ou déplacer SES réservations (tag portalUid) tant
 * qu'elles n'ont pas commencé, sans passer par l'équipe : voir « MES RÉSERVATIONS ».
 */

/** Salles proposées dans l'espace coworking (sans tarifs ni agenda) et horaires d'ouverture. */
function getCoworkingSpaces() {
  return {
    startHour: START_HOUR,
    endHour: END_HOUR,
    spaces: getSpacesMeta()
      .filter(s => findSpace(s.id).coworking)
      .map(s => ({
        id: s.id,
        name: s.name,
        color: s.color,
        photoUrl: s.photoUrl,
        maxPeople: s.maxPeople,
        allowMultiDay: s.allowMultiDay,
        availableFrom: s.availableFrom,
        availableFromLabel: s.availableFromLabel,
        closureNote: s.closureNote,
        city: s.city
      })),
    creditTiers: COWORKING_CREDITS,
    // Services en option, facturés (devis envoyé dès qu'un service est choisi) ; null s'il n'y en a aucun
    meals: coworkingMeals()
  };
}

function bookCoworkingRoom(idToken, rawBooking) {
  let user;
  try {
    user = getPortalUser(idToken);
  } catch (err) {
    return { success: false, message: err.message };
  }

  const booking = validateCoworkingBooking(rawBooking, user);
  if (booking.error) return { success: false, message: booking.error };

  // Équipe Hiptown qui réserve pour un client (« Pour qui ? » de la page de réservation)
  const forClient = rawBooking && rawBooking.forClient;
  if (forClient && forClient.audience && forClient.audience !== 'me') {
    if (!user.isHiptown) return { success: false, message: 'Réservé à l\'équipe Hiptown.' };
    if (forClient.audience === 'salle') return bookRoom(salleRequestFor(forClient, rawBooking), user);
    if (forClient.audience !== 'coworking') return { success: false, message: 'Choisissez pour qui réserver.' };
    try {
      booking.bookedBy = user.email;
      user = getCoworkerForTeam(idToken, forClient);
    } catch (err) {
      return { success: false, message: err.message };
    }
  }

  if (hasServices(booking) && mealsTooLate(setTime(booking.startDate, booking.startHour))) {
    return { success: false, message: mealsTooLateMessage() };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    return { success: false, message: 'Le système est occupé, merci de réessayer dans quelques secondes.' };
  }

  let done;
  try {
    done = createCoworkingEvent(user, booking);
  } catch (err) {
    return { success: false, message: 'Erreur lors de la réservation : ' + err.message };
  } finally {
    lock.releaseLock();
  }
  if (!done.success) return done;

  // Hors du verrou (le numéro de devis prend lui-même le verrou) : devis repas et emails.
  // Un souci ici ne doit pas annuler une réservation déjà inscrite dans l'agenda.
  // Un seul email à l'équipe de la ville : « un coworker a réservé » (avec le devis s'il a commandé des services)
  const quote = hasServices(booking)
    ? handleMealsOrder(user, booking, done.event, done.title, done.start, done.end, 'Nouvelle réservation')
    : notifyTeamMeals('Nouvelle réservation', user, booking.space, done.title, booking, done.start, done.end, null, null);
  rememberCoworkingEvent(user.uid, booking.space, done.event); // ajoutée à « Mes réservations » (avec son devis)
  try {
    sendCoworkingConfirmation(user, booking, done.title, done.start, done.end, done.credits, quote);
  } catch (err) {
    Logger.log('⚠️ Email de confirmation coworking non envoyé à ' + user.email + ' : ' + err.message);
  }

  return {
    success: true,
    message: (booking.bookedBy ? 'Réservation confirmée pour ' + user.email + ' (' + (user.company || 'coworking') + ') : '
      + booking.space.name + '.' : 'Réservation confirmée ! ' + booking.space.name + ' est à vous.')
      + (done.credits ? ' ' + done.credits.cost + ' crédit(s) utilisé(s), il en reste ' + done.credits.remaining + '.' : '')
      + (booking.bookedBy
        ? (quote ? ' Email récapitulatif et devis des services envoyés au coworker.' : ' Email récapitulatif envoyé au coworker.')
        : (quote ? ' Votre devis des services est joint à l\'email récapitulatif.' : ' Un email récapitulatif vous a été envoyé.'))
  };
}

/**
 * Crée l'événement (à appeler sous le verrou) après avoir vérifié le créneau et les crédits.
 * Retourne { success: false, message } ou { success: true, event, title, start, end, credits }.
 */
function createCoworkingEvent(user, booking) {
  const space = booking.space;
  const start = setTime(booking.startDate, booking.startHour);
  const end = setTime(booking.endDate, booking.endHour);

  const cal = CalendarApp.getCalendarById(space.calendarId);
  if (!cal) return { success: false, message: 'Agenda introuvable pour cette salle.' };

  // Même vérification que pour les réservations externes : l'agenda réel fait foi
  if (maxOverlapInRange(getBookedSlots(space, start, end), start, end) + 1 > space.capacity) {
    return { success: false, message: 'Ce créneau vient d\'être pris, merci de choisir un autre horaire.' };
  }

  // Crédits : vérifiés sous le verrou, deux réservations simultanées ne peuvent pas dépasser le solde
  const cost = coworkingPrice(booking).cost;
  let balance = null;
  if (user.chargesCredits) {
    balance = getCreditBalance(user, booking.startDate.getFullYear(), booking.startDate.getMonth() + 1);
    if (cost > balance.remaining) {
      return {
        success: false,
        message: 'Crédits insuffisants : cette réservation coûte ' + cost + ' crédit(s), il vous en reste '
          + balance.remaining + ' pour ' + balance.monthLabel + '.'
      };
    }
  }

  const fullName = (user.firstName + ' ' + user.lastName).trim() || user.email;
  const title = booking.title || 'Réunion ' + (user.company || fullName);
  const description = [
    ['Espace', space.name],
    dateLine(booking),
    hourLine(booking),
    ['Titre', title],
    // « Demandé par » et « Email » sont aussi relus par readEventData
    ['Demandé par', fullName + (user.company ? ' (' + user.company + ')' : '')],
    ['Email', user.email],
    ['Nombre de personnes', booking.numberOfPeople],
    hasServices(booking) && mealsLine(booking),
    user.chargesCredits && ['Crédits utilisés', cost],
    booking.bookedBy && ['Réservé par', 'l\'équipe Hiptown (' + booking.bookedBy + ')'],
    booking.notes && ['Note', booking.notes]
  ].filter(Boolean)
    .map(([label, value]) => label + ' : ' + value)
    .concat('Statut : réservation coworking confirmée (salle sans facturation)')
    .join('\n');

  const event = cal.createEvent(COWORKING.titlePrefix + title, start, end, { description: description });
  event.setColor(CalendarApp.EventColor.PALE_BLUE);
  event.setTag(TAG_EMAIL, user.email);
  event.setTag(TAG_FIRST_NAME, user.firstName);
  event.setTag(TAG_QUANTITY, '1');
  event.setTag(TAG_PORTAL_UID, user.uid);
  if (user.chargesCredits) {
    event.setTag(TAG_COMPANY, user.companyId);
    event.setTag(TAG_CREDITS, String(cost));
  }
  if (hasServices(booking)) event.setTag(TAG_MEALS, mealsTag(booking));

  invalidateAvailabilityCache(); // la disponibilité vient de changer

  return {
    success: true,
    event: event,
    title: title,
    start: start,
    end: end,
    credits: balance && { cost: cost, remaining: balance.remaining - cost, monthLabel: balance.monthLabel }
  };
}

/** Vérifie la demande reçue du portail. Retourne { error } ou la demande nettoyée. */
function validateCoworkingBooking(raw, user) {
  if (!raw || typeof raw !== 'object') return { error: 'Requête invalide.' };
  const space = findSpace(raw.spaceId);
  if (!space || !space.coworking || space.archived) return { error: 'Salle introuvable.' };

  const b = {
    space: space,
    title: cleanText(raw.title, MAX_TEXT_LENGTH),
    notes: cleanText(raw.notes, MAX_NOTES_LENGTH),
    numberOfPeople: toInt(raw.numberOfPeople),
    // Un service retiré depuis le portail (Gestion > Services) n'est plus commandé
    services: cleanRequestedServices(raw, user.isHiptown ? 'admin' : 'coworking', cityOf(space)).services,
    dateString: String(raw.dateString || ''),
    endDateString: raw.endDateString ? String(raw.endDateString) : '',
    startHour: toInt(raw.startHour),
    endHour: toInt(raw.endHour)
  };

  if (!(b.numberOfPeople >= 1)) return { error: 'Merci de renseigner le nombre de personnes.' };
  if (space.maxPeople && b.numberOfPeople > space.maxPeople) {
    return { error: space.name + ' accueille au maximum ' + space.maxPeople + ' personnes.' };
  }

  const slotError = validateSlot(b);
  if (slotError) return { error: slotError };
  return b;
}

/** Lignes « Date » et « Horaire » de la description (remplacées telles quelles par updatedDescription). */
function dateLine(b) {
  return b.isMultiDay
    ? ['Dates', 'du ' + b.dateString + ' au ' + b.endDateString + ' (' + b.numberOfDays + ' jours)']
    : ['Date', b.dateString];
}

function hourLine(b) {
  return ['Horaire', b.startHour + 'h - ' + b.endHour + 'h' + (b.isMultiDay ? ' (chaque jour)' : '')];
}

/**
 * Lien « Ajouter à mon agenda Google » pour les emails. Pour Apple ou Outlook, le portail
 * propose aussi un fichier .ics (rubrique « Mes réservations à venir »).
 */
function addToCalendarLink(title, space, start, end) {
  const stamp = d => Utilities.formatDate(d, 'UTC', "yyyyMMdd'T'HHmmss'Z'");
  const url = 'https://calendar.google.com/calendar/render?action=TEMPLATE'
    + '&text=' + encodeURIComponent(title + ' — ' + space.name)
    + '&dates=' + stamp(start) + '/' + stamp(end)
    + '&details=' + encodeURIComponent('Réservation Hiptown : ' + space.name
      + '\nPour annuler ou modifier : votre espace client Hiptown.')
    + '&location=' + encodeURIComponent(COWORKING.address || 'Hiptown');
  return '📅 <a href="' + escapeHtml(url) + '">Ajouter à mon agenda Google</a>';
}

/** « le lundi 6 octobre 2026, de 9h à 12h » */
function frenchWhen(b, start, end) {
  return frenchDateRange(start, end) + (b.isMultiDay
    ? ', de ' + b.startHour + 'h à ' + b.endHour + 'h chaque jour'
    : ', de ' + b.startHour + 'h à ' + b.endHour + 'h');
}

function sendCoworkingConfirmation(user, booking, title, start, end, credits, quote) {
  const when = frenchWhen(booking, start, end);
  sendClientEmail(user.email, user.firstName, 'Réservation confirmée — ' + booking.space.name + ' — Hiptown', [
    'Votre réservation <b>"' + escapeHtml(title) + '"</b> est confirmée : <b>' + escapeHtml(booking.space.name)
      + '</b>, ' + when + ', pour ' + booking.numberOfPeople + ' personne(s).',
    booking.bookedBy && 'Cette réservation a été faite pour vous par l\'équipe Hiptown.',
    credits && ('Crédits utilisés : <b>' + credits.cost + '</b>. Il reste <b>' + credits.remaining
      + '</b> crédit(s) à votre entreprise pour ' + credits.monthLabel + '.'),
    mealsParagraph(booking, quote, false),
    addToCalendarLink(title, booking.space, start, end),
    'Merci d\'avoir réservé avec votre espace client Hiptown. Nous vous souhaitons une excellente réunion !',
    'Un empêchement ou un changement d\'horaire ? Vous pouvez annuler ou modifier cette réservation vous-même '
      + 'jusqu\'à son début, depuis la tuile « Réserver une salle de réunion » de votre espace client '
      + '(rubrique « Mes réservations à venir »).'
  ].filter(Boolean), 'À très bientôt', quote ? [quote.pdf] : []);
}

// ==================== CRÉDITS ====================

/**
 * Crédits d'une réservation selon le nombre de personnes (barème COWORKING_CREDITS, Config.gs).
 * Moins de 4h : crédits par heure × heures. Dès 4h : demi-journée, plus les heures au-delà
 * de 4h, sans dépasser la journée (8h). Plusieurs jours = une journée par jour.
 */
function computeCoworkingCredits(b, people) {
  const count = people || b.numberOfPeople;
  const rate = COWORKING_CREDITS.find(t => count <= t.maxPeople)
    || COWORKING_CREDITS[COWORKING_CREDITS.length - 1];
  if (!rate) return 0;
  const duration = b.endHour - b.startHour;
  const days = b.numberOfDays || 1;
  const perHour = rate.hourly || 0;
  let perDay = perHour * duration;
  if (rate.halfDay && duration >= 4) perDay = rate.halfDay + perHour * (duration - 4);
  if (rate.fullDay) perDay = Math.min(perDay, rate.fullDay);
  return perDay * days;
}

/**
 * Prix d'une réservation coworking : { cost, smallerRoom }.
 * Le barème suit le nombre de personnes, sauf si une salle plus petite et adaptée est libre
 * sur le même créneau : la grande salle se paie alors au prix de sa capacité (smallerRoom
 * donne la salle libre, pour prévenir le coworker avant qu'il réserve). Si toutes les salles
 * adaptées sont prises, la grande salle reste au prix du nombre de personnes.
 */
function coworkingPrice(b) {
  const smaller = smallerFreeRoom(b, s => s.coworking);
  const people = smaller ? (b.space.maxPeople || b.numberOfPeople) : b.numberOfPeople;
  return {
    cost: computeCoworkingCredits(b, people),
    smallerRoom: smaller && { name: smaller.name, maxPeople: smaller.maxPeople }
  };
}

/**
 * Plus petite salle adaptée au nombre de personnes, plus petite que b.space et libre sur le
 * créneau, parmi celles que isCandidate retient (salles coworking, ou salles des clients salle), ou null.
 */
function smallerFreeRoom(b, isCandidate) {
  const size = s => s.maxPeople || Infinity;
  const start = setTime(b.startDate, b.startHour);
  const end = setTime(b.endDate, b.endHour);
  const endString = b.isMultiDay ? b.endDateString : b.dateString;
  return getSpaces()
    .filter(s => isCandidate(s) && s.id !== b.space.id && size(s) >= b.numberOfPeople && size(s) < size(b.space)
      && (!b.isMultiDay || s.allowMultiDay))
    .sort((x, y) => size(x) - size(y))
    .find(s => {
      if (closureInRange(s, b.dateString, endString)) return false;
      try {
        return maxOverlapInRange(getBookedSlots(s, start, end), start, end) + 1 <= s.capacity;
      } catch (err) {
        return false; // agenda illisible : la salle ne compte pas comme libre
      }
    }) || null;
}

/** Coût d'une réservation avant de la confirmer (formulaire du portail), avec l'avertissement « salle plus petite libre ». */
function getCoworkingPrice(idToken, raw) {
  let user;
  try {
    user = getPortalUser(idToken);
  } catch (err) {
    return { success: false, message: err.message };
  }
  const booking = validateCoworkingBooking(raw, user);
  if (booking.error) return { success: false, message: booking.error };
  const price = coworkingPrice(booking);
  return { success: true, cost: price.cost, smallerRoom: price.smallerRoom };
}

/**
 * Solde du mois pour l'entreprise : crédits du contrat − crédits des réservations
 * coworking qui commencent ce mois-ci. Rien n'est stocké : le solde repart
 * automatiquement du plafond chaque mois, et supprimer une réservation de
 * l'agenda rend ses crédits.
 * excludeEventId (optionnel) : réservation laissée de côté (celle qu'on est en train de déplacer).
 * withDetails (optionnel) : ajoute la liste des réservations du compte décomptées ce mois-ci
 * (passées comprises), pour qu'il comprenne son solde. Celles des autres comptes de
 * l'entreprise ne sont jamais détaillées : seul leur total de crédits est donné (othersCredits).
 */
function getCreditBalance(user, year, month, excludeEventId, withDetails) {
  const from = new Date(year, month - 1, 1);
  const to = new Date(year, month, 1);
  const now = new Date();
  let used = 0;
  let othersCredits = 0;
  const details = [];
  getCoworkingSpaceList().forEach(space => {
    const cal = CalendarApp.getCalendarById(space.calendarId);
    if (!cal) return;
    cal.getEvents(from, to).forEach(event => {
      if (event.getStartTime() < from) return; // commencée le mois précédent : comptée sur ce mois-là
      if (excludeEventId && event.getId() === excludeEventId) return; // réservation en cours de déplacement
      if (event.getTag(TAG_COMPANY) !== user.companyId) return;
      const credits = Number(event.getTag(TAG_CREDITS)) || 0;
      used += credits;
      if (!withDetails) return;
      if (event.getTag(TAG_PORTAL_UID) !== user.uid) { othersCredits += credits; return; } // réservation d'un autre compte
      const start = event.getStartTime();
      const end = event.getEndTime();
      const slot = eventSlot(start, end);
      const title = event.getTitle();
      details.push({
        start: start.getTime(),
        dateString: slot.dateString,
        endDateString: slot.isMultiDay ? slot.endDateString : null,
        startHour: slot.startHour,
        endHour: slot.endHour,
        spaceName: space.name,
        title: title.indexOf(COWORKING.titlePrefix) === 0 ? title.slice(COWORKING.titlePrefix.length) : title,
        credits: credits,
        past: end <= now
      });
    });
  });
  // Crédits gagnés au calendrier de l'Avent ce mois-ci (Avent.gs ; 0 si ce fichier n'est pas installé)
  const bonus = typeof adventBonusCredits === 'function' ? adventBonusCredits(user.companyId, year, month) : 0;
  const allowance = user.monthlyCredits + bonus;
  const balance = {
    allowance: allowance,
    bonus: bonus,
    used: used,
    remaining: Math.max(0, allowance - used),
    monthLabel: frenchMonthLabel(year, month)
  };
  if (withDetails) {
    balance.details = details.sort((a, b) => a.start - b.start);
    balance.othersCredits = othersCredits;
  }
  return balance;
}

/** Solde affiché dans le portail pour le mois demandé (défaut : mois en cours). */
function getCoworkingCredits(idToken, year, month, viewAsUid) {
  let user;
  try {
    user = viewAsUid ? getPreviewedUser(idToken, viewAsUid) : getPortalUser(idToken);
  } catch (err) {
    return { success: false, message: err.message };
  }
  if (!user.chargesCredits) return { success: true, chargesCredits: false };
  const now = new Date();
  year = toInt(year) || now.getFullYear();
  month = toInt(month) || now.getMonth() + 1;
  if (month < 1 || month > 12) return { success: false, message: 'Mois invalide.' };
  const balance = getCreditBalance(user, year, month, null, true);
  balance.success = true;
  balance.chargesCredits = true;
  balance.company = user.company;
  return balance;
}

function frenchMonthLabel(year, month) {
  const names = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
    'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  return names[month - 1] + ' ' + year;
}

// ==================== MES RÉSERVATIONS : ANNULER OU MODIFIER ====================

/**
 * Réservations à venir (pas encore commencées) dans les salles proposées aux coworkers :
 * celles de toute l'entreprise pour un coworker, les siennes pour l'équipe Hiptown.
 */
function getMyCoworkingBookings(idToken, viewAsUid) {
  let user;
  try {
    user = viewAsUid ? getPreviewedUser(idToken, viewAsUid) : getPortalUser(idToken);
  } catch (err) {
    return { success: false, message: err.message };
  }

  // Équipe Hiptown : sa liste tenue à jour à chaque réservation, modification ou annulation
  // (MesReservations.gs), sans recherche dans les agendas
  const now = Date.now();
  const bookings = [];
  try {
    const records = user.chargesCredits
      ? companyCoworkingRecords(user, new Date(now), new Date(now + 366 * DAY_MS))
        .concat(safeCompanyManualRecords(user.company, new Date(now), new Date(now + 366 * DAY_MS)))
        .sort((a, b) => a.start - b.start)
      : myCoworkingRecords(user.uid);
    records.forEach(r => {
      const space = findSpace(r.spaceId);
      if (!space || r.start <= now) return;
      bookings.push(coworkingBookingView(space, r, user.chargesCredits));
    });
  } catch (err) {
    return { success: false, message: 'Impossible de lire vos réservations : ' + err.message };
  }
  return { success: true, bookings: bookings };
}

/** Réservation coworking telle que l'affiche la page de réservation, à partir de sa fiche enregistrée. */
function coworkingBookingView(space, r, chargesCredits) {
  const slot = eventSlot(new Date(r.start), new Date(r.end));
  let meals = {};
  try { meals = JSON.parse(r.meals || '{}'); } catch (err) { /* tag abîmé : pas de repas */ }
  return {
    spaceId: space.id,
    spaceName: space.name,
    color: space.color,
    address: COWORKING.address || '',
    allowMultiDay: !!space.allowMultiDay,
    eventId: r.eventId,
    title: r.title,
    start: r.start,
    end: r.end,
    dateString: slot.dateString,
    endDateString: slot.isMultiDay ? slot.endDateString : null,
    startHour: slot.startHour,
    endHour: slot.endHour,
    numberOfPeople: r.manual ? (r.people || null) : (r.people || 1),
    notes: r.notes || '',
    services: requestedServices(meals),
    servicesLabel: servicesLabel(meals),
    quoteNumber: r.quote || '',
    credits: chargesCredits ? (Number(r.credits) || 0) : null,
    bookedBy: r.bookedBy || '',
    mine: r.mine !== false,
    manual: !!r.manual // ajoutée à la main par l'équipe : ni modifiable ni annulable depuis le portail
  };
}

/** companyManualRecords, sans jamais empêcher l'affichage des autres réservations. */
function safeCompanyManualRecords(companyName, from, to) {
  try {
    return companyName ? companyManualRecords(companyName, from, to) : [];
  } catch (err) {
    Logger.log('⚠️ Réservations ajoutées à la main non lues : ' + err.message);
    return [];
  }
}

/**
 * Fiche enregistrée d'une réservation coworking, à partir de son événement
 * ({ id, title, start, end, description, credits, meals }, voir listOwnEvents).
 */
function coworkingRecord(space, ev) {
  const people = (ev.description.match(/Nombre de personnes : (\d+)/) || [])[1];
  // La note va jusqu'à la ligne « Dernière modification » ou « Statut » (elle peut faire plusieurs lignes)
  const note = (ev.description.match(/\nNote : ([\s\S]*?)(?=\n(?:Dernière modification|Devis repas|Statut) : |$)/) || [])[1];
  return {
    spaceId: space.id,
    eventId: ev.id,
    title: ev.title.slice(COWORKING.titlePrefix.length),
    start: ev.start.getTime(),
    end: ev.end.getTime(),
    people: people ? Number(people) : 1,
    notes: note ? note.trim().slice(0, 500) : '',
    meals: ev.meals || '',
    quote: (ev.description.match(/Devis repas : (\S+)/) || [])[1] || '',
    credits: Number(ev.credits) || 0
  };
}

/** « Demandé par : Prénom Nom (Entreprise) » de la description d'une réservation -> « Prénom Nom ». */
function bookedByName(description) {
  const line = (description.match(/Demandé par : (.+)/) || [])[1] || '';
  return line.replace(/\s*\([^()]*\)\s*$/, '').trim();
}

/**
 * Réservations coworking de toute l'entreprise du compte ({ uid, companyId }) entre deux dates,
 * par date : fiches (coworkingRecord) avec le nom de qui a réservé (bookedBy) et mine
 * (true si c'est ce compte). Tous les comptes d'une entreprise les voient et peuvent les gérer.
 */
function companyCoworkingRecords(user, from, to) {
  const list = [];
  getCoworkingSpaceList().forEach(space => {
    listCompanyEvents(space, user.companyId, from, to).forEach(ev => {
      list.push(Object.assign(coworkingRecord(space, ev), {
        bookedBy: bookedByName(ev.description),
        mine: ev.portalUid === user.uid
      }));
    });
  });
  return list.sort((a, b) => a.start - b.start);
}

/**
 * Réservations ajoutées à la main par l'équipe dans Google Agenda pour une entreprise :
 * événements sans aucun tag du portail (ni entreprise, ni compte, ni email de demandeur)
 * dont le titre ou la description contient le nom de l'entreprise (mots entiers, sans
 * tenir compte des majuscules ni des accents). Elles s'affichent dans « Mes réservations »
 * de l'entreprise, sans crédits et sans modification possible depuis le portail.
 */
function companyManualRecords(companyName, from, to) {
  const names = companyNameVariants(companyName);
  if (!names.length) return []; // nom trop court : trop de risques de confusion
  const list = [];
  getAllSpaces().forEach(space => {
    listCompanyMentions(space, names, from, to).forEach(ev => {
      const people = (ev.description.match(/Nombre de personnes : (\d+)/) || [])[1];
      list.push({
        spaceId: space.id,
        eventId: ev.id,
        title: [COWORKING.titlePrefix, CONFIRMED_PREFIX, PENDING_PREFIX]
          .reduce((t, prefix) => t.indexOf(prefix) === 0 ? t.slice(prefix.length) : t, ev.title) || 'Réservation',
        start: ev.start.getTime(),
        end: ev.end.getTime(),
        people: people ? Number(people) : 0,
        notes: '',
        meals: '',
        quote: '',
        credits: 0,
        bookedBy: 'l\'équipe Hiptown',
        mine: false,
        manual: true
      });
    });
  });
  return list;
}

/**
 * Événements d'une salle qui citent l'entreprise (names : companyNameVariants) et ne portent
 * aucun tag du portail (ni entreprise, ni compte, ni email de demandeur) :
 * { id, title, start, end, description }. Avec le service avancé Calendar, une seule
 * requête par tranche de 250 événements ; sinon CalendarApp, en ne lisant les tags que
 * des événements qui citent l'entreprise (lire chaque événement un par un est très lent
 * et faisait dépasser le temps de réponse du portail).
 */
function listCompanyMentions(space, names, from, to) {
  const tags = [TAG_COMPANY, TAG_PORTAL_UID, TAG_EMAIL];
  if (typeof Calendar !== 'undefined') {
    const out = [];
    let pageToken;
    do {
      const page = Calendar.Events.list(space.calendarId, {
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
        singleEvents: true,
        maxResults: 250,
        pageToken: pageToken,
        fields: 'nextPageToken,items(iCalUID,status,summary,start,end,description,extendedProperties)'
      });
      (page.items || []).forEach(ev => {
        if (ev.status === 'cancelled') return;
        if (!textMentionsCompany((ev.summary || '') + ' ' + (ev.description || ''), names)) return;
        const props = ev.extendedProperties || {};
        const all = Object.assign({}, props.shared || {}, props.private || {});
        if (tags.some(t => all[t])) return;
        out.push({
          id: ev.iCalUID,
          title: ev.summary || '',
          start: new Date(apiEventTime(ev.start)),
          end: new Date(apiEventTime(ev.end)),
          description: ev.description || ''
        });
      });
      pageToken = page.nextPageToken;
    } while (pageToken);
    return out;
  }
  const cal = CalendarApp.getCalendarById(space.calendarId);
  if (!cal) return [];
  return cal.getEvents(from, to)
    .filter(event => textMentionsCompany((event.getTitle() || '') + ' ' + (event.getDescription() || ''), names))
    .filter(event => !tags.some(t => event.getTag(t)))
    .map(event => ({
      id: event.getId(),
      title: event.getTitle() || '',
      start: event.getStartTime(),
      end: event.getEndTime(),
      description: event.getDescription() || ''
    }));
}

// Formes juridiques ignorées dans le nom d'une entreprise (« Yes Sign SAS » -> « yes sign »)
const LEGAL_FORM_WORDS = ['sas', 'sasu', 'sarl', 'eurl', 'sa', 'sci', 'snc', 'scop', 'ei', 'eirl', 'micro', 'entreprise'];

/**
 * Formes du nom d'une entreprise à chercher, écrites sans espace (« yessign ») : le nom
 * entier, et le nom sans sa forme juridique. Aucune si le nom fait moins de 3 lettres.
 */
function companyNameVariants(companyName) {
  const words = normalizeForMatch(companyName).split(' ').filter(Boolean);
  const core = words.filter(w => LEGAL_FORM_WORDS.indexOf(w) === -1);
  return [words.join(''), core.join('')]
    .filter((v, i, all) => v.length >= 3 && all.indexOf(v) === i);
}

/**
 * true si le texte contient le nom de l'entreprise en mots entiers, avec ou sans espaces
 * entre ses mots (« Yes sign », « YesSign », « yes-sign » pour « Yes Sign »), sans tenir
 * compte des majuscules ni des accents.
 */
function textMentionsCompany(text, names) {
  const words = normalizeForMatch(text).split(' ').filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    let joined = '';
    for (let j = i; j < words.length; j++) {
      joined += words[j];
      if (names.indexOf(joined) !== -1) return true;
      if (!names.some(n => n.indexOf(joined) === 0)) break;
    }
  }
  return false;
}

/** Texte comparable : minuscules, sans accents, mots séparés par un seul espace. */
function normalizeForMatch(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Même forme que listOwnEvents, pour un événement CalendarApp. */
function ownEventFromCalendarEvent(event) {
  return {
    id: event.getId(),
    title: event.getTitle(),
    start: event.getStartTime(),
    end: event.getEndTime(),
    description: event.getDescription() || '',
    credits: event.getTag(TAG_CREDITS),
    meals: event.getTag(TAG_MEALS),
    portalUid: event.getTag(TAG_PORTAL_UID) || '',
    email: event.getTag(TAG_EMAIL) || ''
  };
}

/**
 * Événements d'une salle portant le tag portalUid de ce compte : { id, title, start, end, description, credits, meals, portalUid, email }.
 * id = identifiant utilisé par CalendarApp.getEventById.
 */
function listOwnEvents(space, uid, from, to) {
  return listTaggedEvents(space, TAG_PORTAL_UID, uid, from, to);
}

/** Réservations coworking d'une salle payées sur les crédits de cette entreprise (tous ses comptes). */
function listCompanyEvents(space, companyId, from, to) {
  return listTaggedEvents(space, TAG_COMPANY, companyId, from, to)
    .filter(ev => ev.title.indexOf(COWORKING.titlePrefix) === 0);
}

/**
 * Événements d'une salle dont le tag `tag` vaut `value` (même forme que listOwnEvents).
 * Lus avec CalendarApp et getTag, comme le solde de crédits (getCreditBalance), qui retrouve
 * bien ces tags ; le filtre « privateExtendedProperty » du service avancé Calendar, lui,
 * n'avait pas retrouvé une réservation coworking pourtant taguée.
 */
function listTaggedEvents(space, tag, value, from, to) {
  const cal = CalendarApp.getCalendarById(space.calendarId);
  if (!cal) return [];
  return cal.getEvents(from, to)
    .filter(ev => ev.getTag(tag) === value)
    .map(ownEventFromCalendarEvent);
}

/** Créneau d'un événement, au format des demandes : { dateString, endDateString, startHour, endHour, isMultiDay }. */
function eventSlot(start, end) {
  const tz = Session.getScriptTimeZone();
  const dateString = Utilities.formatDate(start, tz, 'yyyy-MM-dd');
  const endDateString = Utilities.formatDate(end, tz, 'yyyy-MM-dd');
  return {
    dateString: dateString,
    endDateString: endDateString,
    startHour: Number(Utilities.formatDate(start, tz, 'H')),
    endHour: Number(Utilities.formatDate(end, tz, 'H')),
    isMultiDay: endDateString !== dateString
  };
}

/**
 * Retrouve une réservation du compte connecté ou de son entreprise et vérifie qu'il peut
 * encore y toucher. Retourne { space, event, owner } ou { error } ; owner = compte qui a
 * réservé { uid, email, firstName }.
 */
function findCompanyCoworkingEvent(user, raw) {
  if (!raw || typeof raw !== 'object') return { error: 'Requête invalide.' };
  const space = findSpace(raw.spaceId);
  if (!space || !space.coworking) return { error: 'Salle introuvable.' };
  const eventId = typeof raw.eventId === 'string' ? raw.eventId : '';
  if (!space || !/^[\w.@-]{1,256}$/.test(eventId)) return { error: 'Réservation introuvable.' };

  const cal = CalendarApp.getCalendarById(space.calendarId);
  const event = cal && cal.getEventById(eventId);
  if (!event || event.getTitle().indexOf(COWORKING.titlePrefix) !== 0) {
    return { error: 'Réservation introuvable : elle a peut-être déjà été annulée.' };
  }
  // Ses propres réservations, et celles de son entreprise (payées sur les mêmes crédits)
  const owner = {
    uid: event.getTag(TAG_PORTAL_UID) || '',
    email: String(event.getTag(TAG_EMAIL) || '').toLowerCase(),
    firstName: event.getTag(TAG_FIRST_NAME) || ''
  };
  const sameCompany = !!user.companyId && event.getTag(TAG_COMPANY) === user.companyId;
  if (owner.uid !== user.uid && !sameCompany) {
    return { error: 'Cette réservation a été faite par une autre entreprise, vous ne pouvez pas la modifier.' };
  }
  if (event.getStartTime() <= new Date()) {
    return { error: 'Cette réservation a déjà commencé : elle ne peut plus être annulée ni modifiée. '
      + 'Contactez l\'équipe Hiptown si besoin.' };
  }
  return { space: space, event: event, owner: owner };
}

/**
 * Prévient la personne qui avait réservé quand un collègue de son entreprise annule ou
 * modifie sa réservation : même email que celui reçu par le collègue, avec son nom en tête.
 */
function notifyBookerOfColleague(owner, user, subject, paragraphs, attachments) {
  if (!owner.email || owner.email === user.email) return;
  const who = (user.firstName + ' ' + user.lastName).trim() || user.email;
  try {
    sendClientEmail(owner.email, owner.firstName, subject,
      ['<b>' + escapeHtml(who) + '</b>, de votre entreprise, a fait ce changement depuis l\'espace client Hiptown.']
        .concat(paragraphs), 'À très bientôt', attachments);
  } catch (err) {
    Logger.log('⚠️ Email au réservant non envoyé à ' + owner.email + ' : ' + err.message);
  }
}

/** Annule une réservation : l'événement est supprimé de l'agenda, ses crédits sont donc rendus. */
function cancelCoworkingBooking(idToken, raw) {
  let user;
  try {
    user = getPortalUser(idToken);
  } catch (err) {
    return { success: false, message: err.message };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    return { success: false, message: 'Le système est occupé, merci de réessayer dans quelques secondes.' };
  }

  try {
    const found = findCompanyCoworkingEvent(user, raw);
    if (found.error) return { success: false, message: found.error };
    const event = found.event;
    const space = found.space;

    const title = event.getTitle().slice(COWORKING.titlePrefix.length);
    const start = event.getStartTime();
    const end = event.getEndTime();
    const refunded = user.chargesCredits ? (Number(event.getTag(TAG_CREDITS)) || 0) : 0;
    const oldMeals = eventMeals(event);

    const eventId = event.getId();
    event.deleteEvent();
    invalidateAvailabilityCache(); // le créneau redevient libre
    forgetCoworkingEvent(found.owner.uid || user.uid, eventId); // retirée de « Mes réservations » de qui avait réservé

    if (hasServices(oldMeals)) {
      notifyTeamMeals('Annulation', user, space, title, null, start, end, null, oldMeals);
    }
    const subject = 'Réservation annulée — ' + space.name + ' — Hiptown';
    const paragraphs = [
      'La réservation <b>"' + escapeHtml(title) + '"</b> (' + escapeHtml(space.name) + ', '
        + frenchWhen(eventSlot(start, end), start, end) + ') est bien annulée. La salle est libérée.',
      hasServices(oldMeals) && ('Les services commandés (' + escapeHtml(servicesLabel(oldMeals).toLowerCase())
        + ') sont annulés également : leur devis n\'a plus cours.'),
      refunded && ('Les <b>' + refunded + '</b> crédit(s) de cette réservation ont été rendus à votre entreprise.'),
      'Besoin d\'une autre salle ? Vous pouvez réserver à tout moment depuis votre espace client Hiptown.'
    ].filter(Boolean);
    try {
      sendClientEmail(user.email, user.firstName, subject, paragraphs, 'À très bientôt');
    } catch (err) {
      Logger.log('⚠️ Email d\'annulation coworking non envoyé à ' + user.email + ' : ' + err.message);
    }
    notifyBookerOfColleague(found.owner, user, subject, paragraphs);

    return {
      success: true,
      message: 'Réservation annulée.' + (refunded ? ' ' + refunded + ' crédit(s) rendu(s).' : '')
        + ' Un email de confirmation vous a été envoyé.'
    };
  } catch (err) {
    return { success: false, message: 'Erreur lors de l\'annulation : ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Déplace une réservation (date, horaires), change le nombre de personnes ou les services.
 * Mêmes vérifications qu'une nouvelle réservation : règles de la salle, créneau libre
 * dans l'agenda réel (sans compter la réservation elle-même) et solde de crédits
 * (en rendant d'abord les crédits de l'ancien créneau). Avec des services, un nouveau
 * devis remplace l'ancien.
 */
function modifyCoworkingBooking(idToken, raw) {
  let user;
  try {
    user = getPortalUser(idToken);
  } catch (err) {
    return { success: false, message: err.message };
  }

  // Même contrôle que pour une nouvelle réservation (salle, personnes, repas, date, horaires)
  const booking = validateCoworkingBooking(raw, user);
  if (booking.error) return { success: false, message: booking.error };
  const start = setTime(booking.startDate, booking.startHour);
  const end = setTime(booking.endDate, booking.endHour);
  if (start <= new Date()) return { success: false, message: 'Ce créneau est déjà passé, merci d\'en choisir un autre.' };

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    return { success: false, message: 'Le système est occupé, merci de réessayer dans quelques secondes.' };
  }

  let done;
  try {
    done = applyCoworkingChange(user, booking, raw, start, end);
  } catch (err) {
    return { success: false, message: 'Erreur lors de la modification : ' + err.message };
  } finally {
    lock.releaseLock();
  }
  if (!done.success) return done;

  // Hors du verrou : devis repas, équipe et email
  const space = booking.space;
  const title = done.title;
  let quote = null;
  if (hasServices(booking)) {
    quote = handleMealsOrder(user, booking, done.event, title, start, end, hasServices(done.oldMeals) ? 'Modification' : 'Nouvelle commande');
  } else if (hasServices(done.oldMeals)) {
    notifyTeamMeals('Annulation', user, space, title, null, done.oldStart, done.oldEnd, null, done.oldMeals);
  }
  rememberCoworkingEvent(done.owner.uid || user.uid, space, done.event); // nouveau créneau dans « Mes réservations » de qui avait réservé

  const subject = 'Réservation modifiée — ' + space.name + ' — Hiptown';
  const paragraphs = [
    'La réservation <b>"' + escapeHtml(title) + '"</b> a bien été modifiée. Nouveau créneau : <b>'
      + escapeHtml(space.name) + '</b>, ' + frenchWhen(booking, start, end) + ', pour '
      + booking.numberOfPeople + ' personne(s).',
    addToCalendarLink(title, space, start, end)
      + ' (pensez à supprimer l\'ancien créneau de votre agenda si vous l\'y aviez ajouté)',
    'Ancien créneau (libéré) : ' + frenchWhen(eventSlot(done.oldStart, done.oldEnd), done.oldStart, done.oldEnd) + '.',
    mealsParagraph(booking, quote, true),
    !hasServices(booking) && hasServices(done.oldMeals) && 'Les services commandés sont annulés : leur devis n\'a plus cours.',
    done.credits && ('Crédits utilisés : <b>' + done.credits.cost + '</b> (au lieu de ' + done.credits.oldCost + '). Il reste <b>'
      + done.credits.remaining + '</b> crédit(s) à votre entreprise pour ' + done.credits.monthLabel + '.'),
    'Vous pouvez encore annuler ou modifier cette réservation jusqu\'à son début, depuis votre espace client.'
  ].filter(Boolean);
  const attachments = quote ? [quote.pdf] : [];
  try {
    sendClientEmail(user.email, user.firstName, subject, paragraphs, 'À très bientôt', attachments);
  } catch (err) {
    Logger.log('⚠️ Email de modification coworking non envoyé à ' + user.email + ' : ' + err.message);
  }
  notifyBookerOfColleague(done.owner, user, subject, paragraphs, attachments);

  return {
    success: true,
    message: 'Réservation modifiée !'
      + (done.credits ? ' ' + done.credits.cost + ' crédit(s) utilisé(s), il en reste ' + done.credits.remaining + '.' : '')
      + (quote ? ' Votre nouveau devis des services est joint à l\'email récapitulatif.' : ' Un email récapitulatif vous a été envoyé.')
  };
}

/** Partie de la modification faite sous le verrou : vérifications puis mise à jour de l'événement. */
function applyCoworkingChange(user, booking, raw, start, end) {
  const found = findCompanyCoworkingEvent(user, raw);
  if (found.error) return { success: false, message: found.error };
  const event = found.event;
  const space = found.space;
  const eventId = event.getId();

  const oldStart = event.getStartTime();
  const oldEnd = event.getEndTime();
  const oldPeople = Number(((event.getDescription() || '').match(/Nombre de personnes : (\d+)/) || [])[1]) || 0;
  const oldMeals = eventMeals(event);
  if (oldStart.getTime() === start.getTime() && oldEnd.getTime() === end.getTime()
      && oldPeople === booking.numberOfPeople && mealsTag(oldMeals) === mealsTag(booking)) {
    return { success: false, message: 'Rien n\'a changé : modifiez l\'horaire, le nombre de personnes ou les services.' };
  }
  // Repas à commander à l'avance : pas de nouvelle commande ni de changement (horaire, personnes,
  // repas) trop près de la réunion. Retirer les repas ou annuler reste possible (l'équipe est prévenue).
  const mealsChanged = mealsTag(oldMeals) !== mealsTag(booking) || oldPeople !== booking.numberOfPeople
    || oldStart.getTime() !== start.getTime();
  if (hasServices(booking) && mealsChanged && mealsTooLate(start)) {
    return { success: false, message: mealsTooLateMessage() };
  }

  if (maxOverlapInRange(getBookedSlots(space, start, end, eventId), start, end) + 1 > space.capacity) {
    return { success: false, message: 'Ce créneau est déjà pris, merci de choisir un autre horaire.' };
  }

  const cost = coworkingPrice(booking).cost;
  const oldCost = Number(event.getTag(TAG_CREDITS)) || 0;
  let balance = null;
  if (user.chargesCredits) {
    balance = getCreditBalance(user, booking.startDate.getFullYear(), booking.startDate.getMonth() + 1, eventId);
    if (cost > balance.remaining) {
      return {
        success: false,
        message: 'Crédits insuffisants : ce nouveau créneau coûte ' + cost + ' crédit(s), il vous en reste '
          + balance.remaining + ' pour ' + balance.monthLabel + ' (crédits de l\'ancien créneau déjà rendus).'
      };
    }
  }

  event.setTime(start, end);
  event.setDescription(updatedDescription(event.getDescription() || '', booking, user.chargesCredits && cost));
  if (user.chargesCredits) {
    event.setTag(TAG_COMPANY, user.companyId);
    event.setTag(TAG_CREDITS, String(cost));
  }
  if (hasServices(booking)) event.setTag(TAG_MEALS, mealsTag(booking));
  else if (hasServices(oldMeals)) event.deleteTag(TAG_MEALS);
  invalidateAvailabilityCache();

  return {
    success: true,
    event: event,
    title: event.getTitle().slice(COWORKING.titlePrefix.length),
    oldStart: oldStart,
    oldEnd: oldEnd,
    oldMeals: oldMeals,
    owner: found.owner,
    credits: balance && { cost: cost, oldCost: oldCost, remaining: balance.remaining - cost, monthLabel: balance.monthLabel }
  };
}

/**
 * Description après modification : remplace les lignes Date/Horaire/Nombre de personnes/
 * Services/Crédits, retire le devis repas s'il n'y a plus de service (le nouveau devis
 * est ajouté ensuite) et note la date de la dernière modification.
 */
function updatedDescription(description, booking, cost) {
  const line = ([label, value]) => label + ' : ' + value;
  const fields = {
    'Date': line(dateLine(booking)),
    'Horaire': line(hourLine(booking)),
    'Nombre de personnes': 'Nombre de personnes : ' + booking.numberOfPeople,
    'Services': hasServices(booking) ? line(mealsLine(booking)) : null,
    'Restauration': null, // ancien nom de la ligne « Services »
    'Crédits utilisés': cost ? 'Crédits utilisés : ' + cost : null,
    'Dernière modification': 'Dernière modification : '
      + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm') + ' (depuis le portail)'
  };
  if (!hasServices(booking)) fields['Devis repas'] = null;
  return withDescriptionFields(description, fields);
}

/**
 * Remplace, dans la description, la première ligne « Libellé : … » de chaque libellé de
 * `fields` par la ligne donnée (null = la supprimer) ; une note qui commencerait pareil plus
 * bas reste intacte. Les lignes absentes sont ajoutées avant « Statut », qui reste la dernière.
 */
function withDescriptionFields(description, fields) {
  const done = {};
  const lines = [];
  description.split('\n').forEach(text => {
    const key = (text.match(/^([^:\n]+?) : /) || [])[1];
    const field = key === 'Dates' ? 'Date' : key;
    if (field && Object.prototype.hasOwnProperty.call(fields, field) && !done[field]) {
      done[field] = true;
      if (fields[field] !== null) lines.push(fields[field]);
      return;
    }
    lines.push(text);
  });
  const extra = Object.keys(fields).filter(f => !done[f] && fields[f] !== null).map(f => fields[f]);
  const statusIndex = lines.findIndex(l => l.indexOf('Statut : ') === 0);
  lines.splice(statusIndex === -1 ? lines.length : statusIndex, 0, ...extra);
  return lines.join('\n');
}

// ==================== SERVICES EN OPTION (REPAS, PARKING…) ====================
// Les coworkers ne paient pas la salle (crédits) mais peuvent commander des services
// (Gestion > Services) : dès qu'un service est choisi, un devis (services seuls) leur
// est envoyé et l'équipe est prévenue pour préparer la commande.
// (Les noms « meals » / « repas » datent de quand seuls les repas existaient.)

/**
 * Services en ligne de toutes les villes, avec leurs tarifs (€ HT), ou null s'il n'y en a aucun.
 * Le portail propose ceux de la ville de la salle : cochés « Coworking », ou tous pour un compte Hiptown.
 */
function coworkingMeals() {
  const services = offeredServiceList('admin');
  if (!services.length) return null;
  return {
    services: services, vatRate: PRICES.vatRate,
    maxQuantity: MAX_SERVICE_QUANTITY, noticeHours: COWORKING.mealsNoticeHours || 0
  };
}

/** Vrai si la réunion commence dans moins de COWORKING.mealsNoticeHours : trop tard pour commander. */
function mealsTooLate(start) {
  return start.getTime() - Date.now() < (COWORKING.mealsNoticeHours || 0) * 60 * 60 * 1000;
}

function mealsTooLateMessage() {
  return 'Les services se commandent au moins ' + COWORKING.mealsNoticeHours + 'h avant la réunion : décochez-les, '
    + 'ou choisissez un créneau plus tard.';
}

function mealsLine(b) {
  return ['Services', servicesLabel(b) + ' pour ' + b.numberOfPeople + ' personne(s)'];
}

/** Services enregistrés dans l'événement (tag) : { services: { id: quantité } }. */
function mealsTag(m) {
  return JSON.stringify({ services: requestedServices(m || {}) });
}

function eventMeals(event) {
  try {
    return JSON.parse(event.getTag(TAG_MEALS) || '{}');
  } catch (err) {
    return {};
  }
}

/**
 * Devis repas + note dans l'événement + email à l'équipe. Renvoie le devis
 * { number, pdf, totalTTC } ou null (pas de repas, ou devis impossible : l'équipe est prévenue).
 */
function handleMealsOrder(user, booking, event, title, start, end, kind) {
  if (!hasServices(booking)) return null;
  let quote = null;
  let quoteError = '';
  try {
    quote = createMealsQuote(user, booking, event);
    event.setDescription(withDescriptionFields(event.getDescription() || '', {
      'Devis repas': 'Devis repas : ' + quote.number + ' (' + quote.totalTTC.toFixed(2) + ' € TTC)'
    }));
  } catch (err) {
    quoteError = err.message;
    Logger.log('⚠️ Devis repas coworking non généré : ' + err.message);
  }
  notifyTeamMeals(kind, user, booking.space, title, booking, start, end, quote, null, quoteError);
  return quote;
}

/**
 * Devis des repas seuls (la salle est couverte par les crédits), avec copie dans le dossier Drive des devis.
 * Remise (Reductions.gs) : celle déjà appliquée à cette réservation si son devis est refait
 * après une modification, sinon la remise en attente du coworker, utilisée par ce devis.
 */
function createMealsQuote(user, b, event) {
  const data = {
    spaceId: b.space.id,
    dateString: b.dateString,
    endDateString: b.isMultiDay ? b.endDateString : '',
    startHour: b.startHour,
    endHour: b.endHour,
    numberOfDays: b.numberOfDays,
    spaceQuantity: 1,
    numberOfPeople: b.numberOfPeople,
    services: b.services,
    firstName: user.firstName,
    lastName: user.lastName,
    company: user.company || ((user.firstName + ' ' + user.lastName).trim()),
    mealsOnly: true
  };
  const number = nextQuoteNumber();
  let kept = eventDiscount(event);
  let pending = kept ? null : getPendingDiscount(user.email);
  // Une remise sur la salle (payée en crédits) ou sur un repas non commandé attend un prochain devis
  if (pending && !applyDiscount(b.space, data, pending)) pending = null;
  if (kept && !applyDiscount(b.space, data, kept)) kept = null;
  const discount = kept || pending;
  const pdf = buildQuotePdf(b.space, data, number);
  if (pending && takePendingDiscount(user.email, {
    quoteNumber: number,
    bookingLabel: 'Repas coworking – ' + b.space.name + ' – ' + b.dateString + ' – ' + data.company
  })) {
    setEventDiscount(event, pending);
  }
  try {
    getQuoteFolder().createFile(pdf);
  } catch (err) {
    Logger.log('⚠️ Copie Drive du devis ' + number + ' impossible : ' + err.message);
  }
  return { number: number, pdf: pdf, totalTTC: computeQuote(b.space, data, currentPrices()).totalTTC, discount: discount };
}

/** Paragraphe « services » des emails au coworker (null sans service). */
function mealsParagraph(b, quote, isChange) {
  if (!hasServices(b)) return null;
  return 'Services ' + (isChange ? 'prévus' : 'commandés') + ' : <b>' + escapeHtml(servicesLabel(b)) + '</b> pour '
    + b.numberOfPeople + ' personne(s). ' + (quote
      ? 'Votre devis n°<b>' + quote.number + '</b> (' + quote.totalTTC.toFixed(2) + ' € TTC) est en pièce jointe'
        + (isChange ? ' et remplace le précédent' : '') + ' ; la facture vous sera envoyée à la suite de la réunion.'
        + (quote.discount ? ' ' + discountSentence(quote.discount) : '')
      : 'Votre devis vous sera envoyé par l\'équipe Hiptown.');
}

/**
 * Prévient l'équipe Hiptown de la ville de la salle (ex. bordeaux@hiptown.com) : un email par
 * nouvelle réservation (avec ou sans services, devis joint s'il y en a un), puis à chaque
 * modification ou annulation de services, pour qu'elle les prépare (ou les décommande).
 * Renvoie null (sert aussi de « pas de devis » dans bookCoworkingRoom).
 */
function notifyTeamMeals(kind, user, space, title, booking, start, end, quote, oldMeals, quoteError) {
  const meals = booking || oldMeals;
  const when = booking ? frenchWhen(booking, start, end) : frenchWhen(eventSlot(start, end), start, end);
  const rows = [
    ['Entreprise', user.company || '—'],
    ['Réservé par', (user.firstName + ' ' + user.lastName).trim() + ' (' + user.email + ')'],
    ['Réunion', title],
    ['Salle', space.name],
    ['Créneau', when],
    hasServices(meals)
      ? ['Services', servicesLabel(meals) + (booking ? ' pour ' + booking.numberOfPeople + ' personne(s)' : '')]
      : ['Personnes', booking.numberOfPeople + ' (aucun service commandé)'],
    quote && ['Devis', 'n°' + quote.number + ' (' + quote.totalTTC.toFixed(2) + ' € TTC), joint à cet email'],
    quote && quote.discount && ['Remise', describeDiscount(quote.discount) + (quote.discount.reason ? ' (motif : ' + quote.discount.reason + ')' : '')],
    quoteError && ['⚠️ Devis', 'non généré (' + quoteError + ') : à envoyer à la main']
  ].filter(Boolean);
  try {
    MailApp.sendEmail({
      to: teamRecipients(space),
      subject: (hasServices(meals) ? '🧾 ' : '📅 ') + 'Coworking — ' + kind + ' — ' + space.name + ' — ' + when,
      htmlBody: '<p><b>' + escapeHtml(kind) + '</b> depuis l\'espace coworking du portail'
        + (hasServices(meals) ? ', avec des services' : '') + '.</p>'
        + '<table cellpadding="4">' + rows.map(([label, value]) =>
          '<tr><td><b>' + escapeHtml(label) + '</b></td><td>' + escapeHtml(value) + '</td></tr>').join('') + '</table>',
      attachments: quote ? [quote.pdf] : []
    });
  } catch (err) {
    Logger.log('⚠️ Email repas à l\'équipe non envoyé : ' + err.message);
  }
  alertOwner({
    title: (kind === 'Annulation' ? '❌ ' : '📅 ') + 'Coworking — ' + kind + ' — ' + space.name,
    body: (user.company ? user.company + ' · ' : '') + (user.firstName + ' ' + user.lastName).trim() + ' · ' + when,
    tag: 'coworking-' + space.id + '-' + start.getTime()
  }, [user.uid]);
  return null;
}

// ==================== RÉSERVATION FAITE PAR L'ÉQUIPE POUR UN CLIENT ====================
// Depuis la page de réservation, l'équipe Hiptown choisit « Pour qui ? » : elle-même, un coworker
// (réservation sur les crédits de son entreprise, devis des services seuls, il la retrouve et peut la
// modifier dans son espace), ou un client salle de réunion (réservation confirmée tout de suite, devis
// de la salle et des services). Le portail reconnaît le type de compte d'après l'email saisi.

/**
 * Coworker pour qui l'équipe réserve : sa fiche est lue avec le jeton de l'équipe (les règles
 * Firestore ne la montrent qu'aux admins qui gèrent ce compte), puis comparée à l'email saisi.
 */
function getCoworkerForTeam(idToken, forClient) {
  const uid = String(forClient.uid || '');
  if (!/^[A-Za-z0-9]{1,128}$/.test(uid)) throw new Error('Aucun compte coworking trouvé pour cet email.');
  let profile = null;
  try {
    profile = readFirestoreDoc('users/' + encodeURIComponent(uid), idToken);
  } catch (err) {
    throw new Error('Ce compte coworking n\'est pas dans votre périmètre.');
  }
  if (!profile || profile.role !== 'coworking' || profile.status !== 'approved') {
    throw new Error('Ce compte n\'est pas un compte coworking validé.');
  }
  if (normalizeEmail(profile.email) !== normalizeEmail(forClient.email)) {
    throw new Error('L\'email ne correspond pas au compte coworking choisi.');
  }
  return portalUserFromProfile(uid, profile, idToken);
}

/** Demande au format du site public (bookRoom), pour un client salle de réunion. */
function salleRequestFor(forClient, raw) {
  return {
    spaceId: raw.spaceId,
    civility: forClient.civility,
    firstName: forClient.firstName,
    lastName: forClient.lastName,
    company: forClient.company,
    requesterEmail: forClient.email,
    numberOfPeople: raw.numberOfPeople,
    dateString: raw.dateString,
    endDateString: raw.endDateString,
    startHour: raw.startHour,
    endHour: raw.endHour,
    title: raw.title,
    notes: raw.notes,
    services: raw.services
  };
}

// ==================== COMPTE DU PORTAIL ====================

/**
 * Compte du portail à qui appartient le jeton : { uid, email, firstName, lastName, company }.
 * Lève une erreur (message affiché tel quel) si le jeton est invalide ou le compte non autorisé.
 */
function getPortalUser(idToken) {
  const uid = tokenUid(idToken);
  if (!uid) throw new Error('Session expirée, merci de vous reconnecter au portail.');

  // Le chemin utilise l'identifiant écrit DANS le jeton : on ne peut lire que sa propre fiche
  const profile = readFirestoreDoc('users/' + encodeURIComponent(uid), idToken);
  if (!profile || profile.status !== 'approved' || COWORKING.allowedRoles.indexOf(profile.role) === -1) {
    throw new Error('Votre compte ne permet pas de réserver les salles de réunion. Contactez l\'équipe Hiptown.');
  }
  if (!profile.email) throw new Error('Adresse email manquante sur votre compte. Contactez l\'équipe Hiptown.');
  return portalUserFromProfile(uid, profile, idToken);
}

// ==================== APERÇU « VOIR COMME UN CLIENT » (admin général) ====================
// Depuis Gestion > Voir comme un client, l'admin général regarde le portail tel que le voit
// un compte client, pour tout vérifier sans créer de compte de test. Seules les LECTURES
// (crédits, réservations à venir) acceptent viewAsUid : réserver, modifier ou annuler
// se fait toujours au nom de la personne connectée.

/**
 * Vérifie que le jeton est celui d'un admin général (admin validé sans ville) et renvoie
 * sa fiche. Lève une erreur sinon.
 */
function requireGeneralAdmin(idToken) {
  const uid = tokenUid(idToken);
  if (!uid) throw new Error('Session expirée, merci de vous reconnecter au portail.');
  const me = readFirestoreDoc('users/' + encodeURIComponent(uid), idToken);
  if (!me || me.role !== 'admin' || me.status !== 'approved' || me.site) {
    throw new Error('L\'aperçu d\'un compte client est réservé à l\'admin général.');
  }
  return me;
}

/** Fiche du compte regardé en aperçu par l'admin général, lue avec le jeton de l'admin. */
function previewedProfile(idToken, viewAsUid) {
  requireGeneralAdmin(idToken);
  const uid = String(viewAsUid || '');
  if (!/^[A-Za-z0-9]{1,128}$/.test(uid)) throw new Error('Compte de l\'aperçu introuvable.');
  const profile = readFirestoreDoc('users/' + encodeURIComponent(uid), idToken);
  if (!profile || profile.status !== 'approved') throw new Error('Ce compte n\'est pas validé.');
  if (!profile.email) throw new Error('Adresse email manquante sur ce compte.');
  return { uid: uid, profile: profile };
}

/** Comme getPortalUser, mais pour le compte regardé en aperçu (lecture seule). */
function getPreviewedUser(idToken, viewAsUid) {
  const target = previewedProfile(idToken, viewAsUid);
  if (COWORKING.allowedRoles.indexOf(target.profile.role) === -1) {
    throw new Error('Ce compte ne réserve pas les salles du coworking.');
  }
  return portalUserFromProfile(target.uid, target.profile, idToken);
}

/**
 * Compte réservant à partir de sa fiche du portail (idToken : jeton qui sert à lire la fiche
 * de son entreprise, celui du compte lui-même ou celui de l'équipe Hiptown qui réserve pour lui).
 */
function portalUserFromProfile(uid, profile, idToken) {
  let company = '';
  let companyDoc = null;
  if (profile.companyId) {
    companyDoc = readFirestoreDoc('companies/' + encodeURIComponent(profile.companyId), idToken);
    company = (companyDoc && companyDoc.name) || '';
  }
  if (!company) company = profile.role === 'admin' ? 'Hiptown' : (profile.companyNameHint || '');

  // Les coworkers réservent sur les crédits de leur entreprise ; l'équipe Hiptown (admin) non
  const chargesCredits = profile.role !== 'admin';
  if (chargesCredits && !companyDoc) {
    throw new Error('Votre compte n\'est rattaché à aucune entreprise coworking. Contactez l\'équipe Hiptown.');
  }

  return {
    uid: uid,
    email: String(profile.email).toLowerCase(),
    firstName: cleanText(profile.firstName, MAX_TEXT_LENGTH),
    lastName: cleanText(profile.lastName, MAX_TEXT_LENGTH),
    company: cleanText(company, MAX_TEXT_LENGTH),
    chargesCredits: chargesCredits,
    isHiptown: profile.role === 'admin', // équipe Hiptown : tous les services de la ville lui sont proposés
    companyId: chargesCredits ? String(profile.companyId) : '',
    monthlyCredits: chargesCredits ? Math.max(0, Number(companyDoc.credits) || 0) : 0
  };
}

/**
 * Identifiant du compte écrit dans le jeton (sans vérifier la signature : c'est
 * Firestore qui la vérifie ensuite, en refusant la lecture si le jeton est faux).
 */
function tokenUid(idToken) {
  if (typeof idToken !== 'string' || idToken.length > 4096) return '';
  const parts = idToken.split('.');
  if (parts.length !== 3) return '';
  try {
    const padded = parts[1] + '==='.slice((parts[1].length + 3) % 4);
    const payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(padded)).getDataAsString());
    if (payload.aud !== COWORKING.firebaseProjectId) return '';
    return typeof payload.sub === 'string' && /^[A-Za-z0-9]{1,128}$/.test(payload.sub) ? payload.sub : '';
  } catch (err) {
    return '';
  }
}

/** Lit un document Firestore avec les droits de la personne connectée. null s'il n'existe pas. */
function readFirestoreDoc(path, idToken) {
  const url = 'https://firestore.googleapis.com/v1/projects/' + COWORKING.firebaseProjectId
    + '/databases/(default)/documents/' + path;
  const res = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + idToken },
    muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  if (code === 404) return null;
  if (code === 401 || code === 403) throw new Error('Session expirée, merci de vous reconnecter au portail.');
  if (code !== 200) throw new Error('Portail momentanément injoignable (' + code + '), merci de réessayer.');

  // Firestore renvoie { fields: { role: { stringValue: 'coworking' }, ... } }
  const fields = JSON.parse(res.getContentText()).fields || {};
  const out = {};
  Object.keys(fields).forEach(key => {
    const v = fields[key];
    if ('stringValue' in v) out[key] = v.stringValue;
    else if ('booleanValue' in v) out[key] = v.booleanValue;
    else if ('integerValue' in v) out[key] = Number(v.integerValue);
    else if ('doubleValue' in v) out[key] = v.doubleValue;
  });
  return out;
}
