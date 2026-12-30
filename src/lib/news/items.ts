/** ELCAMOSO news feed. Each item becomes visible at its Berlin publish time (same slot as on X). */
export type NewsItem = {
  id: string;
  publishAt: string;
  text: string;
  /** Optional German / Romanian text (falls back to `text`). */
  textDe?: string;
  textRo?: string;
  image?: string;
  link?: { href: string; label: string };
};

const DIR = "/news/week-oct26/";

export const NEWS_ITEMS: NewsItem[] = [
  {
    id: "wk-oct26-01",
    publishAt: "2026-10-26T08:00:00+01:00",
    text: "Monday starts with a Racing V10 in Race mode. Now the default sound in ELCAMOSO. Press start.",
    image: DIR + "02_v10_race_default.jpg",
  },
  {
    id: "safety-2026-10-26",
    publishAt: "2026-10-26T10:05:00+01:00",
    text: "Is ELCAMOSO safe for your car? It is a website in your car's browser: nothing to install, no access to the car's controls, encrypted, and it asks for very little. The full story is on our Science page.",
    link: { href: "/science#safety", label: "Read Safety & Security" },
  },
  {
    id: "wk-oct26-02",
    publishAt: "2026-10-26T12:30:00+01:00",
    text: "Founders Pack is open. Sign up and confirm your email before 09.11. Keep Racing V10, American Muscle V8 and GT V8 free forever. Plus 6 months Drive+.",
    image: DIR + "01_founders_pack.jpg",
  },
  {
    id: "wk-oct26-03",
    publishAt: "2026-10-26T17:30:00+01:00",
    text: "Commute home or test lap? Same road. Different soundtrack.",
  },
  {
    id: "wk-oct26-04",
    publishAt: "2026-10-26T21:00:00+01:00",
    text: "14 days left to become a Founder. Seats are limited. Exclusive Crew perks to follow.",
    image: DIR + "09_countdown_14_days.jpg",
  },
  {
    id: "wk-oct26-05",
    publishAt: "2026-10-27T08:00:00+01:00",
    text: "New on ELCAMOSO: the Crew. Drive, collect smiles, level up.",
    image: DIR + "03_join_the_crew.jpg",
  },
  {
    id: "wk-oct26-06",
    publishAt: "2026-10-27T12:30:00+01:00",
    text: "Cruiser. Smiler. Grinner. Joyrider. Legend. Where do you start, and how far do you go?",
  },
  {
    id: "wk-oct26-07",
    publishAt: "2026-10-27T17:30:00+01:00",
    text: "Weekly leaderboard resets every Monday. Every drive counts. Every smile counts.",
    image: DIR + "10_weekly_leaderboard.jpg",
  },
  {
    id: "wk-oct26-08",
    publishAt: "2026-10-27T21:00:00+01:00",
    text: "13 days left. Founders seats left are going. Sign up and confirm your email before 09.11.",
    image: DIR + "11_countdown_13_days.jpg",
  },
  {
    id: "wk-oct26-09",
    publishAt: "2026-10-28T08:00:00+01:00",
    text: "O))) for the miles. Turn it and the arcs become a smile. That is Smiles per Mile.",
    image: DIR + "04_smiles_per_mile.jpg",
  },
  {
    id: "wk-oct26-10",
    publishAt: "2026-10-28T12:30:00+01:00",
    text: "Your drive, scored in smiles. Not speed. Not distance. Joy.",
    image: DIR + "12_scored_in_joy.jpg",
  },
  {
    id: "wk-oct26-11",
    publishAt: "2026-10-28T17:30:00+01:00",
    text: "How many smiles did your commute earn today? Post your card.",
  },
  {
    id: "wk-oct26-12",
    publishAt: "2026-10-28T21:00:00+01:00",
    text: "12 days left for the Founders Pack. Three sounds free forever. Do not wait for the last seat.",
    image: DIR + "13_countdown_12_days.jpg",
  },
  {
    id: "wk-oct26-13",
    publishAt: "2026-10-29T08:00:00+01:00",
    text: "Not every drive needs cylinders. The carriage sounds now breathe. Listen at the light.",
    image: DIR + "05c_horse_carriage.jpg",
  },
  {
    id: "wk-oct26-14",
    publishAt: "2026-10-29T12:30:00+01:00",
    text: "Stand still and the horses settle. Floor it and they answer. Brake and they rest.",
    image: DIR + "14_horses_breathe.jpg",
  },
  {
    id: "wk-oct26-15",
    publishAt: "2026-10-29T17:30:00+01:00",
    text: "Racing V10 or horse carriage for tonight's drive home? Pick one.",
  },
  {
    id: "wk-oct26-16",
    publishAt: "2026-10-29T21:00:00+01:00",
    text: "11 days left. Founders seats left are limited. Exclusive Crew perks to follow.",
    image: DIR + "15_countdown_11_days.jpg",
  },
  {
    id: "wk-oct26-17",
    publishAt: "2026-10-30T08:00:00+01:00",
    text: "Bring a friend to ELCAMOSO. They get 1 month of Drive+. You earn up to 6 months.",
    image: DIR + "06_bring_a_friend.jpg",
  },
  {
    id: "wk-oct26-18",
    publishAt: "2026-10-30T12:30:00+01:00",
    text: "Best roads are better with company. Send your invite from the Crew page.",
    image: DIR + "16_better_with_company.jpg",
  },
  {
    id: "wk-oct26-19",
    publishAt: "2026-10-30T17:30:00+01:00",
    text: "Weekend loading. Which sound starts yours?",
  },
  {
    id: "wk-oct26-20",
    publishAt: "2026-10-30T21:00:00+01:00",
    text: "10 days left to claim the Founders Pack. Sign up, confirm your email, keep the sounds.",
    image: DIR + "17_countdown_10_days.jpg",
  },
  {
    id: "wk-oct26-21",
    publishAt: "2026-10-31T08:00:00+01:00",
    text: "9 days left. Founders seats closing 09.11. at 23:59 Berlin.",
    image: DIR + "08_countdown_9_days.jpg",
  },
  {
    id: "wk-oct26-22",
    publishAt: "2026-10-31T12:30:00+01:00",
    text: "Smile Shop is open. Spend your smiles on card themes. Midnight. Ember. Chrome.",
    image: DIR + "07_smile_shop_themes.jpg",
  },
  {
    id: "wk-oct26-23",
    publishAt: "2026-10-31T17:30:00+01:00",
    text: "Earn it. Drive it. Show it. Your card, your colours.",
    image: DIR + "18_your_colours.jpg",
  },
  {
    id: "wk-oct26-24",
    publishAt: "2026-10-31T21:00:00+01:00",
    text: "Saturday night drive. Share your Smiles per Mile card and climb the leaderboard.",
    image: DIR + "19_saturday_night.jpg",
  },
  {
    id: "wk-oct26-25",
    publishAt: "2026-11-01T08:00:00+01:00",
    text: "New month, new Crew challenge. Most smiles wins. Starts today.",
    image: DIR + "03_join_the_crew.jpg",
  },
  {
    id: "wk-oct26-26",
    publishAt: "2026-11-01T12:30:00+01:00",
    text: "This week on ELCAMOSO: Crew levels, Smiles per Mile, Smile Shop themes, breathing horses, invites with Drive+.",
    image: DIR + "20_week_recap.jpg",
  },
  {
    id: "wk-oct26-27",
    publishAt: "2026-11-01T17:30:00+01:00",
    text: "Sunday drive, old school. Horsepower. Literally. Try the carriage sounds today.",
    image: DIR + "05_horse_carriage.jpg",
  },
  {
    id: "wk-oct26-28",
    publishAt: "2026-11-01T21:00:00+01:00",
    text: "8 days left. Become a Founder before 09.11. Three sounds free forever, 6 months Drive+, Crew perks to follow.",
    image: DIR + "01_founders_pack.jpg",
  },
  {
    id: "drive-special-7day",
    publishAt: "2026-11-03T15:00:00+01:00",
    text: "7 Days Drive Special: sign in and Drive the Music is free until 09.11. Every music sound, Auto DJ, Fusion and the new highway stages. The music sounds now sit at the top of your sounds list, next to American Muscle V8, Racing V10, Police Patrol and the carriages.",
    textDe:
      "7 Days Drive Special: Einloggen und Drive the Music ist bis 09.11. kostenlos. Alle Musik-Sounds, Auto DJ, Fusion und die neuen Autobahn-Stufen. Die Musik-Sounds stehen jetzt ganz oben in deiner Soundliste, neben American Muscle V8, Racing V10, Police Patrol und den Kutschen.",
    textRo:
      "7 Days Drive Special: autentifica-te si Drive the Music este gratuit pana pe 09.11. Toate sunetele muzicale, Auto DJ, Fusion si noile trepte de autostrada. Sunetele muzicale sunt acum sus in lista ta de sunete, langa American Muscle V8, Racing V10, Police Patrol si trasuri.",
    image: "/news/drive-special/7day-drive-special-logo.png",
    link: { href: "/sounds", label: "Open sounds" },
  },
  {
    id: "50-plus-sounds",
    publishAt: "2026-11-07T23:30:00+01:00",
    text: "50+ sounds. More ways to make the drive your own. I don't always want the same sound for a drive. Sometimes an engine, sometimes music, sometimes something completely different. That's what I'm building with ELCAMOSO: 50+ sounds to choose from—from engine soundtracks to music, immersive worlds and playful surprises. I like driving electric. I still enjoy an engine soundtrack. Racing V10 is one option for that side of the experience. ELCAMOSO isn't only about engine sounds. I'm also exploring music that responds to the drive. Jazz Cruise is one of those experiences. Choose your sound and set up while parked.",
    image: "/news/50-plus-sounds/01-50-plus-sounds-v10-car.png",
    link: { href: "/sounds", label: "Explore sounds" },
  },
  {
    id: "black-friday-special-2026",
    publishAt: "2026-11-09T13:00:00+01:00",
    text: "Black Friday Special until 27 November 2026 23:59 Berlin: Start Drive on the home page opens American Muscle V8. Midnight Dark Rave: 15 minutes a day without an account; unlimited when signed in. Sign in for Drive the Music 30 minutes a day. Drive+ is not included.",
    textDe:
      "Black Friday Special bis 27. November 2026 23:59 Berlin: Start Drive auf der Startseite öffnet American Muscle V8. Midnight Dark Rave: 15 Minuten am Tag ohne Konto; unbegrenzt mit Anmeldung. Anmelden für Drive the Music 30 Minuten am Tag. Drive+ ist nicht dabei.",
    textRo:
      "Black Friday Special până pe 27 noiembrie 2026 23:59 Berlin: Start Drive de pe pagina de start deschide American Muscle V8. Midnight Dark Rave: 15 minute pe zi fără cont; nelimitat dacă ești autentificat. Autentifică-te pentru Drive the Music 30 minute pe zi. Drive+ nu este inclus.",
    link: { href: "/sounds", label: "Open sounds" },
  },
  {
    id: "black-friday-tonight-2026",
    publishAt: "2026-11-27T11:47:00+01:00",
    text: "Last hours of Black Friday Special on ELCAMOSO run until tonight, 27.11. 23:59 Berlin time. I made this for my Tesla Model Y, but you can actually try it in any car… even for free. Start Drive opens the V8.",
    textDe:
      "Die letzten Stunden des Black Friday Special auf ELCAMOSO laufen bis heute Nacht, 27.11. 23:59 Berliner Zeit. Ich habe das für meinen Tesla Model Y gemacht, aber du kannst es tatsächlich in jedem Auto ausprobieren… sogar kostenlos. Start Drive öffnet den V8.",
    textRo:
      "Ultimele ore ale Black Friday Special pe ELCAMOSO țin până în noaptea asta, 27.11. 23:59, ora Berlinului. Am făcut asta pentru Tesla-ul meu Model Y, dar poți să îl încerci de fapt în orice mașină… chiar și gratuit. Start Drive deschide V8-ul.",
    image: "/news/black-friday/black-friday-special-v8.png",
    link: { href: "/drive?sound=american-muscle-v8&start=true", label: "Start Drive" },
  },
  {
    id: "cyber-monday-special-2026",
    publishAt: "2026-11-28T00:00:00+01:00",
    text: "Cyber Monday Special on ELCAMOSO: from 28 November until 30 November 2026, 23:59 Berlin time. Same conditions as Black Friday. Start Drive on the home page opens American Muscle V8. Midnight Dark Rave: 15 minutes a day without an account, unlimited when you sign in. Sign in for Drive the Music 30 minutes a day. Drive+ is not included. The Founders Pack and the 4-month Drive the Music trial also run until 30 November 2026, 23:59 Berlin time.",
    textDe:
      "Cyber Monday Special auf ELCAMOSO: vom 28. November bis 30. November 2026, 23:59 Berliner Zeit. Dieselben Bedingungen wie am Black Friday. Start Drive auf der Startseite öffnet den American Muscle V8. Midnight Dark Rave: 15 Minuten am Tag ohne Konto, unbegrenzt mit Anmeldung. Melde dich an für Drive the Music 30 Minuten am Tag. Drive+ ist nicht enthalten. Das Founders Pack und die 4-monatige Drive-the-Music-Testphase laufen ebenfalls bis 30. November 2026, 23:59 Berliner Zeit.",
    textRo:
      "Cyber Monday Special pe ELCAMOSO: de pe 28 noiembrie până pe 30 noiembrie 2026, 23:59, ora Berlinului. Aceleași condiții ca la Black Friday. Start Drive de pe prima pagină deschide American Muscle V8. Midnight Dark Rave: 15 minute pe zi fără cont, nelimitat cu autentificare. Autentifică-te pentru Drive the Music 30 de minute pe zi. Drive+ nu este inclus. Founders Pack și perioada de probă de 4 luni la Drive the Music țin și ele până pe 30 noiembrie 2026, 23:59, ora Berlinului.",
    link: { href: "/sounds", label: "See the sounds" },
  },
  {
    id: "santa-christmas-sleigh-2026",
    publishAt: "2026-12-10T00:00:00+01:00",
    text: "Waiting for Tesla's Christmas update? I got impatient and built my own. Santa Christmas Sleigh in ELCAMOSO: two reindeer up front, hooves in the snow, sleigh bells, and zero hay to clean up afterwards. Reindeer not included in the range estimate.",
    image: "/news/christmas-2026/01-christmas-eve-santa-christmas-sleigh.png",
  },
  {
    id: "santa-v8-sleigh-2026",
    publishAt: "2026-12-11T17:32:00+01:00",
    text: "Tesla's Christmas update is lovely, but I felt Santa deserved more torque. So ELCAMOSO has Santa V8 Sleigh: a sleigh with a muscle V8 under the hood and bright Christmas jingle bells. The reindeer have been demoted to passengers.",
    image: "/news/christmas-2026/02-alt-santa-v8-sleigh.png",
  },
  {
    id: "new-year-time-machine-2026",
    publishAt: "2026-12-31T17:32:00+01:00",
    text: "Silvester, and I'm jumping from 2026 into 2027 before midnight. Time Machine in ELCAMOSO takes me from a Romanian carriage in 1700 through a two-stroke classic, a V8, a V10 and a rocket car, all the way to a UFO. Tesla drivers, the fireworks can catch up.",
    image: "/news/new-year-2027/01-2026-12-31-time-machine.png",
  },
  {
    id: "new-year-zen-drive-2027",
    publishAt: "2027-01-01T17:32:00+01:00",
    text: "Happy New Year. My first drive of 2027 gets a quiet reset. Zen Drive in ELCAMOSO: soft wind, a breath-like resonance and rare chimes, calming even at speed. Tesla drivers, if the fireworks kept you up, this is the gentle way into the new year.",
    image: "/news/new-year-2027/02-2027-01-01-zen-drive.png",
  },
  {
    id: "new-year-racing-v10-2027",
    publishAt: "2027-01-02T17:32:00+01:00",
    text: "New Year resolutions usually last until the first cold morning. Mine is simpler: make the everyday drive more fun. Racing V10 in ELCAMOSO is tight, urgent and metallic, climbs fast and reacts the instant I ask. Tesla and Cybertruck drivers, this is my kind of resolution.",
    image: "/news/new-year-2027/03-2027-01-02-racing-v10.png",
  },
];

/** Items already published at `now`, newest first. */
export function getVisibleNewsItems(
  now: Date | number = Date.now(),
  items: NewsItem[] = NEWS_ITEMS,
): NewsItem[] {
  const t = typeof now === "number" ? now : now.getTime();
  return items
    .filter((item) => Date.parse(item.publishAt) <= t)
    .sort((a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt));
}

/** News text in the reader's language (EN fallback). */
export function newsText(item: NewsItem, locale: string): string {
  if (locale === "de" && item.textDe) return item.textDe;
  if (locale === "ro" && item.textRo) return item.textRo;
  return item.text;
}
