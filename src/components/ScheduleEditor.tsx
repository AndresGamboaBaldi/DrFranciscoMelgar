import { useState, useEffect, useCallback } from 'react'
import { Plus, X, Clock } from 'lucide-react'
import { useProfessional } from '../context/ProfessionalContext'
import { useStaff } from '../context/StaffContext'
import { getScheduleSettings, saveScheduleSettings, type ScheduleSettings } from '../lib/supabase'
import {
  horarioDe, horarioPorDefecto, clonarDia, aLegacy, validar, resumenDia,
  minutos, ABREV_DIA, NOMBRES_DIA,
  type HorarioSemanal, type DiaHorario,
} from '../lib/horarios'

const ADVANCE_OPTIONS = [
  { v: 0,  l: 'Sin restricción' },
  { v: 1,  l: '1 hora' },
  { v: 2,  l: '2 horas' },
  { v: 6,  l: '6 horas' },
  { v: 12, l: '12 horas' },
  { v: 24, l: '24 horas (1 día)' },
  { v: 48, l: '48 horas (2 días)' },
]

/** Orden de la semana empezando en lunes, que es como se lee un horario. */
const ORDEN_SEMANA = [1, 2, 3, 4, 5, 6, 0]

export default function ScheduleEditor({ businessId: businessIdProp, readOnly = false }: { businessId?: string; readOnly?: boolean } = {}) {
  const pro = useProfessional()
  const staff = useStaff()
  const businessId = businessIdProp ?? staff?.businessId ?? pro.businessId

  const [horario, setHorario] = useState<HorarioSemanal>(horarioPorDefecto)
  const [minAdv, setMinAdv] = useState(0)
  const [slotDuration, setSlotDuration] = useState(30)
  /** Día abierto en el acordeón, en modo "distinto por día". */
  const [abierto, setAbierto] = useState<number | null>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const applySettings = useCallback((s: ScheduleSettings) => {
    setHorario(horarioDe(s))
    setMinAdv(s.min_advance)
    setSlotDuration(s.slot_duration)
  }, [])

  useEffect(() => {
    getScheduleSettings(businessId).then(s => {
      if (s) applySettings(s)
      setLoading(false)
    })
  }, [businessId, applySettings])

  /* ── Mutaciones ──────────────────────────────────────── */

  const cambiarDia = (dow: number, cambios: Partial<DiaHorario>) => {
    setHorario(h => {
      const dias = h.dias.map(clonarDia)
      dias[dow] = { ...dias[dow], ...cambios }

      // En modo uniforme, lo que se edita en un día se copia a los demás
      // activos: es lo que significa "el mismo horario todos los días".
      // El activo/inactivo nunca se copia, porque es por día.
      if (h.uniforme && !('activo' in cambios)) {
        const plantilla = dias[dow]
        for (let i = 0; i < 7; i++) {
          if (i !== dow && dias[i].activo) dias[i] = clonarDia(plantilla)
        }
      }
      return { ...h, dias }
    })
  }

  const alternarDia = (dow: number) => {
    setHorario(h => {
      const dias = h.dias.map(clonarDia)
      const activando = !dias[dow].activo
      dias[dow] = { ...dias[dow], activo: activando }

      // Al activar un día en modo uniforme, hereda el horario de los demás
      // en vez de arrancar con el de fábrica.
      if (activando && h.uniforme) {
        const modelo = dias.find((d, i) => i !== dow && d.activo)
        if (modelo) dias[dow] = { ...clonarDia(modelo), activo: true }
      }
      return { ...h, dias }
    })
  }

  const cambiarUniforme = (uniforme: boolean) => {
    setHorario(h => {
      if (!uniforme) return { ...h, uniforme }
      // Al volver a uniforme, el primer día activo marca la pauta para todos.
      const dias = h.dias.map(clonarDia)
      const modelo = dias.find(d => d.activo)
      if (modelo) {
        for (let i = 0; i < 7; i++) {
          if (dias[i].activo) dias[i] = { ...clonarDia(modelo), activo: true }
        }
      }
      setAbierto(null)
      return { uniforme, dias }
    })
  }

  /* ── Guardado ────────────────────────────────────────── */

  const handleSave = async () => {
    setError(''); setSaved(false)
    const problema = validar(horario)
    if (problema) { setError(problema); setTimeout(() => setError(''), 5000); return }

    setSaving(true)
    try {
      await saveScheduleSettings({
        business_id: businessId,
        week_schedule: horario,
        // Las columnas viejas se siguen escribiendo: `work_days` lo lee el
        // panel de citas, y una fila a medias es peor que una redundante.
        ...aLegacy(horario),
        slot_duration: slotDuration,
        min_advance: minAdv,
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Error al guardar')
      setTimeout(() => setError(''), 4000)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1rem 0' }}>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: '3.5rem', animationDelay: `${i * 80}ms` }} />
      ))}
    </div>
  )

  const activos = ORDEN_SEMANA.filter(d => horario.dias[d].activo)
  const diaPlantilla = activos[0] ?? 1

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>

      {readOnly && (
        <div style={{ display: 'flex', gap: '.75rem', padding: '1rem', border: '1px solid var(--color-gold)', background: 'rgba(196,153,90,.08)', borderRadius: '4px' }}>
          <span style={{ color: 'var(--color-gold)', fontSize: '1rem', lineHeight: 1 }}>🔒</span>
          <p style={{ fontSize: '.78rem', color: 'var(--color-ink-dim)', lineHeight: 1.6, margin: 0 }}>
            Tu horario lo gestiona la agencia. Puedes verlo pero no editarlo — contacta a tu administrador para cambios.
          </p>
        </div>
      )}

      <fieldset disabled={readOnly} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2.5rem', opacity: readOnly ? 0.7 : 1 }}>

        {/* ── 1. Días de atención ── */}
        <Section number="1" title="Días de atención">
          <p style={{ fontSize: '.78rem', color: 'var(--color-ink-dim)', marginBottom: '.9rem' }}>
            Toca para activar o desactivar los días de jornada laboral.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '.5rem' }}>
            {ORDEN_SEMANA.map(dow => {
              const active = horario.dias[dow].activo
              return (
                <button key={dow} onClick={() => alternarDia(dow)}
                  style={{ padding: '.7rem .25rem', border: `1px solid ${active ? 'var(--color-gold)' : 'var(--color-rim-l)'}`, background: active ? 'var(--color-gold)' : 'transparent', color: active ? 'var(--color-bg)' : 'var(--color-ink-dim)', fontFamily: 'var(--font-body)', fontSize: '.7rem', fontWeight: active ? 600 : 300, letterSpacing: '.06em', cursor: 'pointer', transition: 'all .2s', borderRadius: '4px' }}
                >{ABREV_DIA[dow]}</button>
              )
            })}
          </div>
        </Section>

        {/* ── 2. Horarios ── */}
        <Section number="2" title="Horarios">
          <div style={{ display: 'flex', gap: '.5rem', marginBottom: '1.25rem' }}>
            {([true, false] as const).map(u => {
              const active = horario.uniforme === u
              return (
                <button key={String(u)} onClick={() => cambiarUniforme(u)}
                  style={{ flex: 1, padding: '.6rem .75rem', border: `1px solid ${active ? 'var(--color-gold)' : 'var(--color-rim-l)'}`, background: active ? 'var(--color-gold)' : 'transparent', color: active ? 'var(--color-bg)' : 'var(--color-ink-dim)', fontFamily: 'var(--font-body)', fontSize: '.68rem', fontWeight: active ? 600 : 300, letterSpacing: '.07em', cursor: 'pointer', transition: 'all .2s', borderRadius: '4px', textTransform: 'uppercase' }}
                >{u ? 'Mismo todos los días' : 'Distinto por día'}</button>
              )
            })}
          </div>

          {activos.length === 0 ? (
            <p style={{ fontSize: '.8rem', color: 'var(--color-ink-ghost)', fontStyle: 'italic', padding: '1rem 0' }}>
              Activá al menos un día arriba para configurar sus horarios.
            </p>
          ) : horario.uniforme ? (
            <div style={{ border: '1px solid var(--color-rim-l)', padding: '1rem', borderRadius: '4px' }}>
              <p style={{ fontSize: '.72rem', color: 'var(--color-ink-ghost)', marginBottom: '.9rem', lineHeight: 1.6 }}>
                Se aplica a {activos.map(d => ABREV_DIA[d]).join(', ')}.
              </p>
              <EditorDia
                dia={horario.dias[diaPlantilla]}
                slotDuration={slotDuration}
                onCambio={c => cambiarDia(diaPlantilla, c)}
              />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
              {ORDEN_SEMANA.map(dow => {
                const d = horario.dias[dow]
                const expandido = abierto === dow
                return (
                  <div key={dow} style={{ border: `1px solid ${expandido ? 'var(--color-gold)' : 'var(--color-rim-l)'}`, borderRadius: '4px', opacity: d.activo ? 1 : .55, transition: 'border-color .2s' }}>
                    <button
                      onClick={() => d.activo && setAbierto(expandido ? null : dow)}
                      style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.75rem', padding: '.85rem 1rem', background: 'none', border: 'none', cursor: d.activo ? 'pointer' : 'default', textAlign: 'left', fontFamily: 'var(--font-body)' }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '.6rem', minWidth: 0 }}>
                        <span style={{ fontSize: '.78rem', fontWeight: 600, color: 'var(--color-ink)', minWidth: '5.5rem' }}>
                          {NOMBRES_DIA[dow]}
                        </span>
                        <span style={{ fontSize: '.72rem', color: 'var(--color-ink-ghost)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {resumenDia(d, slotDuration)}
                        </span>
                      </span>
                      {d.activo && (
                        <span style={{ fontSize: '.7rem', color: 'var(--color-gold)', flexShrink: 0, letterSpacing: '.08em', textTransform: 'uppercase' }}>
                          {expandido ? 'Cerrar' : 'Editar'}
                        </span>
                      )}
                    </button>
                    {expandido && d.activo && (
                      <div style={{ padding: '0 1rem 1rem', borderTop: '1px solid var(--color-rim-l)', paddingTop: '1rem' }}>
                        <EditorDia dia={d} slotDuration={slotDuration} onCambio={c => cambiarDia(dow, c)} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </Section>

        {/* ── 3. Parámetros ── */}
        <Section number="3" title="Parámetros">
          <div>
            <Label>Anticipación mínima para reservar:</Label>
            <select value={minAdv} onChange={e => setMinAdv(parseInt(e.target.value))} style={{ maxWidth: '220px' }}>
              {ADVANCE_OPTIONS.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
            </select>
          </div>
        </Section>

        <div style={{ display: 'flex', gap: '.75rem', padding: '1rem', border: '1px solid var(--color-rim-l)', background: 'rgba(196,153,90,.06)', borderRadius: '4px' }}>
          <span style={{ color: 'var(--color-gold)', fontSize: '1rem', lineHeight: 1 }}>ℹ</span>
          <p style={{ fontSize: '.75rem', color: 'var(--color-ink-dim)', lineHeight: 1.6, margin: 0 }}>
            Los cambios solo afectarán a las nuevas citas. Las citas ya programadas permanecerán sin cambios.
          </p>
        </div>

      </fieldset>

      {!readOnly && (
        <button onClick={handleSave} disabled={saving}
          style={{ width: '100%', padding: '1rem', background: saving ? 'var(--color-rim-l)' : 'var(--color-gold)', color: saving ? 'var(--color-ink-ghost)' : 'var(--color-bg)', fontFamily: 'var(--font-body)', fontSize: '.78rem', fontWeight: 600, letterSpacing: '.15em', textTransform: 'uppercase', border: 'none', cursor: saving ? 'not-allowed' : 'pointer', transition: 'background .3s', borderRadius: '4px' }}
          onMouseEnter={e => { if (!saving) e.currentTarget.style.background = 'var(--color-gold-l)' }}
          onMouseLeave={e => { if (!saving) e.currentTarget.style.background = 'var(--color-gold)' }}
        >
          {saving ? 'Guardando…' : 'Guardar cambios'}
        </button>
      )}

      <div style={{ position: 'fixed', left: '1rem', right: '1rem', bottom: saved ? '1.5rem' : '-4rem', maxWidth: '420px', margin: '0 auto', transition: 'bottom .35s ease', zIndex: 1000, display: 'flex', alignItems: 'center', gap: '.6rem', background: 'var(--color-bg)', border: '1px solid var(--color-gold)', padding: '.85rem 1.5rem', boxShadow: '0 4px 20px rgba(0,0,0,.35)', borderRadius: '4px' }}>
        <span style={{ color: 'var(--color-gold)', fontSize: '1rem', flexShrink: 0 }}>✓</span>
        <span style={{ fontSize: '.8rem', color: 'var(--color-ink)', fontFamily: 'var(--font-body)' }}>Cambios guardados</span>
      </div>

      <div style={{ position: 'fixed', left: '1rem', right: '1rem', bottom: error ? '1.5rem' : '-4rem', maxWidth: '420px', margin: '0 auto', transition: 'bottom .35s ease', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.9rem', background: 'var(--color-bg)', border: '1px solid #c47070', padding: '.85rem 1.5rem', boxShadow: '0 4px 20px rgba(0,0,0,.35)', borderRadius: '4px' }}>
        <span style={{ fontSize: '.8rem', color: 'var(--color-ink)', fontFamily: 'var(--font-body)' }}>{error || 'Error al guardar'}</span>
        <button onClick={handleSave} disabled={saving}
          style={{ background: 'transparent', border: 'none', color: '#c47070', fontSize: '.72rem', fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', cursor: 'pointer', padding: 0, flexShrink: 0 }}
        >Reintentar</button>
      </div>
    </div>
  )
}

/* ── Editor de un día ─────────────────────────────────────── */

/**
 * Un día se configura por tramos o escribiendo las horas a mano.
 *
 * El modo manual existe para los horarios que no caen en una grilla pareja
 * —09:30, 10:00, 11:00— que antes solo se podían dejar escritos en el código.
 */
function EditorDia({ dia, slotDuration, onCambio }: {
  dia: DiaHorario
  slotDuration: number
  onCambio: (c: Partial<DiaHorario>) => void
}) {
  const [nuevaHora, setNuevaHora] = useState('')

  const agregarTramo = () => {
    const ultimo = dia.tramos[dia.tramos.length - 1]
    const desde = ultimo ? ultimo.hasta : '09:00'
    const hasta = minutos(desde) + 240 < 24 * 60 ? `${String(Math.floor((minutos(desde) + 240) / 60)).padStart(2, '0')}:00` : '23:00'
    onCambio({ tramos: [...dia.tramos, { desde, hasta }] })
  }

  const agregarHora = () => {
    if (!nuevaHora || dia.slots.includes(nuevaHora)) { setNuevaHora(''); return }
    onCambio({ slots: [...dia.slots, nuevaHora].sort() })
    setNuevaHora('')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

      {/* Rango / Manual */}
      <div style={{ display: 'flex', gap: '.4rem' }}>
        {(['rango', 'manual'] as const).map(m => {
          const active = dia.modo === m
          return (
            <button key={m} onClick={() => onCambio({ modo: m })}
              style={{ flex: 1, padding: '.45rem .6rem', border: `1px solid ${active ? 'var(--color-gold)' : 'var(--color-rim-l)'}`, background: active ? 'rgba(196,153,90,.14)' : 'transparent', color: active ? 'var(--color-gold)' : 'var(--color-ink-dim)', fontFamily: 'var(--font-body)', fontSize: '.64rem', fontWeight: active ? 600 : 300, letterSpacing: '.07em', cursor: 'pointer', transition: 'all .2s', borderRadius: '4px', textTransform: 'uppercase' }}
            >{m === 'rango' ? 'Por tramos' : 'Horas exactas'}</button>
          )
        })}
      </div>

      {dia.modo === 'rango' ? (
        <>
          <p style={{ fontSize: '.72rem', color: 'var(--color-ink-ghost)', lineHeight: 1.6, margin: 0 }}>
            Los turnos se arman cada {slotDuration} minutos dentro de cada tramo.
            Para una pausa al mediodía, usá dos tramos.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '.6rem' }}>
            {dia.tramos.map((t, i) => (
              <div key={i} style={{ display: 'flex', gap: '.75rem', alignItems: 'flex-end' }}>
                <TimeField label="Desde" value={t.desde}
                  onChange={v => onCambio({ tramos: dia.tramos.map((x, n) => n === i ? { ...x, desde: v } : x) })} />
                <TimeField label="Hasta" value={t.hasta}
                  onChange={v => onCambio({ tramos: dia.tramos.map((x, n) => n === i ? { ...x, hasta: v } : x) })} />
                <button
                  onClick={() => onCambio({ tramos: dia.tramos.filter((_, n) => n !== i) })}
                  disabled={dia.tramos.length === 1}
                  aria-label="Quitar tramo"
                  style={{ width: '2.1rem', height: '2.1rem', flexShrink: 0, display: 'grid', placeItems: 'center', background: 'none', border: '1px solid var(--color-rim-l)', borderRadius: '4px', color: 'var(--color-ink-ghost)', cursor: dia.tramos.length === 1 ? 'not-allowed' : 'pointer', opacity: dia.tramos.length === 1 ? .4 : 1, padding: 0 }}
                ><X size={13} /></button>
              </div>
            ))}
          </div>
          <button onClick={agregarTramo}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '.4rem', padding: '.55rem', background: 'none', border: '1px dashed var(--color-rim-l)', borderRadius: '4px', color: 'var(--color-gold)', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '.66rem', fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase' }}
          ><Plus size={13} /> Agregar tramo</button>
        </>
      ) : (
        <>
          <p style={{ fontSize: '.72rem', color: 'var(--color-ink-ghost)', lineHeight: 1.6, margin: 0 }}>
            Cada hora que agregues es un turno. Sirve cuando los horarios no son parejos.
          </p>
          <div style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-end' }}>
            <TimeField label="Nueva hora" value={nuevaHora} onChange={setNuevaHora} />
            <button onClick={agregarHora} disabled={!nuevaHora}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem', padding: '.5rem .8rem', background: nuevaHora ? 'var(--color-gold)' : 'var(--color-rim-l)', border: 'none', borderRadius: '4px', color: nuevaHora ? 'var(--color-bg)' : 'var(--color-ink-ghost)', cursor: nuevaHora ? 'pointer' : 'not-allowed', fontFamily: 'var(--font-body)', fontSize: '.66rem', fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', flexShrink: 0, height: '2.1rem' }}
            ><Plus size={13} /> Agregar</button>
          </div>

          {dia.slots.length === 0 ? (
            <p style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: '.75rem', color: 'var(--color-ink-ghost)', fontStyle: 'italic' }}>
              <Clock size={13} /> Todavía sin horarios.
            </p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem' }}>
              {dia.slots.map(s => (
                <span key={s}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem', padding: '.35rem .5rem .35rem .65rem', border: '1px solid var(--color-rim-l)', borderRadius: '999px', fontSize: '.74rem', color: 'var(--color-ink)', fontFamily: 'var(--font-body)', fontVariantNumeric: 'tabular-nums' }}
                >
                  {s}
                  <button onClick={() => onCambio({ slots: dia.slots.filter(x => x !== s) })}
                    aria-label={`Quitar ${s}`}
                    style={{ display: 'grid', placeItems: 'center', width: '1.1rem', height: '1.1rem', background: 'none', border: 'none', borderRadius: '50%', color: 'var(--color-ink-ghost)', cursor: 'pointer', padding: 0, flexShrink: 0 }}
                  ><X size={11} /></button>
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/* ── Mini components ── */

function Section({ number, title, children }: { number: string; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem', marginBottom: '1rem' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '1.6rem', height: '1.6rem', border: '1px solid var(--color-gold)', color: 'var(--color-gold)', fontSize: '.75rem', fontFamily: 'var(--font-body)', borderRadius: '50%', flexShrink: 0 }}>{number}</span>
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', color: 'var(--color-ink)', margin: 0, fontWeight: 400 }}>{title}</h3>
      </div>
      {children}
    </div>
  )
}

function Label({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <label style={{ fontWeight: '500', fontSize: '.63rem', letterSpacing: '.15em', textTransform: 'uppercase', color: 'var(--color-ink-dim)', display: 'block', marginBottom: '.35rem', ...style }}>{children}</label>
}

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '.3rem', flex: 1, minWidth: 0 }}>
      <label style={{ fontWeight: '500', fontSize: '.6rem', letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--color-ink-dim)' }}>{label}</label>
      <input type="time" value={value} onChange={e => onChange(e.target.value)} style={{ width: '100%' }} />
    </div>
  )
}
