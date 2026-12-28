/**
 * Motor principal: normaliza un número telefónico argentino crudo
 * a formato E.164, identificando indicativo, localidad, provincia y tipo.
 *
 * Maneja: 0800/0810, números extranjeros (+), múltiples números en un mismo
 * campo, sufijos abreviados (1234-5678 / 79), código país, prefijo 9 de
 * celular, prefijo 15 antiguo, 0 inicial argentino, y el 11 (AMBA) cuando
 * un número de 8 dígitos no trae característica.
 */

import { conAvisos } from './avisos.ts'
import { viejaPegada } from './caracteristica-vieja.ts'
import {
  normalizarVarios,
  partirBareEnVarios,
  partirEnDos,
  partirEnVarios,
} from './varios-numeros.ts'
import {
  apartarDocumentos,
  apartarFechasYMiles,
  FECHA,
  sinFormatoDePrograma,
  tieneDigitosTapados,
} from './formato-de-entrada.ts'
import { rescatesPosibles } from './formatos.ts'
import {
  errorResult,
  esSinTelefono,
  hasMultipleNumbers,
  quitarRachaDeRelleno,
  removeExtension,
  separarEtiquetas,
  sinCaracteristica,
} from './helpers.ts'
import { normalizarTalCual } from './leer-tal-cual.ts'
import {
  leerConCaracteristicaAtras,
  leerConCaracteristicaVieja,
  leerConNueveDespues,
} from './rescates.ts'
import { exportable, leido, noFigura } from './resultado.ts'
import { clasificarExtranjero } from './extranjeros.ts'
import { sugerirNumero } from './sugerencias.ts'
import {
  completosSeguidos,
  corteDeDireccion,
  corteDeDireccionSinArea,
  corteDeLoQueSigue,
  corteEntreDos,
  corteDelSuelto,
  corteDelTextoDeAdelante,
  cortesDelTexto,
  enOrden,
  partesPorSeparador,
} from './texto-al-lado.ts'
import type { IndEntry, IndbloqEntry, NormalizeResult } from './types.ts'

export function normalizePhone(
  texto: string | null | undefined,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
  localidadFila?: string,
  provinciaFila?: string,
  direccionFila?: string,
): NormalizeResult {
  const fila = [localidadFila, provinciaFila, direccionFila] as const
  const celda = String(texto ?? '').trim()
  // Va primero: con la altura de la calle adelante, todo lo demás puede armar otro número.
  const direccion = corteDeDireccion(celda, indLookup)
  if (direccion) {
    const solo = normalizePhone(direccion.numero, indLookup, indbloqData, ...fila)
    if (exportable(solo)) return conTextoAparte(solo, celda, direccion.texto)
    if (noFigura(solo)) return { ...solo, original: celda }
  }
  const entera = leerCelda(texto, indLookup, indbloqData, ...fila)
  const noEsTelefono = entera.avisos.some((a) =>
    ['parece-documento', 'parece-fecha', 'digitos-tapados'].includes(a.codigo),
  )
  const sinArea = noEsTelefono ? null : corteDeDireccionSinArea(celda, indLookup)
  const dudosa = !exportable(entera) || entera.tipo.includes('extranjero') || supuso11(entera)
  if (sinArea && (sinArea.separado || dudosa)) {
    const solo = normalizePhone(sinArea.numero, indLookup, indbloqData, ...fila)
    if (exportable(solo)) return conTextoAparte(solo, celda, sinArea.texto)
    if (noFigura(solo) || faltaCaracteristica(solo)) return { ...solo, original: celda }
  }
  if (texto === null || texto === undefined || entera.tipo === 'extranjero') return entera
  return sinSumarLoQueSigue(celda, entera, indLookup, indbloqData, fila)
}

/**
 * A un teléfono que ya está escrito no se le suma lo que sigue. Se lee solo ese teléfono y se compara
 * con la lectura de la celda entera (`entera`): si ella no lo trae, armó otro con dígitos ajenos.
 */
function sinSumarLoQueSigue(
  celda: string,
  entera: NormalizeResult,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
  fila: readonly [string?, string?, string?],
): NormalizeResult {
  const seguidos = entera.error ? completosSeguidos(celda, indLookup) : null
  if (seguidos) return normalizarVarios(celda, seguidos, indLookup, indbloqData)
  const dos = corteEntreDos(celda, indLookup)
  // Sin característica, lo que sigue también puede ser un documento, una fecha o dígitos tapados.
  if (dos && (entera.error || !sinCaracteristica(dos[1]))) {
    const juntos = normalizarVarios(celda, dos, indLookup, indbloqData)
    const leidas = juntos.partes ?? [juntos]
    const faltan = juntos.e164.split(' | ').some((n) => !entera.e164.split(' | ').includes(n))
    if (faltan && leidas.every((p) => exportable(p) && !supuso11(p))) return juntos
  }
  const corte = corteDeLoQueSigue(celda, indLookup)
  if (!corte) return entera
  const solo = normalizePhone(corte.numero, indLookup, indbloqData, ...fila)
  if (exportable(solo)) {
    const loTrae = entera.e164.split(' | ').includes(solo.e164)
    // El texto ya puede estar en la nota, pero en dos pedazos ("9:00" y "a 18:00").
    const enPedazos = cuantosTextos(entera) > cuantosTextos(solo) + 1
    return loTrae && !enPedazos ? entera : conTextoAparte(solo, celda, corte.texto)
  }
  return (entera.e164 || noFigura(entera)) && faltaCaracteristica(solo)
    ? { ...solo, original: celda }
    : entera
}

function leerCelda(
  raw: string | null | undefined,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
  localidadFila?: string,
  provinciaFila?: string,
  direccionFila?: string,
): NormalizeResult {
  if (raw === null || raw === undefined) return normalizarTalCual(raw, indLookup, indbloqData)
  const limpio = sinFormatoDePrograma(String(raw))
  if (limpio !== String(raw)) {
    const leida = normalizePhone(
      limpio,
      indLookup,
      indbloqData,
      localidadFila,
      provinciaFila,
      direccionFila,
    )
    return { ...leida, original: String(raw).trim() }
  }
  // Un documento o una fecha no son parte del teléfono: se apartan y se lee lo que queda.
  const documentos = apartarDocumentos(limpio)
  const aparte = documentos ?? apartarFechasYMiles(limpio)
  if (aparte) {
    if (!/\d/.test(aparte.resto)) return errorResult(limpio.trim(), { codigo: aparte.codigo })
    const solo = normalizePhone(
      aparte.resto,
      indLookup,
      indbloqData,
      localidadFila,
      provinciaFila,
      direccionFila,
    )
    if (!solo.error && solo.e164) return conTextoAparte(solo, limpio.trim(), aparte.datos)
    if (documentos) return { ...solo, original: limpio.trim() }
  }
  // un salto de línea separa números. Cada renglón se lee por su cuenta (puede traer más
  // de uno). Va antes de limpiar los espacios, que juntan los renglones. Solo cuenta si cada
  // renglón trae un número entero: "0343" y "4471313" en dos renglones son uno solo.
  const renglones = String(raw)
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (renglones.length >= 2 && renglones.every((l) => (l.match(/\d/g) ?? []).length >= 6)) {
    return normalizarVarios(String(raw).trim(), renglones, indLookup, indbloqData)
  }
  // Los caracteres invisibles de encoding no son parte del número.
  const rawStr = quitarRachaDeRelleno(
    String(raw)
      .replace(/[\u00A0\u00AD\u200B]/g, '')
      .trim(),
  )
  if (FECHA.test(rawStr)) return errorResult(rawStr, { codigo: 'parece-fecha' })
  // En una celda con varios números, cada uno pasa por acá por su cuenta.
  const enmascarable = String(raw).replace(/[\u00A0\u00AD\u200B]/g, '')
  if (
    tieneDigitosTapados(enmascarable) &&
    !hasMultipleNumbers(separarEtiquetas(rawStr)) &&
    !esSinTelefono(rawStr, indLookup)
  ) {
    return errorResult(rawStr, { codigo: 'digitos-tapados' })
  }
  const fila = [localidadFila, provinciaFila, direccionFila] as const
  // "#0351…" solo lleva una marca; "#31#…" es un código para llamar.
  const ordenado = /^#\d{6}[^#]*$/.test(rawStr) ? rawStr.slice(1) : enOrden(rawStr, indLookup)
  if (ordenado) {
    const leida = normalizePhone(ordenado, indLookup, indbloqData, ...fila)
    return { ...leida, original: rawStr }
  }
  const conTextoAdelante = leerConTextoAdelante(rawStr, indLookup, indbloqData, fila)
  if (conTextoAdelante) return conTextoAdelante
  const conTexto = leerConTextoAlLado(rawStr, indLookup, indbloqData, fila)
  if (conTexto) return conTexto
  // Antes de la lectura normal: si no, un bloque de ENACOM encaja con otro número.
  const vieja = leerConCaracteristicaVieja(rawStr, indLookup, indbloqData)
  if (vieja) return vieja
  const atras = leerConCaracteristicaAtras(rawStr, indLookup, indbloqData)
  if (atras && !atras.error) return atras

  const r = normalizarTalCual(raw, indLookup, indbloqData)
  const sinSuelto = leerSinSuelto(rawStr, r, indLookup, indbloqData, fila)
  if (sinSuelto) return sinSuelto
  if (atras && !r.error && r.e164) return decidirConOtraLectura(r, atras, rawStr)
  // Dos casos en que los mismos dígitos admiten otra lectura: se avisa, sin cambiar el número.
  if (leido(r)) return avisarVieja(r, rawStr, indLookup, indbloqData)
  if (r.tipo === 'extranjero') {
    return avisarSinCodigo(
      avisarDobleCero(r, rawStr, indLookup, indbloqData),
      rawStr,
      indLookup,
      indbloqData,
    )
  }

  const separados = leerSeparados(rawStr, indLookup, indbloqData)
  if (separados) return separados

  // Va antes del corte de los números con +: es el único formato mal escrito que se rescata ahí.
  const conNueve = leerConNueveDespues(rawStr, indLookup, indbloqData)
  if (conNueve) return conNueve

  // "0011 53971010": un 0 de más delante de la característica. Si era un número del exterior
  // válido ya volvió arriba como extranjero; acá solo se prueba sin ese 0.
  if (/^00[1-9]/.test(rawStr)) {
    const sinUnCero = normalizarTalCual(rawStr.slice(1), indLookup, indbloqData)
    if (!leido(sinUnCero)) return r
    return conAvisos({ ...sinUnCero, original: rawStr }, [
      { codigo: 'doble-cero' },
      ...sinUnCero.avisos,
    ])
  }
  // No se pudo leer tal como vino: se prueban los formatos mal escritos conocidos. Un
  // número con + se escribió a propósito como internacional y no se toca.
  if (rawStr.startsWith('+')) return r
  const sinInterno = removeExtension(rawStr)
  const interno = rawStr.slice(sinInterno.length)
  // "03783191404": la característica vieja pegada. Va después de la lectura normal, que ya
  // falló: si los dígitos juntos fueran un número vigente, ese ganaba.
  const pegada = viejaPegada(sinInterno)
  if (pegada) {
    const actualizado = leerConCaracteristicaVieja(pegada + interno, indLookup, indbloqData)
    if (actualizado) return { ...actualizado, original: rawStr }
  }
  // Es válido entero en otro país: no se le saca el principio para que entre como argentino.
  if (r.tipo === 'probable-extranjero') return r
  // Si ningún rescate da un número asignado, el primero bien armado queda como sugerencia.
  let rescateNoFigura: NormalizeResult | null = null
  for (const rescate of rescatesPosibles(sinInterno, indLookup)) {
    const nuevo = normalizarTalCual(rescate.digitos + interno, indLookup, indbloqData)
    if (noFigura(nuevo) && !rescateNoFigura) {
      rescateNoFigura = conAvisos({ ...nuevo, original: rawStr }, [rescate.aviso, ...nuevo.avisos])
    }
    if (!leido(nuevo)) continue
    const certeza =
      rescate.aviso.codigo === 'area-de-mas'
        ? 'Media'
        : rescate.hastaMedia && nuevo.certeza === 'Alta'
          ? 'Media'
          : nuevo.certeza
    return conAvisos({ ...nuevo, original: rawStr, certeza }, [rescate.aviso, ...nuevo.avisos])
  }
  const partido =
    partirEnVarios(rawStr, indLookup, indbloqData) ??
    partirEnDos(rawStr, indLookup, indbloqData) ??
    partirBareEnVarios(rawStr, indLookup, indbloqData) ??
    r
  if (!partido.error) return partido
  const propuesta = sugerirNumero(
    rawStr,
    partido,
    localidadFila,
    indLookup,
    indbloqData,
    provinciaFila,
    direccionFila,
  )
  if (!propuesta) return noFigura(partido) || !rescateNoFigura ? partido : rescateNoFigura
  return conAvisos({ ...partido, sugerencia: propuesta.e164 }, [...partido.avisos, propuesta.aviso])
}

/** El número leído, con lo que había al lado en la nota y certeza Media como mucho. */
function conTextoAparte(r: NormalizeResult, original: string, texto: string): NormalizeResult {
  const certeza = r.certeza === 'Alta' ? 'Media' : r.certeza
  return conAvisos({ ...r, original, certeza }, [...r.avisos, { codigo: 'texto-aparte', texto }])
}

/**
 * Un número con un texto al lado que trae sus propios dígitos. Si el número no se lee, queda su
 * error: los dígitos del texto no lo completan.
 */
function leerConTextoAlLado(
  rawStr: string,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
  fila: readonly [string?, string?, string?],
): NormalizeResult | null {
  const cortes = cortesDelTexto(rawStr)
  if (!cortes) return null
  const lecturas = cortes.map(({ numero, texto }) => ({
    r: normalizePhone(numero, indLookup, indbloqData, ...fila),
    texto,
  }))
  const buena = lecturas.find(({ r }) => !r.error && r.e164)
  if (!buena) return { ...lecturas[0].r, original: rawStr }
  // "0351 422-xxxx (Juan)": el texto no tiene dígitos, así que no hay nada que apartar.
  if (!/\d/.test(buena.texto)) return null
  return conTextoAparte(buena.r, rawStr, buena.texto)
}

/**
 * Un texto con dígitos delante del número. Si lo que queda no se lee, se sigue con la celda entera,
 * salvo que sea un número sin característica: los dígitos del texto no lo completan.
 */
function leerConTextoAdelante(
  rawStr: string,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
  fila: readonly [string?, string?, string?],
): NormalizeResult | null {
  const corte = corteDelTextoDeAdelante(rawStr, indLookup)
  if (!corte) return null
  const r = normalizePhone(corte.numero, indLookup, indbloqData, ...fila)
  if (leido(r)) return conTextoAparte(r, rawStr, corte.texto)
  return faltaCaracteristica(r) ? { ...r, original: rawStr } : null
}

/**
 * Uno o dos dígitos sueltos detrás del número. Vale la lectura de la celda entera (`entera`), por
 * ejemplo la de dos teléfonos en "4606-xxxx / 24", salvo que haya salido de suponer el 11. Entre paréntesis
 * nunca son del número.
 */
function leerSinSuelto(
  rawStr: string,
  entera: NormalizeResult,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
  fila: readonly [string?, string?, string?],
): NormalizeResult | null {
  const corte = corteDelSuelto(rawStr)
  if (!corte) return null
  const entreParentesis = corte.texto.startsWith('(')
  const supuesta = supuso11(entera)
  if (!entreParentesis && !entera.error && !supuesta) return null
  const r = normalizePhone(corte.numero, indLookup, indbloqData, ...fila)
  if (leido(r)) return conTextoAparte(r, rawStr, corte.texto)
  return entreParentesis || faltaCaracteristica(r) ? { ...r, original: rawStr } : null
}

function cuantosTextos(r: NormalizeResult): number {
  return r.avisos.filter((a) => a.codigo === 'texto-aparte').length
}

function supuso11(r: NormalizeResult): boolean {
  return r.avisos.some((a) => a.codigo === 'caracteristica-11-inferida')
}

function faltaCaracteristica(r: NormalizeResult): boolean {
  return r.avisos.some((a) => a.codigo === 'falta-caracteristica')
}

/** Dos teléfonos con un separador poco común. Solo si cada parte es un número bien armado. */
function leerSeparados(
  rawStr: string,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
): NormalizeResult | null {
  const partes = partesPorSeparador(rawStr)
  if (!partes) return null
  const r = normalizarVarios(rawStr, partes, indLookup, indbloqData)
  const leidas = r.partes ?? [r]
  return !r.error && leidas.every((p) => exportable(p) || noFigura(p)) ? r : null
}

/**
 * Un 3875 pegado puede ser un celular de la 387 (Salta) o un número de Tartagal con la
 * característica vieja. Gana el número vigente, con certeza Media y la otra lectura en el aviso.
 * Solo con todo pegado: si hay un separador, quien lo escribió ya dijo dónde corta.
 */
function avisarVieja(
  r: NormalizeResult,
  rawStr: string,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
): NormalizeResult {
  const digitos = removeExtension(rawStr).trim()
  const pegada = /^\d+$/.test(digitos) ? viejaPegada(digitos) : null
  const otra = pegada ? leerConCaracteristicaVieja(pegada, indLookup, indbloqData) : null
  if (!otra || !exportable(otra) || otra.e164 === r.e164) return r
  const certeza = r.certeza === 'Alta' ? 'Media' : r.certeza
  return conAvisos({ ...r, certeza }, [...r.avisos, { codigo: 'otra-lectura', numero: otra.e164 }])
}

/**
 * "911xxxx 0351": parece un número con la característica atrás, pero dado vuelta no figura en
 * ENACOM (`atras`), y leído de corrido es otro número (`r`). Si los 10 dígitos de ese otro número
 * están escritos tal cual, vale, con certeza Media y la otra lectura en el aviso. Si hubo que sacar
 * o cambiar alguno para que diera, son dos suposiciones juntas: no se exporta. Tampoco si la
 * característica está entre paréntesis: quien lo escribió ya dijo cuál es.
 */
function decidirConOtraLectura(
  r: NormalizeResult,
  atras: NormalizeResult,
  rawStr: string,
): NormalizeResult {
  const nacional = r.e164.match(/^\+549?(\d{10})$/)?.[1]
  const escritos = removeExtension(rawStr).replace(/\D/g, '')
  const entreParentesis = /\)$/.test(removeExtension(rawStr).trim())
  if (entreParentesis || !nacional || !escritos.endsWith(nacional) || !atras.sugerencia) {
    return atras
  }
  const certeza = r.certeza === 'Alta' ? 'Media' : r.certeza
  return conAvisos({ ...r, certeza }, [
    ...r.avisos,
    { codigo: 'otra-lectura', numero: atras.sugerencia },
  ])
}

/**
 * "+11 4xxx xxxx": con + y sin el 54. Si no existe en ningún otro país y sin el + es un número
 * argentino, se avisa cuál, sin cambiar lo que vino escrito.
 */
function avisarSinCodigo(
  r: NormalizeResult,
  rawStr: string,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
): NormalizeResult {
  if (!rawStr.startsWith('+') || /^\+\s*54/.test(rawStr)) return r
  if (clasificarExtranjero(rawStr.replace(/\D/g, ''))?.valido) return r
  const otra = normalizarTalCual(rawStr.slice(1), indLookup, indbloqData)
  if (!leido(otra) || !exportable(otra)) return r
  return conAvisos(r, [...r.avisos, { codigo: 'otra-lectura', numero: otra.e164 }])
}

/** "00..." se lee como llamada al exterior, pero puede ser un número argentino con un 0 de más. */
function avisarDobleCero(
  r: NormalizeResult,
  rawStr: string,
  indLookup: Record<string, IndEntry>,
  indbloqData: Record<string, IndbloqEntry>,
): NormalizeResult {
  if (!/^00[1-9]\d+$/.test(rawStr)) return r
  const otra = normalizarTalCual(rawStr.slice(1), indLookup, indbloqData)
  if (!exportable(otra)) return r
  return conAvisos(r, [...r.avisos, { codigo: 'otra-lectura', numero: otra.e164 }])
}
