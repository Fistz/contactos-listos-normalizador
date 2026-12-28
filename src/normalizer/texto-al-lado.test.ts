import { describe, expect, test } from 'vitest'
import { avisos, codigos } from './avisos-para-pruebas.ts'
import { tablaDePrueba } from './enacom-para-pruebas.ts'
import { normalizePhone } from './normalize.ts'

const { indLookup, indbloqData } = tablaDePrueba()
const normalize = (s: string) => normalizePhone(s, indLookup, indbloqData)

describe('un texto con dígitos al lado del número', () => {
  test.each([
    ['0351 9112909', 'de 9 a 18'],
    ['0351 9112909', '9 a 18 hs'],
    ['+5493519112909', '24 hs'],
    ['0351 9112909', '24hs'],
    ['0351 9112909', '2do piso'],
    ['0351 9112909', 'depto 4 B 2'],
    ['0351 9112909', '9:00 a 18:00'],
    ['0351 9112909', '$1500'],
    ['(351) 911-2909', '(2023)'],
    ['3519112909', '50%'],
    ['0351 9112909', '(x 2)'],
  ])('%s %s: sale el número y el texto va aparte', (numero, texto) => {
    const r = normalize(`${numero} ${texto}`)
    expect(r.e164).toBe('+5493519112909')
    expect(r.certeza).toBe('Media')
    expect(r.original).toBe(`${numero} ${texto}`)
    expect(avisos(r)).toContainEqual({ codigo: 'texto-aparte', texto })
  })

  test.each(['de 9 a 18', '9 a 18 hs', 'casa 918'])(
    'sin característica, los dígitos de "%s" no completan el número',
    (texto) => {
      const r = normalize(`911-2909 ${texto}`)
      expect(r.error).toBe(true)
      expect(r.e164).toBe('')
      expect(codigos(r)).toContain('falta-caracteristica')
    },
  )

  test.each([
    ['Tel 1:', '0351 9112909'],
    ['1)', '0351 9112909'],
    ['(2)', '351 9112909'],
    ['#3', '0351 9112909'],
    ['Juan 2', '0351 15 9112909'],
    ['Casa 3 -', '3519112909'],
    ['2do piso', '0351 9112909'],
    ['CP 5000', '0351 9112909'],
    ['24 hs', '+5493519112909'],
    ['lun a vie 9 a 18', '0351 911-2909'],
    ['de 8 a 15', '0351 911-2909'],
  ])('%s %s: el texto puede estar adelante', (texto, numero) => {
    const r = normalize(`${texto} ${numero}`)
    expect(r.e164).toBe('+5493519112909')
    expect(r.certeza).toBe('Media')
    expect(avisos(r)).toContainEqual({ codigo: 'texto-aparte', texto })
  })

  test.each(['(2)', '- 24', '24', '1/2 día'])('0351 9112909 %s: dígitos sueltos atrás', (texto) => {
    const r = normalize(`0351 9112909 ${texto}`)
    expect(r.e164).toBe('+5493519112909')
    expect(r.certeza).toBe('Media')
    expect(avisos(r)).toContainEqual({ codigo: 'texto-aparte', texto })
  })

  test.each([
    'Juan 2 9112909',
    'Tel 1: 911-2909',
    '9112909 (2)',
    '9112909 2',
    '9112909.0',
    '9112909 (x 2)',
    '15 911290 50%',
    '911290 12/2024',
    '9112909 int.: 45',
  ])('%s: falta la característica, y no se completa con el dígito suelto', (entrada) => {
    const r = normalize(entrada)
    expect(r.e164).toBe('')
    expect(codigos(r)).toContain('falta-caracteristica')
  })

  test.each([
    'Tel 351 9112909',
    'Tel 0351: 9112909',
    'Cel 9 351 9112909',
    'Tel 54 9 351 9112909',
    '(9) 351 9112909',
    '351911290 9',
    '0351 911 29 09',
  ])('%s: esos dígitos son del teléfono', (entrada) => {
    const r = normalize(entrada)
    expect(r.e164).toBe('+5493519112909')
    expect(codigos(r)).not.toContain('texto-aparte')
  })

  test('un texto sin dígitos no cambia nada', () => {
    const r = normalize('0351 9112909 (Juan)')
    expect(r.certeza).toBe('Alta')
    expect(codigos(r)).not.toContain('texto-aparte')
  })
})

describe('signos y orden poco comunes', () => {
  test.each([
    '0351/9112909',
    '351/911-2909',
    '(0351) / 9112909',
    '0351/15-9112909',
    '0351//9112909',
    '0351*15*9112909',
    '#3519112909',
  ])('%s es un solo teléfono', (entrada) => {
    const r = normalize(entrada)
    expect(r.e164).toBe('+5493519112909')
    expect(codigos(r)).not.toContain('varios')
    expect(r.original).toBe(entrada)
  })
})

test('el 0 solo se avisa si estaba escrito', () => {
  expect(codigos(normalize('351/9112909'))).not.toContain('cero-inicial')
  expect(codigos(normalize('0351/9112909'))).toContain('cero-inicial')
})

test.each(['(0351)', '(351)', '0351'])('15 9112909 %s: la característica al final', (area) => {
  expect(normalize(`15 9112909 ${area}`).e164).toBe('+5493519112909')
})

test('un interno con punto y dos puntos', () => {
  const r = normalize('0351 9112909 int.: 45')
  expect(r.e164).toBe('+5493519112909')
  expect(avisos(r)).toContainEqual({ codigo: 'interno', internos: '45' })
})

test('un asterisco de lista adelante no es un interno', () => {
  expect(normalize('* 3519112909').e164).toBe('+5493519112909')
})

test.each([' ', ' - '])('tres teléfonos completos separados por "%s"', (separador) => {
  const r = normalize(['0351 9112909', '0261 2610282', '0351 9112908'].join(separador))
  expect(r.e164).toBe('+5493519112909 | +5492612610282 | +5493519112908')
})

test.each([
  '0351 ',
  '(351) ',
  '0351/',
  '0351–',
  '351 15 ',
  '351 (15) ',
  '+54 9 351 ',
  'Tel: 0351 ',
])('%s911/2909: la barra está dentro del número', (adelante) => {
  for (const local of ['911/2909', '911/29/09', '911 / 2909']) {
    const r = normalize(adelante + local)
    expect(r.e164).toBe('+5493519112909')
    expect(codigos(r)).not.toContain('varios')
  }
})

test.each(['0351 9112909/08', '0351 9112909 / 9112908', '0351 911-2909/9112908'])(
  '%s: la barra separa dos números',
  (entrada) => {
    expect(normalize(entrada).e164).toBe('+5493519112909 | +5493519112908')
  },
)

test.each([
  '351/9112909 (Juan)',
  '0351/911-2909 lun a vie',
  'Cel: 351/9112909 int 24',
  'Tel 1: +54 351 911-2909 (Juan)',
])('%s: se lee aunque tenga un texto a los costados', (entrada) => {
  expect(normalize(entrada).e164).toBe('+5493519112909')
})

test.each([
  ['0351 9112909', ' / Juan: ', '261/2610282'],
  ['351/9112909', ', ', '261/261-0282'],
  ['0351 9112909', ' int. 102, ', '0261 2610282'],
  ['3519112909', ' (Juan) - ', '1) +54 261 261-0282'],
])('%s%s%s: cada teléfono con su característica', (uno, separador, otro) => {
  const r = normalize(uno + separador + otro)
  expect(r.e164).toBe('+5493519112909 | +5492612610282')
})

test.each(['int. 102, ', 'Tel 2: ', 'casa 15 '])(
  '0351 9112909 %s…: el segundo toma la característica del primero',
  (adelante) => {
    const r = normalize(`0351 9112909 ${adelante}${'9112908'}`)
    expect(r.e164).toBe('+5493519112909 | +5493519112908')
  },
)

test('una fecha detrás de un teléfono con un interno no es otro teléfono', () => {
  expect(normalize('0351 9112909 int. 102, 2025-05-12').e164).toBe('+5493519112909')
})

describe('una dirección delante del teléfono', () => {
  test.each([
    'San Martín 1250,',
    'San Martín 1250',
    'San Martín 1250 -',
    'Av. Rivadavia 11320,',
    '9 de Julio 850:',
    'Mitre 351,',
    'Mitre 850 2° B |',
    'Mitre 850 depto 9,',
    'Calle 45 1234,',
    'Calle 50 e/ 7 y 8,',
    'Mitre 850, 5000 Córdoba,',
    'Ruta 9 km 698,',
  ])('%s 0351 9112909: sale el teléfono y la dirección va a la nota', (direccion) => {
    for (const telefono of [
      '0351 911-2909',
      '(351) 9112909',
      '+54 9 351 911 2909',
      '351/9112909',
    ]) {
      const r = normalize(`${direccion} ${telefono}`)
      expect(r.e164).toBe('+5493519112909')
      expect(r.certeza).toBe('Media')
      expect(r.original).toBe(`${direccion} ${telefono}`)
      expect(avisos(r)).toContainEqual({ codigo: 'texto-aparte', texto: direccion })
    }
  })

  test.each(['911-2909', '15 911-2909', '9112909 (Juan)'])(
    'con %s, la altura no es la característica que falta',
    (telefono) => {
      for (const direccion of [
        'San Martín 1250,',
        'San Martín 1250',
        'Mitre 45 -',
        'Calle 7 850;',
      ]) {
        const r = normalize(`${direccion} ${telefono}`)
        expect(r.e164).toBe('')
        expect(codigos(r)).toEqual(['falta-caracteristica'])
        expect(r.original).toBe(`${direccion} ${telefono}`)
      }
    },
  )

  test.each(['Juan 351, 911-2909', 'Juan 351 911-2909'])(
    '%s: si es una característica, no es una altura',
    (entrada) => {
      expect(normalize(entrada).e164).toBe('+5493519112909')
    },
  )

  test('un número de otro país detrás de un nombre no es una dirección', () => {
    expect(normalize('Ana 598 99 123 456').tipo).toBe('probable-extranjero')
  })

  test('un teléfono delante de otro no es una dirección', () => {
    expect(normalize('Juan 0261 2610282, 0351 9112909').e164).toBe(
      '+5492612610282 | +5493519112909',
    )
  })

  test('los dígitos que siguen no corren el corte', () => {
    expect(normalize('Tel 1: 0351 9112909 y 911-2908 de 9 a 18').e164).toBe(
      '+5493519112909 | +5493519112908',
    )
  })
})
