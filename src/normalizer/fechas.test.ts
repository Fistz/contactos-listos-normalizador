import { describe, expect, test } from 'vitest'
import { normalizePhone } from '.'
import { tablaDePrueba } from './enacom-para-pruebas.ts'

const enacom = tablaDePrueba()

const leer = (entrada: string) => normalizePhone(entrada, enacom.indLookup, enacom.indbloqData)

describe('una fecha no es un teléfono', () => {
  test.each([
    '31/12/2025',
    '31-12-2025',
    '1.2.1999',
    '12/31/2025',
    '2025-12-31',
    '2025/12/31 14:30',
  ])('%s no se exporta', (entrada) => {
    const r = leer(entrada)
    expect(r.error).toBe(true)
    expect(r.avisos).toEqual([{ codigo: 'parece-fecha' }])
  })

  test.each(['4606-8565', '4606 8111', '11-2900-7676', '37093456'])(
    '%s se sigue leyendo',
    (entrada) => expect(leer(entrada).error).toBe(false),
  )
})

const codigos = (entrada: string) => leer(entrada).avisos.map((a) => a.codigo)

// Armados con partes sueltas para que este archivo no tenga ningún documento ni teléfono completo.
// Empieza con 81 millones, que no se usa para ninguna persona.
const PARTES = ['81', '234', '567']
const DNI = PARTES.join('')
const CON_PUNTOS = PARTES.join('.')

describe('un documento no es un teléfono', () => {
  test.each([
    `DNI ${CON_PUNTOS}`,
    `dni: ${DNI}`,
    `D.N.I. Nº ${PARTES.join(' ')}`,
    `DNI${DNI}`,
    `documento ${DNI}`,
    `CUIT 20-${DNI}-0`,
    `CUIL 20${DNI}0`,
    `20-${DNI}-0`,
    CON_PUNTOS,
    `Exp. ${CON_PUNTOS}`,
  ])('%s no se exporta', (entrada) => {
    expect(leer(entrada)).toMatchObject({ error: true, e164: '' })
    expect(codigos(entrada)).toEqual(['parece-documento'])
  })

  test('sin la palabra ni los puntos, 8 dígitos se siguen leyendo', () => {
    expect(leer('29007676').e164).toBe('+5491129007676')
  })

  test('los puntos de miles después de la característica son de un teléfono', () => {
    expect(leer('011 29.007.676').e164).toBe('+5491129007676')
  })

  test('la palabra DNI no descarta un número completo', () => {
    expect(leer('DNI 11 2900-7676').e164).toBe('+5491129007676')
  })
})

describe('un documento o una fecha al lado de un teléfono', () => {
  test.each([
    ['11 2900-7676 (actualizado 12/05/2025)', '12/05/2025'],
    ['12/05/2025 11 2900-7676', '12/05/2025'],
    ['11 2900-7676 - 2025-05-12', '2025-05-12'],
    ['11 2900-7676\n12/05/2025', '12/05/2025'],
    [`DNI ${CON_PUNTOS} cel 11 2900-7676`, `DNI ${CON_PUNTOS}`],
    [`11 2900-7676 / ${CON_PUNTOS}`, CON_PUNTOS],
  ])('%s: sale el teléfono y lo demás queda en la nota', (entrada, texto) => {
    const r = leer(entrada)
    expect(r).toMatchObject({ e164: '+5491129007676', certeza: 'Media', original: entrada })
    expect(r.partes).toBeUndefined()
    expect(r.avisos).toEqual([{ codigo: 'texto-aparte', texto }])
  })

  test('si no hay un teléfono completo, el documento no lo completa', () => {
    expect(leer(`DNI ${DNI} cel 351 4`)).toMatchObject({ error: true, e164: '' })
  })
})

describe('un número con dígitos tapados', () => {
  test.each([
    '2901 5234xx',
    '2901 5234XX',
    '2901 5234**',
    '2901 5234??',
    '2901 5234__',
    '2901 52-34 xx',
    '2901 5234x',
    '+54 9 2901 5234xx',
    '3435 15-4321xx',
    '11 2900-xx76',
    '11 2900 ****',
  ])('%s no se exporta', (entrada) => {
    expect(leer(entrada)).toMatchObject({ error: true, e164: '' })
    expect(codigos(entrada)).toEqual(['digitos-tapados'])
  })

  test.each(['11 2900-7676 xx', '11 2900-7676 ***', '11 2900-7676 x 12', 'Maxx 11 2900-7676'])(
    '%s está completo',
    (entrada) => expect(leer(entrada).e164).toBe('+5491129007676'),
  )

  test('en una celda con varios, los demás se leen', () => {
    const r = leer('11 2900-7676 / 2901 5234xx')
    expect(r.e164).toBe('+5491129007676')
    expect(r.partes?.[1].avisos).toEqual([{ codigo: 'digitos-tapados' }])
  })
})
