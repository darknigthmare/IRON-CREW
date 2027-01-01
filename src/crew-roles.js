export const ROLES = ['driver', 'gunner', 'loader', 'commander']
const AUTOMATIC_ROLES = ROLES.filter((role) => role !== 'loader')

export function rolesFor(vehicle = 'belier') {
  if (vehicle === 'belier') return ROLES
  return vehicle === 'belierA' ? AUTOMATIC_ROLES : []
}

// Raccourcis, libellés tactiles et actions réseau partagent la même commande.
export function ordersFor(s, crew = {}) {
  const orders = []
  if (!crew.driver) orders.push(s.slow ? ['L', 'Allure normale', 'resume'] : ['L', 'Ralentir', 'slow'])
  if (!crew.gunner)
    orders.push(s.holdFire ? ['X', 'Autoriser le tir', 'freeFire'] : ['X', 'Suspendre le tir', 'holdFire'])
  return orders.concat(passageOrders(s, crew))
}

export function passageOrders(s, crew = {}) {
  if (crew.driver || s.passage?.choice !== 'ask') return []
  return [
    ['J', 'Attends', 'waitPassage'],
    ['K', 'Cherche un passage', 'seekPassage'],
  ]
}
