// Géométrie du Bélier fictif en mètres. Même plan local Y/Z des deux côtés.
// Le déplacement de la caisse est déjà amorti dans moveHull. En calculant le
// débattement par rapport à cette caisse, les appuis suivent le sol même en
// pause, en relecture ou après une reprise, indépendamment de la cadence GPU.
export const halfGauge = 1.445
export const shoeCount = 84
export const wheelRadius = 0.345
export const hubHeight = 0.414
export const armHeight = 0.49
export const endZ = 2.781
export const endHeight = 0.715
export const endRadius = 0.31
const standOff = 0.039
const rollingRadius = hubHeight - standOff
const armOffset = 0.365
export const armLength = Math.hypot(armOffset, armHeight - hubHeight)
export const axleZ = (i) => i * 0.826 - 2.065
export const pivotZ = (i) => axleZ(i) - armOffset
const reach = (lift) => Math.sqrt(armLength ** 2 - (armHeight - hubHeight - lift) ** 2)
const clamp = (lift) => Math.max(-0.145, Math.min(0.125, lift))

// L'axe de chaque roue décrit un arc autour de la fixation du bras.
// Projeter le point de contact dans le repère du terrain, puis corriger le
// déport longitudinal du bras et la composante latérale du roulis.
function displacement(s, m, height, x, i) {
  const wx = s.x + m[0] * x,
    wy = s.y + m[1] * x,
    wz = s.z + m[2] * x
  const normal = Math.max(0.1, m[5])
  let lift = 0
  for (let k = 0; k < 3; k++) {
    const z = pivotZ(i) + reach(lift)
    const ground = height(wx + m[8] * z + m[4] * lift, wz + m[10] * z + m[6] * lift)
    const next = clamp((ground - wy - m[9] * z) / normal)
    if (Math.abs(next - lift) < 0.0005) return next
    lift = next
  }
  return lift
}

const bendSamples = 8
const rimSamples = 24
const upperSamples = 20
const capacity = 1 + 5 * bendSamples + 2 * (bendSamples + 1 + rimSamples) + upperSamples

export class Suspension {
  constructor() {
    this.wheelY = new Float64Array(6).fill(hubHeight)
    this.wheelZ = Float64Array.from({ length: 6 }, (_, i) => axleZ(i))
    // Table de longueurs cumulées réutilisée pour les deux côtés du char.
    this.y = new Float64Array(capacity)
    this.z = new Float64Array(capacity)
    this.arc = new Float64Array(capacity)
    this.profile()
    this.pitch = this.length / shoeCount
  }

  sample(s, rotation, height, x) {
    for (let i = 0; i < 6; i++) {
      const lift = displacement(s, rotation, height, x, i)
      this.wheelY[i] = hubHeight + lift
      this.wheelZ[i] = pivotZ(i) + reach(lift)
    }
    this.profile()
  }

  append(z, y) {
    const i = this.size++
    this.y[i] = y
    this.z[i] = z
    if (i) this.arc[i] = this.arc[i - 1] + Math.hypot(z - this.z[i - 1], y - this.y[i - 1])
  }

  // Tangente extérieure commune entre galet mobile et roue d'extrémité fixe.
  // À l'avant, on parcourt la courbe en sens inverse pour fermer la boucle.
  end(sign) {
    const back = sign > 0
    const index = back ? 5 : 0
    const z = this.wheelZ[index],
      y = this.wheelY[index]
    const dz = endZ - sign * z,
      dy = endHeight - y
    const a = Math.atan2(dy, dz) + Math.asin((rollingRadius - endRadius) / Math.hypot(dz, dy))
    const total = rimSamples + bendSamples + 1
    for (let i = 1; i <= total; i++) {
      const j = back ? i : total - i
      if (j <= bendSamples) {
        const angle = (j * a) / bendSamples
        this.append(z + sign * rollingRadius * Math.sin(angle), y - rollingRadius * Math.cos(angle))
      } else {
        const angle = a + ((j - bendSamples - 1) * (Math.PI - a)) / rimSamples
        this.append(sign * (endZ + endRadius * Math.sin(angle)), endHeight - endRadius * Math.cos(angle))
      }
    }
  }

  profile() {
    this.size = 0
    this.append(this.wheelZ[0], this.wheelY[0] - rollingRadius)
    // Raccord horizontal au point bas de chaque roue. La flèche de retour
    // garde le brin supérieur à la hauteur des rouleaux de soutien.
    for (let i = 1; i < 6; i++) {
      for (let j = 1; j <= bendSamples; j++) {
        const t = j / bendSamples
        const rise = this.wheelY[i] - this.wheelY[i - 1]
        this.append(
          this.wheelZ[i - 1] + t * (this.wheelZ[i] - this.wheelZ[i - 1]),
          this.wheelY[i - 1] - rollingRadius + rise * t * t * (3 - 2 * t),
        )
      }
    }
    this.end(1)
    for (let i = 1; i <= upperSamples; i++) {
      const t = i / upperSamples
      this.append(endZ * (1 - 2 * t), endHeight + endRadius - 0.024 * Math.sin(Math.PI * t) ** 2)
    }
    this.end(-1)
    this.length = this.arc[this.size - 1]
  }

  // Dérouler les maillons depuis une course signée. Le pas de référence reste
  // fixe pour qu'une déformation de la boucle ne réindexe pas les patins après
  // plusieurs kilomètres. Deux patins voisins partagent l'axe de leur charnière.
  shoes(travel, x, start, strips) {
    const phase = (((travel / this.pitch - 0.5) % shoeCount) + shoeCount) % shoeCount
    const pitch = this.length / shoeCount
    let j = 1,
      prevY,
      prevZ
    for (let i = 0; i <= shoeCount; i++) {
      const distance = ((phase + i) % shoeCount) * pitch
      if (distance < this.arc[j - 1]) j = 1
      while (this.arc[j] < distance) j++
      const f = (distance - this.arc[j - 1]) / (this.arc[j] - this.arc[j - 1])
      const z = this.z[j - 1] + f * (this.z[j] - this.z[j - 1])
      const y = this.y[j - 1] + f * (this.y[j] - this.y[j - 1])
      if (i) strips.at(start + i - 1, x, (y + prevY) / 2, (z + prevZ) / 2, -Math.atan2(y - prevY, z - prevZ))
      prevY = y
      prevZ = z
    }
  }
}
