import { rolesFor } from './crew-roles.js'
import { isMapId } from './terrain.js'
import { Recorder } from './recorder.js'

// La bande glissante est ordonnée au moment de la copie. Le clonage
// structuré d’IndexedDB préserve les objets communs entre deux images.
export function clip({ recorder, role, code }, id = Date.now()) {
  if (code || recorder.length < 3) throw new Error('Bande locale insuffisante')
  const samples = Array.from({ length: recorder.length }, (_, i) => recorder.at(i))
  const events = []
  let before
  for (const s of samples) {
    const seat = s.recordedRole ?? role
    const add = (label, incident = false) => events.push({ time: s.time, role: seat, label, incident })
    if (!before) add('Début')
    if (s.incident && !before?.incident)
      add('Panne · ' + ({ engine: 'moteur', tracks: 'chenilles', radio: 'radio' }[s.fault] ?? 'blindé'), true)
    if (s.truckFault && !before?.truckFault) add('Panne · Aurore', true)
    if ((before?.incident && !s.incident) || (before?.truckFault && !s.truckFault)) add('Remise en service')
    if (s.towing && !before?.towing) add('Remorquage')
    if (s.evacuated && !before?.evacuated) add('Évacuation')
    if (before && before.stage !== s.stage) add('Étape ' + (s.stage + 1))
    if (before && before.recordedRole !== s.recordedRole) add('Changement de poste')
    before = s
  }
  const { mapId, vehicle, operation, interventions, mode } = before
  const focus = events.findLastIndex((e) => e.incident)
  const info = {
    id,
    events,
    focus: Math.max(0, focus),
    mapId,
    vehicle,
    operation,
    interventions,
    mode,
    start: samples[0].time,
    end: before.time,
  }
  return { info, samples }
}

export function playback({ info, samples }) {
  if (
    !isMapId(info.mapId) ||
    samples.length < 3 ||
    samples.length > 1201 ||
    !info.events[info.focus] ||
    samples.some(
      (s, i) =>
        s.mapId !== info.mapId ||
        s.vehicle !== info.vehicle ||
        !Number.isFinite(s.time) ||
        (i && s.time < samples[i - 1].time),
    ) ||
    info.events.some((e) => !rolesFor(info.vehicle).includes(e.role) || !Number.isFinite(e.time))
  )
    throw new Error('Bande illisible')
  const recorder = new Recorder()
  recorder.samples = samples
  return { recorder, archive: info, s: samples.at(-1), role: info.events[info.focus].role }
}

function transaction(write, run) {
  return new Promise((resolve, reject) => {
    const db = indexedDB.open('iron04.films', 1)
    db.onupgradeneeded = () => {
      for (const k of ['index', 'samples']) db.result.createObjectStore(k)
    }
    db.onerror = () => reject(db.error)
    db.onsuccess = () => {
      const connection = db.result
      const tx = connection.transaction(['index', 'samples'], write ? 'readwrite' : 'readonly')
      tx.onabort = () => reject(tx.error)
      try {
        const result = run(tx.objectStore('index'), tx.objectStore('samples'))
        tx.oncomplete = () => resolve(result?.())
      } catch (error) {
        tx.abort()
        reject(error)
      } finally {
        connection.close()
      }
    }
  })
}
export function archiveFilm(session) {
  const { info, samples } = clip(session)
  return transaction(true, (index, frames) => {
    index.put(info, info.id)
    frames.put(samples, info.id)
    const keys = index.getAllKeys()
    keys.onsuccess = () => {
      for (const id of keys.result.slice(0, -6)) {
        index.delete(id)
        frames.delete(id)
      }
    }
  })
}
export function listFilms() {
  return transaction(false, (index) => {
    const all = index.getAll()
    return () => all.result.reverse()
  })
}
export async function readFilm(id) {
  const film = await transaction(false, (index, frames) => {
    const info = index.get(id),
      samples = frames.get(id)
    return () => ({ info: info.result, samples: samples.result })
  })
  return playback(film)
}
