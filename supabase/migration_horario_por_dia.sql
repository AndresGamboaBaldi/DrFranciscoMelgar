-- ============================================================
--  Horario configurable día por día
--  Ejecutar en: Supabase → SQL Editor
--
--  Hasta ahora el horario era un rango general (work_start /
--  work_end) con una pausa y dos excepciones sueltas para sábado
--  y domingo. No se podía decir "los martes abro más tarde", y
--  los horarios que no caen en una grilla pareja — 09:30, 10:00,
--  11:00, 18:00, 18:30 — no se podían expresar: iban hardcodeados
--  en professionals.ts, fuera del alcance del panel.
--
--  `week_schedule` reemplaza todo eso con los 7 días explícitos,
--  cada uno con sus tramos o con su lista manual de horas.
--
--  Las columnas viejas NO se borran: se siguen escribiendo como
--  proyección para que nada que las lea se rompa, y sirven de
--  respaldo para las filas que todavía no se guardaron con el
--  panel nuevo.
-- ============================================================

alter table schedule_settings
  add column if not exists week_schedule jsonb;


-- ── Jhoel: sus slots fijos pasan a la base ──────────────────
--  Venían de professionals.ts. Son irregulares a propósito, así
--  que entran en modo 'manual' y no como rango.
update schedule_settings
set week_schedule = jsonb_build_object(
  'uniforme', false,
  'dias', jsonb_build_array(
    -- 0 domingo
    jsonb_build_object('activo', false, 'modo', 'manual', 'tramos', '[]'::jsonb, 'slots', '[]'::jsonb),
    -- 1..5 lunes a viernes
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    -- 6 sábado: abre antes
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["08:00","09:00","09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb)
  )
)
where business_id = 'jhoel_cuts';


-- ── Andrés: mismo caso ──────────────────────────────────────
update schedule_settings
set week_schedule = jsonb_build_object(
  'uniforme', false,
  'dias', jsonb_build_array(
    jsonb_build_object('activo', false, 'modo', 'manual', 'tramos', '[]'::jsonb, 'slots', '[]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb),
    jsonb_build_object('activo', true, 'modo', 'manual', 'tramos', '[]'::jsonb,
      'slots', '["08:00","09:00","09:30","10:00","11:00","13:00","14:00","15:00","16:00","17:00","18:00","18:30"]'::jsonb)
  )
)
where business_id = 'andres';


-- ── Comprobación ────────────────────────────────────────────
-- Las dos filas de arriba deben traer week_schedule; el resto en null
-- (se derivan de las columnas viejas hasta que se guarden desde el panel).
-- select business_id,
--        week_schedule is not null as tiene_horario_nuevo,
--        work_days, work_start, work_end
-- from schedule_settings
-- order by business_id;
