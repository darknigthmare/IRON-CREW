import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import catalog from '../assets/vehicles/catalog.json'
import { icon } from './art.js'
import './museum.css'

const escapeText = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const searchKey = (value) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 4 })
const views = { orbit: 'Orbite', front: 'Face', profile: 'Profil', top: 'Dessus', rear: 'Arrière' }
const angles = {
  orbit: [1, 0.43, -0.69],
  front: [0, 0, -1],
  profile: [1, 0, 0],
  top: [0, 1, 0.00001],
  rear: [0, 0, 1],
}
const vector = (...args) => new T.Vector3(...args)
const ids = (index) => String(index + 1).padStart(2, '0')
const locationLabel = {
  hull: 'Caisse',
  turret: 'Tourelle',
  cab: 'Cabine',
  sponson: 'Casemate latérale',
  casemate: 'Casemate',
  left: 'à gauche',
  right: 'à droite',
  center: 'dans l’axe',
  front: 'à l’avant',
  rear: 'à l’arrière',
}
const unknown = '<span class="mu-unknown">Inconnu</span>'
const measured = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const directions = [
  'Avant',
  'Avant droit',
  'Droite',
  'Arrière droit',
  'Arrière',
  'Arrière gauche',
  'Gauche',
  'Avant gauche',
]

function list(value) {
  return [value]
    .flat()
    .filter((item) => typeof item === 'string' && item.trim())
    .map((item) => `<p>${escapeText(item)}</p>`)
    .join('')
}

function sheet(item) {
  const d = item.dimensions
  const rows = [
    ['Longueur de caisse', d.lengthHull],
    ['Longueur hors tout', d.lengthOverall],
    [d.widthWithSkirts ? 'Largeur sans jupes' : 'Largeur', d.width],
    ...(d.widthWithSkirts ? [['Largeur avec jupes', d.widthWithSkirts]] : []),
    ['Hauteur', d.height],
    ['Masse', item.massTonnes, 't'],
    ['Équipage', item.crew.length, 'pers.'],
  ]
  return `<h3>Mesures publiées</h3>
    <dl>${rows.map(([key, value, unit = 'm']) => `<div><dt>${key}</dt><dd>${Number(value) > 0 ? number.format(value) + ' ' + unit : unknown}</dd></div>`).join('')}</dl>
    <details class="mu-measures" hidden>
      <summary>Comparer au modèle 3D</summary>
      <p>Encombrement extérieur en mètres, accessoires compris. Le modèle a été ajusté séparément sur chaque axe documenté.</p>
      <table><thead><tr><th>Axe</th><th>Fiche</th><th>Modèle</th></tr></thead>
        <tbody>${[
          ['Hors tout', d.lengthOverall, 'z'],
          [d.widthWithSkirts ? 'Avec jupes' : 'Largeur', d.widthWithSkirts ?? d.width, 'x'],
          ['Hauteur', d.height, 'y'],
        ]
          .map(
            ([label, value, axis]) =>
              `<tr><th scope="row">${label}</th><td>${Number(value) > 0 ? number.format(value) : '—'}</td><td data-measure="${axis}"></td></tr>`,
          )
          .join('')}</tbody></table>
      <p>Cet ajustement ne valide ni la forme des surfaces ni les dimensions intérieures. Les postes restent estimés.</p>
    </details>
    <h3>Extérieur</h3>${list(item.exteriorNotes) || unknown}
    <h3>Aménagement intérieur</h3>${list(item.interiorNotes) || unknown}
    <h3>À vérifier</h3>${list(item.unknowns) || '<p>La position des postes reste approximative.</p>'}
    <button class="mu-text" data-tab="sources">Voir les sources ${icon('next')}</button>`
}

function references(item) {
  return `<h3>Références</h3>
    <p>Les mesures proviennent des publications ci-dessous. La géométrie et les positions de caméra restent des estimations.</p>
    ${
      item.sources
        .map((source) => {
          const title = escapeText(source.title || source.publisher)
          const linked = /^https?:\/\//i.test(source.url)
            ? `<a href="${escapeText(source.url)}" rel="noopener noreferrer" target="_blank">${title} ↗</a>`
            : title
          const photo = /^https?:\/\//i.test(source.photoUrl)
            ? `<a href="${escapeText(source.photoUrl)}" rel="noopener noreferrer" target="_blank">Illustration de référence ↗</a>${list(source.photoNote)}`
            : ''
          return `<article><small>${escapeText(source.publisher)}</small>${linked}${list(source.note)}${photo}
        ${source.accessed ? `<small>Consulté le ${escapeText(source.accessed)}</small>` : ''}</article>`
        })
        .join('') || '<p>Aucune source associée.</p>'
    }`
}

function seats(item) {
  return `<h3>Postes d’équipage · ${item.crew.length}</h3>
    <p>Sélectionnez un poste ici ou sur la coupe. Faites glisser la vue pour regarder autour de vous.</p>
    <p class="mu-caution">Sièges et points de vue estimés. Les volumes d’étude ne reproduisent pas les instruments.</p>
    ${item.crew
      .map(
        (seat, index) => `<button data-seat="${index}" disabled>
      <i>${ids(index)}</i><span>${escapeText(seat.label)}<small>${escapeText(
        [seat.compartment, seat.side]
          .filter(Boolean)
          .map((key) => locationLabel[key] || key)
          .join(' · '),
      )}</small></span>${icon('aim')}</button>`,
      )
      .join('')}
    <button class="mu-text" data-view="orbit">Retour en orbite ${icon('next')}</button>`
}

function filters(key, caption) {
  const values = [...new Set(catalog.map((v) => v[key]))]
  if (key === 'country') values.sort((a, b) => a.localeCompare(b, 'fr'))
  return `<select name="${key}" aria-label="${caption}"><option value="">${caption}</option>${values.map((v) => `<option>${escapeText(v)}</option>`).join('')}</select>`
}

function layout() {
  return `<header>
    <button data-m="exit" aria-label="Retour au menu">${icon('back')}<span>Menu</span></button>
    <strong id="mu-title"><i class="slash"></i>Musée des blindés</strong>
    <button data-m="collection" aria-expanded="false">Collection</button>
    <button data-m="record" aria-expanded="false">Fiche</button>
    <span class="mu-brand">IRON CREW &nbsp; / &nbsp; ARCHIVES</span>
  </header>
  <div class="mu-stage">
    <div class="mu-heading">
      <button data-m="previous" aria-label="Véhicule précédent">‹</button>
      <div aria-live="polite"><small class="mu-origin"></small><h2></h2></div>
      <button data-m="next" aria-label="Véhicule suivant">›</button>
    </div>
    <div class="mu-space">
      <canvas tabindex="0" aria-label="Modèle 3D. Faites glisser pour tourner, utilisez la molette ou pincez pour zoomer."></canvas>
      <div class="mu-loading" role="status"><span></span><button hidden data-m="retry">Réessayer</button></div>
      <span class="mu-scale" hidden></span>
      <span class="mu-gaze" hidden></span>
      <div class="mu-zoom">
        <button data-m="in" aria-label="Zoom avant">${icon('plus')}</button>
        <button data-m="out" aria-label="Zoom arrière">−</button>
        <button data-m="fit" title="Recadrer" aria-label="Recadrer">${icon('expand')}</button>
      </div>
    </div>
    <div class="mu-controls">
      <div class="mu-presets">${Object.entries(views)
        .map(([v, label]) => `<button data-view="${v}">${label}</button>`)
        .join('')}</div>
      <div class="mu-options">
        <button data-m="cut"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="icon" aria-hidden="true"><path d="M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/></svg>Coupe</button>
        <button data-m="human" title="Silhouette humaine de 1,75 m"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="icon" aria-hidden="true"><circle cx="10" cy="4" r="2"/><path d="M5 15V9q5-4 10 0v6M8 11v11m4-11v11M20 2v20m-2-20h4m-4 20h4"/></svg>1,75 m</button>
        <button data-m="crew">${icon('crew')}<span>Postes</span></button>
      </div>
      <span class="mu-status">Étude 3D · intérieurs à relever</span>
    </div>
  </div>
  <button class="mu-scrim" data-m="dismiss" aria-label="Fermer le volet" tabindex="-1"></button>
  <aside class="mu-collection" aria-label="Collection">
    <div class="mu-filter">
      <h3>Collection <output></output><button aria-label="Fermer la collection" data-m="dismiss">${icon('close')}</button></h3>
      <label><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="M15 15l6 6"/></svg>
        <input type="search" aria-label="Rechercher un véhicule" placeholder="Rechercher un blindé" autocomplete="off"></label>
      ${filters('era', 'Toutes les époques')}${filters('country', 'Tous les pays')}
    </div>
    <div class="mu-list"></div>
  </aside>
  <aside class="mu-record" aria-label="Fiche du véhicule">
    <div class="mu-tabs">
      <button data-tab="sheet">Fiche</button><button data-tab="seats">Postes</button><button data-tab="sources">Sources</button>
      <button aria-label="Fermer la fiche" data-m="dismiss">${icon('close')}</button>
    </div>
    <div class="mu-content"></div>
  </aside>`
}

// A studio floor with one-metre lines. Alpha falls away toward the edges,
// leaving the gradient behind the model visible at shallow viewing angles.
function studio(scene, soft) {
  scene.add(new T.HemisphereLight(0xfffaf0, 0x948f80, soft ? 1.86 : 1.3))
  const key = new T.DirectionalLight(0xffe6bc, 2.52)
  key.position.set(6, 10, -4)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.1, far: 35 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.setScalar(soft ? 1024 : 1536)
  key.shadow.normalBias = 0.012
  key.shadow.bias = -0.00014
  const edge = new T.DirectionalLight(0xdce9ff, 2.65)
  edge.position.set(-4, 4, 7)
  const fill = new T.PointLight(0xfff0d7, 0, 3.8, 1.22)
  const bounce = new T.DirectionalLight(0xebf1ff, soft ? 1.18 : 0.58)
  bounce.position.set(6, 1, 7)
  scene.add(key, edge, fill, bounce)
  const floor = new T.Group()
  const shadow = new T.Mesh(
    new T.PlaneGeometry(34, 34),
    new T.ShadowMaterial({ opacity: 0.53, depthWrite: false }),
  )
  shadow.receiveShadow = true
  shadow.rotation.x = -Math.PI / 2
  floor.add(shadow)
  // High-frequency ticks along the principal axes divide metres into tenths.
  const grid = new T.Mesh(
    new T.PlaneGeometry(36, 36),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;
      vec2 lines(vec2 q){
        vec2 d=max(fwidth(q),vec2(.0001));
        return (1.-smoothstep(vec2(.0),vec2(.95),abs(fract(q+.5)-.5)/d))*(1.-smoothstep(vec2(.05),vec2(.3),d));
      }
      void main(){
        vec2 g=lines(p);
        vec2 ticks=lines(p*10.)*(1.-smoothstep(vec2(.07),vec2(.085),abs(p.yx)));
        float strength=max(max(g.x,g.y)*.14,max(ticks.x,ticks.y)*.52);
        gl_FragColor=vec4(.8,.79,.64,strength*(1.-smoothstep(4.,12.,length(p))));
        #include <colorspace_fragment>
      }`,
    }),
  )
  grid.rotation.x = -Math.PI / 2
  floor.add(grid)
  floor.position.y = -0.008
  scene.add(floor)
  return { floor, fill }
}

// Neutral 1.75 m mannequin used only as a visual reference.
function silhouette() {
  const group = new T.Group()
  const material = new T.MeshStandardMaterial({ color: 0xcfa560, roughness: 0.74 })
  const oval = new T.SphereGeometry(1, 16, 12)
  function part(x, y, z, w, h, d, angle = 0) {
    const piece = new T.Mesh(oval, material)
    piece.position.set(x, y, z)
    piece.scale.set(w, h, d)
    piece.rotation.z = angle
    piece.castShadow = true
    group.add(piece)
  }
  part(0, 1.63, 0, 0.098, 0.12, 0.105)
  part(0, 1.5, 0, 0.063, 0.117, 0.072)
  part(0, 1.3, 0, 0.209, 0.231, 0.132)
  part(0, 1.04, 0, 0.166, 0.233, 0.118)
  for (const s of [-1, 1]) {
    part(0.218 * s, 1.27, 0, 0.066, 0.213, 0.071, s * 0.17)
    part(0.258 * s, 0.998, -0.018, 0.052, 0.171, 0.055)
    part(0.258 * s, 0.812, -0.035, 0.04, 0.092, 0.057)
    part(0.092 * s, 0.699, 0, 0.096, 0.313, 0.117, s * 0.06)
    part(0.11 * s, 0.282, 0.008, 0.072, 0.235, 0.08)
    part(0.11 * s, 0.06, -0.061, 0.071, 0.06, 0.147)
  }
  return group
}

function disposeTree(root) {
  if (!root) return
  const resources = new Set()
  root.traverse((node) => {
    if (node.geometry) resources.add(node.geometry)
    if (node.shadow) resources.add(node.shadow)
    if (node.isInstancedMesh) resources.add(node)
    if (!node.material) return
    for (const material of [node.material].flat()) {
      resources.add(material)
      for (const field of Object.values(material)) if (field?.isTexture) resources.add(field)
    }
  })
  for (const resource of resources) {
    resource.dispose()
    resource.source?.data?.close?.()
  }
  root.removeFromParent()
}

// Project per-mesh bounds rather than one box around the whole vehicle.
// This prevents a long barrel from leaving unnecessary empty space in orbit.
function projectedCorners(root) {
  const points = []
  root.updateMatrixWorld(true)
  root.traverseVisible((node) => {
    if (!node.isMesh) return
    const geometry = node.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    for (let i = 0; i < 8; i++) {
      points.push(
        vector(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(
          node.matrixWorld,
        ),
      )
    }
  })
  return points
}

// Include every vertex of visible exterior meshes and their node transforms.
// Projected camera framing uses faster local boxes, never these source values.
function exteriorBounds(root) {
  const box = new T.Box3()
  const point = vector()
  root.updateMatrixWorld(true)
  root.traverseVisible((node) => {
    if (!node.isMesh) return
    const position = node.geometry.attributes.position
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld)
      box.expandByPoint(point)
    }
  })
  return box
}

function viewer(canvas, redraw, contextMessage) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) throw Error('WebGL 2 indisponible')
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const soft = debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = soft ? T.BasicShadowMap : T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = soft ? 1.14 : 1.04
  const scene = new T.Scene()
  const { floor, fill } = studio(scene, soft)
  const human = silhouette()
  scene.add(human)
  let environment
  if (!soft && renderer.extensions.has('EXT_color_buffer_float')) {
    const studioRoom = new RoomEnvironment()
    const pmrem = new T.PMREMGenerator(renderer)
    environment = pmrem.fromScene(studioRoom, 0.05, 0.1, 100, { size: 64 })
    pmrem.dispose()
    studioRoom.dispose()
    scene.environment = environment.texture
    scene.environmentIntensity = 0.58
  }
  const orbit = new T.PerspectiveCamera(29, 1, 0.012, 140)
  const plan = new T.OrthographicCamera(-1, 1, 1, -1, 0.012, 140)
  const eye = new T.PerspectiveCamera(83, 1, 0.006, 60)
  let camera,
    controls,
    frame,
    vehicle,
    points,
    crew,
    hull,
    inside,
    fence,
    lost = false
  let width = 1,
    height = 1
  const state = { view: 'orbit', cut: false, human: false, seat: null }
  const scale = canvas.parentElement.querySelector('.mu-scale')
  const bearing = canvas.parentElement.querySelector('.mu-gaze')
  const markers = document.createElement('div')
  markers.className = 'mu-markers'
  canvas.after(markers)
  function projectSeats() {
    markers.hidden = camera === eye || !state.cut
    if (markers.hidden) return
    const visible = []
    for (const node of markers.children) {
      const socket = crew[Number(node.dataset.point)]
      const p = socket
        .clone()
        .add(vector(0, -0.32, 0))
        .project(camera)
      const x = ((p.x + 1) * width) / 2,
        y = ((1 - p.y) * height) / 2
      node.hidden =
        p.z > 1 ||
        p.z < -1 ||
        x < 15 ||
        x > width - 15 ||
        y < 15 ||
        y > height - 15 ||
        visible.some(([a, b]) => Math.hypot(x - a, y - b) < 30)
      if (!node.hidden) {
        node.style.left = x + 'px'
        node.style.top = y + 'px'
        visible.push([x, y])
      }
    }
  }
  const draw = () => {
    frame = null
    if (!vehicle || lost) return
    // OrbitControls can emit many pointer events per frame. Never queue
    // another frame on a busy software renderer. Idle exhibits consume no RAF.
    if (fence) {
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
        request()
        return
      }
      gl.deleteSync(fence)
      fence = null
    }
    bearing.hidden = camera !== eye
    if (camera === eye) {
      fill.position.copy(eye.position)
      const dir = camera.getWorldDirection(vector())
      const angle = Math.round((Math.atan2(dir.x, -dir.z) * 4) / Math.PI)
      bearing.textContent = 'Regard · ' + directions[(angle + 8) % 8]
    }
    renderer.render(scene, camera)
    if (soft) fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    projectSeats()
    scale.hidden = camera === eye
    if (!scale.hidden) {
      const ppm =
        (height * camera.projectionMatrix.elements[5]) / 2 / (camera === plan ? 1 : controls.getDistance())
      const unit =
        [5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01].find(
          (length) => ppm * length <= Math.min(width * 0.23, 150),
        ) ?? 0.01
      scale.style.width = Math.round(ppm * unit) + 'px'
      scale.textContent = unit < 1 ? Math.round(unit * 100) + ' cm' : unit + ' m'
    }
  }
  const request = () => {
    if (frame == null) frame = requestAnimationFrame(draw)
  }
  const shadow = () => {
    renderer.shadowMap.needsUpdate = true
  }
  function controlsFor(next) {
    controls?.dispose()
    camera = next
    camera.zoom = 1
    controls = new OrbitControls(camera, canvas)
    controls.addEventListener('change', request)
    controls.enablePan = camera !== eye
    controls.enableZoom = camera !== eye
    controls.enableRotate = camera !== plan
    controls.rotateSpeed = camera === eye ? -0.35 : 0.72
    controls.maxPolarAngle = camera === eye ? Math.PI - 0.002 : Math.PI * 0.505
    controls.minPolarAngle = 0.00001
    controls.minZoom = 0.42
    controls.maxZoom = 8
    controls.minDistance = 0.28
    controls.maxDistance = 92
  }
  function fit(view = state.view) {
    if (!vehicle) return
    state.view = view
    state.seat = null
    for (const group of inside) group.visible = state.cut
    for (const group of hull) group.visible = !state.cut
    floor.visible = true
    fill.intensity = 0
    human.visible = state.human
    controlsFor(view === 'orbit' ? orbit : plan)
    const direction = vector(...angles[view]).normalize()
    const right = vector(0, 1, 0).cross(direction).normalize()
    const up = direction.clone().cross(right)
    const basis = new T.Matrix4().makeBasis(right, up, direction)
    const inverse = basis.clone().transpose()
    const box = new T.Box3()
    const corners = state.cut ? projectedCorners(vehicle) : [...points]
    if (human.visible) corners.push(...projectedCorners(human))
    for (const p of corners) box.expandByPoint(p.clone().applyMatrix4(inverse))
    const center = box.getCenter(vector()).applyMatrix4(basis)
    const aspect = width / height
    let extent = 0.01
    const tan = Math.tan(T.MathUtils.degToRad(orbit.fov * 0.5))
    for (const p of corners) {
      const q = p.clone().sub(center)
      const radius = Math.max(Math.abs(q.dot(right)) / aspect, Math.abs(q.dot(up)))
      extent = Math.max(extent, radius * 1.17 + (camera === orbit ? q.dot(direction) * tan : 0))
    }
    const distance = camera === orbit ? extent / tan : 24
    Object.assign(plan, { left: -extent * aspect, right: extent * aspect, top: extent, bottom: -extent })
    camera.position.copy(center).addScaledVector(direction, distance)
    controls.target.copy(center)
    camera.updateProjectionMatrix()
    controls.update()
    shadow()
    request()
    redraw()
  }
  function sit(index) {
    const seat = crew?.[index]
    if (!seat) return
    controlsFor(eye)
    for (const group of inside) group.visible = true
    state.seat = index
    floor.visible = human.visible = false
    fill.intensity = 1.24
    eye.fov = 83
    eye.position.copy(seat)
    // Keep the pivot within a millimetre of the socket while looking around.
    // Seat studies contain no dashboard. In cutaway start by looking into
    // the compartment so even the forward-most socket shows another seat.
    const gaze = vector(0, -0.56, -1)
    if (state.cut) {
      const others = crew.filter((p) => p && p !== seat && p.distanceTo(seat) > 0.05)
      others.sort((a, b) => a.distanceToSquared(seat) - b.distanceToSquared(seat))
      if (others.length)
        gaze
          .copy(others[0])
          .sub(seat)
          .add(vector(0, -0.51, 0))
    }
    controls.target.copy(seat).addScaledVector(gaze.normalize(), 0.001)
    controls.minDistance = controls.maxDistance = 0.001
    eye.updateProjectionMatrix()
    controls.update()
    shadow()
    request()
    redraw()
  }
  function zoom(direction) {
    if (!vehicle) return
    if (camera === eye) eye.fov = T.MathUtils.clamp(eye.fov - direction * 9, 34, 105)
    else if (camera === orbit)
      camera.position
        .sub(controls.target)
        .multiplyScalar(1.25 ** -direction)
        .add(controls.target)
    else plan.zoom = T.MathUtils.clamp(plan.zoom * 1.25 ** direction, controls.minZoom, controls.maxZoom)
    camera.updateProjectionMatrix()
    controls.update()
    request()
  }
  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    renderer.setPixelRatio(
      soft
        ? Math.min(1, 820 / width)
        : Math.min(window.devicePixelRatio, 1.65, Math.sqrt(2350000 / (width * height))),
    )
    renderer.setSize(width, height, false)
    orbit.aspect = eye.aspect = width / height
    if (state.seat !== null) {
      eye.updateProjectionMatrix()
      request()
    } else fit()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  const events = new AbortController()
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault()
      lost = true
      fence = null
      contextMessage(true)
    },
    { signal: events.signal },
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false
      contextMessage(false)
      shadow()
      request()
    },
    { signal: events.signal },
  )
  function clear() {
    canvas.style.visibility = 'hidden'
    controls?.dispose()
    controls = null
    disposeTree(vehicle)
    vehicle = points = inside = hull = crew = null
    state.seat = null
    state.cut = false
    scale.hidden = bearing.hidden = true
    state.dimensions = null
    markers.replaceChildren()
  }
  return {
    state,
    fit,
    sit,
    zoom,
    clear,
    canSit: (i) => !!crew?.[i],
    canCut: () => !!inside?.length && !!hull.length,
    set(root, item) {
      vehicle = root
      scene.add(vehicle)
      root.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = node.receiveShadow = true
          if (node.material.map && !soft) node.material.map.anisotropy = 4
        }
      })
      inside = ['INTERIOR_LAYOUT', 'INTERIOR_TURRET']
        .map((name) => root.getObjectByName(name))
        .filter(Boolean)
      for (const group of inside) group.visible = false
      const box = exteriorBounds(root)
      state.dimensions = box.getSize(vector())
      if (box.isEmpty()) throw Error('Modèle vide')
      root.position.y -= box.min.y
      box.translate(vector(0, -box.min.y, 0))
      human.position.set(box.max.x + 0.61, 0, box.max.z + 0.48)
      points = projectedCorners(vehicle)
      hull = ['EXTERIOR_HULL', 'EXTERIOR_TURRET'].map((name) => root.getObjectByName(name)).filter(Boolean)
      crew = item.crew.map((seat) => root.getObjectByName('SOCKET_' + seat.role)?.getWorldPosition(vector()))
      crew.forEach((seat, index) => {
        if (!seat) return
        const mark = document.createElement('button')
        mark.dataset.point = index
        mark.textContent = ids(index)
        mark.title = item.crew[index].label
        mark.setAttribute('aria-label', 'Rejoindre le poste · ' + mark.title)
        markers.append(mark)
      })
      markers.hidden = true
      canvas.style.visibility = 'visible'
      fit('orbit')
    },
    cut() {
      state.cut = !state.cut
      for (const group of hull) group.visible = !state.cut
      if (state.seat === null) fit()
      else sit(state.seat)
    },
    toggleHuman() {
      state.human = !state.human
      fit()
    },
    dispose() {
      observer.disconnect()
      events.abort()
      cancelAnimationFrame(frame)
      if (fence) gl.deleteSync(fence)
      clear()
      disposeTree(scene)
      environment?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

export async function museum(close) {
  const previous = document.activeElement
  const root = document.createElement('section')
  root.id = 'museum'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-labelledby', 'mu-title')
  root.innerHTML = layout()
  document.body.append(root)
  const find = (s) => root.querySelector(s)
  const all = (s) => root.querySelectorAll(s)
  const action = (id) => find(`[data-m="${id}"]`)
  const canvas = find('canvas')
  const loading = find('.mu-loading')
  const content = find('.mu-content')
  const input = find('input')
  const era = find('[name="era"]')
  const country = find('[name="country"]')
  const loader = new GLTFLoader()
  const signals = new AbortController()
  let viewport,
    selection,
    request,
    visible,
    ready = false,
    tab = 'sheet'

  function message(text, retry = false) {
    loading.hidden = !text
    loading.querySelector('span').textContent = text
    action('retry').hidden = !retry
  }
  function update() {
    const state = viewport?.state
    const station = state?.seat != null ? selection.crew[state.seat] : null
    const measures = find('.mu-measures')
    if (measures && state?.dimensions) {
      measures.hidden = false
      for (const td of all('[data-measure]'))
        td.textContent = measured.format(state.dimensions[td.dataset.measure])
    }
    for (const button of all('[data-view]')) {
      button.disabled = !ready
      button.setAttribute('aria-pressed', String(!station && state?.view === button.dataset.view))
    }
    for (const button of all('.mu-zoom button')) button.disabled = !ready
    for (const button of all('[data-seat]')) {
      const index = Number(button.dataset.seat)
      button.disabled = !ready || !viewport.canSit(index)
      button.setAttribute('aria-pressed', String(state?.seat === index))
      button.title = ready && button.disabled ? 'Caméra indisponible pour ce poste' : ''
    }
    action('cut').disabled = !ready || !viewport.canCut()
    action('cut').setAttribute('aria-pressed', String(!!state?.cut))
    action('human').disabled = !ready || !!station
    action('human').setAttribute('aria-pressed', String(!!state?.human && !station))
    action('crew').querySelector('span').textContent = station ? 'Quitter le poste' : 'Postes'
    find('.mu-status').textContent = station
      ? station.label + ' · position estimée'
      : state?.cut
        ? 'Coupe d’étude · volumes approximatifs'
        : 'Étude 3D · intérieurs à relever'
  }
  function record(key) {
    tab = key
    for (const button of all('.mu-tabs [data-tab]'))
      button.setAttribute('aria-pressed', String(button.dataset.tab === tab))
    content.innerHTML = { sheet, seats, sources: references }[key](selection)
    content.scrollTop = 0
    update()
  }
  function drawer(key = '') {
    const on = key && getComputedStyle(action(key)).display !== 'none' ? key : ''
    root.dataset.drawer = on
    find('.mu-stage').inert = !!on
    find('.mu-collection').inert = on === 'record'
    find('.mu-record').inert = on === 'collection'
    for (const panel of ['collection', 'record'])
      action(panel).setAttribute('aria-expanded', String(on === panel))
    if (on === 'collection') input.focus({ preventScroll: true })
    if (on === 'record') find('.mu-tabs [aria-pressed=true]').focus({ preventScroll: true })
  }
  function highlight(scroll) {
    for (const button of all('[data-index]')) {
      const current = catalog[button.dataset.index] === selection
      button.setAttribute('aria-current', String(current))
      if (current && scroll) button.scrollIntoView({ block: 'nearest' })
    }
    action('previous').disabled = action('next').disabled = visible.length < 2
  }
  async function select(item, scroll = true) {
    selection = item
    highlight(scroll)
    request?.abort()
    request = new AbortController()
    const { signal } = request
    ready = false
    viewport?.clear()
    const [main, ...variant] = item.name.split(' · ')
    find('h2').innerHTML =
      escapeText(main) + (variant.length ? ` <span>${escapeText(variant.join(' · '))}</span>` : '')
    find('.mu-origin').textContent = [item.country, item.year, item.era].filter(Boolean).join('  ·  ')
    record(tab)
    if (!viewport) return
    message('Chargement du modèle…')
    const directory = import.meta.env.BASE_URL + 'models/'
    try {
      const url = window.ironCrewModels?.[item.id] || directory + encodeURIComponent(item.id) + '.glb'
      const response = await fetch(url, { signal })
      if (!response.ok) throw Error('HTTP ' + response.status)
      const binary = await response.arrayBuffer()
      if (signal.aborted) return
      const { scene } = await loader.parseAsync(binary, directory)
      // Parsing an embedded buffer is not interruptible. It can finish after
      // a new selection, or after the gallery has already closed.
      if (signal.aborted) {
        disposeTree(scene)
        return
      }
      viewport.set(scene, item)
      ready = true
      message('')
      update()
    } catch (error) {
      if (signal.aborted) return
      viewport.clear()
      console.warn('Musée', item.id, error)
      message('Impossible de charger le modèle. La fiche reste disponible.', true)
      update()
    }
  }
  function filter() {
    const key = searchKey(input.value)
    visible = catalog.filter(
      (item) =>
        (!era.value || era.value === item.era) &&
        (!country.value || country.value === item.country) &&
        searchKey([item.name, item.country, item.year, item.era].join(' ')).includes(key),
    )
    find('output').textContent = visible.length + ' / ' + catalog.length
    const results = find('.mu-list')
    results.innerHTML =
      visible
        .map((item) => {
          const i = catalog.indexOf(item)
          return `<button data-index="${i}"><i>${ids(i)}</i><span>${escapeText(item.name)}<small>${escapeText(item.country)}</small></span><time>${escapeText(item.year)}</time></button>`
        })
        .join('') ||
      '<div class="mu-empty">Aucun véhicule trouvé.<button class="mu-text" data-m="reset">Effacer les filtres</button></div>'
    results.scrollTop = 0
    if (visible.length && !visible.includes(selection)) select(visible[0], false)
    else highlight(false)
  }
  function step(delta) {
    if (visible.length < 2) return
    select(visible[(visible.indexOf(selection) + delta + visible.length) % visible.length])
  }
  function cleanup() {
    if (signals.signal.aborted) return
    signals.abort()
    request?.abort()
    viewport?.dispose()
    root.remove()
    if (previous?.isConnected) previous.focus({ preventScroll: true })
  }
  function exit() {
    cleanup()
    close()
  }
  function click(event) {
    const button = event.target.closest('button')
    if (!button || button.disabled) return
    const { m, index, tab: key, view, seat, point } = button.dataset
    if (index != null) {
      drawer()
      if (catalog[index] !== selection) select(catalog[index], false)
    }
    if (key) record(key)
    if (view) {
      drawer()
      viewport.fit(view)
    }
    if (seat != null || point != null) {
      drawer()
      if (point != null) record('seats')
      viewport.sit(Number(seat ?? point))
      canvas.focus({ preventScroll: true })
    }
    if (m === 'previous' || m === 'next') step(m === 'previous' ? -1 : 1)
    if (m === 'collection' || m === 'record') drawer(m === root.dataset.drawer ? '' : m)
    if (m === 'dismiss') drawer()
    if (m === 'reset') {
      input.value = country.value = era.value = ''
      filter()
    }
    if (m === 'exit') exit()
    if (m === 'in' || m === 'out') viewport.zoom(m === 'in' ? 1 : -1)
    if (m === 'cut') {
      viewport.cut()
      if (viewport.state.cut) record('seats')
    }
    if (m === 'human') viewport.toggleHuman()
    if (m === 'fit') viewport.state.seat == null ? viewport.fit() : viewport.sit(viewport.state.seat)
    if (m === 'crew') {
      if (viewport?.state.seat != null) viewport.fit('orbit')
      else {
        record('seats')
        drawer('record')
      }
    }
    if (m === 'retry') select(selection)
  }
  function keydown(event) {
    if (event.key === 'Escape') {
      event.stopImmediatePropagation()
      event.preventDefault()
      exit()
      return
    }
    if (event.key === 'Tab') {
      const focusable = [...all('button:enabled,input,select,a[href],canvas,summary')].filter(
        (el) => el.offsetWidth && el.tabIndex >= 0 && !el.closest('[inert]'),
      )
      const index = focusable.indexOf(document.activeElement)
      if (
        (event.shiftKey && index < 1) ||
        (!event.shiftKey && (index === focusable.length - 1 || index < 0))
      ) {
        event.preventDefault()
        focusable.at(event.shiftKey ? -1 : 0)?.focus()
      }
    }
    if (event.target.matches('input,select') || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') step(event.key === 'ArrowLeft' ? -1 : 1)
    if (event.key === '+' || event.key === '-') viewport?.zoom(event.key === '+' ? 1 : -1)
  }
  const opts = { signal: signals.signal }
  root.addEventListener('click', click, opts)
  input.addEventListener('input', filter, opts)
  for (const select of [country, era]) select.addEventListener('change', filter, opts)
  window.addEventListener('keydown', keydown, { ...opts, capture: true })
  window.addEventListener(
    'resize',
    () => {
      if (root.dataset.drawer) drawer(root.dataset.drawer)
    },
    opts,
  )
  action('exit').focus({ preventScroll: true })
  if (location.protocol === 'file:' && !window.ironCrewModels)
    message('Le musée 3D nécessite le serveur du jeu.')
  else
    try {
      viewport = viewer(canvas, update, (lost) =>
        message(lost ? 'Contexte graphique interrompu. Restauration en cours…' : ''),
      )
    } catch (error) {
      console.warn('Musée', error)
      message('WebGL 2 indisponible. Les fiches et les sources restent consultables.')
    }
  filter()
  return cleanup
}
