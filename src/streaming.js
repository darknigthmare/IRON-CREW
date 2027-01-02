// Résidence des textures du décor sur la carte graphique. Les canevas restent
// en mémoire centrale : une texture libérée revient sans nouveau téléchargement.
// L'avance évite d'envoyer un panneau à l'image même où il apparaît.
export const AHEAD = 90
export const BEHIND = 260
const LINGER = 4

const weight = ({ image }) => (image?.width && image?.height ? (image.width * image.height * 16) / 3 : 0)

export class Residency {
  cells = []
  users = new Map()
  resident = new Set()
  queue = []
  bytes = 0
  constructor(upload, budget = 1.5 * 2 ** 20) {
    this.upload = upload
    this.budget = budget
  }
  add(bounds, textures) {
    const cell = { bounds, textures: [...new Set(textures)], held: false, away: 0 }
    this.cells.push(cell)
    return cell
  }
  hold(cell) {
    cell.held = true
    cell.away = 0
    for (const texture of cell.textures) {
      this.users.set(texture, (this.users.get(texture) ?? 0) + 1)
      if (!this.resident.has(texture) && !this.queue.includes(texture)) this.queue.push(texture)
    }
  }
  release(cell) {
    cell.held = false
    for (const texture of cell.textures) {
      const left = this.users.get(texture) - 1
      if (left > 0) {
        this.users.set(texture, left)
        continue
      }
      this.users.delete(texture)
      const waiting = this.queue.indexOf(texture)
      if (waiting >= 0) this.queue.splice(waiting, 1)
      if (this.resident.delete(texture)) this.bytes -= weight(texture)
      texture.dispose()
    }
  }
  update(position, dt) {
    for (const cell of this.cells) {
      const range = cell.bounds.distanceToPoint(position)
      if (!cell.held) {
        if (range <= AHEAD) this.hold(cell)
      } else if (range > BEHIND) {
        // Un demi-tour ou une vue éloignée ne doit pas vider puis remplir.
        cell.away += dt
        if (cell.away >= LINGER) this.release(cell)
      } else cell.away = 0
    }
    // Toujours au moins une texture par image, puis dans la limite du budget.
    let spent = 0
    while (this.queue.length && (spent === 0 || spent + weight(this.queue[0]) <= this.budget)) {
      const texture = this.queue.shift()
      this.upload?.(texture)
      this.resident.add(texture)
      this.bytes += weight(texture)
      spent += weight(texture) || this.budget
    }
  }
}
