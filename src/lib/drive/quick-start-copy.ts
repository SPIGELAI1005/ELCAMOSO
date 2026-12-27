import type { Locale } from "@/lib/i18n";
import type { GpsCheck, MotionCheck } from "./quick-start";

type CheckCopy<T extends string> = Record<T | "idle" | "checking", string>;
interface Copy {
  title: string;
  intro: string;
  tesla: string;
  teslaHint: string;
  phone: string;
  phoneHint: string;
  audition: string;
  auditionHint: string;
  sample: string;
  sampleHint: string;
  play: string;
  stop: string;
  audioChecking: string;
  audioPlaying: string;
  audioDone: string;
  audioError: string;
  audioRetry: string;
  audioConfirm: string;
  gps: string;
  checkGps: string;
  gpsResults: CheckCopy<GpsCheck>;
  motion: string;
  checkMotion: string;
  motionResults: CheckCopy<MotionCheck>;
  optional: string;
  parked: string;
  start: string;
  startWithoutFix: string;
  noFixHint: string;
  back: string;
  change: string;
  browse: string;
  current: string;
  setup: string;
  teslaConnect: string;
  phoneConnect: string;
  privacy: string;
  fullGuide: string;
  waitPlayback: string;
}
const COPY: Record<Locale, Copy> = {
  en: {
    title: "Quick Start",
    intro: "Set up while parked. Choose how you want to hear ELCAMOSO.",
    tesla: "Tesla browser",
    teslaHint: "Play directly in the car’s browser.",
    phone: "Other EV · phone + Bluetooth",
    phoneHint: "Your phone supplies motion; the car plays the audio.",
    audition: "Listen without GPS",
    auditionHint: "Hear a short engine example. No location, motion or drive recording.",
    sample: "Audio check",
    sampleHint:
      "Play an 8-second engine example. Keep the car volume low. This is a sample, not live vehicle motion.",
    play: "Play sample",
    stop: "Stop sample",
    audioChecking: "Loading sample…",
    audioPlaying: "Sample playing — check the car speakers.",
    audioDone: "Sample finished. You can play it again.",
    audioError: "Audio could not play. Check media volume and Bluetooth, then try again.",
    audioRetry: "Retry audio",
    audioConfirm: "I heard the sample through the intended speakers.",
    gps: "Location / GPS",
    checkGps: "Check GPS",
    gpsResults: {
      idle: "Not checked",
      checking: "Looking for a location fix…",
      ready: "Location fix received",
      weak: "Weak accuracy. Try outside with Precise Location enabled.",
      denied: "Location permission denied. See the GPS help below.",
      timeout: "No fix yet. Move to an open area while parked and retry.",
      unavailable: "No usable location fix. Check location services or try another device.",
    },
    motion: "Phone motion (optional)",
    checkMotion: "Check motion",
    motionResults: {
      idle: "Not checked",
      checking: "Checking for motion sensor readings…",
      ready: "Motion sensor readings received",
      denied: "Motion permission denied. GPS can still provide speed.",
      unavailable: "Motion sensor not available on this device.",
      "not-detected": "No motion readings received. GPS can still provide speed.",
    },
    optional: "Motion is optional. A phone sensor can also be paired separately from Drive.",
    parked: "I’m parked and will keep my attention on the road.",
    start: "Start Drive",
    startWithoutFix: "Start with real motion",
    noFixHint:
      "A location check is recommended. Vehicle telemetry or paired sensors may also supply motion; live sound needs a usable source.",
    back: "Back to Drive",
    change: "Change setup",
    browse: "Browse all sounds and previews",
    current: "Selected sound",
    setup: "Connection setup",
    teslaConnect:
      "Open ELCAMOSO in the Tesla browser and keep it visible. Select the car’s media output. Optional: pair phone sensors on the Drive page.",
    phoneConnect:
      "Connect your phone to the car’s Bluetooth and select Bluetooth media on the car. Open ELCAMOSO in Safari or Chrome and keep the browser visible. Do not use the QR sensor-pairing page for phone-only audio.",
    privacy:
      "Checks stay on this device. No coordinates or motion readings are saved by Quick Start.",
    fullGuide: "Full instructions",
    waitPlayback: "Sound is still loading. Wait a moment, then open setup again.",
  },
  de: {
    title: "Schnellstart",
    intro: "Im Stand einrichten. Wähle, wie du ELCAMOSO hören möchtest.",
    tesla: "Tesla-Browser",
    teslaHint: "Direkt im Fahrzeugbrowser abspielen.",
    phone: "Anderes E-Auto · Handy + Bluetooth",
    phoneHint: "Dein Handy liefert die Bewegung, das Auto spielt den Ton ab.",
    audition: "Ohne GPS anhören",
    auditionHint: "Kurzes Motorbeispiel ohne Standort, Bewegung oder Fahrtaufzeichnung.",
    sample: "Audiotest",
    sampleHint:
      "Spiele ein 8-Sekunden-Motorbeispiel ab. Stelle die Lautstärke niedrig ein. Dies ist ein Beispiel, keine Live-Fahrzeugbewegung.",
    play: "Beispiel abspielen",
    stop: "Beispiel stoppen",
    audioChecking: "Beispiel wird geladen…",
    audioPlaying: "Beispiel läuft – prüfe die Autolautsprecher.",
    audioDone: "Beispiel beendet. Du kannst es erneut abspielen.",
    audioError:
      "Audio konnte nicht abgespielt werden. Medienlautstärke und Bluetooth prüfen und erneut versuchen.",
    audioRetry: "Audio erneut versuchen",
    audioConfirm: "Ich habe das Beispiel über die gewünschten Lautsprecher gehört.",
    gps: "Standort / GPS",
    checkGps: "GPS prüfen",
    gpsResults: {
      idle: "Nicht geprüft",
      checking: "Standort wird gesucht…",
      ready: "Standort empfangen",
      weak: "Geringe Genauigkeit. Im Freien mit genauem Standort erneut versuchen.",
      denied: "Standortzugriff verweigert. Siehe GPS-Hilfe unten.",
      timeout: "Noch kein Standort. Im Freien im Stand erneut versuchen.",
      unavailable: "Kein nutzbarer Standort. Standortdienste prüfen oder anderes Gerät nutzen.",
    },
    motion: "Handy-Bewegung (optional)",
    checkMotion: "Bewegung prüfen",
    motionResults: {
      idle: "Nicht geprüft",
      checking: "Bewegungssensor wird geprüft…",
      ready: "Sensordaten empfangen",
      denied: "Bewegungszugriff verweigert. GPS kann weiterhin die Geschwindigkeit liefern.",
      unavailable: "Bewegungssensor nicht verfügbar.",
      "not-detected":
        "Keine Sensordaten empfangen. GPS kann weiterhin die Geschwindigkeit liefern.",
    },
    optional:
      "Bewegung ist optional. Handy-Sensoren können auch separat in Drive gekoppelt werden.",
    parked: "Ich stehe und werde auf den Verkehr achten.",
    start: "Fahrt starten",
    startWithoutFix: "Mit realer Bewegung starten",
    noFixHint:
      "GPS-Prüfung empfohlen. Fahrzeugtelemetrie oder gekoppelte Sensoren können ebenfalls Bewegungen liefern; Live-Sound benötigt eine nutzbare Quelle.",
    back: "Zurück zu Drive",
    change: "Einrichtung wechseln",
    browse: "Alle Sounds und Hörproben",
    current: "Gewählter Sound",
    setup: "Verbindung einrichten",
    teslaConnect:
      "ELCAMOSO im Tesla-Browser öffnen und sichtbar lassen. Medienausgabe des Autos wählen. Handy-Sensoren optional in Drive koppeln.",
    phoneConnect:
      "Handy per Bluetooth verbinden und im Auto Bluetooth-Medien wählen. ELCAMOSO in Safari oder Chrome öffnen und sichtbar lassen. Für Handy-Audio nicht die QR-Sensorkopplung öffnen.",
    privacy:
      "Die Prüfung bleibt auf diesem Gerät. Schnellstart speichert keine Standort- oder Bewegungsdaten.",
    fullGuide: "Vollständige Anleitung",
    waitPlayback: "Der Sound wird noch geladen. Warte kurz und öffne die Einrichtung erneut.",
  },
  ro: {
    title: "Pornire rapidă",
    intro: "Configurează când mașina este parcată. Alege cum vrei să asculți ELCAMOSO.",
    tesla: "Browser Tesla",
    teslaHint: "Redare direct în browserul mașinii.",
    phone: "Alt EV · telefon + Bluetooth",
    phoneHint: "Telefonul furnizează mișcarea; mașina redă sunetul.",
    audition: "Ascultă fără GPS",
    auditionHint:
      "Ascultă un exemplu de motor, fără locație, mișcare sau înregistrarea călătoriei.",
    sample: "Test audio",
    sampleHint:
      "Redă un exemplu de motor de 8 secunde. Menține volumul redus. Este un exemplu, nu mișcare reală.",
    play: "Redă exemplul",
    stop: "Oprește exemplul",
    audioChecking: "Se încarcă exemplul…",
    audioPlaying: "Exemplul se redă — verifică difuzoarele mașinii.",
    audioDone: "Exemplul s-a terminat. Îl poți reda din nou.",
    audioError:
      "Sunetul nu a putut fi redat. Verifică volumul media și Bluetooth, apoi reîncearcă.",
    audioRetry: "Reîncearcă sunetul",
    audioConfirm: "Am auzit exemplul prin difuzoarele dorite.",
    gps: "Locație / GPS",
    checkGps: "Verifică GPS",
    gpsResults: {
      idle: "Neverificat",
      checking: "Se caută locația…",
      ready: "Locație recepționată",
      weak: "Precizie redusă. Încearcă afară cu locația precisă activată.",
      denied: "Acces la locație refuzat. Vezi ajutorul GPS de mai jos.",
      timeout: "Nicio locație încă. Reîncearcă în aer liber, când ești parcat.",
      unavailable: "Locație indisponibilă. Verifică serviciile de locație sau alt dispozitiv.",
    },
    motion: "Mișcare telefon (opțional)",
    checkMotion: "Verifică mișcarea",
    motionResults: {
      idle: "Neverificat",
      checking: "Se verifică senzorul de mișcare…",
      ready: "Date de la senzor recepționate",
      denied: "Acces la mișcare refuzat. GPS poate furniza viteza.",
      unavailable: "Senzorul de mișcare nu este disponibil.",
      "not-detected": "Nicio citire a senzorului. GPS poate furniza viteza.",
    },
    optional: "Mișcarea este opțională. Senzorii telefonului se pot conecta separat în Drive.",
    parked: "Sunt parcat și îmi voi păstra atenția la drum.",
    start: "Pornește călătoria",
    startWithoutFix: "Pornește cu mișcare reală",
    noFixHint:
      "Recomandăm verificarea GPS. Telemetria mașinii sau senzorii conectați pot furniza mișcarea; sunetul live necesită o sursă utilizabilă.",
    back: "Înapoi la Drive",
    change: "Schimbă configurarea",
    browse: "Toate sunetele și previzualizările",
    current: "Sunet selectat",
    setup: "Configurare conexiune",
    teslaConnect:
      "Deschide ELCAMOSO în browserul Tesla și menține-l vizibil. Selectează ieșirea media a mașinii. Opțional, conectează senzorii telefonului în Drive.",
    phoneConnect:
      "Conectează telefonul prin Bluetooth și selectează sursa media Bluetooth în mașină. Deschide ELCAMOSO în Safari sau Chrome și menține browserul vizibil. Nu deschide pagina de asociere QR pentru sunetul redat de telefon.",
    privacy:
      "Verificările rămân pe dispozitiv. Pornirea rapidă nu salvează coordonate sau citiri de mișcare.",
    fullGuide: "Instrucțiuni complete",
    waitPlayback: "Sunetul se încarcă. Așteaptă puțin și deschide din nou configurarea.",
  },
};
export const quickStartCopy = (locale: Locale) => COPY[locale] ?? COPY.en;
