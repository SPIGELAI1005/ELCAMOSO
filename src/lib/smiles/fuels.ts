/** Per-sound "fuel": what the imitated vehicle would really (or playfully) consume. */
export type FuelUnit = "L" | "kg" | "g" | "kWh" | { one: string; many: string };
export type FuelIcon =
  | "fuel"
  | "oil"
  | "coffee"
  | "waves"
  | "ship"
  | "plane"
  | "wind"
  | "leaf"
  | "train"
  | "electric"
  | "wheat"
  | "moon"
  | "carrot"
  | "flame"
  | "lightning"
  | "rocket"
  | "gem"
  | "orbit"
  | "timer"
  | "bean"
  | "laugh"
  | "croissant";
export interface FuelSpec {
  name: string;
  icon: FuelIcon;
  unit: FuelUnit;
  /** amount per km at calm driving */
  perKm: number;
  /** "user" = use the fuel price from settings (per litre), else EUR per unit */
  priceEur: number | "user" | "user-kwh";
  /** kg CO2 per unit */
  co2: number;
  fun?: boolean;
  /** {a} is replaced with the formatted amount */
  quip: string;
}

const petrol = (lPer100: number, quip: string): FuelSpec => ({
  name: "Petrol",
  icon: "fuel",
  unit: "L",
  perKm: lPer100 / 100,
  priceEur: "user",
  co2: 2.31,
  quip,
});
const diesel = (lPerKm: number, quip: string): FuelSpec => ({
  name: "Diesel",
  icon: "oil",
  unit: "L",
  perKm: lPerKm,
  priceEur: "user",
  co2: 2.68,
  quip,
});
const coffee: FuelSpec = {
  name: "Coffee",
  icon: "coffee",
  unit: { one: "cup", many: "cups" },
  perKm: 0.08,
  priceEur: 3.2,
  co2: 0.2,
  fun: true,
  quip: "The band ran on {a} of coffee. Encore!",
};

export const FUELS: Record<string, FuelSpec> = {
  "coffee-machine": { ...coffee, quip: "Espresso express brewed {a}. Crema included!" },
  "american-muscle-v8": petrol(15, "That V8 would have gulped {a}. Murica."),
  "gt-v8": petrol(13, "The GT would have sipped — well, gulped — {a}."),
  "racing-v10": petrol(18, "{a} of high-octane screaming."),
  "f1-v10": petrol(40, "A Grand Prix V10 drinks {a} for breakfast."),
  "race-car": petrol(25, "{a} gone, plus a fresh set of tyres."),
  "rally-car": petrol(14, "{a} — and half a gravel road on the windscreen."),
  "flat-six-sport": petrol(12, "{a} for the boxer. Worth every drop."),
  "turbo-inline-6": petrol(11, "{a}, pssh-tu-tu-tu included."),
  "motorcycle-superbike": petrol(6.5, "The superbike sipped {a}. Knee down not included."),
  "big-twin": petrol(5.5, "{a} of thunder for the Big Twin."),
  snowmobile: petrol(15, "{a} of two-stroke and snow in your face."),
  "jet-ski": petrol(30, "The jet ski would have slurped {a}."),
  "kazoo-kart": petrol(4, "Kart fuel: {a}. Kazoo: lungs."),
  tank: diesel(2.5, "The tank would burn {a}. Parking: anywhere."),
  "construction-monster": diesel(1, "{a} of diesel and one very confused road crew."),
  "wiesn-tractor": diesel(0.25, "{a} diesel — and a Maß for the driver."),
  submarine: diesel(15, "Diesel-electric sub: {a}. Periscope up."),
  "speed-boat": {
    name: "Marine petrol",
    icon: "waves",
    unit: "L",
    perKm: 0.9,
    priceEur: 2.1,
    co2: 2.31,
    quip: "The speedboat would have burned {a}. Spray included.",
  },
  "cruise-ship": {
    name: "Marine diesel",
    icon: "ship",
    unit: "L",
    perKm: 200,
    priceEur: 0.75,
    co2: 3.2,
    quip: "A cruise ship burns {a}. The buffet is extra.",
  },
  "turbine-jet": {
    name: "Jet fuel",
    icon: "plane",
    unit: "L",
    perKm: 12,
    priceEur: 0.85,
    co2: 2.52,
    quip: "Fighter-jet thirst: {a} of kerosene. Afterburner off, mostly.",
  },
  "private-jet": {
    name: "Jet fuel",
    icon: "plane",
    unit: "L",
    perKm: 1.2,
    priceEur: 1.1,
    co2: 2.52,
    quip: "The private jet would have burned {a}. Champagne not included.",
  },
  helicopter: {
    name: "Jet fuel",
    icon: "plane",
    unit: "L",
    perKm: 1.5,
    priceEur: 1.1,
    co2: 2.52,
    quip: "{a} of kerosene to hover over the traffic.",
  },
  "storm-glider": {
    name: "Thermals",
    icon: "wind",
    unit: { one: "thermal", many: "thermals" },
    perKm: 0.1,
    priceEur: 0,
    co2: 0,
    fun: true,
    quip: "The glider rode {a}. Free, like the wind.",
  },
  "open-wind": {
    name: "Fresh air",
    icon: "leaf",
    unit: { one: "deep breath", many: "deep breaths" },
    perKm: 2,
    priceEur: 0,
    co2: 0,
    fun: true,
    quip: "{a}. Best fuel there is.",
  },
  "steam-train": {
    name: "Coal",
    icon: "train",
    unit: "kg",
    perKm: 12,
    priceEur: 0.25,
    co2: 2.4,
    quip: "The stoker shovelled {a} of coal. Tooot!",
  },
  "high-speed-train": {
    name: "Electricity",
    icon: "train",
    unit: "kWh",
    perKm: 20,
    priceEur: "user-kwh",
    co2: 0.38,
    quip: "A whole high-speed train: {a}. Per passenger, a bargain.",
  },
  "maglev-train": {
    name: "Electricity",
    icon: "train",
    unit: "kWh",
    perKm: 30,
    priceEur: "user-kwh",
    co2: 0.38,
    quip: "Levitating costs {a}. Magnets aren't free.",
  },
  "electric-hypercar": {
    name: "Electricity",
    icon: "electric",
    unit: "kWh",
    perKm: 0.25,
    priceEur: "user-kwh",
    co2: 0.38,
    quip: "The hypercar would have used {a}. Silent but violent.",
  },
  "formula-electric": {
    name: "Electricity",
    icon: "electric",
    unit: "kWh",
    perKm: 0.3,
    priceEur: "user-kwh",
    co2: 0.38,
    quip: "Open-wheel electric: {a} and a cheeky power boost.",
  },
  "horse-gallop": {
    name: "Hay",
    icon: "wheat",
    unit: "kg",
    perKm: 0.25,
    priceEur: 0.3,
    co2: 0.05,
    quip: "Your horse would need {a} of hay — and a rest.",
  },
  "wild-west-carriage": {
    name: "Hay & oats",
    icon: "wheat",
    unit: "kg",
    perKm: 0.5,
    priceEur: 0.35,
    co2: 0.05,
    quip: "Two horses, {a} of hay and oats. Yee-haw.",
  },
  "dracula-carriage": {
    name: "Moonlit hay",
    icon: "moon",
    unit: "kg",
    perKm: 0.5,
    priceEur: 0.35,
    co2: 0.05,
    quip: "Four ghost horses, {a} of moonlit hay. Mwahaha.",
  },
  "romanian-85-carriage": {
    name: "Hay & carrots",
    icon: "carrot",
    unit: "kg",
    perKm: 0.5,
    priceEur: 0.35,
    co2: 0.05,
    quip: "The căruță needs {a} of hay — plus a carrot as a thank-you.",
  },
  "caravan-carriage": {
    name: "Hay & carrots",
    icon: "carrot",
    unit: "kg",
    perKm: 0.5,
    priceEur: 0.35,
    co2: 0.05,
    quip: "The caravan horse needs {a} of hay — plus a carrot as a thank-you.",
  },
  "santa-christmas-sleigh": {
    name: "Carrots",
    icon: "carrot",
    unit: { one: "carrot", many: "carrots" },
    perKm: 1,
    priceEur: 0.1,
    co2: 0.02,
    fun: true,
    quip: "Two reindeer, {a}. The one with the bells gets the big one.",
  },
  "santa-sleigh": {
    name: "Carrots",
    icon: "carrot",
    unit: { one: "carrot", many: "carrots" },
    perKm: 1,
    priceEur: 0.1,
    co2: 0.02,
    fun: true,
    quip: "Nine reindeer, {a}. Rudolph gets the big one.",
  },
  dragon: {
    name: "Sheep",
    icon: "flame",
    unit: { one: "sheep", many: "sheep" },
    perKm: 0.02,
    priceEur: 180,
    co2: 20,
    fun: true,
    quip: "The dragon ate {a}. The farmer is not amused.",
  },
  "thunder-beast": {
    name: "Lightning",
    icon: "lightning",
    unit: { one: "lightning bolt", many: "lightning bolts" },
    perKm: 0.05,
    priceEur: 0,
    co2: 0,
    fun: true,
    quip: "Powered by {a}. Courtesy of the sky.",
  },
  "rocket-car": {
    name: "Rocket fuel",
    icon: "rocket",
    unit: "kg",
    perKm: 25,
    priceEur: 3,
    co2: 3,
    fun: true,
    quip: "{a} of rocket fuel. Your eyebrows are gone.",
  },
  "space-ship": {
    name: "Dilithium",
    icon: "gem",
    unit: { one: "dilithium crystal", many: "dilithium crystals" },
    perKm: 0.05,
    priceEur: 2500,
    co2: 0,
    fun: true,
    quip: "Warp drive used {a}. Engineering wants a word.",
  },
  ufo: {
    name: "Plutonium",
    icon: "orbit",
    unit: "g",
    perKm: 0.5,
    priceEur: 4000,
    co2: 0,
    fun: true,
    quip: "The saucer burned {a} of plutonium. Area 51 sends the invoice.",
  },
  "time-machine": {
    name: "Gigawatts",
    icon: "timer",
    unit: { one: "gigawatt", many: "gigawatts" },
    perKm: 0.05,
    priceEur: 1000,
    co2: 0,
    fun: true,
    quip: "{a}?! Great Scott!",
  },
  "farting-car": {
    name: "Beans",
    icon: "bean",
    unit: { one: "can of beans", many: "cans of beans" },
    perKm: 0.2,
    priceEur: 1.2,
    co2: 0.3,
    fun: true,
    quip: "Fuelled by {a}. Windows down, please.",
  },
  "laughing-machine": {
    name: "Jokes",
    icon: "laugh",
    unit: { one: "dad joke", many: "dad jokes" },
    perKm: 1,
    priceEur: 0,
    co2: 0,
    fun: true,
    quip: "Ran on {a}. Groan-powered.",
  },
  heartbeat: {
    name: "Croissants",
    icon: "croissant",
    unit: { one: "croissant", many: "croissants" },
    perKm: 0.1,
    priceEur: 1.8,
    co2: 0.15,
    fun: true,
    quip: "Your heart ran on {a}. Keep beating.",
  },
};

export function fuelFor(profileId: string, category?: string): FuelSpec {
  return FUELS[profileId] ?? (category === "Musical" ? coffee : coffee);
}
