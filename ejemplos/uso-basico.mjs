/**
 * Ejemplo mínimo en Node, igual a como lo usa quien lo instala. Desde la raíz del repo, después
 * de `npm install` (que compila la librería en dist/), con uno o más teléfonos:
 *
 *   node ejemplos/uso-basico.mjs "(011) 4344-3600"
 */
import { cargarEnacom, normalizePhone } from 'contactos-listos-normalizador/node'

const telefonos = process.argv.slice(2)
if (telefonos.length === 0) {
  console.error('Uso: node ejemplos/uso-basico.mjs "<teléfono>" ["<teléfono>" ...]')
  process.exit(1)
}

const { indLookup, indbloqData } = cargarEnacom()

for (const crudo of telefonos) {
  const r = normalizePhone(crudo, indLookup, indbloqData)
  console.log(crudo, '→', {
    e164: r.e164,
    tipo: r.tipo,
    localidad: r.localidad,
    certeza: r.certeza,
    avisos: r.avisos.map((a) => a.codigo),
  })
}
