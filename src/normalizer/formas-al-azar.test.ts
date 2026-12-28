/**
 * Números al azar, escritos de muchas formas y leídos con la copia real de ENACOM.
 *
 * La mayoría de las pruebas usa bloques agregados (enacom-para-pruebas.ts), para no publicar
 * teléfonos que puedan ser de alguien. Esas pruebas no ven lo que pasa cuando el bloque no
 * existe en la copia real. Acá los números se arman al correr, así que no quedan escritos.
 *
 * La promesa que se controla: un número puede quedar sin leer, pero nunca sale otro número con
 * certeza Alta.
 */
import { describe, expect, test } from 'vitest'
import { digitos, entero, mulberry32 } from '../evaluacion/azar.ts'
import { copiaDelRepo } from './enacom-para-pruebas.ts'
import { normalizePhone } from './normalize.ts'

const { indLookup, indbloqData } = copiaDelRepo()
const CANTIDAD = 3_000

type Numero = { area: string; local: string }

/** "4x xx xx" o, si es impar, "4xx xx xx". */
const enPares = (local: string, separador: string) =>
  local.replace(/(?<=\d\d)(?=(?:\d\d)+$)/g, separador)

const FORMAS: Record<string, (a: string, l: string) => string> = {
  'con 0': (a, l) => `0${a} ${l}`,
  'sin 0': (a, l) => `${a} ${l}`,
  'todo pegado': (a, l) => `${a}${l}`,
  'pegado con 0': (a, l) => `0${a}${l}`,
  'con guiones': (a, l) => `0${a}-${l.slice(0, -4)}-${l.slice(-4)}`,
  'entre paréntesis': (a, l) => `(0${a}) ${l}`,
  'con +54': (a, l) => `+54 ${a} ${l}`,
  'con +54 9': (a, l) => `+54 9 ${a} ${l}`,
  'con +549 pegado': (a, l) => `+549${a}${l}`,
  'con 54 y 0': (a, l) => `54 0${a} ${l}`,
  'con 15': (a, l) => `0${a} 15 ${l}`,
  'con 15 pegado': (a, l) => `0${a}15${l}`,
  'con 15 adelante': (a, l) => `15 0${a} ${l}`,
  'con 9 adelante': (a, l) => `9 ${a} ${l}`,
  'con 9 después': (a, l) => `${a} 9 ${l}`,
  'característica repetida': (a, l) => `0${a} 0${a}${l}`,
  'un 0 de más': (a, l) => `0${a} 0${l}`,
  'característica atrás': (a, l) => `${l} 0${a}`,
  'atrás, entre paréntesis': (a, l) => `${l} (0${a})`,
  'atrás, entre paréntesis y sin 0': (a, l) => `${l} (${a})`,
  'atrás, entre paréntesis y pegada': (a, l) => `${l}(${a})`,
  // "911xxxx-0351" se escribe igual que "9 11 xxxx-0351", que está bien: no entra.
  'atrás, con guion': (a, l) => (a.length === 3 && l.startsWith('9') ? `${l} 0${a}` : `${l}-0${a}`),
  'de a pares': (a, l) => `0${a} ${enPares(l, ' ')}`,
  'con 15 y de a pares': (a, l) => `0${a} 15 ${enPares(l, ' ')}`,
  'con 15, de a pares y con guiones': (a, l) => `${a}-15-${enPares(l, '-')}`,
  'con 15, de a pares y con un horario': (a, l) => `0${a} 15 ${enPares(l, ' ')} de 9 a 18`,
  'con la barra adentro': (a, l) => `(0${a}) ${l.slice(0, -4)}/${l.slice(-4)}`,
  'con 15 y la barra adentro': (a, l) => `${a} 15 ${l.slice(0, -4)}/${l.slice(-4)}`,
  'con barra': (a, l) => `0${a}/${l}`,
  'con barra y un texto a cada lado': (a, l) => `Cel: ${a}/${l} (Juan)`,
  'con un texto adelante, +54 y otro atrás': (a, l) =>
    `Tel 1: +54 ${a} ${l.slice(0, -4)}-${l.slice(-4)} casa`,
  'con un horario': (a, l) => `0${a} ${l} de 9 a 18`,
  'con +549 y un horario': (a, l) => `+549${a}${l} 9 a 18 hs`,
  'con 24 hs': (a, l) => `${a}${l} 24 hs`,
  'con un domicilio': (a, l) => `0${a} ${l} depto 4 B 2`,
  'sin característica y con un horario': (_a, l) => `${l} de 9 a 18`,
  'con un texto adelante': (a, l) => `Tel 1: 0${a} ${l}`,
  'con una dirección adelante': (a, l) => `San Martín 1250, 0${a} ${l}`,
  'con una dirección, sin 0 y de a pares': (a, l) => `Mitre 850 2° B - ${a} ${enPares(l, ' ')}`,
  'con una dirección y sin característica': (_a, l) => `San Martín 1250, ${l}`,
  'con horas y minutos': (a, l) => `0${a} ${l} 9:00 a 18:00`,
  'con un precio': (a, l) => `${a}${l} $1500`,
  'con un año': (a, l) => `(${a}) ${l} (2023)`,
  'sin característica y con un porcentaje': (_a, l) => `15 ${l} 50%`,
  'sin característica y con un interno': (_a, l) => `${l} int.: 45`,
  'en una lista': (a, l) => `1) ${a}${l}`,
  'con un horario adelante': (a, l) => `lun a vie 9 a 18 +549${a}${l}`,
  'con un número suelto': (a, l) => `0${a} ${l} (2)`,
  'con asteriscos': (a, l) => `0${a}*15*${l}`,
  'con el 15 adelante y la característica atrás': (a, l) => `15 ${l} (0${a})`,
  'sin característica y con un texto adelante': (_a, l) => `Juan 2 ${l}`,
  'sin característica y con un número suelto': (_a, l) => `${l} (2)`,
}

/** Lo que puede separar dos teléfonos de una celda. */
const SEPARADORES = [
  ' / ',
  ' y ',
  ' o ',
  ',',
  ', ',
  ' + ',
  ' ó ',
  ' cel ',
  ' fax ',
  ' - ',
  ' ',
  ' (Juan) / ',
  ' int. 102, ',
  ' casa - Juan: ',
]

const azar = mulberry32(0x0a2a7e57)
const bloques = Object.keys(indbloqData)
const areas = Object.keys(indLookup)

function deUnBloqueQueExiste(): Numero {
  const bloque = bloques[entero(azar, bloques.length)]
  const area = indbloqData[bloque].indicativo
  return { area, local: (bloque + digitos(azar, 10 - bloque.length)).slice(area.length) }
}

function deUnBloqueQueNoExiste(): Numero {
  for (;;) {
    const area = areas[entero(azar, areas.length)]
    const local = digitos(azar, 1, 2) + digitos(azar, 9 - area.length)
    const existe = [6, 7, 8].some((n) => indbloqData[(area + local).slice(0, n)])
    if (!existe) return { area, local }
  }
}

describe.each([
  ['de un bloque que existe', deUnBloqueQueExiste],
  ['de un bloque que no existe', deUnBloqueQueNoExiste],
])('un número %s nunca sale como otro con certeza Alta', (_, armar) => {
  const numeros = Array.from({ length: CANTIDAD }, armar)

  test.each(Object.entries(FORMAS))('%s', (_forma, escribir) => {
    const mal = numeros.flatMap(({ area, local }) => {
      const entrada = escribir(area, local)
      const r = normalizePhone(entrada, indLookup, indbloqData)
      const esOtro = r.e164 !== '' && !r.e164.endsWith(area + local)
      return esOtro && r.certeza === 'Alta' ? [`${entrada} → ${r.e164}`] : []
    })
    expect(mal).toEqual([])
  })
})

describe('un número de un bloque que existe se lee', () => {
  const numeros = Array.from({ length: CANTIDAD }, deUnBloqueQueExiste)

  test.each([
    'de a pares',
    'con 15 y de a pares',
    'con 15, de a pares y con guiones',
    'con 15, de a pares y con un horario',
    'con la barra adentro',
    'con 15 y la barra adentro',
    'con barra',
    'con barra y un texto a cada lado',
    'con un texto adelante, +54 y otro atrás',
    'con un horario',
    'con +549 y un horario',
    'con 24 hs',
    'con un texto adelante',
    'en una lista',
    'con una dirección adelante',
    'con una dirección, sin 0 y de a pares',
    'con horas y minutos',
    'con un precio',
    'con un año',
    'con un horario adelante',
    'con un número suelto',
    'con asteriscos',
    'con el 15 adelante y la característica atrás',
  ])('%s', (forma) => {
    const mal = numeros.flatMap(({ area, local }) => {
      const entrada = FORMAS[forma](area, local)
      const r = normalizePhone(entrada, indLookup, indbloqData)
      return r.e164.endsWith(area + local) && !r.error ? [] : [entrada]
    })
    expect(mal).toEqual([])
  })

  test.each(SEPARADORES)('de a dos, separados por "%s"', (separador) => {
    const mal: string[] = []
    for (let i = 0; i + 1 < numeros.length; i += 2) {
      const par = [numeros[i], numeros[i + 1]].map((n) => n.area + n.local)
      if (par[0] === par[1]) continue
      const conBarra = [numeros[i], numeros[i + 1]].map((n) => `${n.area}/${n.local}`)
      for (const escritos of [par.map((n) => `0${n}`), par.map((n) => `+549${n}`), conBarra]) {
        const entrada = escritos.join(separador)
        const leidos = normalizePhone(entrada, indLookup, indbloqData).e164.split(' | ')
        if (leidos.length !== 2 || !par.every((n, k) => leidos[k].endsWith(n))) mal.push(entrada)
      }
    }
    expect(mal).toEqual([])
  })
})
