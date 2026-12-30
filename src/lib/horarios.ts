/**
 * Horario semanal de un profesional.
 *
 * Reemplaza al modelo viejo —un rango general, una pausa y dos excepciones
 * sueltas para sábado y domingo— por los siete días explícitos. Cada día se
 * configura de una de dos formas:
 *
 *   'rango'   los slots se generan cada `slotDuration` dentro de cada tramo.
 *             Es lo normal: "de 8 a 13 y de 14 a 18".
 *
 *   'manual'  la lista de horas se usa tal cual. Hace falta cuando los turnos
 *             no caen en una grilla pareja — 09:30, 10:00, 11:00, 18:00, 18:30
 *             no se pueden expresar con ninguna duración fija.
 *
 * Toda la generación de slots del booking pasa por acá, para que el panel y la
 * página pública no puedan discrepar.
 */

import type { ScheduleSettings } from './supabase'

export interface TramoHorario {
  desde: string   // 'HH:MM'
  hasta: string   // 'HH:MM'
}

export interface DiaHorario {
  activo: boolean
  modo: 'rango' | 'manual'
  tramos: TramoHorario[]
  slots: string[]
}

export interface HorarioSemanal {
  /** true = un mismo horario para todos los días activos. Solo afecta al panel. */
  uniforme: boolean
  /** Siempre siete, con 0 = domingo … 6 = sábado. */
  dias: DiaHorario[]
}

export const NOMBRES_DIA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
export const ABREV_DIA = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB']

export const minutos = (t: string): number => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

export const aHora = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export function diaVacio(activo = false): DiaHorario {
  return { activo, modo: 'rango', tramos: [{ desde: '09:00', hasta: '18:00' }], slots: [] }
}

/** Copia profunda — los días se editan por separado y no deben compartir objetos. */
export function clonarDia(d: DiaHorario): DiaHorario {
  return { ...d, tramos: d.tramos.map(t => ({ ...t })), slots: [...d.slots] }
}

export function horarioPorDefecto(): HorarioSemanal {
  return {
    uniforme: true,
    dias: Array.from({ length: 7 }, (_, i) => diaVacio(i >= 1 && i <= 5)),
  }
}

/**
 * Horas a las que se puede empezar una cita ese día.
 *
 * En modo rango se generan cada `slotDuration` dentro de cada tramo; la pausa
 * del mediodía es, simplemente, el hueco entre un tramo y el siguiente. En modo
 * manual se devuelve la lista cargada, ordenada y sin repetidos.
 */
export function slotsDelDia(h: HorarioSemanal, dow: number, slotDuration: number): string[] {
  const dia = h.dias[dow]
  if (!dia || !dia.activo) return []

  if (dia.modo === 'manual') {
    return [...new Set(dia.slots)].sort()
  }

  const salida: string[] = []
  for (const t of dia.tramos) {
    const fin = minutos(t.hasta)
    for (let m = minutos(t.desde); m < fin; m += slotDuration) salida.push(aHora(m))
  }
  return [...new Set(salida)].sort()
}

/** Minuto en que cierra el día — para saber si un servicio largo entra. */
export function cierreDelDia(h: HorarioSemanal, dow: number, slotDuration: number): number | null {
  const dia = h.dias[dow]
  if (!dia || !dia.activo) return null

  if (dia.modo === 'manual') {
    const s = slotsDelDia(h, dow, slotDuration)
    return s.length ? minutos(s[s.length - 1]) + slotDuration : null
  }
  return dia.tramos.length ? Math.max(...dia.tramos.map(t => minutos(t.hasta))) : null
}

/**
 * Huecos en los que no se atiende, dentro del horario del día.
 *
 * Son los espacios entre tramos. El booking los necesita para no dejar que un
 * servicio largo arranque justo antes de la pausa y la pise.
 */
export function pausasDelDia(h: HorarioSemanal, dow: number): TramoHorario[] {
  const dia = h.dias[dow]
  if (!dia || !dia.activo || dia.modo === 'manual' || dia.tramos.length < 2) return []

  const ordenados = [...dia.tramos].sort((a, b) => minutos(a.desde) - minutos(b.desde))
  const pausas: TramoHorario[] = []
  for (let i = 1; i < ordenados.length; i++) {
    const finAnterior = ordenados[i - 1].hasta
    const inicioActual = ordenados[i].desde
    if (minutos(inicioActual) > minutos(finAnterior)) {
      pausas.push({ desde: finAnterior, hasta: inicioActual })
    }
  }
  return pausas
}

export const diaAbierto = (h: HorarioSemanal, dow: number): boolean => !!h.dias[dow]?.activo

/** Días activos, en orden de la semana. */
export const diasActivos = (h: HorarioSemanal): number[] =>
  h.dias.map((d, i) => (d.activo ? i : -1)).filter(i => i >= 0)

/* ── Puente con el modelo viejo ──────────────────────────── */

/**
 * Construye el horario semanal desde las columnas viejas.
 *
 * Se usa para las filas que todavía no se guardaron con el panel nuevo, así
 * que nadie tiene que migrar nada a mano para que su página siga andando.
 */
export function desdeLegacy(s: ScheduleSettings): HorarioSemanal {
  const tramosBase: TramoHorario[] = s.break_start && s.break_end
    ? [{ desde: s.work_start, hasta: s.break_start }, { desde: s.break_end, hasta: s.work_end }]
    : [{ desde: s.work_start, hasta: s.work_end }]

  const dias = Array.from({ length: 7 }, (_, dow): DiaHorario => {
    const activo = s.work_days.includes(dow)

    // Sábado y domingo tenían su propio rango; si estaba puesto, manda.
    if (dow === 6 && s.sat_start && s.sat_end) {
      return { activo, modo: 'rango', tramos: [{ desde: s.sat_start, hasta: s.sat_end }], slots: [] }
    }
    if (dow === 0 && s.sun_start && s.sun_end) {
      return { activo, modo: 'rango', tramos: [{ desde: s.sun_start, hasta: s.sun_end }], slots: [] }
    }
    return { activo, modo: 'rango', tramos: tramosBase.map(t => ({ ...t })), slots: [] }
  })

  // uniforme solo si todos los días activos tienen el mismo horario
  const activos = dias.filter(d => d.activo)
  const uniforme = activos.length <= 1 ||
    activos.every(d => JSON.stringify(d.tramos) === JSON.stringify(activos[0].tramos))

  return { uniforme, dias }
}

/** El horario vigente: el nuevo si existe, y si no el derivado del viejo. */
export function horarioDe(s: ScheduleSettings): HorarioSemanal {
  return s.week_schedule ?? desdeLegacy(s)
}

/**
 * Proyecta el horario semanal sobre las columnas viejas.
 *
 * Se sigue escribiendo porque `work_days` lo lee el panel de citas, y porque
 * una fila a medias —con el JSON nuevo y las horas viejas desactualizadas— es
 * peor que una redundante. Los rangos son una aproximación: con horarios
 * distintos por día no hay un único work_start que los represente.
 */
export function aLegacy(h: HorarioSemanal): Pick<
  ScheduleSettings,
  'work_days' | 'work_start' | 'work_end' | 'sat_start' | 'sat_end' | 'sun_start' | 'sun_end' | 'break_start' | 'break_end'
> {
  const activos = diasActivos(h)

  // Referencia: el primer día hábil activo, o el primero que haya.
  const refDow = activos.find(d => d >= 1 && d <= 5) ?? activos[0] ?? 1
  const ref = h.dias[refDow]
  const tramosRef = ref && ref.modo === 'rango' && ref.tramos.length
    ? [...ref.tramos].sort((a, b) => minutos(a.desde) - minutos(b.desde))
    : null

  const todosLosTramos = activos.flatMap(d => h.dias[d].tramos)
  const inicio = tramosRef?.[0]?.desde
    ?? (todosLosTramos.length ? aHora(Math.min(...todosLosTramos.map(t => minutos(t.desde)))) : '09:00')
  const fin = tramosRef?.[tramosRef.length - 1]?.hasta
    ?? (todosLosTramos.length ? aHora(Math.max(...todosLosTramos.map(t => minutos(t.hasta)))) : '18:00')

  const pausa = tramosRef && tramosRef.length > 1
    ? { desde: tramosRef[0].hasta, hasta: tramosRef[1].desde }
    : null

  const rangoDe = (dow: number) => {
    const d = h.dias[dow]
    if (!d?.activo || d.modo !== 'rango' || !d.tramos.length) return { start: null, end: null }
    const orden = [...d.tramos].sort((a, b) => minutos(a.desde) - minutos(b.desde))
    return { start: orden[0].desde, end: orden[orden.length - 1].hasta }
  }

  const sab = rangoDe(6)
  const dom = rangoDe(0)

  return {
    work_days: activos,
    work_start: inicio,
    work_end: fin,
    sat_start: sab.start,
    sat_end: sab.end,
    sun_start: dom.start,
    sun_end: dom.end,
    break_start: pausa?.desde ?? null,
    break_end: pausa?.hasta ?? null,
  }
}

/* ── Validación ──────────────────────────────────────────── */

/** Devuelve el primer problema encontrado, o null si el horario es usable. */
export function validar(h: HorarioSemanal): string | null {
  const activos = diasActivos(h)
  if (activos.length === 0) return 'Activá al menos un día de atención'

  for (const dow of activos) {
    const d = h.dias[dow]
    const nombre = NOMBRES_DIA[dow]

    if (d.modo === 'manual') {
      if (d.slots.length === 0) return `${nombre}: agregá al menos un horario`
      continue
    }

    if (d.tramos.length === 0) return `${nombre}: agregá al menos un tramo`

    const orden = [...d.tramos].sort((a, b) => minutos(a.desde) - minutos(b.desde))
    for (const t of orden) {
      if (minutos(t.desde) >= minutos(t.hasta)) {
        return `${nombre}: el tramo ${t.desde}–${t.hasta} termina antes de empezar`
      }
    }
    for (let i = 1; i < orden.length; i++) {
      if (minutos(orden[i].desde) < minutos(orden[i - 1].hasta)) {
        return `${nombre}: los tramos ${orden[i - 1].desde}–${orden[i - 1].hasta} y ${orden[i].desde}–${orden[i].hasta} se pisan`
      }
    }
  }
  return null
}

/** Resumen corto de un día, para listarlo sin abrirlo. */
export function resumenDia(d: DiaHorario, slotDuration: number): string {
  if (!d.activo) return 'Cerrado'
  if (d.modo === 'manual') {
    return d.slots.length ? `${d.slots.length} horarios` : 'Sin horarios'
  }
  if (!d.tramos.length) return 'Sin tramos'
  const n = d.tramos.reduce(
    (s, t) => s + Math.max(0, Math.ceil((minutos(t.hasta) - minutos(t.desde)) / slotDuration)),
    0,
  )
  const rangos = [...d.tramos]
    .sort((a, b) => minutos(a.desde) - minutos(b.desde))
    .map(t => `${t.desde}–${t.hasta}`)
    .join('  ·  ')
  return `${rangos}   (${n} turnos)`
}
