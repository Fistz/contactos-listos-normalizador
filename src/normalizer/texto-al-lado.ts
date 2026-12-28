/**
 * Lo que rodea al teléfono dentro de la celda: un texto con dígitos propios, adelante o atrás,
 * los signos después de la característica y los separadores entre dos teléfonos.
 */

import { isCorrupted } from './helpers.ts'
import type { IndEntry } from './types.ts'

const cuantosDigitos = (s: string) => (s.match(/\d/g) ?? []).length

const INTERNO = /(?<!\p{L})(?:int(?:ernos?)?|anexo|ext(?:ensi[oó]n)?|cx|centrex)(?!\p{L})/iu
/** Palabras que unen el número con lo que sigue: un interno, un rango u otro teléfono. */
const SIGUE_EL_NUMERO =
  /^(?:al|y|o|int(?:ernos?)?|anexo|ext(?:ensi[oó]n)?|cx|centrex|in|x)(?!\p{L})/iu
/** "9 a 18", "24 hs": los dígitos de antes de la palabra son del horario. */
const HORARIO = /^(?:a\s*\d|a\s+las|hs?(?!\p{L})|hrs(?!\p{L})|horas?(?!\p{L}))/iu

/**
 * "0351 422-xxxx de 9 a 18", "+549351422xxxx 24 hs": un número y después un texto con dígitos
 * que no son del teléfono. Leídos de corrido podrían completar otro número. Devuelve las formas
 * de cortar, la mejor primero. Null si el texto no tiene dígitos o si trae otro teléfono (6 dígitos
 * seguidos o más).
 */
export function cortesDelTexto(s: string): { numero: string; texto: string }[] | null {
  // La O usada como cero no es una palabra.
  if (isCorrupted(s) || !/[^\d\s().+\-Oo]/.test(s)) return null
  for (const { index } of s.matchAll(/(?<!\p{L})\p{L}/gu)) {
    const antes = s.slice(0, index)
    if (cuantosDigitos(antes) < 6) continue
    const palabra = s.slice(index)
    if (SIGUE_EL_NUMERO.test(palabra) || /\d(?:[\s.-]*\d){5}/.test(palabra)) return null

    const cortar = (hasta: string) => {
      const numero = hasta.replace(/\D+$/, '')
      return { numero, texto: s.slice(numero.length).trim() }
    }
    const entero = cortar(antes)
    // El último grupo de 1 o 2 dígitos puede ser del texto. Lo es si está pegado a la palabra
    // ("2do piso", "24hs"), si es un horario ("9 a 18") o una fracción ("1/2 día"); si no, se prueba primero como del número.
    const grupo = antes.match(/^(.*\d.*?)[\s(,-]+(?:\d\/)?\d{1,2}[°º]?\s*$/)
    const sinGrupo = grupo && cuantosDigitos(grupo[1]) >= 6 ? cortar(grupo[1]) : null
    if (!sinGrupo && !/\d/.test(entero.texto)) return null
    if (!sinGrupo) return [entero]
    const esDelTexto = /\d$|\d\/\d\s*$/.test(antes) || HORARIO.test(palabra)
    return esDelTexto ? [sinGrupo] : [entero, sinGrupo]
  }
  return null
}

/** Dígitos que pueden ser un teléfono sin característica: 6 o más seguidos o de a grupos. */
function traeOtroTelefono(texto: string): boolean {
  // En "Calle 45 1234" y "Rivadavia 12345 5° B" los grupos no son un número partido.
  const sinCalleNiPiso = texto
    .replace(/(?<!\p{L})(calle|diag(?:onal)?\.?|av(?:enida)?\.?|ruta)\s+\d{1,3}(?!\d)/giu, '$1')
    .replace(/(?<!\d)\d{1,2}\s*[°º]/g, '')
  return /\d(?:[\s().-]*\d){5}/.test(sinCalleNiPiso)
}

/**
 * El texto de adelante tiene dígitos y ninguno puede ser del teléfono: ni un 0, ni un 9, un 15 o un
 * 54 justo antes, ni otro teléfono.
 */
function soloEsTexto(texto: string, numero: string): boolean {
  const prefijoSuelto = numero.startsWith('+')
    ? null
    : texto.match(/(\p{L}*)[ .]*(?<!\d)(?:9|15|54)[ .-]*$/u)
  const esDelNumero =
    /(?<!\d)0\d*(?!\d)/.test(texto) ||
    (prefijoSuelto && !/^(?:de?pto|piso|casa|lote)$/i.test(prefijoSuelto[1]))
  return /\d/.test(texto) && !esDelNumero && !traeOtroTelefono(texto)
}

/**
 * "San Martín 1250, 0345 422-xxxx", "Mitre 850 2° B - 351 422-xxxx": una dirección, o cualquier
 * texto con dígitos, delante de un teléfono completo. Corta en el primer grupo de dígitos donde
 * empieza uno. Null si no hay texto con dígitos adelante, si alguno puede ser del teléfono (un 0,
 * o un 9, un 15 o un 54 justo antes) o si el texto trae otro teléfono.
 */
export function corteDeDireccion(
  s: string,
  indicativos: Record<string, IndEntry>,
): { numero: string; texto: string } | null {
  // Con cientos de grupos de dígitos no es una dirección, y probarlos todos sería lento.
  if (s.length > 200) return null
  for (const grupo of s.matchAll(/(?<!\d)(?:\+\s*|\(\+?\s*)*\d+/g)) {
    const texto = s.slice(0, grupo.index)
    if (!/\p{L}{2}/u.test(texto)) continue
    const numero = s.slice(grupo.index)
    const legible = enOrden(numero, indicativos) ?? numero
    const fin = finDelCompleto(legible, indicativos)
    if (fin === 0) continue
    // Si siguen más dígitos, el corte cayó antes de tiempo: "1250 2284 42-xxxx". No si es seguro que
    // el teléfono empieza ahí, por el +, el 0, el 11 o la barra de la característica.
    const empiezaAhi = /^(?:\D*(?:\+|0|11\D)|\(?\d{2,4}\)?\s*\/)/.test(numero)
    if (!empiezaAhi && /^[ .-]?\d/.test(legible.slice(fin))) continue
    // "113xx 02474/45-xxxx": el corte juntó la altura con una característica.
    const [, area, detras] =
      `${legible.slice(0, fin)}·${legible.slice(fin)}`.match(/(?<!\d)0?(\d+)·\s*\/([\d\s.-]+)/) ??
      []
    if (indicativos[area] && cuantosDigitos(detras) === 10 - area.length) continue
    // "2923/54-xxxx", "2923 54-xxxx": lo de antes es la característica y el 54, del número local.
    const [, anterior = '', separador] = texto.match(/(?<!\d)(\d+)([/ ])$/) ?? []
    const suelto = separador === '/' ? /^\d/ : /^54[ .-](?!9)/
    if (indicativos[anterior] && suelto.test(numero)) return null
    if (!soloEsTexto(texto, numero)) return null
    // Si después hay algo más, un "Tel 1:" ya lo aparta la otra regla.
    const sigueAlgo = /\d/.test(legible.slice(fin))
    if (sigueAlgo && corteDelTextoDeAdelante(s, indicativos)?.numero === numero) return null
    return { numero, texto: texto.trim() }
  }
  return null
}

/**
 * "San Martín 1250, 422-xxxx": una dirección delante de un teléfono sin característica, de 6 a 8
 * dígitos y con o sin 15. `separado` dice si entre los dos hay algo más que un espacio. Null si lo
 * de antes puede ser la característica ("Juan 351, 422-xxxx") o, sin separar, si los dígitos juntos
 * pueden ser un número entero.
 */
export function corteDeDireccionSinArea(
  s: string,
  indicativos: Record<string, IndEntry>,
): { numero: string; texto: string; separado: boolean } | null {
  if (s.length > 200 || s.includes('+') || INTERNO.test(s)) return null
  for (const grupo of s.matchAll(/(?<![\d(])\(?\d+/g)) {
    const texto = s.slice(0, grupo.index)
    if (!/\p{L}{2}/u.test(texto) || !/\d/.test(texto)) continue
    const numero = s.slice(grupo.index)
    const local = numero.match(/^(\(?15\)?[ -]*(?=\d))?(\d+(?:[ .-]\d+)*)(?![ .-]?\d)/)
    const largo = cuantosDigitos(local?.[2] ?? '')
    if (largo < 6 || largo > 8) continue
    const [, anterior = ''] = texto.match(/(?<!\d)(\d+)[^\d\p{L}]*$/u) ?? []
    const separado = /[,;:|/\n]\s*$|[.-]\s+$|\p{L}[^\d\p{L}]*$/u.test(texto)
    // "Ana 598 99 123 456": con 2 o 3 dígitos adelante también puede ser de otro país.
    const total = anterior.length + largo
    const conArea = [2, 3].some((n) => indicativos[anterior.slice(0, n)])
    const puedeSerEntero =
      !local?.[1] && (anterior.length < 4 ? total >= 10 : total === 10 && conArea)
    if (indicativos[anterior] || (!separado && puedeSerEntero)) return null
    return soloEsTexto(texto, numero) ? { numero, texto: texto.trim(), separado } : null
  }
  return null
}

/**
 * "Tel 1: 0351 422-xxxx", "Juan 2 422-xxxx", "1) 0351 422-xxxx": un texto con dígitos o el número
 * de una lista delante del teléfono. Devuelve el corte, o null si esos dígitos pueden ser del
 * teléfono (una característica, un 0, un 15, un 54 o un 9) o si detrás no queda un teléfono.
 */
export function corteDelTextoDeAdelante(
  s: string,
  indicativos: Record<string, IndEntry>,
): { numero: string; texto: string } | null {
  const cortar = (desde: number, trasUnGrupo: boolean) => {
    const inicio = desde + s.slice(desde).search(/[\d+(]/)
    const numero = s.slice(inicio)
    // Los dígitos escritos de a pares ("Tel 4x xx xx xx") son del número: detrás tiene que empezar
    // con un paréntesis, un +, 3 dígitos seguidos o una característica de 2.
    if (inicio < desde) return null
    if (trasUnGrupo && !/^(?:[(+]|\d{3}|(?:11|15|54)(?!\d))/.test(numero)) return null
    return cuantosDigitos(numero) < 6 ? null : { numero, texto: s.slice(0, inicio).trim() }
  }
  const lista = s.match(/^\s*(?:\([1-8]\)|#?[1-9][).:°º]|[1-8]\s*-|#[1-9]\d?)\s+/)
  if (lista) return cortar(lista[0].length, true)

  // El texto llega hasta la última letra, más los dígitos que la siguen: "Tel 1", "de 9 a 18".
  const letras = s.match(/^[^+]*?\p{L}[\p{L}.°º]*(?=[^\p{L}]*$|[^\p{L}]*\d(?:[\s().-]*\d){5})/u)
  if (!letras) return null
  const hastaLaLetra = letras[0]
  const sinHorario = hastaLaLetra.replace(/\d{1,2}(?=\s*(?:a|hs?|hrs|horas?)(?!\p{L}))/giu, '')
  const grupos = sinHorario.match(/\d+/g) ?? []
  const esDelTelefono = (g: string) =>
    g.length > 4 || /^(?:0.*|9|11|15|54)$/.test(g) || indicativos[g] !== undefined
  if (cuantosDigitos(sinHorario) >= 6 || grupos.some(esDelTelefono)) return null
  const resto = s.slice(hastaLaLetra.length)
  const esHorario = /\d\s*a$/.test(hastaLaLetra)
  const grupo = resto.match(/^[\s.°º]*(\d{1,4})(?:\s*[:)]\s*|\s+-\s+|\s+)/)
  // "CP xxxx 0351 422-xxxx": un grupo de 3 o 4 no es del número si detrás hay uno completo.
  const detras = grupo ? resto.slice(grupo[0].length) : ''
  if (grupo && !esDelTelefono(grupo[1]) && finDelCompleto(detras, indicativos) > 0) {
    return cortar(hastaLaLetra.length + grupo[0].length, false)
  }
  const conPuntuacion = grupo !== null && /[:)-]/.test(grupo[0])
  if (
    grupo &&
    (esHorario || (!esDelTelefono(grupo[1]) && (grupo[1].length < 3 || conPuntuacion)))
  ) {
    return cortar(hastaLaLetra.length + grupo[0].length, true)
  }
  return grupos.length > 0 || sinHorario !== hastaLaLetra
    ? cortar(hastaLaLetra.length, false)
    : null
}

/**
 * "0351 422-xxxx (2)", "0351 422-xxxx - 24": uno o dos dígitos sueltos detrás de un número que ya
 * termina en 6 dígitos seguidos o en "xx-xxxx". Nadie corta ahí un teléfono.
 */
export function corteDelSuelto(s: string): { numero: string; texto: string } | null {
  const m = s.match(
    /^(.*(?:\d{6}|\d{2}[\s.-]\d{4}))(\s*\((?!11\))\d{1,2}\)|\s*(?:[-–/]|(?<=\s)y(?=\s)|\s)\s*\d{1,2})$/i,
  )
  return m && { numero: m[1], texto: m[2].trim() }
}

/**
 * "0351 15 422/xxxx": la barra separa los dígitos de un solo teléfono. Solo si la celda entera es un
 * teléfono completo, la característica está marcada (un 0, un 54, un 15 o paréntesis) y antes de la
 * barra no hay ya un número local entero, que sería "0351 422xxxx/98".
 */
function barraDentroDelNumero(s: string, indicativos: Record<string, IndEntry>): string | null {
  const m = s.match(/^\s*([\d\s().+-]+)(?:\s*\/\s*\d[\d\s.-]*)+$/)
  if (!m) return null
  const marcada = /^\s*(?:\+|\(|0)|^\s*54(?!\d)|^\s*\d{2,4}[\s.(-]+15(?!\d{3})/.test(s)
  const sinBarras = s.trim().replace(/\s*\/\s*/g, '-')
  if (!marcada || finDelCompleto(sinBarras, indicativos) !== sinBarras.length) return null
  const antes = m[1]
    .replace(/\D/g, '')
    .replace(/^(?:00)?54(?=\d{3})/, '')
    .replace(/^9?0?/, '')
  const area = [4, 3, 2].find((n) => indicativos[antes.slice(0, n)]) ?? 0
  const local = antes.slice(area).replace(/^15/, '')
  return local.length < 6 ? sinBarras : null
}

/**
 * Dónde termina el primer teléfono completo de la celda: característica que existe y el largo
 * justo, con o sin 54, 9, 0 y 15. Un grupo de dígitos no se corta por la mitad. 0 si no empieza con
 * uno completo.
 */
function finDelCompleto(s: string, indicativos: Record<string, IndEntry>): number {
  // Lo que haya antes del primer dígito ("Cel (WhatsApp) ") no cuenta.
  const antes = s.match(/^\D*/)?.[0].replace(/[\s+(]+$/, '') ?? ''
  const escrito = antes + (s.slice(antes.length).match(/^[\d\s().+-]*/)?.[0] ?? '')
  if (/\+(?!\s*54)/.test(escrito.slice(antes.length))) return 0
  let primero = 0
  for (const grupo of escrito.matchAll(/\d+/g)) {
    const fin = grupo.index + grupo[0].length
    const digitos = escrito.slice(0, fin).replace(/\D/g, '')
    const nacional = digitos.replace(/^(?:00)?54(?=\d{10})/, '').replace(/^9?0?(?=\d{10})/, '')
    for (const largo of [2, 3, 4]) {
      if (!indicativos[nacional.slice(0, largo)]) continue
      const local = nacional.slice(largo)
      const deMas = local.length - (10 - largo)
      const cierre = fin + (s.slice(fin).match(/^\)/)?.[0].length ?? 0)
      // "02646 15 4x xx xx": los primeros dígitos ya pueden tener el largo justo. Si más adelante
      // cierra uno con el 15 aparte, ese es el completo. No si parte en dos la característica
      // escrita: en "(383) 515-xxxx 09" no hay un 3835 con 15.
      const conQuince = deMas === 2 && local.startsWith('15')
      if (conQuince && (!primero || escrito.includes(nacional.slice(0, largo)))) return cierre
      // Con todo pegado ("0351422xxxx") no hay nada que esperar.
      if (deMas === 0 && grupo[0].length >= 10) return cierre
      if (deMas === 0) primero ||= cierre
    }
  }
  return primero
}

/**
 * Lo que sigue a un teléfono, si trae dígitos que no pueden ser suyos: todo lo que viene después de
 * uno completo ("0351 422-xxxx 9:00 a 18:00") o, si falta la característica, lo que está entre
 * paréntesis o tiene un signo que no se usa dentro de un número ("422-xxxx 50%"). Null si lo que
 * sigue es otro teléfono.
 */
export function corteDeLoQueSigue(
  s: string,
  indicativos: Record<string, IndEntry>,
): { numero: string; texto: string } | null {
  const cortar = (fin: number) => ({ numero: s.slice(0, fin), texto: s.slice(fin).trim() })
  const fin = finDelCompleto(s, indicativos)
  const sigueOtro = /\d(?:[\s.-]*\d){5}/.test(s.slice(fin))
  if (fin > 0) return /\d/.test(s.slice(fin)) && !sigueOtro ? cortar(fin) : null
  for (const m of s.matchAll(/(?:\d{6}|(?<![\d+])\d{2,4}[\s.-]\d{4})(?!\d)/g)) {
    const corte = cortar(m.index + m[0].length)
    const digitos = cuantosDigitos(corte.texto)
    if (digitos === 0 || digitos > 8 || /^(?:[/;,|]|[.-]\d|[\s.-]*\d{3})/.test(corte.texto))
      continue
    const dentro = corte.texto.match(/^\((\D*)0?(\d{1,4})\D*\)$/)
    if (dentro ? !indicativos[dentro[2]] : /[\p{L}%$€:#=]|\/\d{4}$/u.test(corte.texto)) return corte
  }
  return null
}

/** Dos o más teléfonos completos seguidos, separados solo por espacios o guiones. */
export function completosSeguidos(
  s: string,
  indicativos: Record<string, IndEntry>,
): string[] | null {
  const partes: string[] = []
  let resto = s
  while (resto) {
    const fin = finDelCompleto(resto, indicativos)
    if (fin === 0) return null
    partes.push(resto.slice(0, fin).trim())
    resto = resto.slice(fin).replace(/^[\s-]+/, '')
  }
  return partes.length > 1 ? partes : null
}

/**
 * Los dígitos son los de un número entero, pero los signos o el orden no se entienden: una barra o
 * un asterisco después de la característica ("0351/422-xxxx": no son dos teléfonos, ninguno tiene
 * 4 dígitos) o la característica al final con el 15 adelante ("15 422-xxxx (0351)"). Lo escribe
 * como "0351 15 422xxxx". Solo si la característica existe y el largo es el justo.
 */
export function enOrden(s: string, indicativos: Record<string, IndEntry>): string | null {
  const armar = (cero: string, area: string, quince: string, local: string, detras: string) => {
    const digitos = local.replace(/\D/g, '')
    if (!indicativos[area] || digitos.length !== 10 - area.length) return null
    return `${cero}${area} ${quince ? '15 ' : ''}${digitos}${detras}`
  }
  const conBarras = barraDentroDelNumero(
    s.replace(/^\D*?(?=[+(]?\d)/, '').replace(/[–—]/g, '-'),
    indicativos,
  )
  if (conBarras) return conBarras
  const signo = s.match(
    /^\s*\(?(0?)(\d{2,4})\)?\s*[/*]{1,2}\s*(?:(15)[\s*/-]*(?=\d{6}|\d{2,4}[\s.-]\d))?(\d[\d\s.-]*\d)(.*)$/s,
  )
  const conSigno = signo && armar(signo[1], signo[2], signo[3], signo[4], signo[5])
  if (conSigno) return conSigno
  const atras = s.match(
    /^\s*15[\s-]*(\d[\d\s.-]*?\d)[\s-]*(?:\((0?)(\d{2,4})\)|[\s-](0)(\d{2,4}))\s*$/,
  )
  const conAreaAtras =
    atras && armar(atras[2] ?? atras[4], atras[3] ?? atras[5], '15', atras[1], '')
  return conAreaAtras || sinBarraTrasLaCaracteristica(s, indicativos)
}

/**
 * "Cel: 351/422-xxxx (Juan)", "0351 422-xxxx y 381/422-xxxx": la barra después de la característica
 * en cualquier lugar de la celda. Solo si lo que sigue tiene el largo justo y delante no hay otros
 * dígitos, que podrían ser del mismo número. Null si no hay ninguna.
 */
function sinBarraTrasLaCaracteristica(
  s: string,
  indicativos: Record<string, IndEntry>,
): string | null {
  const escrita =
    /(?<!\d[\s.-]*)((?:\+?54[\s-]*(?:9[\s-]*)?)?\(?0?(\d{2,4})\)?)\s*\/{1,2}\s*(?=((?:15[\s-]*)?)(\d[\d\s.-]*))/g
  const leida = s.replace(
    escrita,
    (todo: string, adelante: string, area: string, _quince: string, local: string) => {
      const grupos = [...local.matchAll(/\d+/g)].map((g) =>
        cuantosDigitos(local.slice(0, g.index + g[0].length)),
      )
      const justo = indicativos[area] && grupos.includes(10 - area.length)
      return justo ? `${adelante} ` : todo
    },
  )
  return leida === s ? null : leida
}

/**
 * "0351 422-xxxx (Juan), cel 381 422-xxxx": dónde termina el primer teléfono completo cuando más
 * adelante hay otro, con o sin característica. Devuelve los dos pedazos, o null si no hay dos.
 */
export function corteEntreDos(
  s: string,
  indicativos: Record<string, IndEntry>,
): [string, string] | null {
  const completo = finDelCompleto(s, indicativos)
  if (completo === 0) return null
  // Un interno es del primero: "0351 422-xxxx int. 24, 381 422-xxxx".
  const interno = s
    .slice(completo)
    .match(/^[\s,/-]*(?:int(?:ernos?)?|anexo|ext)\.?:?\s*\d{1,5}(?!\d)/i)
  const fin = completo + (interno?.[0].length ?? 0)
  const resto = s.slice(fin).replace(/^(?:[^\p{L}\d(+]|\([^\d()]*\))+/u, '')
  if (cuantosDigitos(resto) >= 10) return [s.slice(0, fin).trim(), resto]
  // Sin característica: "0351 422-xxxx Tel 2: 422-xxxx". Se le saca el texto para que la herede.
  const local = resto.match(
    /^(?:[^\d+(]*[1-9]\s*:)?[^\d+(]*(\d[\d\s.-]*\d(?:\s*int(?:erno)?\.?\s*\d+)?)\D*$/i,
  )
  return local && cuantosDigitos(local[1]) >= 6 ? [s.slice(0, fin).trim(), local[1]] : null
}

/**
 * Dos o más teléfonos separados por una coma, un "+", una palabra ("ó", "cel", "fax") o el + con
 * que empieza el segundo. Null si alguna parte tiene menos de 6 dígitos, que no es un teléfono, o
 * si hay un interno.
 */
export function partesPorSeparador(s: string): string[] | null {
  if (INTERNO.test(s)) return null
  const partes = s
    .split(/\s*,\s*|\s+\+\s+|\s*(?<!\p{L})\p{L}[\p{L}./]*:?\s*|[\s-]+(?=\+)/u)
    .map((p) => p.replace(/^[\s().:-]+(?=\d|\+)|[\s(.:-]+$/g, '').trim())
    .filter((p) => /\d/.test(p))
  if (partes.length < 2 || partes.some((p) => cuantosDigitos(p) < 6)) return null
  return partes
}
