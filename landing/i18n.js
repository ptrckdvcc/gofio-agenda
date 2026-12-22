/** Landing ES/EN — Spanish default; shares `agenda.locale` with the app. */

export const LANDING_LOCALE_KEY = 'agenda.locale'

/** @typedef {'es' | 'en'} LandingLocale */

/** @type {Record<LandingLocale, Record<string, string>>} */
const copy = {
  es: {
    skip: 'Saltar al contenido',
    navMain: 'Principal',
    navFeatures: 'Funciones',
    navHow: 'Cómo funciona',
    navPrice: 'Precio',
    navFaq: 'Preguntas',
    navDemo: 'Demo',
    navMenu: 'Abrir menú',
    navMenuClose: 'Cerrar menú',
    langLabel: 'Idioma',
    docTitle: 'gofio agenda — citas online con recordatorios WhatsApp para tu negocio',
    heroEyebrow: 'Para negocios de citas',
    heroTitle: 'Tu agenda llena. Tu teléfono en silencio.',
    heroTitleLine1: 'Tu agenda llena.',
    heroTitleLine2: 'Tu teléfono en silencio.',
    heroLead:
      'Reserva online para fisioterapeutas, centros de estética, peluquerías, nutricionistas y más. Tus clientes eligen hueco; tú trabajas. Recordatorios por WhatsApp y SMS para reducir ausencias.',
    heroCta: 'Prueba 30 días gratis',
    heroDemo: 'Probar la demo',
    heroSecondary: 'Ver cómo funciona',
    heroFineTrial: 'Prueba 30 días gratis',
    heroFineCard: 'Sin tarjeta',
    heroFineLock: 'Sin permanencia',
    painTitle: '¿Te suena?',
    painLead: 'El día a día de quien vive de las citas — sin dramatizar, con hechos.',
    painCarouselAria: 'Situaciones del día a día',
    painCarouselRole: 'carrusel',
    painDotsAria: 'Casos',
    painCaseN: 'Caso {n} de {total}',
    painSlideN: '{n} de {total}',
    pain1Title: 'El teléfono suena mientras atiendes',
    pain1Body:
      'Cada llamada para «¿tienen hueco?» te saca del trabajo que sí facturas. Entre sesión y sesión acabas negociando horarios en vez de atender. Al final del día has facturado menos y contestado más.',
    pain1Alt: 'Ilustración de una llamada interrumpiendo el trabajo',
    pain2Title: 'Huecos vacíos por no-shows',
    pain2Body:
      'Una ausencia sin avisar es dinero y tiempo que no vuelven. Ese hueco ya no se rellena a última hora y el profesional se queda esperando. Sin un recordatorio automático, las ausencias se cuelan en la agenda cada semana.',
    pain2Alt: 'Ilustración de un hueco vacío por no-show',
    pain3Title: 'WhatsApp infinito',
    pain3Body:
      'Confirmar, reprogramar y recordar a mano no escala cuando creces. Los hilos se mezclan con mensajes personales y es fácil perder una confirmación. Cuando el equipo crece, el chat deja de ser una agenda fiable.',
    pain3Alt: 'Ilustración de un chat de WhatsApp interminable',
    pain4Title: 'Google Calendar no basta',
    pain4Body:
      'Gestionar Calendar por un lado y WhatsApp por otro invita a dobles reservas y huecos fantasma. Cada cambio hay que repetirlo en dos sitios — y alguien se entera tarde. No es una agenda de citas: es un calendario genérico que no cierra el círculo contigo y tu cliente.',
    pain4Alt: 'Ilustración de Google Calendar y WhatsApp desincronizados',
    calcTitle: 'Cuánto pierdes al mes',
    calcLead: 'Una estimación orientativa a partir de ausencias y tiempo en el teléfono.',
    calcNoshows: 'Ausencias sin avisar / mes',
    calcPrice: 'Precio medio de una cita (€)',
    calcHours: 'Horas al mes gestionando citas a mano',
    calcHourly: 'Valor de tu hora de trabajo (€)',
    calcEyebrow: 'Estimación',
    calcCouldLose: 'Podrías estar dejando escapar',
    calcNotice:
      'Aviso: es una estimación educativa, no un cálculo financiero ni una promesa de ahorro. Úsala solo para pensar en tu caso.',
    profTitle: 'Para tu negocio',
    profLead:
      'Pensado para equipos pequeños (1–5 profesionales). La demo pública será de fisioterapia; el producto no es solo para fisioterapeutas.',
    prof1Title: 'Fisioterapia',
    prof1Body: 'Tipos de cita, especialistas y huecos que el paciente reserva solo.',
    prof1Alt: 'Ilustración de fisioterapia',
    prof2Title: 'Osteopatía',
    prof2Body: 'Sesiones largas, recordatorios claros y menos idas y venidas por chat.',
    prof2Alt: 'Ilustración de osteopatía',
    prof3Title: 'Podología',
    prof3Body: 'Agenda por profesional y control de huecos sin llamar entre pacientes.',
    prof3Alt: 'Ilustración de podología',
    prof4Title: 'Nutrición',
    prof4Body: 'Seguimientos y primeras visitas con duración distinta, bien visibles.',
    prof4Alt: 'Ilustración de nutrición',
    prof5Title: 'Centros de estética',
    prof5Body: 'Varios tratamientos y profesionales en una sola agenda compartida.',
    prof5Alt: 'Ilustración de centros de estética',
    prof6Title: 'Peluquerías y barberías',
    prof6Body: 'Reserva online que respeta tu cadencia de huecos y tu equipo.',
    prof6Alt: 'Ilustración de peluquerías y barberías',
    prof7Title: 'Entrenadores personales',
    prof7Body: 'Sesiones 1:1 sin perder la mañana confirmando por WhatsApp.',
    prof7Alt: 'Ilustración de entrenadores personales',
    prof8Title: 'Psicología',
    prof8Body:
      'Tus pacientes reservan y reciben su recordatorio sin que tengas que interrumpir una sesión.',
    prof8Alt: 'Ilustración de psicología',
    stepsTitle: 'Cómo funciona',
    stepsLead: 'Cuatro pasos. Sin instalar apps raras en el móvil de tus clientes.',
    step1Title: 'Configuras tu negocio',
    step1Body: 'Horarios, profesionales, tipos de cita y precio base.',
    step1Alt: 'Configuración de horarios, equipo y tipos de cita',
    step2Title: 'Compartes tu enlace',
    step2Body: 'Un enlace de reserva por estudio: agenda.gofio.app/tu-negocio.',
    step2Alt: 'Enlace de reserva y código QR para compartir',
    step3Title: 'Ellos eligen hueco',
    step3Body: 'Ven disponibilidad real y confirman en el móvil.',
    step3Alt: 'Cliente eligiendo día y hora en el móvil',
    step4Title: 'Lo ves en tu agenda',
    step4Body: 'La cita aparece en el día: huecos, cambios y equipo en un solo sitio.',
    step4Alt: 'Agenda del negocio con la cita confirmada',
    featuresTitle: 'Todo lo que necesitas, sin ruido',
    featuresLead: 'Una función por bloque. Prueba también la demo interactiva de Alisio.',
    feature1Title: 'Reserva online clara',
    feature1Body:
      'El cliente elige día en el calendario, el servicio, el profesional y un hueco libre según tu cadencia. Confirma en el móvil — tú dejas de negociar horarios mensaje a mensaje.',
    feature1Alt: 'Pantalla de reserva online en el móvil',
    feature2Title: 'Agenda del negocio',
    feature2Body:
      'Ves el día completo: citas, huecos libres y qué profesional atiende cada una. Desde ahí mueves, cancelas o rellenas un hueco sin pelearte con una hoja de cálculo.',
    feature2Alt: 'Agenda del dueño en el móvil',
    feature3Title: 'Recordatorios WhatsApp y SMS',
    feature3Body:
      'Al reservar, el cliente recibe confirmación por WhatsApp o SMS. Un recordatorio automático llega unas 24 h antes para que llegue — o cancele a tiempo. Si cancela, también se avisa por el mismo canal.',
    feature3Alt: 'Ejemplo de recordatorio de cita',
    feature4Title: 'Tipos de cita y equipo',
    feature4Body:
      'Define duración y precio por tipo de cita, y qué profesionales pueden ofrecer cada uno. Así la reserva solo muestra opciones reales. El plan estándar incluye hasta 5 profesionales.',
    feature4Alt: 'Tipos de cita en ajustes',
    demoTitle: 'Prueba la demo',
    demoLead:
      'Entra en Fisioterapia Alisio: un sandbox con citas, especialistas y lista de espera. Cada visita crea su propia copia (24 h). En la siguiente pantalla eliges si pruebas como cliente o como negocio.',
    demoCta: 'Entrar en la demo',
    compareTitle: 'Papel, WhatsApp… o gofio agenda',
    compareLead: 'Sin nombrar a la competencia. Solo lo que cambia en el día a día.',
    compareColSituation: '',
    compareColPaper: 'Papel / Excel',
    compareColWa: 'Solo WhatsApp',
    compareColAgenda: 'gofio agenda',
    compareR1c1: 'Reservar un hueco',
    compareR1c2: 'Llamada o mensaje',
    compareR1c3: 'Ida y vuelta en el chat',
    compareR1c4: 'El cliente elige solo',
    compareR2c1: 'Recordatorios',
    compareR2c2: 'Manual o ninguno',
    compareR2c3: 'Los escribes tú',
    compareR2c4: 'WhatsApp / SMS automáticos',
    compareR3c1: 'Varios profesionales',
    compareR3c2: 'Fácil equivocarse',
    compareR3c3: 'Caos de hilos',
    compareR3c4: 'Agenda por persona',
    compareR4c1: 'Cambios de última hora',
    compareR4c2: 'Borrón y cuenta nueva',
    compareR4c3: 'Otro mensaje más',
    compareR4c4: 'Se ve al momento',
    priceTitle: 'Precio simple',
    priceLead: 'Un plan. Sin sorpresas en la letra pequeña de marketing.',
    priceEyebrow: 'Plan estudio',
    priceAmountPeriod: '/ mes',
    priceAmountTax: 'IGIC no incluido',
    priceLi1: 'Hasta 5 profesionales',
    priceLi2: 'Reserva online con tu enlace',
    priceLi3: 'Recordatorios WhatsApp y SMS',
    priceLi4: 'Tipos de cita, horarios y lista de espera',
    priceUpsell: '¿Más de 5 profesionales? Escríbenos',
    priceCta: 'Empezar prueba gratis',
    trialTitle: 'Prueba 30 días gratis',
    trialLead:
      'Prueba 30 días gratis · Sin tarjeta · Sin permanencia. Crea tu cuenta ahora: verificamos móvil y email, y te dejamos la agenda lista con servicios de ejemplo.',
    trialCta: 'Quiero 30 días gratis',
    faqTitle: 'Preguntas frecuentes',
    faq1Q: '¿Funciona para mi profesión?',
    faq1A:
      'Sí. Está pensado para negocios de citas con 1 a 5 profesionales: fisioterapia, osteopatía, podología, nutrición, estética, peluquerías y barberías, entrenadores personales, psicología y oficios parecidos.',
    faq2Q: '¿Cuánto cuesta?',
    faq2A:
      '29 € al mes (IGIC no incluido), hasta 5 profesionales. Si necesitas más, escríbenos.',
    faq3Q: '¿Hay que poner tarjeta para la prueba?',
    faq3A: 'Prueba 30 días gratis · Sin tarjeta · Sin permanencia.',
    faq4Q: '¿Los clientes necesitan instalar una app?',
    faq4A: 'No. Reservan desde el navegador del móvil con tu enlace.',
    faq5Q: '¿Cuándo puedo ver la demo?',
    faq5A:
      'Ya puedes probar Fisioterapia Alisio: usa «Probar como negocio» o «Probar como cliente». El mismo navegador reutiliza el sandbox (24 h).',
    contactTitle: 'Habla con nosotros',
    contactLead: '¿Dudas o necesitas más de 5 profesionales?',
    contactTrialLink: 'Empieza la prueba gratis',
    leadName: 'Nombre',
    leadEmail: 'Email',
    leadPhone: 'Teléfono',
    leadBusiness: 'Negocio',
    leadProfession: 'Profesión',
    leadProfessionPh: 'Ej. psicología, estética…',
    leadMessage: 'Mensaje',
    consentBefore: 'He leído la',
    consentPrivacy: 'política de privacidad',
    consentMid: ' y consiento que ',
    consentAfter:
      ' trate mis datos para responder a esta solicitud y activar la prueba. *',
    leadSubmit: 'Enviar y pedir prueba',
    leadNeedConsent: 'Necesitamos tu consentimiento RGPD para enviarlo.',
    leadSending: 'Enviando…',
    leadThanks: 'Gracias. Te escribimos pronto para activar tu mes de prueba.',
    leadRateLimit: 'Demasiados envíos. Prueba de nuevo en unos minutos.',
    leadError: 'No se pudo enviar. Revisa los datos o escríbenos a hola@gofio.app.',
    footerTaxId: 'NIF',
    footerProvisional: 'Datos societarios provisionales hasta el lanzamiento público.',
    footerLegalNav: 'Legal',
    footerLegal: 'Aviso legal',
    footerPrivacy: 'Privacidad',
    footerCookies: 'Cookies',
    footerTerms: 'Términos',
  },
  en: {
    skip: 'Skip to content',
    navMain: 'Main',
    navFeatures: 'Features',
    navHow: 'How it works',
    navPrice: 'Pricing',
    navFaq: 'FAQ',
    navDemo: 'Demo',
    navMenu: 'Open menu',
    navMenuClose: 'Close menu',
    langLabel: 'Language',
    docTitle: 'gofio agenda — online appointments with WhatsApp reminders for your business',
    heroEyebrow: 'For appointment businesses',
    heroTitle: 'A full calendar. A quiet phone.',
    heroTitleLine1: 'A full calendar.',
    heroTitleLine2: 'A quiet phone.',
    heroLead:
      'Online booking for physios, beauty studios, salons, nutritionists and more. Clients pick a slot; you work. WhatsApp and SMS reminders to cut no-shows.',
    heroCta: 'Try 30 days free',
    heroDemo: 'Try the demo',
    heroSecondary: 'See how it works',
    heroFineTrial: 'Try 30 days free',
    heroFineCard: 'No card',
    heroFineLock: 'No lock-in',
    painTitle: 'Sound familiar?',
    painLead: 'Day-to-day life when you live on appointments — straight facts, no drama.',
    painCarouselAria: 'Everyday situations',
    painCarouselRole: 'carousel',
    painDotsAria: 'Cases',
    painCaseN: 'Case {n} of {total}',
    painSlideN: '{n} of {total}',
    pain1Title: 'The phone rings while you are with a client',
    pain1Body:
      'Every “any openings?” call pulls you out of billable work. Between sessions you end up negotiating times instead of treating. By the end of the day you have billed less and answered more.',
    pain1Alt: 'Illustration of a call interrupting work',
    pain2Title: 'Empty slots from no-shows',
    pain2Body:
      'A no-show without notice is money and time you do not get back. That slot will not refill at the last minute, and the pro is left waiting. Without an automatic reminder, gaps sneak into the calendar every week.',
    pain2Alt: 'Illustration of an empty slot from a no-show',
    pain3Title: 'Endless WhatsApp',
    pain3Body:
      'Confirming, rescheduling and reminding by hand does not scale as you grow. Threads mix with personal chats and it is easy to miss a confirmation. When the team grows, chat stops being a reliable calendar.',
    pain3Alt: 'Illustration of an endless WhatsApp chat',
    pain4Title: 'Google Calendar is not enough',
    pain4Body:
      'Managing Calendar on one side and WhatsApp on the other invites double bookings and ghost slots. Every change has to be repeated in two places — and someone finds out late. It is not an appointment book: it is a generic calendar that never closes the loop with you and your client.',
    pain4Alt: 'Illustration of Google Calendar and WhatsApp out of sync',
    calcTitle: 'What you lose each month',
    calcLead: 'A rough estimate from no-shows and time spent on the phone.',
    calcNoshows: 'No-shows / month',
    calcPrice: 'Average appointment price (€)',
    calcHours: 'Hours per month managing bookings by hand',
    calcHourly: 'Value of your working hour (€)',
    calcEyebrow: 'Estimate',
    calcCouldLose: 'You could be leaving on the table',
    calcNotice:
      'Note: this is an educational estimate, not a financial calculation or a savings promise. Use it only to think through your case.',
    profTitle: 'Built for your business',
    profLead:
      'Made for small teams (1–5 professionals). The public demo is a physio studio; the product is not physio-only.',
    prof1Title: 'Physiotherapy',
    prof1Body: 'Appointment types, specialists and slots patients book themselves.',
    prof1Alt: 'Physiotherapy illustration',
    prof2Title: 'Osteopathy',
    prof2Body: 'Longer sessions, clear reminders and fewer back-and-forth chats.',
    prof2Alt: 'Osteopathy illustration',
    prof3Title: 'Podiatry',
    prof3Body: 'Per-pro calendars and slot control without calling between patients.',
    prof3Alt: 'Podiatry illustration',
    prof4Title: 'Nutrition',
    prof4Body: 'Follow-ups and first visits with different lengths, clearly shown.',
    prof4Alt: 'Nutrition illustration',
    prof5Title: 'Beauty studios',
    prof5Body: 'Several treatments and pros on one shared calendar.',
    prof5Alt: 'Beauty studio illustration',
    prof6Title: 'Hair salons & barbers',
    prof6Body: 'Online booking that respects your slot cadence and your team.',
    prof6Alt: 'Hair salon and barbershop illustration',
    prof7Title: 'Personal trainers',
    prof7Body: '1:1 sessions without losing the morning confirming on WhatsApp.',
    prof7Alt: 'Personal trainer illustration',
    prof8Title: 'Psychology',
    prof8Body:
      'Clients book and get their reminder without you interrupting a session.',
    prof8Alt: 'Psychology illustration',
    stepsTitle: 'How it works',
    stepsLead: 'Four steps. No odd apps on your clients’ phones.',
    step1Title: 'Set up your business',
    step1Body: 'Hours, professionals, appointment types and base price.',
    step1Alt: 'Setup of hours, team and appointment types',
    step2Title: 'Share your link',
    step2Body: 'One booking link per studio: agenda.gofio.app/your-business.',
    step2Alt: 'Booking link and QR code to share',
    step3Title: 'They pick a slot',
    step3Body: 'They see real availability and confirm on mobile.',
    step3Alt: 'Client picking day and time on a phone',
    step4Title: 'You see it on your agenda',
    step4Body: 'The booking lands on your day view: slots, changes and team in one place.',
    step4Alt: 'Business agenda with the confirmed appointment',
    featuresTitle: 'Everything you need, without the noise',
    featuresLead: 'One job per block. Also try the interactive Alisio demo.',
    feature1Title: 'Clear online booking',
    feature1Body:
      'Clients pick a day on the calendar, the service, the professional and an open slot for your cadence. They confirm on their phone — you stop negotiating times message by message.',
    feature1Alt: 'Online booking screen on a phone',
    feature2Title: 'Business agenda',
    feature2Body:
      'See the full day: appointments, free slots and which pro handles each one. From there you move, cancel or fill a gap without fighting a spreadsheet.',
    feature2Alt: 'Owner agenda on a phone',
    feature3Title: 'WhatsApp and SMS reminders',
    feature3Body:
      'When someone books, they get a WhatsApp or SMS confirmation. An automatic reminder goes out about 24 hours before so they show up — or cancel in time. Cancellations are notified on the same channel too.',
    feature3Alt: 'Example appointment reminder',
    feature4Title: 'Appointment types and team',
    feature4Body:
      'Set duration and price per appointment type, and which professionals can offer each one. Booking then only shows real options. The standard plan includes up to 5 professionals.',
    feature4Alt: 'Appointment types in settings',
    demoTitle: 'Try the demo',
    demoLead:
      'Open Fisioterapia Alisio: a sandbox with appointments, specialists and a waiting list. Each visit creates its own copy (24 h). On the next screen you choose client or business.',
    demoCta: 'Enter the demo',
    compareTitle: 'Paper, WhatsApp… or gofio agenda',
    compareLead: 'No naming competitors. Just what changes day to day.',
    compareColSituation: '',
    compareColPaper: 'Paper / Excel',
    compareColWa: 'WhatsApp only',
    compareColAgenda: 'gofio agenda',
    compareR1c1: 'Book a slot',
    compareR1c2: 'Call or message',
    compareR1c3: 'Back and forth in chat',
    compareR1c4: 'Client picks themselves',
    compareR2c1: 'Reminders',
    compareR2c2: 'Manual or none',
    compareR2c3: 'You type them',
    compareR2c4: 'Automatic WhatsApp / SMS',
    compareR3c1: 'Several professionals',
    compareR3c2: 'Easy to mix up',
    compareR3c3: 'Thread chaos',
    compareR3c4: 'Calendar per person',
    compareR4c1: 'Last-minute changes',
    compareR4c2: 'Scratch and start over',
    compareR4c3: 'Yet another message',
    compareR4c4: 'Visible right away',
    priceTitle: 'Simple pricing',
    priceLead: 'One plan. No surprises in the fine print.',
    priceEyebrow: 'Studio plan',
    priceAmountPeriod: '/ month',
    priceAmountTax: 'IGIC not included',
    priceLi1: 'Up to 5 professionals',
    priceLi2: 'Online booking with your link',
    priceLi3: 'WhatsApp and SMS reminders',
    priceLi4: 'Appointment types, hours and waiting list',
    priceUpsell: 'More than 5 professionals? Write to us',
    priceCta: 'Start free trial',
    trialTitle: 'Try 30 days free',
    trialLead:
      'Try 30 days free · No card · No lock-in. Create your account now: we verify phone and email, and leave your agenda ready with sample services.',
    trialCta: 'I want 30 days free',
    faqTitle: 'Frequently asked questions',
    faq1Q: 'Does it work for my profession?',
    faq1A:
      'Yes. It is built for appointment businesses with 1 to 5 professionals: physiotherapy, osteopathy, podiatry, nutrition, beauty, hair salons and barbers, personal trainers, psychology and similar trades.',
    faq2Q: 'How much does it cost?',
    faq2A:
      '€29 per month (IGIC not included), up to 5 professionals. Need more? Write to us.',
    faq3Q: 'Do I need a card for the trial?',
    faq3A: 'Try 30 days free · No card · No lock-in.',
    faq4Q: 'Do clients need to install an app?',
    faq4A: 'No. They book from the mobile browser with your link.',
    faq5Q: 'When can I see the demo?',
    faq5A:
      'You can try Fisioterapia Alisio now: use “Try as business” or “Try as client”. The same browser reuses the sandbox (24 h).',
    contactTitle: 'Talk to us',
    contactLead: 'Questions, or need more than 5 professionals?',
    contactTrialLink: 'Start the free trial',
    leadName: 'Name',
    leadEmail: 'Email',
    leadPhone: 'Phone',
    leadBusiness: 'Business',
    leadProfession: 'Profession',
    leadProfessionPh: 'e.g. psychology, beauty…',
    leadMessage: 'Message',
    consentBefore: 'I have read the',
    consentPrivacy: 'privacy policy',
    consentMid: ' and I consent that ',
    consentAfter:
      ' processes my data to reply to this request and start the trial. *',
    leadSubmit: 'Send and request a trial',
    leadNeedConsent: 'We need your GDPR consent to send this.',
    leadSending: 'Sending…',
    leadThanks: 'Thanks. We will write soon to activate your trial month.',
    leadRateLimit: 'Too many submissions. Try again in a few minutes.',
    leadError: 'Could not send. Check the details or email hola@gofio.app.',
    footerTaxId: 'Tax ID',
    footerProvisional: 'Provisional company details until public launch.',
    footerLegalNav: 'Legal',
    footerLegal: 'Legal notice',
    footerPrivacy: 'Privacy',
    footerCookies: 'Cookies',
    footerTerms: 'Terms',
  },
}

/** @returns {LandingLocale} */
export function readLandingLocale() {
  try {
    const stored = localStorage.getItem(LANDING_LOCALE_KEY)
    if (stored === 'en' || stored === 'es') return stored
  } catch {
    /* ignore */
  }
  return 'es'
}

/** @param {LandingLocale} locale */
export function writeLandingLocale(locale) {
  try {
    localStorage.setItem(LANDING_LOCALE_KEY, locale)
  } catch {
    /* ignore */
  }
}

/** @returns {LandingLocale} */
export function currentLandingLocale() {
  return document.documentElement.lang === 'en' ? 'en' : 'es'
}

/** @param {LandingLocale} [locale] */
export function getLandingDict(locale) {
  const loc = locale || currentLandingLocale()
  return copy[loc] || copy.es
}

/** @type {Array<(locale: LandingLocale, dict: Record<string, string>) => void>} */
const localeListeners = []

/** @param {(locale: LandingLocale, dict: Record<string, string>) => void} fn */
export function onLandingLocaleChange(fn) {
  localeListeners.push(fn)
}

/**
 * @param {string} template
 * @param {Record<string, string | number>} vars
 */
export function fillTemplate(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] == null ? '' : String(vars[key]),
  )
}

/** @param {LandingLocale} locale */
export function applyLandingLocale(locale) {
  const dict = copy[locale] || copy.es
  document.documentElement.lang = locale
  if (dict.docTitle) document.title = dict.docTitle

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n')
    if (!key || !(key in dict)) return
    el.textContent = dict[key]
  })

  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const key = el.getAttribute('data-i18n-aria')
    if (!key || !(key in dict)) return
    el.setAttribute('aria-label', dict[key])
  })

  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder')
    if (!key || !(key in dict)) return
    el.setAttribute('placeholder', dict[key])
  })

  document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
    const key = el.getAttribute('data-i18n-alt')
    if (!key || !(key in dict)) return
    el.setAttribute('alt', dict[key])
  })

  document.querySelectorAll('[data-i18n-roledescription]').forEach((el) => {
    const key = el.getAttribute('data-i18n-roledescription')
    if (!key || !(key in dict)) return
    el.setAttribute('aria-roledescription', dict[key])
  })

  const group = document.querySelector('[data-landing-lang]')
  if (group) {
    group.setAttribute('aria-label', dict.langLabel)
    group.querySelectorAll('[data-landing-lang-set]').forEach((btn) => {
      const value = btn.getAttribute('data-landing-lang-set')
      const on = value === locale
      btn.classList.toggle('is-active', on)
      btn.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
  }

  const navOpen = document.querySelector('[data-nav]')?.classList.contains('is-open')
  const toggle = document.querySelector('[data-nav-toggle]')
  if (toggle instanceof HTMLElement) {
    const key = navOpen ? 'navMenuClose' : 'navMenu'
    toggle.setAttribute('data-i18n-aria', key)
    toggle.setAttribute('aria-label', dict[key])
  }

  for (const fn of localeListeners) fn(locale, dict)
}

export function initLandingLocale() {
  const locale = readLandingLocale()
  applyLandingLocale(locale)

  document.querySelectorAll('[data-landing-lang-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-landing-lang-set')
      if (next !== 'es' && next !== 'en') return
      writeLandingLocale(next)
      applyLandingLocale(next)
    })
  })
}
