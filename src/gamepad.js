// W3C standard layout. Analog curves retain fine control near center.
function axis(value = 0) {
  const rescaled = Math.max(0, Math.abs(value) - 0.16) / 0.84
  return Math.sign(value) * rescaled * rescaled
}
export class Controller {
  last = []
  poll(pad) {
    const buttons = pad?.buttons || []
    const down = buttons.map((b) => b.pressed)
    const edge = (i) => down[i] && !this.last[i]
    const press = []
    for (const [index, key] of [
      'Space',
      'E',
      'F',
      'V',
      'A',
      'D',
      'O',
      'Space',
      'M',
      'Escape',
      'C',
      'H',
      'R',
      'T',
      'Prev',
      'Next',
    ].entries()) {
      if (edge(index)) press.push(key)
    }
    this.last = down
    const [x, y, a, b] = (pad?.axes || []).map(axis)
    return { steer: x || 0, drive: -y || 0, turn: a || 0, lift: -b || 0, press, run: !!down[10] }
  }
}
