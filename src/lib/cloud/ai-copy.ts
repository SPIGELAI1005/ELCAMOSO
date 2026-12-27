import type { Locale } from "@/lib/i18n";

const en = {
  refine: "Refine with AI",
  refining: "Refining…",
  findHelp:
    "Describe a feel. Find matches on this device, or choose Refine with AI to send only your description and candidate sound profile details to OpenAI. Avoid personal details.",
  findAi: "AI-refined matches. Pick one and Listen.",
  findFallback: "Local matches (cloud AI unavailable). Pick one and Listen.",
  findLocal: "Matched on this device. Pick one and Listen.",
  findNone: "No close match. Try a mood, place, or character.",
  studioHelp:
    "Parameter configuration from words - not real-time generative music. Apply stays on this device. Refine with AI sends only the sound description and candidate settings to OpenAI; omit personal details. Symphony and Fusion remain local.",
  studioSoundHelp:
    "Describe a mood to fill the dials locally. Refine with AI sends only your description and candidate settings to OpenAI; omit personal details.",
  studioAi: "AI-refined sound recipe applied. Preview it while parked.",
  studioFallback: "Local recipe (cloud AI unavailable). Preview it while parked.",
  studioLocal: "Recipe created on this device. Preview it while parked.",
  coachHelp:
    "While parked, Refine with AI sends rounded duration, average speed, throttle and regenerative braking percentages to OpenAI. No route, GPS, timestamps or raw samples are sent.",
  coachAi: "AI-refined suggestion.",
  coachLocal: "Summary created on this device.",
  coachFallback: "Local suggestion (cloud AI unavailable).",
  replayHelp:
    "Last drives stay on this device. Replay any of them through the Sound Profile you have selected now. Coach creates a local summary. Refine with AI sends only rounded duration, average speed, throttle and regenerative braking percentages to OpenAI, never GPS, routes, timestamps or raw samples.",
  replayFallback: "Cloud AI unavailable; local summary.",
  historyHelp:
    "Include drive history if I opt into ELCAMOSO Cloud. This does not opt into AI processing; Refine with AI is a separate choice.",
};
type AiCopy = typeof en;

const de: AiCopy = {
  refine: "Mit KI verfeinern",
  refining: "Wird verfeinert…",
  findHelp:
    "Beschreibe die gewünschte Stimmung. Die Suche läuft auf diesem Gerät. Nur „Mit KI verfeinern“ sendet deine Beschreibung und Angaben passender Sound-Profile an OpenAI. Bitte keine persönlichen Daten eingeben.",
  findAi: "Mit KI verfeinerte Treffer. Wähle einen Sound zum Anhören.",
  findFallback: "Lokale Treffer (Cloud-KI nicht verfügbar). Wähle einen Sound zum Anhören.",
  findLocal: "Auf diesem Gerät gefunden. Wähle einen Sound zum Anhören.",
  findNone: "Kein passender Treffer. Probiere eine Stimmung, einen Ort oder einen Charakter.",
  studioHelp:
    "Worte werden in Einstellungen übersetzt; keine generative Musik in Echtzeit. Anwenden bleibt lokal. „Mit KI verfeinern“ sendet nur die Soundbeschreibung und mögliche Einstellungen an OpenAI; bitte keine persönlichen Daten eingeben. Symphony und Fusion bleiben lokal.",
  studioSoundHelp:
    "Beschreibe eine Stimmung, um die Regler lokal einzustellen. „Mit KI verfeinern“ sendet nur deine Beschreibung und mögliche Einstellungen an OpenAI; bitte keine persönlichen Daten eingeben.",
  studioAi: "Mit KI verfeinertes Sound-Rezept angewendet. Höre es im geparkten Fahrzeug an.",
  studioFallback:
    "Lokales Sound-Rezept (Cloud-KI nicht verfügbar). Höre es im geparkten Fahrzeug an.",
  studioLocal: "Sound-Rezept auf diesem Gerät erstellt. Höre es im geparkten Fahrzeug an.",
  coachHelp:
    "Nutze „Mit KI verfeinern“ nur im geparkten Fahrzeug. An OpenAI werden gerundete Dauer, Durchschnittsgeschwindigkeit sowie die Anteile von Beschleunigung und Rekuperation gesendet. Keine Strecke, GPS-Daten, Zeitstempel oder Rohdaten.",
  coachAi: "Mit KI verfeinerte Empfehlung.",
  coachLocal: "Zusammenfassung auf diesem Gerät erstellt.",
  coachFallback: "Lokale Empfehlung (Cloud-KI nicht verfügbar).",
  replayHelp:
    "Die letzten Fahrten bleiben auf diesem Gerät. Spiele sie mit dem aktuell gewählten Sound-Profil ab. Coach erstellt eine lokale Zusammenfassung. Nur „Mit KI verfeinern“ sendet gerundete Dauer, Durchschnittsgeschwindigkeit sowie die Anteile von Beschleunigung und Rekuperation an OpenAI. Keine GPS-Daten, Strecken, Zeitstempel oder Rohdaten.",
  replayFallback: "Cloud-KI nicht verfügbar; lokale Zusammenfassung.",
  historyHelp:
    "Fahrtenverlauf bei Einwilligung in ELCAMOSO Cloud einbeziehen. Dies ist keine Einwilligung zur KI-Verarbeitung; „Mit KI verfeinern“ ist eine separate Wahl.",
};

const ro: AiCopy = {
  refine: "Rafinează cu IA",
  refining: "Se rafinează…",
  findHelp:
    "Descrie senzația dorită. Caută pe acest dispozitiv sau alege „Rafinează cu IA” pentru a trimite către OpenAI doar descrierea și detaliile profilurilor sonore recomandate. Nu include date personale.",
  findAi: "Rezultate rafinate cu IA. Alege un sunet și ascultă-l.",
  findFallback: "Rezultate locale (IA în cloud indisponibilă). Alege un sunet și ascultă-l.",
  findLocal: "Rezultate găsite pe acest dispozitiv. Alege un sunet și ascultă-l.",
  findNone: "Niciun rezultat apropiat. Încearcă o atmosferă, un loc sau un caracter.",
  studioHelp:
    "Cuvintele configurează parametrii; nu este muzică generată în timp real. Aplicarea rămâne locală. „Rafinează cu IA” trimite către OpenAI doar descrierea sunetului și setările candidate; nu include date personale. Symphony și Fusion rămân locale.",
  studioSoundHelp:
    "Descrie o atmosferă pentru a regla parametrii local. „Rafinează cu IA” trimite către OpenAI doar descrierea și setările candidate; nu include date personale.",
  studioAi: "Rețetă de sunet rafinată cu IA. Ascult-o când mașina este parcată.",
  studioFallback: "Rețetă locală (IA în cloud indisponibilă). Ascult-o când mașina este parcată.",
  studioLocal: "Rețetă creată pe acest dispozitiv. Ascult-o când mașina este parcată.",
  coachHelp:
    "Folosește „Rafinează cu IA” doar când mașina este parcată. OpenAI primește valorile rotunjite pentru durată, viteza medie și procentele de accelerare și frânare regenerativă. Nu se trimit trasee, GPS, marcaje temporale sau date brute.",
  coachAi: "Recomandare rafinată cu IA.",
  coachLocal: "Rezumat creat pe acest dispozitiv.",
  coachFallback: "Recomandare locală (IA în cloud indisponibilă).",
  replayHelp:
    "Ultimele călătorii rămân pe acest dispozitiv. Redă-le cu profilul de sunet selectat acum. Coach creează un rezumat local. „Rafinează cu IA” trimite către OpenAI doar valorile rotunjite pentru durată, viteza medie și procentele de accelerare și frânare regenerativă. Niciodată GPS, trasee, marcaje temporale sau date brute.",
  replayFallback: "IA în cloud indisponibilă; rezumat local.",
  historyHelp:
    "Include istoricul călătoriilor dacă optez pentru ELCAMOSO Cloud. Aceasta nu înseamnă acord pentru procesarea cu IA; „Rafinează cu IA” este o opțiune separată.",
};

export function aiCopyFor(locale: Locale): AiCopy {
  return locale === "de" ? de : locale === "ro" ? ro : en;
}
