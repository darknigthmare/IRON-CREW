import { safe } from './ui.js'
const time = (n) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
export function reviewPanel(session) {
  const { s, recorder, code, log } = session
  if (s.duel || s.workshop || !log) return ''
  const entries = log.all.filter((e) => e.tape.length > 1)
  const shared = session.sharedFilm
  return `<section class="logbook"><h3>Carnet de traversée</h3>
    ${
      recorder.length > 2
        ? `<button data-act="incidentFilm" class="saved">Revoir les 15 dernières secondes</button>
    <button data-act="pinFilm" class="flat">Épingler cet instant</button>`
        : ''
    }
    ${
      s.platoon
        ? `<div class="film-team">
      <button class="flat" data-act="shareFilm">Partager les 10 dernières secondes</button>
      <button class="flat" data-act="sharedFilm" ${shared ? '' : 'disabled'}>${shared ? 'Voir le croisement · ' + shared.A.end.toFixed(1) + ' s' : 'Aucun extrait reçu'}</button>
      <small>Les deux chars reçoivent la même scène, sans voix, indicatif ni message. Le peloton continue de rouler.</small>
    </div>`
        : ''
    }
    ${
      entries.length
        ? `<details open><summary>${entries.length} séquence${entries.length === 1 ? '' : 's'} en mémoire</summary>
      ${entries.map((e) => `<button class="flat event-clip" data-act="pinView:${e.id}"><b>${time(e.time)}</b> ${safe(e.title)}</button>`).join('')}
    </details>`
        : ''
    }
    <small>Six incidents et quatre repères manuels. Les sauvegardes solo conservent aussi les extraits et les clichés sur cet appareil. Les plus récents remplacent les plus anciens de même type.</small>
    ${!code ? '<button data-act="fitFilm" class="flat">Examiner l’embarquement image par image</button>' : ''}
  </section>`
}
