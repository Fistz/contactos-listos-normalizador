/**
 * La entrada para Node: todo lo de index.ts y `cargarEnacom()`, que lee del disco la copia de
 * ENACOM que viene en el paquete.
 *
 * Está aparte porque en el navegador no hay disco: si index.ts importara `node:fs`, ninguna
 * página web podría usar el paquete.
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { enacomDesdeJson } from './enacom.ts'
import type { EnacomData } from './types.ts'

export * from './index.ts'

/** La copia de ENACOM que viene en el paquete, lista para `normalizePhone`. */
export function cargarEnacom(): EnacomData {
  const ruta = createRequire(import.meta.url).resolve(
    'contactos-listos-normalizador/datos/enacom_lookup.json',
  )
  return enacomDesdeJson(JSON.parse(readFileSync(ruta, 'utf8')))
}
