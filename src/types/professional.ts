export interface ProService {
  id: string
  name: string
  tag: string
  /** Only set for services with a non-default duration (e.g. tinte=120). Otherwise derived from DB slotDuration. */
  durationMins?: number
  price?: string
  description: string
  /** Optional image URL shown at the top of the card (e.g. '/services/botox.jpg') */
  image?: string
}

export interface ProCredential {
  label: string
  value: string
}

/** Color theme — solo necesitas cambiar el acento y el modo */
export interface ProfessionalTheme {
  mode?: 'light' | 'dark' // 'dark' por defecto
  accent: string // color principal: botones, highlights, títulos em
  accentLight?: string // hover del acento (si no se pone, se calcula solo)
  /**
   * Tipografías personalizadas. Si no se especifica, usa Cormorant Garamond + Jost.
   *
   * display → títulos grandes (h1, h2, h3, quotes)
   * body    → texto corriente, botones, labels
   * googleFontsUrl → URL de Google Fonts para cargar las fuentes (opcional si ya están instaladas)
   *
   * Ejemplo:
   *   display: 'Playfair Display'
   *   body: 'DM Sans'
   *   googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;1,400&family=DM+Sans:wght@300;400;500&display=swap'
   */
  fonts?: {
    display: string
    body: string
    googleFontsUrl?: string
  }
}

/** Miembro del staff dentro de una agencia (varios profesionales bajo un mismo slug) */
export interface StaffMember {
  /** Usado en la URL: /:slug/setup/:id */
  id: string
  name: string
  shortName?: string
  title?: string
  photo?: string
  phone?: string

  /** Su propio negocio en Supabase — citas, horarios y notificaciones independientes */
  businessId: string
  calendarFeedUrl?: string

  /** Contraseña propia para entrar a /:slug/setup/:id */
  setupPassword?: string

  /** Servicios propios del staff. Si se define, reemplaza los servicios del profesional en el booking. */
  services?: ProService[]
}

/*
 * NOTA · acá vivía `BookingConfig`, que modelaba el horario como un rango
 * general con una pausa y dos excepciones sueltas para sábado y domingo. No
 * alcanzaba para "los martes abro más tarde". Lo reemplaza `HorarioSemanal`
 * en lib/horarios.ts, con los siete días explícitos.
 */

export interface Professional {
  // ── URL ─────────────────────────────────────────────────────
  slug: string

  /** Category shown in the home page filters */
  category?: 'medico' | 'dentista' | 'barbero' | 'psicologo' | 'estetica' | 'otro'

  /** Optional logo image path (e.g. '/logos/doctor_melgar.png').
   *  If provided, the Navbar shows it alongside the text name. */
  logo?: string

  /** Hero section photo — shown on the right side of the hero on desktop,
   *  above the content on mobile. No padding/border, full bleed. */
  heroPhoto?: string

  /**
   * Photos for the About section.
   * - 1 photo  → shows as static image
   * - 2+ photos → auto-rotating carousel (changes every 4.5s)
   * Paths relative to /public  e.g. ['/photos/dr1.jpg', '/photos/dr2.jpg']
   */
  photos?: string[]

  // ── Identidad ───────────────────────────────────────────────
  name: string
  shortName: string
  title: string
  specialty: string

  // ── Hero ────────────────────────────────────────────────────
  location: string
  tagline: string
  taglineSub: string
  stats: { n: string; label: string }[]

  // ── Acerca de ───────────────────────────────────────────────
  aboutTitle: string
  bio: string
  credentials: ProCredential[]

  /** Frase final que aparece debajo del Acerca de — centrada y destacada */
  finalQuote?: string

  // ── Servicios ───────────────────────────────────────────────
  services: ProService[]

  /** Google Maps link — shown in hero as "Ubicación" button */
  mapUrl?: string

  /*
   * NOTA · acá había `timeSlots` / `satTimeSlots`, listas de horarios escritas
   * a mano que pisaban la generación automática. Servían para los horarios
   * irregulares, pero quedaban fuera del panel: cambiar una hora exigía tocar
   * código y desplegar. Ahora eso se configura día por día desde el panel y
   * vive en schedule_settings.week_schedule.
   */

  // ── Contacto ────────────────────────────────────────────────
  phone: string
  email: string
  address: string
  /** Short location hint shown only in the booking confirmation (e.g. "Piso 1, Of. 8B") */
  addressDetail?: string
  schedule: string[]

  // ── Tema visual ─────────────────────────────────────────────
  theme?: ProfessionalTheme

  // ── Supabase / Calendario ────────────────────────────────────
  businessId: string
  calendarFeedUrl: string

  // ── Acceso al panel ?setup ───────────────────────────────────
  /** Contraseña simple para entrar al panel sin Google (opcional, modo rápido) */
  setupPassword?: string

  // ── Agencia: varios profesionales bajo el mismo slug ──────────
  /** Si está presente, el booking dialog pide elegir profesional,
   *  y cada uno tiene su propio panel en /:slug/setup/:staffId */
  staff?: StaffMember[]
}
