// SVG line art and the cut metal wordmark drawn for IRON CREW.
const icons = {
  museum: '<path d="m2 8 10-6 10 6zM4 10v9m5-9v9m6-9v9m5-9v9M2 22h20"/>',
  career: '<path d="M5 3h14v18l-7-4-7 4zM9 8h6m-6 4h6"/>',
  medal: '<circle cx="12" cy="15" r="6"/><path d="M8 10 3 2h6l4 7m3 1 5-8h-6l-3 5"/>',
  edit: '<path d="m4 15 13-13 5 5-13 13-6 1zM14 5l5 5M3 21h18"/>',
  photo: '<path d="M2 7h5l2-3h6l2 3h5v13H2z"/><circle cx="12" cy="13" r="4"/>',
  replay: '<path d="m6 3-4 5 6 1M3 8a9 9 0 1 1 0 8m7-8 6 4-6 4z"/>',
  solo: '<path fill="currentColor" stroke="none" d="M5 2.8a1 1 0 0 1 1.5-.85l15 9.2a1 1 0 0 1 0 1.7l-15 9.2A1 1 0 0 1 5 21.2Z"/>',
  crew: '<circle cx="9" cy="7" r="4"/><path d="M1 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2M16 3.4a4 4 0 0 1 0 7.3M18.5 14.5Q23 15.5 23 19v2"/>',
  aim: '<circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="1"/>',
  garage: '<path d="M2 21V8L12 3l10 5v13M6 21V11h12v10M6 15h12M6 19h12"/>',
  settings:
    '<path d="m9.7 2-.6 2.4-2.2 1.3-2.4-.6-2.2 4 1.8 1.7v2.5L2.3 15l2.2 4 2.4-.6 2.2 1.2.6 2.4h4.6l.6-2.4 2.2-1.2 2.4.6 2.2-4-1.8-1.7v-2.5L21.7 9l-2.2-4-2.4.7-2.2-1.3-.6-2.4Z"/><circle cx="12" cy="12" r="3.5"/>',
  volume: '<path d="M3 9v6h4l5 4V5L7 9zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M2 9v6h4l5 4V5L6 9zm14 0 6 6m-6 0 6-6"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/>',
  shrink: '<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
  next: '<path d="m5 5 6 7-6 7m8-14 6 7-6 7"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  back: '<path d="M21 12H3m8-8-8 8 8 8"/>',
  map: '<path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15"/>',
  pause: '<path stroke-width="4" d="M8 4v16m8-16v16"/>',
  driver: '<circle cx="12" cy="12" r="10"/><path d="M2 10h20M12 22v-8l-8-4m8 4 8-4"/>',
  commander: '<path d="m2 6 10 6 10-6v4l-10 6-10-6zm0 8 10 6 10-6M12 3v5m-2.5-2.5h5"/>',
  loader: '<path d="M4 20V8l3-6 3 6v12zm10 0V8l3-6 3 6v12zM4 9h6m4 0h6M3 22h8m2 0h8"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  close: '<path d="M5 5l14 14m0-14L5 19"/>',
}
export const icon = (name) =>
  `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round">${icons[name === 'gunner' ? 'aim' : name]}</svg>`

export const tankIcon = `<svg class="profile" viewBox="0 0 110 44" fill="currentColor" aria-hidden="true">
  <path d="M8 24h11l3-5 7-1-2-4 4-5h13l1-4h13v3h-5v2l15 3 6 3 7-1 1 1h25v3H81l-2 1h-9l-5 3h16l10 4-1 3H4l-2-3Z"/>
  <path d="M9 31h77l-9 10H20ZM41 11 39 1h1l2 10m-9 0L31 2l3 9"/>
  <path fill="none" stroke="#151717" stroke-width="1.5" d="M10 31h74m-60 1a4 4 0 1 0 1 0m9 0a4 4 0 1 0 1 0m9 0a4 4 0 1 0 1 0m9 0a4 4 0 1 0 1 0m9 0a4 4 0 1 0 1 0m9 0a4 4 0 1 0 1 0"/>
</svg>`

const letters = {
  I: [23, 'M0 0H23V100H0Z'],
  R: [57, 'M0 0H45L55 10V49L46 58L57 100H34L24 60H20V100H0ZM20 17V43H32L34 41V19L32 17Z'],
  O: [56, 'M0 11L11 0H45L56 11V89L45 100H11L0 89ZM21 20V80L24 83H32L35 80V20L32 17H24Z'],
  N: [59, 'M0 0H21L41 58L39 0H59V100H38L18 43L20 100H0Z'],
  C: [55, 'M0 11L11 0H44L55 11V37H34V20L31 17H24L21 20V80L24 83H31L34 80V62H55V89L44 100H11L0 89Z'],
  E: [47, 'M0 0H47V18H21V40H43V58H21V82H47V100H0Z'],
  W: [83, 'M0 0H21L26 65L34 0H50L58 65L63 0H83L71 100H48L41 48L34 100H12Z'],
}
export function wordmark() {
  let x = 0
  let paths = ''
  for (const char of 'IRON CREW') {
    if (char === ' ') {
      x += 16
      continue
    }
    const [width, d] = letters[char]
    paths += `<path fill-rule="evenodd" transform="translate(${x} 0)" d="${d}"/>`
    x += width + 5
  }
  return `<svg role="img" aria-label="Iron Crew" viewBox="0 0 ${x - 5} 100" fill="currentColor">
    <defs><mask id="cuts"><path fill="white" d="M0 0H500V100H0Z"/>
    <path stroke="black" stroke-width="3" d="M56 0v18m0 24v18M118 0v18m0 64v18m201-100v18m0 24v18"/></mask></defs>
    <g mask="url(#cuts)">${paths}</g></svg>`
}

// A tiled, lightly worn ink mask at the native display pixel density.
export function ink() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 384
  const ctx = tile.getContext('2d')
  ctx.fillRect(0, 0, 384, 384)
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 7500; i++) {
    const x = Math.random() * 384,
      y = Math.random() * 384
    ctx.globalAlpha = Math.random() ** 2 * 0.88
    ctx.fillRect(x, y, Math.random() * 1.7, Math.random() * 1.9)
    if (i % 60 === 0)
      for (let j = 0; j < 20; j++)
        ctx.fillRect(x + Math.random() * 7, y + Math.random() * 5, Math.random() * 2, Math.random())
  }
  document.documentElement.style.setProperty('--ink', 'url(' + tile.toDataURL() + ')')
}

export function sparks(canvas) {
  const ctx = canvas.getContext('2d')
  const sparks = Array.from({ length: 68 }, () => [Math.random(), Math.random(), Math.random()])
  let last = 0
  function frame(t) {
    requestAnimationFrame(frame)
    if (t - last < 32 || !canvas.offsetWidth || document.hidden) return
    last = t
    const w = (canvas.width = innerWidth),
      h = (canvas.height = innerHeight)
    for (const [seed, phase, scale] of sparks) {
      const age = (phase + (t * (scale + 0.4)) / 17000) % 1
      const x = (seed - 0.23 * age) * w,
        y = h * (1.07 - age * (0.2 + 0.65 * seed)) + Math.sin(age * 13 + seed) * 9
      ctx.globalAlpha = Math.sin(age * Math.PI) * scale * 0.95
      ctx.strokeStyle = '#ffae4d'
      ctx.shadowColor = '#ff6a00'
      ctx.shadowBlur = 4
      ctx.lineWidth = 1.6 * scale
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + scale * 4, y + 1.6)
      ctx.stroke()
    }
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(frame)
}
