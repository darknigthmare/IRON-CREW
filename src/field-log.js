import { Recorder } from './recorder.js'

// Les films restent hors de localStorage. Une entrée par emplacement, liée à
// la mission et à son instant exact pour éviter une reprise d'un autre trajet.
const storage = (slot, write, value) =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open('iron04.traversee', 1)
    request.onerror = () => reject(request.error)
    request.onupgradeneeded = () => request.result.createObjectStore('slots')
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('slots', write ? 'readwrite' : 'readonly')
      const slots = tx.objectStore('slots')
      const result = write ? slots.put(value, slot) : slots.get(slot)
      tx.oncomplete = () => resolve(result.result)
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })

export function packLog({ s, runId, log, photos }) {
  const entries = log.all.map(({ id, title, time, tape, role }) => ({
    id,
    title,
    time,
    role,
    manual: log.manual.some((e) => e.id === id),
    samples: tape.samples.slice(),
  }))
  return { entries, photos: photos.slice(), runId, time: s.time }
}

export function restoreLog(session, value) {
  const { s, runId, log } = session
  if (!value || runId !== value.runId || value.time !== s.time || !Array.isArray(value.entries)) return false
  for (const e of value.entries.slice(0, 10)) {
    const list = e.manual ? log.manual : log.automatic
    if (
      list.length >= (e.manual ? 4 : 6) ||
      !Number.isSafeInteger(e.id) ||
      !Number.isFinite(e.time) ||
      typeof e.title !== 'string' ||
      !Array.isArray(e.samples) ||
      e.samples.length > 152 ||
      e.samples.some(
        (p, i) =>
          !p ||
          p.mapId !== s.mapId ||
          p.vehicle !== s.vehicle ||
          !Number.isFinite(p.time) ||
          p.time > s.time ||
          (i && p.time <= e.samples[i - 1].time),
      )
    )
      continue
    const tape = new Recorder()
    tape.samples = e.samples
    log.serial = Math.max(log.serial, e.id)
    list.push({ id: e.id, title: e.title, time: e.time, role: e.role, tape })
  }
  if (Array.isArray(value.photos))
    session.photos = value.photos
      .slice(0, 4)
      .filter(
        (p) =>
          typeof p?.src === 'string' &&
          /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.src) &&
          Number.isFinite(p.time) &&
          [4, 7].includes(p.zoom),
      )
  return true
}

export function saveFieldLog(slot, session) {
  return storage(slot, true, packLog(session))
}
export async function readFieldLog(slot, session) {
  return restoreLog(session, await storage(slot, false))
}
