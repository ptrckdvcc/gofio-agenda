import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { getAppPortalRoot } from './appShell'
import { isDemoPath } from './demoAuth'

export type Locale = 'es' | 'en'

const LOCALE_KEY = 'agenda.locale'

const messages = {
  es: {
    tagline: 'Reserva con tu estudio local en unos toques.',
    phone: 'Teléfono',
    password: 'Contraseña',
    continue: 'Continuar',
    back: 'Volver',
    businessLogin: 'Acceso negocio',
    signIn: 'Entrar',
    ownerCta: '¿Eres el negocio? Entrar',
    signInToBook: 'Inicia sesión para reservar',
    signInToBookCopy:
      'Introduce tu móvil para confirmar la cita. Si es la primera vez, te pediremos tu nombre.',
    browseAsGuest: 'Elige día y hora; te pediremos el móvil al confirmar.',
    backToCalendar: 'Volver al calendario',
    invalidPhone:
      'Número de teléfono no válido. Puede introducirse con o sin prefijo.',
    invalidOwnerPhone: 'Introduce un móvil español válido (+34).',
    passwordShort: 'La contraseña debe tener al menos 4 caracteres.',
    badCredentials: 'Teléfono o contraseña incorrectos.',
    apiUnavailable:
      'No se puede conectar con el servidor. Arranca la API (npm run dev) e inténtalo de nuevo.',
    forgotPassword: '¿Olvidaste la contraseña?',
    forgotPasswordMessage:
      'Hola, necesito restablecer la contraseña de mi cuenta de negocio en agenda.',
    welcome: 'Bienvenido a agenda',
    createAccountTitle: 'Crea tu cuenta',
    bookWith: 'Reserva con {phone}.',
    fullName: 'Nombre completo',
    createAccount: 'Crear cuenta',
    enterName: 'Introduce tu nombre completo.',
    hi: 'Hola {name}',
    editName: 'Modifica',
    deleteAccount: 'Eliminar',
    editNameTitle: 'Editar nombre',
    saveName: 'Guardar',
    deleteTitle: 'Eliminar cuenta',
    deleteWarning:
      'Se eliminarán tu cuenta y todas tus citas del calendario. Esta acción no se puede deshacer.',
    deleteConfirm: 'Sí, eliminar',
    logOut: 'Salir',
    pickTime: 'Elige una hora',
    pickType: 'Tipo de cita',
    alreadyHaveAppointment:
      'Ya tienes una cita. Cancélala si quieres elegir otra.',
    alreadyAtAppointmentLimit:
      'Has alcanzado el máximo de {n} citas futuras. Cancela alguna para elegir otra.',
    prevMonth: 'Mes anterior',
    nextMonth: 'Mes siguiente',
    prevDay: 'Día anterior',
    nextDay: 'Día siguiente',
    yourBookings: 'Tus citas de este día',
    yourAppointment: 'Tu cita',
    yourAppointments: 'Tus citas',
    cancel: 'Cancelar',
    cancelAppointment: 'Cancelar cita',
    confirmCancelTitle: '¿Cancelar cita?',
    confirmCancelBody: 'Se eliminará esta cita. ¿Quieres continuar?',
    confirmCancelAction: 'Sí, cancelar',
    cancelingAppointment: 'Cancelando…',
    confirmBooking: 'Confirmar reserva',
    withStudio: '{service} con {name}',
    durationLabel: '{duration}',
    bookAppointment: 'Reservar cita',
    notNow: 'Ahora no',
    booked: 'Reservado {time}',
    canceled: 'Cita cancelada',
    appointmentTypes: 'Tipos de cita',
    appointmentTypesHelp:
      'Los clientes eligen un tipo encima del calendario. Si no hay tipos, se usa 1 hora.',
    typeTitle: 'Nombre',
    typeDuration: 'Duración',
    typePrice: 'Precio (€)',
    typePriceInvalid: 'Introduce un precio válido en euros (ej. 25 o 25,50).',
    typeSpecialists: 'Especialistas',
    typeSpecialistsHelp:
      'Elige quién puede hacer este tipo. Si no marcas ninguno, vale para todos.',
    typeSpecialistsAll: 'Todos los especialistas',
    addType: 'Añadir tipo',
    renameType: 'Editar',
    saveRename: 'Guardar',
    deleteType: 'Eliminar',
    noTypesYet: 'Aún no hay tipos. Sin tipos, las citas duran 1 hora.',
    typeTitleRequired: 'Introduce un nombre para el tipo.',
    defaultPrice: 'Precio por defecto',
    defaultPriceHelp:
      'Se muestra a los clientes cuando no hay tipos de cita (reserva por defecto).',
    saveDefaultPrice: 'Guardar precio',
    priceLabel: 'Precio',
    maxUpcomingAppointments: 'Citas por cliente',
    maxUpcomingAppointmentsHelp:
      'Cuántas citas próximas puede tener un cliente a la vez (de 1 a 20).',
    maxUpcomingInvalid: 'Introduce un número entre 1 y 20.',
    saveMaxUpcoming: 'Guardar límite',
    slotStartInterval: 'Intervalo de inicio',
    slotStartIntervalHelp:
      'Cada cuánto se puede empezar una cita en el calendario (clientes y agenda). La duración del tipo no cambia.',
    slotStartInterval15: '15 min',
    slotStartInterval30: '30 min',
    slotStartInterval60: '1 hora',
    openingHours: 'Horario de apertura',
    openingHoursHelp:
      'Define de qué hora a qué hora está abierto el calendario. Puedes añadir hasta 3 pausas al día.',
    hoursSameWeek: 'Toda la semana igual',
    hoursPerDay: 'Día a día',
    hoursOpenFrom: 'Abierto desde',
    hoursOpenTo: 'Hasta',
    hoursClosed: 'Cerrado',
    hoursAddPause: 'Añadir pausa',
    hoursRemovePause: 'Quitar pausa',
    hoursPause: 'Pausa {n}',
    hoursPauseFrom: 'Desde',
    hoursPauseTo: 'Hasta',
    hoursMaxPauses: 'Máximo 3 pausas al día.',
    hoursInvalid: 'Revisa las horas: la apertura y cada pausa deben ser válidas.',
    saveOpeningHours: 'Guardar horario',
    specialists: 'Especialistas',
    specialistName: 'Nombre',
    specialistNameRequired: 'Introduce un nombre.',
    addSpecialist: 'Añadir especialista',
    specialistPlanLimit:
      'Tu plan incluye hasta 5 profesionales. ¿Necesitas más? Escríbenos',
    specialistPlanLimitCta: 'Escríbenos',
    specialistInactive: 'inactivo',
    reactivateSpecialist: 'Reactivar',
    specialistPhoto: 'Foto',
    specialistPhotoAdd: 'Añadir foto',
    specialistPhotoRemove: 'Quitar foto',
    specialistPhotoFailed: 'No se pudo guardar la foto.',
    specialistPhotoInvalid: 'Usa una foto JPEG, PNG o WebP.',
    bookingLinkTitle: 'Enlace de reserva',
    bookingLinkHelp:
      'Comparte este enlace o el código QR para que tus clientes reserven.',
    bookingLinkCopy: 'Copiar enlace',
    bookingLinkCopied: 'Copiado',
    bookingLinkCopyFailed: 'No se pudo copiar el enlace.',
    bookingLinkQr: 'Código QR de reserva',
    signupTitle: 'Prueba 30 días gratis',
    signupBusinessName: 'Nombre del negocio',
    signupCategory: 'Categoría',
    signupProfession: 'Profesión',
    signupCity: 'Ciudad',
    professionFisioterapia: 'fisioterapia',
    professionOsteopatia: 'osteopatía',
    professionPodologia: 'podología',
    professionNutricion: 'nutrición',
    professionEstetica: 'estética',
    professionPeluqueria: 'peluquería',
    professionBarberia: 'barbería',
    professionEntrenador: 'entrenador personal',
    professionPsicologia: 'psicología',
    professionOtro: 'otro',
    signupOwnerName: 'Tu nombre',
    signupMobile: 'Móvil',
    signupNif: 'NIF / CIF',
    signupConsent:
      'Acepto el tratamiento de mis datos para crear la cuenta y la prueba.',
    signupConsentRequired: 'Necesitamos tu consentimiento para continuar.',
    signupPasswordShort: 'La contraseña debe tener al menos 6 caracteres.',
    signupContinue: 'Continuar',
    signupVerifyHelp:
      'Introduce el código enviado a tu móvil por WhatsApp.',
    signupPhoneOtp: 'Código del móvil',
    signupCreate: 'Crear cuenta',
    signupEnterBusiness: 'Accede a tu negocio',
    signupFailed: 'No se pudo completar el registro.',
    signupCta: 'Crear cuenta gratis',
    customerOtpHelp: 'Te enviaremos un código de 6 dígitos por WhatsApp.',
    customerOtpSent: 'Introduce el código de 6 dígitos enviado a tu móvil.',
    sendOtp: 'Enviar código',
    enterOtp: 'Verificar código',
    otpCode: 'Código',
    verifyOtp: 'Entrar',
    otpInvalid: 'Código no válido o caducado.',
    copyOtp: 'Copiar código',
    otpCopied: 'Copiado',
    otpCopyFailed: 'No se pudo copiar.',
    trialPausedTitle: 'Prueba finalizada',
    trialPausedBody:
      'Tu agenda está en solo lectura. Las reservas de clientes están pausadas. Puedes exportar tus datos; los conservamos 60 días y después se eliminan.',
    billingCanceledTitle: 'Suscripción cancelada',
    billingCanceledBody:
      'Tu agenda está en solo lectura. Puedes exportar tus datos o reactivar el plan desde Suscripción.',
    billingPastDueTitle: 'Pago pendiente',
    billingPastDueBody:
      'No hemos podido cobrar la suscripción. Actualiza tu tarjeta en el portal de facturación para no interrumpir el servicio.',
    exportData: 'Exportar datos',
    exportDataHelp: 'Descarga citas, clientes y configuración en JSON.',
    settingsSectionBilling: 'Suscripción',
    settingsSectionBillingHelp:
      'Plan mensual, tarjeta, facturas y cancelación (Stripe).',
    billingPlanTitle: 'Plan agenda',
    billingPlanPrice: '{price} € / mes · IGIC no incluido',
    billingPlanPros: 'Hasta {n} profesionales',
    billingStatusTrial: 'Prueba gratuita',
    billingStatusActive: 'Activa',
    billingStatusPastDue: 'Pago pendiente',
    billingStatusPaused: 'Prueba finalizada',
    billingStatusCanceled: 'Cancelada',
    billingActivate: 'Activar suscripción',
    billingManage: 'Gestionar facturación',
    billingPaymentsSoon: 'Los pagos estarán disponibles muy pronto.',
    billingCheckoutFailed: 'No se pudo abrir el pago. Inténtalo de nuevo.',
    billingPortalFailed: 'No se pudo abrir el portal. Inténtalo de nuevo.',
    billingDemoBlocked: 'La demo no admite pagos reales.',
    billingCheckoutWindow:
      'Podrás activar la suscripción 5 días antes de que termine la prueba.',
    billingCheckoutWindowFrom:
      'Podrás activar la suscripción a partir del {date} (5 días antes de que termine la prueba).',
    billingTrialEndingTitle: 'Tu prueba termina pronto',
    billingTrialEndingBody:
      'Ya puedes activar la suscripción y pagar con tarjeta. El cobro empieza cuando acabe la prueba.',
    billingActivateNow: 'Activar suscripción',
    editingAvailability: 'Editando',
    availability: 'Disponibilidad',
    availabilityCadence: 'Repetición',
    availabilityCadenceWeekly: 'Semanal',
    availabilityCadenceBiweekly: 'Cada 2 semanas',
    availabilityCadenceHelpWeekly:
      'Semanal: el mismo horario cada semana (todos los lunes iguales, todos los martes iguales…). Al editar un día, cambian todos los futuros de ese día de la semana.',
    availabilityCadenceHelpBiweekly:
      'Cada 2 semanas: se alternan dos semanas distintas. Al editar un día, solo cambian los futuros de ese día en la misma semana del ciclo; la otra semana no se toca.',
    confirmCadenceWeeklyTitle: '¿Cambiar a semanal?',
    confirmCadenceWeeklyBody:
      'El horario se repetirá cada semana. Al editar un día (p. ej. un lunes), se actualizarán todos los lunes futuros. Las dos semanas del ciclo quedarán iguales.',
    confirmCadenceWeeklyAction: 'Sí, cambiar a semanal',
    confirmCadenceBiweeklyTitle: '¿Cambiar a cada 2 semanas?',
    confirmCadenceBiweeklyBody:
      'El horario alternará dos semanas. Al editar un día, solo se actualizarán los futuros de ese día en la misma semana del ciclo; la otra semana del ciclo no cambia.',
    confirmCadenceBiweeklyAction: 'Sí, cambiar a cada 2 semanas',
    savingAvailability: 'Guardando…',
    availabilityDayClosed: 'Día cerrado (vacaciones). Elige otro día.',
    dayOpen: 'Abrir día',
    blockedSlot: 'Bloqueado',
    pickSpecialist: 'Especialista',
    pickSpecialistFirst: 'Elige un especialista para ver horarios.',
    changeSpecialist: 'Cambiar especialista',
    confirmChangeSpecialistTitle: '¿Cambiar especialista?',
    confirmChangeSpecialistBody: 'De {from} a {to}.',
    confirmChangeSpecialistAction: 'Sí, cambiar',
    specialistChanged: 'Especialista actualizado',
    specialistChangeFailed: 'No se pudo cambiar el especialista.',
    ownerForceSpecialistHint:
      'Este especialista no está en el tipo; la cita se guardará igual.',
    unassignedSpecialist: 'Sin asignar',
    appointmentDetailsTitle: 'Cita',
    moveAppointmentAction: 'Mover cita',
    dayClosed: 'Cerrado este día',
    availabilityStep: 'Intervalo',
    availabilityStep15: '15 min',
    availabilityStep30: '30 min',
    availabilityStep60: '1 hora',
    fullDay: 'Día completo',
    availabilitySaveFailed:
      'No se pudo guardar la disponibilidad. Se deshizo el cambio.',
    cannotRemoveBookedAvailabilityTitle: 'Cancela la cita primero',
    cannotRemoveBookedAvailabilityBody:
      'Hay una cita en este horario. Cancélala antes de quitar la disponibilidad.',
    gotIt: 'Entendido',
    nameSaveFailed: 'No se pudo guardar el nombre.',
    weekdaySun: 'Domingo',
    weekdayMon: 'Lunes',
    weekdayTue: 'Martes',
    weekdayWed: 'Miércoles',
    weekdayThu: 'Jueves',
    weekdayFri: 'Viernes',
    weekdaySat: 'Sábado',
    closedDay: 'Cerrado',
    holidayClosedDay: 'Cerrado / vacaciones este día',
    outsideBookingWindow: 'Solo puedes reservar hasta dentro de 2 meses.',
    busyBlock: 'Ocupado',
    freeStart: 'Libre',
    lunchBreak: 'Pausa',
    business: 'Negocio',
    today: 'Hoy',
    tomorrow: 'Mañana',
    upcoming: 'Próximas',
    noToday: 'Aún no hay citas hoy.',
    noTomorrow: 'No hay citas mañana.',
    noUpcoming: 'Cuando los clientes reserven, verás las citas aquí.',
    messageWhatsApp: 'WhatsApp',
    manageAppointments: 'Agenda',
    pickNewSlot: 'Elige el nuevo horario',
    moveAppointmentHint: 'Elige otra hora libre para moverla',
    confirmMoveTitle: '¿Mover cita?',
    confirmMoveBody: 'De {from} a {to}.',
    confirmMoveWithSpecialistBody:
      'De {from} a {to} · especialista {specialist}.',
    confirmMoveAction: 'Sí, mover',
    pickCreateSlot: 'Pulsa un hueco libre para añadir una cita',
    noAppointmentsThisDay: 'No hay citas este día.',
    createAppointmentTitle: 'Nueva cita',
    createAppointmentWhen: '{date} · {time}',
    existingCustomer: 'Cliente existente',
    newCustomer: 'Nuevo / walk-in',
    newCustomerOption: '{name} · Nuevo / walk-in',
    searchCustomers: 'Buscar cliente',
    noCustomersYet: 'Aún no hay clientes. Escribe un nombre para crear uno.',
    noCustomerMatches: 'Ningún cliente coincide.',
    clearCustomerSelection: 'Quitar cliente',
    phoneOptional: 'Teléfono (opcional)',
    createAppointmentAction: 'Crear cita',
    appointmentCreated: 'Cita creada',
    createAppointmentFailed: 'No se pudo crear la cita.',
    enterCustomerName: 'Introduce el nombre del cliente.',
    createTypeDoesNotFit:
      'Este tipo no cabe en el hueco (demasiado largo o solapa con otra cita). Elige otro tipo o otro horario.',
    rescheduleSaved: 'Cita reprogramada',
    rescheduleFailed: 'No se pudo reprogramar.',
    slotUnavailable: 'Ese horario no está libre.',
    demoBanner: 'Estás en una demo',
    demoSwitchCustomer: 'Ver como cliente',
    demoSwitchBusiness: 'Ver como negocio',
    demoSplitTitle: 'Demo Fisioterapia Alisio',
    demoSplitCopy:
      'Dos vistas del mismo sandbox: agenda del negocio y reserva del cliente.',
    demoChooserTitle: 'Prueba la demo',
    demoChooserCopy:
      'Fisioterapia Alisio en un sandbox de 24 h. Elige cómo quieres explorarla.',
    demoTryCustomer: 'Probar como cliente',
    demoTryBusiness: 'Probar como negocio',
    demoBackLanding: 'Volver al inicio',
    demoPreparing: 'Preparando la demo…',
    demoStartFailed: 'No se pudo iniciar la demo. Inténtalo de nuevo.',
    demoTitle: 'Demo',
    demoBusinessLabel: 'Negocio',
    demoCustomerLabel: 'Cliente',
    demoActionBlocked: 'No disponible en la demo.',
    demoWhatsAppBlocked:
      'En la demo no se configuran credenciales WhatsApp ni se envían mensajes.',
    categoryPhysio: 'Fisioterapia',
    serviceInitial: 'Consulta inicial',
    serviceFollowup: 'Sesión de seguimiento',
    serviceMassage: 'Masaje terapéutico',
    langEs: 'ES',
    langEn: 'EN',
    langLabel: 'Idioma',
    settings: 'Ajustes',
    settingsSectionBusiness: 'Negocio',
    settingsSectionBusinessHelp:
      'Datos del estudio, teléfono de acceso y WhatsApp.',
    settingsSectionHoursSpecialists: 'Horarios y especialistas',
    settingsSectionHoursSpecialistsHelp:
      'Cierres, intervalo de inicio, especialistas y su disponibilidad.',
    settingsSectionBookings: 'Reservas',
    settingsSectionBookingsHelp:
      'Tipos de cita, precios y límite de citas por cliente.',
    settingsSectionCancellations: 'Cancelaciones y lista de espera',
    settingsSectionCancellationsHelp:
      'Si los clientes pueden cancelar en las 24 horas antes de la cita, y si se muestra la lista de espera.',
    allowCancelWithin24h: 'Permitir cancelar en las últimas 24 horas',
    allowCancelWithin24hHelp:
      'Desactivado: el cliente no puede cancelar cuando faltan menos de 24 horas para el inicio. Tú siempre puedes cancelar.',
    allowCancelWithin24hOn: 'Permitir',
    allowCancelWithin24hOff: 'No permitir',
    showWaitingList: 'Mostrar la lista de espera',
    showWaitingListHelp:
      'Desactivado: la lista de espera no aparece para clientes ni en tu agenda, y se vacía.',
    showWaitingListOn: 'Mostrar',
    showWaitingListOff: 'Ocultar',
    cancelTooLate:
      'No se puede cancelar: faltan menos de 24 horas para el inicio de la cita.',
    waitingList: 'Lista de espera',
    waitingListHelp:
      'Clientes que quieren una cita cuando no hay huecos en los días abiertos.',
    waitingListEmpty: 'Nadie en la lista de espera.',
    waitingListAdd: 'Añadir a la lista',
    waitingListPickCustomer: 'Elegir cliente…',
    waitingListOrNew: 'O añade un cliente nuevo con nombre y teléfono.',
    waitingListAllAlreadyAdded:
      'No hay clientes disponibles: ya tienen cita o están en la lista.',
    waitingListRemove: 'Quitar',
    waitingListJoin: 'Unirme a la lista de espera',
    waitingListJoinHelp:
      'No hay huecos libres en los próximos días abiertos. Puedes apuntarte y te quitaremos de la lista cuando reserves o te asignemos una cita.',
    waitingListJoined: 'Estás en la lista de espera',
    waitingListLeave: 'Salir de la lista',
    waitingListBanner:
      'Estás en la lista de espera. Te quitaremos al reservar o si el negocio te crea una cita.',
    waitingListAdded: 'Añadido a la lista de espera',
    waitingListRemoved: 'Quitado de la lista de espera',
    noSlotsInHorizon: 'No hay huecos libres en los días abiertos.',
    businessProfile: 'Perfil',
    businessName: 'Nombre',
    businessAddress: 'Dirección',
    businessAddressHelp: 'Se muestra en la cabecera y abre Google Maps.',
    saveProfile: 'Guardar perfil',
    openInMaps: 'Abrir en Google Maps',
    vacationsClosed: 'Vacaciones / Cerrado',
    vacationsClosedHelp:
      'Elige días de la semana siempre cerrados (p. ej. Sáb/Dom) o marca fechas sueltas. Arrastra para un rango. Puedes desmarcar una fecha concreta aunque el día de la semana esté cerrado. Los clientes no podrán reservar esos días.',
    closedWeekdaysLabel: 'Días siempre cerrados',
    cannotCloseBookedDayTitle: 'Cancela las citas primero',
    cannotCloseBookedDayBody:
      'Hay citas en ese día (o en ese día de la semana). Cancélalas desde Agenda antes de marcarlo como cerrado.',
    forceCancelAndClose: 'Cancelar citas y cerrar',
    confirmCancelClosedDayTitle: '¿Cancelar las citas?',
    confirmCancelClosedDayBody:
      'Se cancelarán {n} citas y se aplicará el cierre. ¿Quieres continuar?',
    confirmCancelClosedDayAction: 'Sí, cancelar',
    closedDayForceCanceled: 'Citas canceladas · cerrado',
    savingClosedDays: 'Guardando…',
    ownerPhone: 'Teléfono del negocio',
    ownerPhoneHelp: 'Número para el acceso negocio.',
    whatsappCloud: 'WhatsApp Business Cloud',
    waPhoneNumberId: 'Phone Number ID',
    waAccessToken: 'Access Token',
    saveWhatsApp: 'Guardar WhatsApp',
    callingPrefix: 'Prefijo por defecto',
    callingPrefixHelp:
      'Si el cliente no escribe el prefijo, se usa este.',
    settingsSaved: 'Ajustes guardados',
    countryES: 'España',
    countryPT: 'Portugal',
    countryFR: 'Francia',
    countryIT: 'Italia',
    countryDE: 'Alemania',
    countryGB: 'Reino Unido',
    countryIE: 'Irlanda',
    countryNL: 'Países Bajos',
    countryBE: 'Bélgica',
    countryUS: 'Estados Unidos / Canadá',
    countryMX: 'México',
    countryAR: 'Argentina',
  },
  en: {
    tagline: 'Book with your local studio in a few taps.',
    phone: 'Phone number',
    password: 'Password',
    continue: 'Continue',
    back: 'Back',
    businessLogin: 'Business login',
    signIn: 'Sign in',
    ownerCta: 'Business owner? Sign in',
    signInToBook: 'Sign in to book',
    signInToBookCopy:
      'Enter your mobile to confirm the appointment. First time here? We’ll ask for your name.',
    browseAsGuest: 'Pick a day and time; we’ll ask for your phone when you confirm.',
    backToCalendar: 'Back to calendar',
    invalidPhone:
      'Invalid phone number. You can enter it with or without the country prefix.',
    invalidOwnerPhone: 'Enter a valid Spanish mobile (+34).',
    passwordShort: 'Password must be at least 4 characters.',
    badCredentials: 'Phone or password is incorrect.',
    apiUnavailable:
      'Cannot reach the server. Start the API (npm run dev) and try again.',
    forgotPassword: 'Forgot password?',
    forgotPasswordMessage:
      'Hi, I need to reset the password for my agenda business account.',
    welcome: 'Welcome to agenda',
    createAccountTitle: 'Create your account',
    bookWith: 'Book with {phone}.',
    fullName: 'Full name',
    createAccount: 'Create account',
    enterName: 'Enter your full name.',
    hi: 'Hi {name}',
    editName: 'Edit',
    deleteAccount: 'Delete',
    editNameTitle: 'Edit name',
    saveName: 'Save',
    deleteTitle: 'Delete account',
    deleteWarning:
      'Your account and all of your appointments will be removed from the calendar. This cannot be undone.',
    deleteConfirm: 'Yes, delete',
    logOut: 'Log out',
    pickTime: 'Pick a time',
    pickType: 'Appointment type',
    alreadyHaveAppointment:
      'You already have an appointment. Cancel it to pick another.',
    alreadyAtAppointmentLimit:
      'You’ve reached the limit of {n} upcoming appointments. Cancel one to pick another.',
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    prevDay: 'Previous day',
    nextDay: 'Next day',
    yourBookings: 'Your bookings this day',
    yourAppointment: 'Your appointment',
    yourAppointments: 'Your appointments',
    cancel: 'Cancel',
    cancelAppointment: 'Cancel appointment',
    confirmCancelTitle: 'Cancel appointment?',
    confirmCancelBody: 'This appointment will be removed. Continue?',
    confirmCancelAction: 'Yes, cancel',
    cancelingAppointment: 'Canceling…',
    confirmBooking: 'Confirm booking',
    withStudio: '{service} with {name}',
    durationLabel: '{duration}',
    bookAppointment: 'Book appointment',
    notNow: 'Not now',
    booked: 'Booked {time}',
    canceled: 'Appointment canceled',
    appointmentTypes: 'Appointment types',
    appointmentTypesHelp:
      'Customers pick a type above the calendar. With no types, bookings last 1 hour.',
    typeTitle: 'Title',
    typeDuration: 'Duration',
    typePrice: 'Price (€)',
    typePriceInvalid: 'Enter a valid price in euros (e.g. 25 or 25.50).',
    typeSpecialists: 'Specialists',
    typeSpecialistsHelp:
      'Choose who can do this type. Leave none selected for everyone.',
    typeSpecialistsAll: 'All specialists',
    addType: 'Add type',
    renameType: 'Edit',
    saveRename: 'Save',
    deleteType: 'Delete',
    noTypesYet: 'No types yet. Without types, appointments last 1 hour.',
    typeTitleRequired: 'Enter a title for the type.',
    defaultPrice: 'Default price',
    defaultPriceHelp:
      'Shown to customers when there are no appointment types (default booking).',
    saveDefaultPrice: 'Save price',
    priceLabel: 'Price',
    maxUpcomingAppointments: 'Appointments per customer',
    maxUpcomingAppointmentsHelp:
      'How many upcoming appointments a customer can hold at once (1 to 20).',
    maxUpcomingInvalid: 'Enter a number between 1 and 20.',
    saveMaxUpcoming: 'Save limit',
    slotStartInterval: 'Start interval',
    slotStartIntervalHelp:
      'How often appointments can start on the calendar (customers and schedule). Type duration stays independent.',
    slotStartInterval15: '15 min',
    slotStartInterval30: '30 min',
    slotStartInterval60: '1 hour',
    openingHours: 'Opening hours',
    openingHoursHelp:
      'Set from which hour to which hour the calendar is open. You can add up to 3 pauses per day.',
    hoursSameWeek: 'Same for the whole week',
    hoursPerDay: 'Day by day',
    hoursOpenFrom: 'Open from',
    hoursOpenTo: 'Until',
    hoursClosed: 'Closed',
    hoursAddPause: 'Add pause',
    hoursRemovePause: 'Remove pause',
    hoursPause: 'Pause {n}',
    hoursPauseFrom: 'From',
    hoursPauseTo: 'Until',
    hoursMaxPauses: 'Maximum 3 pauses per day.',
    hoursInvalid: 'Check the times: opening hours and each pause must be valid.',
    saveOpeningHours: 'Save hours',
    specialists: 'Specialists',
    specialistName: 'Name',
    specialistNameRequired: 'Enter a name.',
    addSpecialist: 'Add specialist',
    specialistPlanLimit:
      'Your plan includes up to 5 professionals. Need more? Write to us',
    specialistPlanLimitCta: 'Write to us',
    specialistInactive: 'inactive',
    reactivateSpecialist: 'Reactivate',
    specialistPhoto: 'Photo',
    specialistPhotoAdd: 'Add photo',
    specialistPhotoRemove: 'Remove photo',
    specialistPhotoFailed: 'Could not save the photo.',
    specialistPhotoInvalid: 'Use a JPEG, PNG, or WebP photo.',
    bookingLinkTitle: 'Booking link',
    bookingLinkHelp:
      'Share this link or QR code so customers can book with you.',
    bookingLinkCopy: 'Copy link',
    bookingLinkCopied: 'Copied',
    bookingLinkCopyFailed: 'Could not copy the link.',
    bookingLinkQr: 'Booking QR code',
    signupTitle: '30-day free trial',
    signupBusinessName: 'Business name',
    signupCategory: 'Category',
    signupProfession: 'Profession',
    signupCity: 'City',
    professionFisioterapia: 'physiotherapy',
    professionOsteopatia: 'osteopathy',
    professionPodologia: 'podiatry',
    professionNutricion: 'nutrition',
    professionEstetica: 'aesthetics',
    professionPeluqueria: 'hairdressing',
    professionBarberia: 'barbering',
    professionEntrenador: 'personal trainer',
    professionPsicologia: 'psychology',
    professionOtro: 'other',
    signupOwnerName: 'Your name',
    signupMobile: 'Mobile',
    signupNif: 'Tax ID (NIF/CIF)',
    signupConsent:
      'I agree to processing my data to create the account and trial.',
    signupConsentRequired: 'Consent is required to continue.',
    signupPasswordShort: 'Password must be at least 6 characters.',
    signupContinue: 'Continue',
    signupVerifyHelp:
      'Enter the code sent to your mobile on WhatsApp.',
    signupPhoneOtp: 'Mobile code',
    signupCreate: 'Create account',
    signupEnterBusiness: 'Enter your business',
    signupFailed: 'Could not complete signup.',
    signupCta: 'Create free account',
    customerOtpHelp: 'We will send a 6-digit code over WhatsApp.',
    customerOtpSent: 'Enter the 6-digit code sent to your phone.',
    sendOtp: 'Send code',
    enterOtp: 'Verify code',
    otpCode: 'Code',
    verifyOtp: 'Sign in',
    otpInvalid: 'Invalid or expired code.',
    copyOtp: 'Copy code',
    otpCopied: 'Copied',
    otpCopyFailed: 'Could not copy.',
    trialPausedTitle: 'Trial ended',
    trialPausedBody:
      'Your agenda is read-only. Customer booking is paused. You can export your data; we keep it for 60 days, then delete it.',
    billingCanceledTitle: 'Subscription canceled',
    billingCanceledBody:
      'Your agenda is read-only. You can export your data or reactivate from Subscription.',
    billingPastDueTitle: 'Payment past due',
    billingPastDueBody:
      'We could not charge your subscription. Update your card in the billing portal to avoid interruption.',
    exportData: 'Export data',
    exportDataHelp: 'Download appointments, customers and settings as JSON.',
    settingsSectionBilling: 'Subscription',
    settingsSectionBillingHelp:
      'Monthly plan, card, invoices and cancellation (Stripe).',
    billingPlanTitle: 'agenda plan',
    billingPlanPrice: '{price} € / month · IGIC not included',
    billingPlanPros: 'Up to {n} professionals',
    billingStatusTrial: 'Free trial',
    billingStatusActive: 'Active',
    billingStatusPastDue: 'Past due',
    billingStatusPaused: 'Trial ended',
    billingStatusCanceled: 'Canceled',
    billingActivate: 'Activate subscription',
    billingManage: 'Manage billing',
    billingPaymentsSoon: 'Payments will be available soon.',
    billingCheckoutFailed: 'Could not open checkout. Try again.',
    billingPortalFailed: 'Could not open the portal. Try again.',
    billingDemoBlocked: 'Demo does not support real payments.',
    billingCheckoutWindow:
      'You can activate the subscription 5 days before the trial ends.',
    billingCheckoutWindowFrom:
      'You can activate the subscription from {date} (5 days before the trial ends).',
    billingTrialEndingTitle: 'Your trial is ending soon',
    billingTrialEndingBody:
      'You can activate the subscription and pay by card now. Billing starts when the trial ends.',
    billingActivateNow: 'Activate subscription',
    editingAvailability: 'Editing',
    availability: 'Availability',
    availabilityCadence: 'Repeats',
    availabilityCadenceWeekly: 'Weekly',
    availabilityCadenceBiweekly: 'Every 2 weeks',
    availabilityCadenceHelpWeekly:
      'Weekly: the same hours every week (every Monday the same, every Tuesday the same…). Editing a day updates all future days with that weekday.',
    availabilityCadenceHelpBiweekly:
      'Every 2 weeks: two different weeks alternate. Editing a day updates only future days with that weekday in the same week of the cycle; the other week is unchanged.',
    confirmCadenceWeeklyTitle: 'Switch to weekly?',
    confirmCadenceWeeklyBody:
      'Hours will repeat every week. Editing a day (e.g. a Monday) updates all future Mondays. Both weeks of the cycle will become the same.',
    confirmCadenceWeeklyAction: 'Yes, switch to weekly',
    confirmCadenceBiweeklyTitle: 'Switch to every 2 weeks?',
    confirmCadenceBiweeklyBody:
      'Hours will alternate across two weeks. Editing a day updates only future days with that weekday in the same week of the cycle; the other week stays as it is.',
    confirmCadenceBiweeklyAction: 'Yes, switch to every 2 weeks',
    savingAvailability: 'Saving…',
    availabilityDayClosed: 'Closed day (holiday). Pick another day.',
    dayOpen: 'Open day',
    blockedSlot: 'Blocked',
    pickSpecialist: 'Specialist',
    pickSpecialistFirst: 'Pick a specialist to see times.',
    changeSpecialist: 'Change specialist',
    confirmChangeSpecialistTitle: 'Change specialist?',
    confirmChangeSpecialistBody: 'From {from} to {to}.',
    confirmChangeSpecialistAction: 'Yes, change',
    specialistChanged: 'Specialist updated',
    specialistChangeFailed: 'Couldn’t change the specialist.',
    ownerForceSpecialistHint:
      'This specialist isn’t mapped to the type; the appointment will still be saved.',
    unassignedSpecialist: 'Unassigned',
    appointmentDetailsTitle: 'Appointment',
    moveAppointmentAction: 'Move appointment',
    dayClosed: 'Closed this day',
    availabilityStep: 'Step',
    availabilityStep15: '15 min',
    availabilityStep30: '30 min',
    availabilityStep60: '1 hour',
    fullDay: 'Full day',
    availabilitySaveFailed: 'Couldn’t save availability. Your last change was undone.',
    cannotRemoveBookedAvailabilityTitle: 'Cancel the appointment first',
    cannotRemoveBookedAvailabilityBody:
      'There’s an appointment in this slot. Cancel it before removing availability.',
    gotIt: 'Got it',
    nameSaveFailed: 'Couldn’t save the name.',
    weekdaySun: 'Sunday',
    weekdayMon: 'Monday',
    weekdayTue: 'Tuesday',
    weekdayWed: 'Wednesday',
    weekdayThu: 'Thursday',
    weekdayFri: 'Friday',
    weekdaySat: 'Saturday',
    closedDay: 'Closed',
    holidayClosedDay: 'Closed / holiday this day',
    outsideBookingWindow: 'You can only book up to 2 months ahead.',
    busyBlock: 'Busy',
    freeStart: 'Free',
    lunchBreak: 'Break',
    business: 'Business',
    today: 'Today',
    tomorrow: 'Tomorrow',
    upcoming: 'Upcoming',
    noToday: 'No appointments yet today.',
    noTomorrow: 'No appointments tomorrow.',
    noUpcoming: 'When customers book, their appointments show up here.',
    messageWhatsApp: 'WhatsApp',
    manageAppointments: 'Schedule',
    pickNewSlot: 'Pick the new time',
    moveAppointmentHint: 'Pick another free time to move it',
    confirmMoveTitle: 'Move appointment?',
    confirmMoveBody: 'From {from} to {to}.',
    confirmMoveWithSpecialistBody:
      'From {from} to {to} · specialist {specialist}.',
    confirmMoveAction: 'Yes, move',
    pickCreateSlot: 'Tap a free slot to add an appointment',
    noAppointmentsThisDay: 'No appointments this day.',
    createAppointmentTitle: 'New appointment',
    createAppointmentWhen: '{date} · {time}',
    existingCustomer: 'Existing customer',
    newCustomer: 'New / walk-in',
    newCustomerOption: '{name} · New / walk-in',
    searchCustomers: 'Search customer',
    noCustomersYet: 'No customers yet. Type a name to create one.',
    noCustomerMatches: 'No matching customers.',
    clearCustomerSelection: 'Clear customer',
    phoneOptional: 'Phone (optional)',
    createAppointmentAction: 'Create appointment',
    appointmentCreated: 'Appointment created',
    createAppointmentFailed: 'Couldn’t create the appointment.',
    enterCustomerName: 'Enter the customer’s name.',
    createTypeDoesNotFit:
      'This type doesn’t fit the free slot (too long or overlaps another appointment). Pick another type or time.',
    rescheduleSaved: 'Appointment rescheduled',
    rescheduleFailed: 'Couldn’t reschedule.',
    slotUnavailable: 'That slot isn’t free.',
    demoBanner: 'You’re in a demo',
    demoSwitchCustomer: 'View as customer',
    demoSwitchBusiness: 'View as business',
    demoSplitTitle: 'Fisioterapia Alisio demo',
    demoSplitCopy:
      'Two views of the same sandbox: business agenda and customer booking.',
    demoChooserTitle: 'Try the demo',
    demoChooserCopy:
      'Fisioterapia Alisio in a 24h sandbox. Choose how you want to explore it.',
    demoTryCustomer: 'Try as customer',
    demoTryBusiness: 'Try as business',
    demoBackLanding: 'Back to home',
    demoPreparing: 'Preparing the demo…',
    demoStartFailed: 'Couldn’t start the demo. Please try again.',
    demoTitle: 'Demo',
    demoBusinessLabel: 'Business',
    demoCustomerLabel: 'Customer',
    demoActionBlocked: 'Not available in the demo.',
    demoWhatsAppBlocked:
      'Demo sandboxes don’t store WhatsApp credentials or send messages.',
    categoryPhysio: 'Physiotherapy',
    serviceInitial: 'Initial consult',
    serviceFollowup: 'Follow-up session',
    serviceMassage: 'Massage therapy',
    langEs: 'ES',
    langEn: 'EN',
    langLabel: 'Language',
    settings: 'Settings',
    settingsSectionBusiness: 'Business',
    settingsSectionBusinessHelp:
      'Studio details, sign-in phone, and WhatsApp.',
    settingsSectionHoursSpecialists: 'Hours & specialists',
    settingsSectionHoursSpecialistsHelp:
      'Closures, start interval, specialists, and their availability.',
    settingsSectionBookings: 'Bookings',
    settingsSectionBookingsHelp:
      'Appointment types, prices, and the per-customer booking limit.',
    settingsSectionCancellations: 'Cancellations and waiting list',
    settingsSectionCancellationsHelp:
      'Whether customers can cancel within 24 hours of the appointment, and whether the waiting list is shown.',
    allowCancelWithin24h: 'Allow cancel within the last 24 hours',
    allowCancelWithin24hHelp:
      'Off: customers can’t cancel when the appointment starts in under 24 hours. You can always cancel.',
    allowCancelWithin24hOn: 'Allow',
    allowCancelWithin24hOff: 'Do not allow',
    showWaitingList: 'Show the waiting list',
    showWaitingListHelp:
      'Off: the waiting list is hidden for customers and in your agenda, and it is emptied.',
    showWaitingListOn: 'Show',
    showWaitingListOff: 'Hide',
    cancelTooLate:
      'Can’t cancel: the appointment starts in less than 24 hours.',
    waitingList: 'Waiting list',
    waitingListHelp:
      'Customers who want a spot when no slots are open on available days.',
    waitingListEmpty: 'No one on the waiting list.',
    waitingListAdd: 'Add to list',
    waitingListPickCustomer: 'Choose a customer…',
    waitingListOrNew: 'Or add a new customer with name and phone.',
    waitingListAllAlreadyAdded:
      'No customers available: they already have a cita or are on the list.',
    waitingListRemove: 'Remove',
    waitingListJoin: 'Join the waiting list',
    waitingListJoinHelp:
      'No free slots on upcoming open days. Join the list — you’ll be removed when you book or when the studio books you.',
    waitingListJoined: 'You’re on the waiting list',
    waitingListLeave: 'Leave the list',
    waitingListBanner:
      'You’re on the waiting list. You’ll leave it when you book or if the studio creates an appointment for you.',
    waitingListAdded: 'Added to the waiting list',
    waitingListRemoved: 'Removed from the waiting list',
    noSlotsInHorizon: 'No free slots on open days.',
    businessProfile: 'Profile',
    businessName: 'Name',
    businessAddress: 'Address',
    businessAddressHelp: 'Shown in the header and opens Google Maps.',
    saveProfile: 'Save profile',
    openInMaps: 'Open in Google Maps',
    vacationsClosed: 'Holidays / Closed',
    vacationsClosedHelp:
      'Pick always-closed weekdays (e.g. Sat/Sun) or mark one-off dates. Drag for a range. You can turn off a single date even when that weekday is always closed. Customers can’t book those days.',
    closedWeekdaysLabel: 'Always-closed weekdays',
    cannotCloseBookedDayTitle: 'Cancel the appointments first',
    cannotCloseBookedDayBody:
      'There are appointments on that day (or that weekday). Cancel them from Schedule before marking it closed.',
    forceCancelAndClose: 'Cancel appointments and close',
    confirmCancelClosedDayTitle: 'Cancel the appointments?',
    confirmCancelClosedDayBody:
      '{n} appointments will be cancelled and the closure will be applied. Continue?',
    confirmCancelClosedDayAction: 'Yes, cancel',
    closedDayForceCanceled: 'Appointments cancelled · closed',
    savingClosedDays: 'Saving…',
    ownerPhone: 'Business phone',
    ownerPhoneHelp: 'Phone used to sign in as the business.',
    whatsappCloud: 'WhatsApp Business Cloud',
    waPhoneNumberId: 'Phone Number ID',
    waAccessToken: 'Access Token',
    saveWhatsApp: 'Save WhatsApp',
    callingPrefix: 'Default calling prefix',
    callingPrefixHelp:
      'Used when the customer doesn’t enter a country prefix.',
    settingsSaved: 'Settings saved',
    countryES: 'Spain',
    countryPT: 'Portugal',
    countryFR: 'France',
    countryIT: 'Italy',
    countryDE: 'Germany',
    countryGB: 'United Kingdom',
    countryIE: 'Ireland',
    countryNL: 'Netherlands',
    countryBE: 'Belgium',
    countryUS: 'United States / Canada',
    countryMX: 'Mexico',
    countryAR: 'Argentina',
  },
} as const

export type MessageKey = keyof (typeof messages)['es']

type Dictionary = Record<MessageKey, string>

type LocaleContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: MessageKey, vars?: Record<string, string>) => string
}

const LocaleContext = createContext<LocaleContextValue | null>(null)

function readStoredLocale(): Locale {
  try {
    const raw = localStorage.getItem(LOCALE_KEY)
    if (raw === 'en' || raw === 'es') return raw
  } catch {
    /* ignore */
  }
  return 'es'
}

/** Demo screens stay Spanish; they no longer show the ES/EN switcher. */
function readInitialLocale(): Locale {
  if (typeof window !== 'undefined' && isDemoPath()) return 'es'
  return readStoredLocale()
}

function fill(template: string, vars?: Record<string, string>) {
  if (!vars) return template
  return Object.entries(vars).reduce(
    (out, [key, value]) => out.replaceAll(`{${key}}`, value),
    template,
  )
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => readInitialLocale())

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    try {
      localStorage.setItem(LOCALE_KEY, next)
    } catch {
      /* ignore */
    }
  }, [])

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string>) => {
      const dict = messages[locale] as Dictionary
      return fill(dict[key], vars)
    },
    [locale],
  )

  const value = useMemo(
    () => ({ locale, setLocale, t }),
    [locale, setLocale, t],
  )

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  )
}

export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error('useLocale requires LocaleProvider')
  return ctx
}

const SERVICE_KEYS = {
  initial: 'serviceInitial',
  followup: 'serviceFollowup',
  massage: 'serviceMassage',
} as const satisfies Record<string, MessageKey>

export function translateService(
  t: (key: MessageKey) => string,
  serviceKey: string,
) {
  const key = SERVICE_KEYS[serviceKey as keyof typeof SERVICE_KEYS]
  return key ? t(key) : serviceKey
}

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useLocale()
  // Portaled into #app-portal (top of phone column; sibling of the scroller).
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    setPortalRoot(getAppPortalRoot())
  }, [])

  const switcher = (
    <div className="lang-switcher" role="group" aria-label={t('langLabel')}>
      <button
        type="button"
        className={`lang-switcher__btn ${locale === 'es' ? 'is-active' : ''}`}
        onClick={() => setLocale('es')}
        aria-pressed={locale === 'es'}
      >
        {t('langEs')}
      </button>
      <button
        type="button"
        className={`lang-switcher__btn ${locale === 'en' ? 'is-active' : ''}`}
        onClick={() => setLocale('en')}
        aria-pressed={locale === 'en'}
      >
        {t('langEn')}
      </button>
    </div>
  )

  if (!portalRoot) return null
  return createPortal(switcher, portalRoot)
}
