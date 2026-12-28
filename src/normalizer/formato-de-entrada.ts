/** Lo que se mira del texto antes de leerlo como teléfono. */

const UNA_FECHA =
  '(?:(?:0?[1-9]|[12]\\d|3[01])([/.-])(?:0?[1-9]|[12]\\d|3[01])\\1(?:19|20)\\d\\d' +
  '|(?:19|20)\\d\\d([/.-])(?:0?[1-9]|1[0-2])\\2(?:0?[1-9]|[12]\\d|3[01]))' +
  '(?:[ T]\\d{1,2}:\\d\\d(?::\\d\\d)?)?'

/**
 * Una fecha completa, con año de cuatro cifras, con o sin hora: «31/12/2025», «2025-12-31». Sin
 * esto, sus 8 dígitos se leen como un número sin característica y salen como un celular.
 */
export const FECHA = new RegExp(`^${UNA_FECHA}$`)

const FECHA_SUELTA = new RegExp(`(?<![\\d/.-])${UNA_FECHA}(?![/.-]?\\d)`, 'g')

/** 8 dígitos con puntos de miles, como se escribe un documento: «xx.xxx.xxx». */
const CON_PUNTOS_DE_MILES = /(?<![\d.])\d{2}\.\d{3}\.\d{3}(?![.-]?\d)/g

const CUIT = String.raw`(?:2[0-7]|3[034])[-. ]?\d{2}\.?\d{3}\.?\d{3}[-. ]?\d`
/** «DNI», «documento», «CUIT» o «CUIL» y su número. Con otra cantidad de dígitos no se toca. */
const DOCUMENTO_CON_NOMBRE = new RegExp(
  String.raw`(?<!\p{L})(?:d\.?\s?n\.?\s?i|documento|cui[tl])(?!\p{L})[^\p{L}\d/;|\r\n]*` +
    String.raw`(?:n(?:[°º]|ro|[uú]mero)?[^\p{L}\d/;|\r\n]*)?` +
    String.raw`(?:${CUIT}|\d{1,2}(?<punto>[. ]?)\d{3}\k<punto>\d{3})(?![.-]?\d)`,
  'giu',
)
/** Un CUIT sin la palabra: los guiones («xx-xxxxxxxx-x») ya lo distinguen de un teléfono. */
const CUIT_CON_GUIONES = /(?<![\d.-])(?:2[0-7]|3[034])-\d{2}\.?\d{3}\.?\d{3}-\d(?![.-]?\d)/g

interface DatosAparte {
  /** El texto sin esos datos. */
  resto: string
  /** Lo que se sacó. */
  datos: string
  codigo: 'parece-fecha' | 'parece-documento'
}

function apartar(texto: string, reglas: [RegExp, DatosAparte['codigo']][]): DatosAparte | null {
  const datos: string[] = []
  let codigo: DatosAparte['codigo'] | null = null
  let resto = texto
  for (const [regla, suCodigo] of reglas) {
    resto = resto.replace(regla, (dato) => {
      codigo ??= suCodigo
      datos.push(dato.trim())
      return ' '
    })
  }
  return codigo ? { resto: resto.trim(), datos: datos.join(', '), codigo } : null
}

/** Los documentos que se reconocen por su nombre o por su forma: nunca son un teléfono. */
export const apartarDocumentos = (texto: string) =>
  apartar(texto, [
    [DOCUMENTO_CON_NOMBRE, 'parece-documento'],
    [CUIT_CON_GUIONES, 'parece-documento'],
  ])

/**
 * Fechas y números con puntos de miles. Al lado de otros dígitos pueden ser parte de un teléfono
 * («011 xx.xxx.xxx»): quien llama los aparta solo si lo que queda se lee por su cuenta.
 */
export const apartarFechasYMiles = (texto: string) =>
  apartar(texto, [
    [FECHA_SUELTA, 'parece-fecha'],
    [CON_PUNTOS_DE_MILES, 'parece-documento'],
  ])

/**
 * «0351 422-xxxx», «011 4729-12**»: hay dígitos tapados. Los que se ven, leídos de corrido, pueden
 * formar otro teléfono. Los signos separados del número solo cuentan si sin ellos no está completo.
 */
export function tieneDigitosTapados(texto: string): boolean {
  if (/\d[x*?_•]{2,}(?!\p{L})|(?<!\p{L})[x*?_•]{2,}\d/iu.test(texto)) return true
  if ((texto.match(/\d/g) ?? []).length >= 10) return false
  return /(?<![\p{L}\d])[x*?_•]{2,}(?![\p{L}\d])|\dx(?!\p{L}|\s*\d)/iu.test(texto)
}

/**
 * Lo que un programa le agrega a un número sin cambiarlo: dígitos y signos de ancho
 * completo («１１…»), y el «.0» o «,00» de una celda exportada como número decimal. Con menos de
 * 6 dígitos no se toca.
 */
export function sinFormatoDePrograma(texto: string): string {
  return texto
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/^(\s*\+?\d{6,})[.,]0{1,2}\s*$/, '$1')
}
