// WebGL 2 ne publie pas la VRAM du pilote. Comptage local des capacités demandées
// au contexte de mesure, indépendamment du cache disque et des compteurs Three.js.
const formatBytes = {
  1: 'R8 R8_SNORM R8I R8UI RED ALPHA LUMINANCE STENCIL_INDEX8',
  2: 'RG8 RG8_SNORM RG8I RG8UI R16F R16I R16UI RGB565 RGBA4 RGB5_A1 DEPTH_COMPONENT16 LUMINANCE_ALPHA RG',
  3: 'RGB RGB8 RGB8_SNORM RGB8I RGB8UI SRGB8 DEPTH_COMPONENT24',
  4: 'RGBA RGBA8 RGBA8_SNORM SRGB8_ALPHA8 RGBA8I RGBA8UI RGB10_A2 RGB10_A2UI R32F R32I R32UI RG16F RG16I RG16UI R11F_G11F_B10F RGB9_E5 DEPTH_COMPONENT32F DEPTH24_STENCIL8 DEPTH_STENCIL',
  6: 'RGB16F RGB16I RGB16UI',
  8: 'RGBA16F RGBA16I RGBA16UI RG32F RG32I RG32UI DEPTH32F_STENCIL8',
  12: 'RGB32F RGB32I RGB32UI',
  16: 'RGBA32F RGBA32I RGBA32UI',
}
export function mipBytes(bytes, w, h, layers = 1, levels = 1, volume = false) {
  let size = 0
  for (let level = 0; level < levels; level++) {
    size += w * h * layers * bytes
    w = Math.max(1, w >> 1)
    h = Math.max(1, h >> 1)
    if (volume) layers = Math.max(1, layers >> 1)
  }
  return size
}

export function estimateMemory(gl) {
  const formats = new Map()
  for (const [bytes, entries] of Object.entries(formatBytes)) {
    for (const name of entries.split(' ')) if (gl[name] !== undefined) formats.set(gl[name], Number(bytes))
  }
  const allocations = new Map()
  const sizes = { buffers: 0, textures: 0, renderbuffers: 0 }
  let peakBytes = 0,
    unknown = 0
  function reserve(object, kind, size, key = 0) {
    if (!object) return
    let entries = allocations.get(object)
    if (!entries) {
      entries = new Map()
      allocations.set(object, entries)
    }
    sizes[kind] -= entries.get(key) ?? 0
    entries.set(key, size)
    sizes[kind] += size
    peakBytes = Math.max(peakBytes, sizes.buffers + sizes.textures + sizes.renderbuffers)
  }
  function release(kind, object) {
    const entries = allocations.get(object)
    if (!entries) return
    for (const size of entries.values()) sizes[kind] -= size
    allocations.delete(object)
  }
  function bytes(format) {
    if (!formats.has(format)) unknown++
    return formats.get(format) ?? 4
  }
  const restore = []
  function tap(name, listener) {
    const initial = gl[name]
    if (typeof initial !== 'function') return
    const own = Object.hasOwn(gl, name)
    gl[name] = function (...args) {
      const value = initial.apply(gl, args)
      listener(...args)
      return value
    }
    restore.push(() => {
      if (own) gl[name] = initial
      else delete gl[name]
    })
  }
  const buffers = new Map()
  const arrays = new Map()
  let vao = null
  tap('bindVertexArray', (object) => {
    vao = object
  })
  tap('deleteVertexArray', (object) => arrays.delete(object))
  tap('bindBuffer', (target, object) => {
    if (target === gl.ELEMENT_ARRAY_BUFFER) arrays.set(vao, object)
    else buffers.set(target, object)
  })
  tap('bufferData', (target, data, usage, offset = 0, length = 0) => {
    const object = target === gl.ELEMENT_ARRAY_BUFFER ? arrays.get(vao) : buffers.get(target)
    const stride = data?.BYTES_PER_ELEMENT ?? 1
    const size =
      typeof data === 'number' ? data : length ? stride * length : (data?.byteLength ?? 0) - offset * stride
    reserve(object, 'buffers', Math.max(0, size))
  })
  tap('deleteBuffer', (object) => release('buffers', object))
  let unit = gl.TEXTURE0
  const textures = new Map()
  const texture = (target) => textures.get(unit * 65536 + target)
  tap('activeTexture', (id) => {
    unit = id
  })
  tap('bindTexture', (target, object) => textures.set(unit * 65536 + target, object))
  tap('texStorage2D', (target, levels, format, w, h) => {
    reserve(
      texture(target),
      'textures',
      mipBytes(bytes(format), w, h, target === gl.TEXTURE_CUBE_MAP ? 6 : 1, levels),
    )
  })
  tap('texStorage3D', (target, levels, format, w, h, d) => {
    reserve(texture(target), 'textures', mipBytes(bytes(format), w, h, d, levels, target === gl.TEXTURE_3D))
  })
  tap('texImage2D', (target, level, format, w, h, source, ...extra) => {
    if (!extra.length) {
      w = source?.width
      h = source?.height
    }
    const face = target >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && target <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z
    if (w && h)
      reserve(
        texture(face ? gl.TEXTURE_CUBE_MAP : target),
        'textures',
        w * h * bytes(format),
        target * 256 + level,
      )
  })
  tap('texImage3D', (target, level, format, w, h, d) =>
    reserve(texture(target), 'textures', w * h * d * bytes(format), level),
  )
  tap('deleteTexture', (object) => release('textures', object))
  let renderbuffer
  tap('bindRenderbuffer', (target, object) => {
    renderbuffer = object
  })
  tap('renderbufferStorage', (target, format, w, h) =>
    reserve(renderbuffer, 'renderbuffers', bytes(format) * w * h),
  )
  tap('renderbufferStorageMultisample', (target, samples, format, w, h) =>
    reserve(renderbuffer, 'renderbuffers', bytes(format) * w * h * Math.max(1, samples)),
  )
  tap('deleteRenderbuffer', (object) => release('renderbuffers', object))
  return {
    snapshot() {
      return { ...sizes, peakBytes, unknownFormats: unknown }
    },
    close() {
      for (const undo of restore) undo()
      allocations.clear()
      buffers.clear()
      textures.clear()
      arrays.clear()
    },
  }
}
