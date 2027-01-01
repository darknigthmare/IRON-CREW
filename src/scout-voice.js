// Répliques françaises originales. Départ et durée dans le fichier mono, en secondes.
// Les noms de lieux et les métrages variables restent accessibles dans le journal.
const track = new URL('./crew/pisteur.mp3', import.meta.url).href
const records = {
  park: ['Nous sommes à la halte. Garde le frein.', 0.0, 3.0298],
  wrong: ['La route repart derrière nous. Cherche un endroit pour faire demi-tour.', 3.2298, 4.4797],
  lost: ['Je ne vois plus la chaussée. Ralentis, on reprend la carte.', 7.9095, 3.4194],
  stop: ['Voici la halte. Freine doucement.', 11.5289, 2.182],
  straight: ['Reste dans l’axe de la route.', 13.9109, 1.6958],
  right: ['Reprends la chaussée sur ta droite.', 15.8067, 1.8916],
  left: ['Reprends la chaussée sur ta gauche.', 17.8983, 1.7941],
  forkLeft: ['À la fourche, à gauche.', 19.8924, 1.6405],
  forkRight: ['À la fourche, à droite.', 21.7329, 1.8291],
  forkMain: ['À la fourche, restez sur la route principale.', 23.762, 2.8673],
  ahead: ['Repère dans l’axe.', 26.8293, 1.6889],
  beforeLeft: ['Repère à gauche.', 28.7182, 1.1656],
  beforeRight: ['Repère à droite.', 30.0838, 1.5086],
  behind: ['Repère derrière nous.', 31.7923, 1.7688],
  turnLeft: ['Virage à gauche.', 33.7611, 1.2964],
  turnRight: ['Virage à droite.', 35.2576, 1.3148],
  outNorth: ['On s’éloigne. Prochaine halte au nord.', 36.7724, 2.581],
  outSouth: ['On s’éloigne. Prochaine halte au sud.', 39.5534, 2.3214],
  outEast: ['On s’éloigne. Prochaine halte à l’est.', 42.0748, 2.4144],
  outWest: ['On s’éloigne. Prochaine halte à l’ouest.', 44.6892, 2.5783],
  none: ['Rien de sûr dans mes jumelles. Je continue à chercher.', 47.4675, 3.3176],
  ask: ['Pisteur, donne-moi un repère.', 50.9851, 2.2573],
}
const directions = {
  'dans l’axe': 'ahead',
  'à gauche': 'beforeLeft',
  'à droite': 'beforeRight',
  'derrière nous': 'behind',
}
const cardinal = { 'au nord': 'outNorth', 'au sud': 'outSouth', 'à l’est': 'outEast', 'à l’ouest': 'outWest' }

export function radioCues({ role, text }) {
  if (role !== 'commander' && role !== 'driver') return []
  if (text.startsWith('À la fourche, à gauche •')) return [records.forkLeft]
  if (text.startsWith('À la fourche, à droite •')) return [records.forkRight]
  for (const [location, key] of Object.entries(cardinal))
    if (text.startsWith('On s’éloigne. Prochaine halte ' + location + ',')) return [records[key]]
  const cues = []
  for (const [side, key] of Object.entries(directions))
    if (text.includes(' ' + side + ', environ ')) cues.push(records[key])
  const advice = Object.values(records).find(([line]) => text === line || text.endsWith(' ' + line))
  if (advice) cues.push(advice)
  return cues
}

let speech
function decode(ctx) {
  speech ??= fetch(track)
    .then((response) => {
      if (!response.ok) throw Error('Interphone indisponible')
      return response.arrayBuffer()
    })
    .then((data) => ctx.decodeAudioData(data))
    .catch((e) => {
      speech = null
      throw e
    })
  return speech
}

// Une demande en cours de décodage peut être interrompue (pause, départ,
// silence interphone) sans qu'une réplique tardive se remette à jouer.
export function localReport(rig, cues, message) {
  const sources = []
  const call = {
    stop: () => {
      for (const source of sources) source.stop()
    },
  }
  rig.talking = call
  decode(rig.ctx)
    .then((buffer) => {
      if (rig.talking !== call) return
      let at = rig.ctx.currentTime + 0.06
      for (const [, offset, duration] of cues) {
        const source = rig.ctx.createBufferSource()
        source.buffer = buffer
        source.connect(rig.interphone)
        source.start(at, offset, duration)
        sources.push(source)
        at += duration + 0.07
      }
      rig.spokenId = message.id
      sources.at(-1).onended = () => {
        if (rig.talking === call) rig.talking = null
      }
    })
    .catch(() => {
      if (rig.talking === call) {
        rig.stopVoice()
        rig.readLocal(message)
      }
    })
}
