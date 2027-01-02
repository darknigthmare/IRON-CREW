// Avant les tests. Sans Git LFS, les modèles du musée sont de simples pointeurs
// texte et 36 contrôles échouent avec des erreurs de lecture peu explicites.
import { open, readdir } from 'node:fs/promises'

const dir = new URL('../public/models/', import.meta.url)
const pointers = []
for (const name of (await readdir(dir)).filter((file) => file.endsWith('.glb'))) {
  const file = await open(new URL(name, dir))
  const { buffer } = await file.read(Buffer.alloc(4), 0, 4, 0)
  await file.close()
  if (buffer.toString('latin1') !== 'glTF') pointers.push(name)
}
if (pointers.length)
  console.warn(
    '\n⚠ ' +
      pointers.length +
      ' modèles non téléchargés. Lancez « git lfs pull » avant de lire le résultat des tests du musée.\n',
  )
