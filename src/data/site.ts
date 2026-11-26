/**
 * Single source of truth for every piece of copy and business data.
 * Reskin the site for another property by editing this file (and `rail.ts` for the camera path).
 * All details are fictional placeholders.
 */

export type SeasonId = "summer" | "monsoon" | "winter";
export type TimeId = "dawn" | "day" | "dusk" | "night";
export type ViewId = "lake" | "garden" | "mountain";
export type RoomId = "garden-cottage" | "lake-villa" | "cloud-suite";
export type MealId = "breakfast" | "lunch" | "dinner";

export interface Room {
  id: RoomId;
  name: string;
  short: string;
  description: string;
  sizeSqm: number;
  bed: string;
  maxGuests: number;
  pricePerNight: number;
  amenities: string[];
}

export const site = {
  name: "KINARA",
  fullName: "KINARA Lake Resort",
  meaning: "Kinara means shore, or edge.",
  tagline: "Where the day slows to water.",
  description:
    "A quiet lakeside resort in the hills. Timber villas on the water, an infinity pool that meets the lake, and days measured in light rather than hours.",
  url: "https://kinara.example",
  locale: "en-IN",
  currency: "INR",

  contact: {
    address: "Lakeside Road, Your Hill Town",
    region: "Your Hill District",
    country: "IN",
    phone: "+91 98000 00000",
    phoneHref: "tel:+919800000000",
    email: "stay@kinara.example",
    checkIn: "2:00 PM",
    checkOut: "11:00 AM",
  },

  nav: [
    { id: "rooms", label: "Rooms" },
    { id: "planner", label: "Plan your stay" },
  ],

  sections: {
    hero: {
      label: "Arrival",
      eyebrow: "A lakeside retreat in the hills",
      headline: ["Where the day", "slows to water."],
      cta: "Plan your stay",
      scrollHint: "Scroll to descend",
    },
    calm: {
      label: "The Edge of Calm",
      eyebrow: "The Edge of Calm",
      statement:
        "Above the town, past the last bend in the road, the hills open around a still lake. This is where we built Kinara. Twelve rooms. One shoreline. Nothing to hurry for.",
    },
    estate: {
      label: "The Estate",
      eyebrow: "The Estate",
      title: "Forty acres between the pines and the water.",
      skip: "Skip the tour",
    },
    seasons: {
      label: "Seasons",
      eyebrow: "Seasons & light",
      title: "The same lake, never the same day.",
      body: "Choose a season and an hour. Watch the water, the mist and the light change with it.",
    },
    rooms: {
      label: "Rooms",
      eyebrow: "Rooms",
      title: "Three ways to wake up here.",
      viewLabel: "Window view",
    },
    planner: {
      label: "Plan your stay",
      eyebrow: "Stay planner",
      title: "Plan a few slow days.",
      taxNote: "Taxes shown at an illustrative 12%. This is a demo; no booking is made.",
      cta: "Check availability (demo)",
      toast: "Thank you. This is a demo site, so no booking was made, but your dates look lovely.",
      minNights: 1,
      maxNights: 14,
      taxRate: 0.12,
    },
    experiences: {
      label: "Experiences",
      eyebrow: "Experiences",
      title: "Small rituals, unhurried.",
    },
    dining: {
      label: "Dining",
      eyebrow: "Dining at the Pavilion",
      title: "Cooked over wood, served by the water.",
      body: "Our kitchen follows the hill farms around us. The menu changes with the light.",
    },
    gettingHere: {
      label: "Getting here",
      eyebrow: "Getting here",
      title: "The road up is part of the stay.",
      note: "Travel times are illustrative.",
      bestTime: "Best time to visit",
    },
    visit: {
      label: "Visit",
      eyebrow: "Guest voices",
      title: "What stays with people.",
      visitTitle: "Visit",
    },
    finale: {
      label: "Stay",
      eyebrow: "Dusk at the villa",
      headline: ["Stay until", "the lanterns rise."],
      cta: "Plan your stay",
    },
  },

  rooms: [
    {
      id: "garden-cottage",
      name: "Garden Cottage",
      short: "Tucked among the pines",
      description:
        "A timber cottage set back in the garden, with a deep window seat and a porch that catches the morning sun through the trees.",
      sizeSqm: 38,
      bed: "Queen bed",
      maxGuests: 2,
      pricePerNight: 7500,
      amenities: ["Garden porch", "Window seat", "Rain shower", "Tea service", "Wi-Fi"],
    },
    {
      id: "lake-villa",
      name: "Lake Villa",
      short: "On stilts above the water",
      description:
        "Built out over the shallows on cedar stilts. Floor-to-ceiling glass, a private deck, and the sound of water under the floor at night.",
      sizeSqm: 56,
      bed: "King bed",
      maxGuests: 3,
      pricePerNight: 12500,
      amenities: ["Private lake deck", "Soaking tub", "Daybed", "Minibar", "Wi-Fi"],
    },
    {
      id: "cloud-suite",
      name: "Cloud Suite",
      short: "A loft on the high slope",
      description:
        "Our highest room: a two-level loft with a sleeping mezzanine under the roof and a balcony that sits level with the morning mist.",
      sizeSqm: 74,
      bed: "King bed + daybed",
      maxGuests: 4,
      pricePerNight: 19000,
      amenities: ["Mist balcony", "Fireplace", "Loft lounge", "Outdoor bath", "Wi-Fi"],
    },
  ] satisfies Room[],

  hotspots: [
    {
      id: "villas",
      label: "Villas",
      caption: "Nine timber villas, each turned a little toward the water.",
      position: [0, 11.8, 61] as [number, number, number],
    },
    {
      id: "pool",
      label: "Infinity Pool",
      caption: "Heated, still, and built so its edge disappears into the lake.",
      position: [22, 3.6, 70] as [number, number, number],
    },
    {
      id: "spa",
      label: "Spa",
      caption: "A cedar pavilion for slow treatments with the shutters open.",
      position: [-62, 12, 72] as [number, number, number],
    },
    {
      id: "restaurant",
      label: "Restaurant",
      caption: "Open on three sides. Wood fire, hill produce, long dinners.",
      position: [-12, 10.5, 85] as [number, number, number],
    },
    {
      id: "jetty",
      label: "Jetty",
      caption: "Where the boat waits at dusk, and the lanterns go out over the water.",
      position: [-22, 2.6, 40] as [number, number, number],
    },
  ],

  seasons: [
    {
      id: "summer",
      label: "Summer",
      note: "Bright, clear mornings and warm evenings on the deck.",
      months: "Mar – Jun",
    },
    {
      id: "monsoon",
      label: "Monsoon",
      note: "Rain on the water, cool air, and the hills at their greenest.",
      months: "Jul – Sep",
    },
    {
      id: "winter",
      label: "Winter",
      note: "Low mist, pale sun, fires lit in the evenings.",
      months: "Oct – Feb",
    },
  ] satisfies { id: SeasonId; label: string; note: string; months: string }[],

  times: [
    { id: "dawn", label: "Dawn" },
    { id: "day", label: "Day" },
    { id: "dusk", label: "Dusk" },
    { id: "night", label: "Night" },
  ] satisfies { id: TimeId; label: string }[],

  views: [
    { id: "lake", label: "Lake" },
    { id: "garden", label: "Garden" },
    { id: "mountain", label: "Mountain" },
  ] satisfies { id: ViewId; label: string }[],

  experiences: [
    {
      id: "spa",
      title: "Spa ritual",
      line: "Warm oil, cedar steam, and an hour with the shutters open.",
      duration: "90 min",
    },
    {
      id: "yoga",
      title: "Sunrise yoga",
      line: "On the floating deck as the first light reaches the water.",
      duration: "60 min",
    },
    {
      id: "boat",
      title: "Boat at dusk",
      line: "A slow row along the shore while the lanterns are lit.",
      duration: "45 min",
    },
    {
      id: "bonfire",
      title: "Bonfire evening",
      line: "Stories, hill tea and sparks drifting over the lawn.",
      duration: "2 hrs",
    },
    {
      id: "cooking",
      title: "Cooking class",
      line: "Grind, temper and taste with our kitchen team.",
      duration: "2 hrs",
    },
    {
      id: "walk",
      title: "Lake walk",
      line: "The full shoreline path, through pine and past the old boathouse.",
      duration: "75 min",
    },
  ],

  dining: {
    breakfast: [
      {
        name: "Hill millet porridge",
        note: "Jaggery, roasted walnuts, stewed apricot",
      },
      { name: "Buckwheat pancakes", note: "Wild honey, cultured butter, orchard pear" },
      { name: "Masala omelette", note: "Farm eggs, spring onion, wood-fired bread" },
    ],
    lunch: [
      { name: "Lake trout, lightly smoked", note: "Mustard greens, lemon, brown rice" },
      { name: "Garden thali", note: "Seasonal vegetables, dal, pickles, rotis" },
      { name: "Charred corn salad", note: "Hung curd, chilli oil, toasted seeds" },
    ],
    dinner: [
      { name: "Slow-cooked hill lamb", note: "Bone broth, mountain herbs, millet roti" },
      { name: "Wood-fired pumpkin", note: "Brown butter, sage, crushed pistachio" },
      { name: "Cardamom rice pudding", note: "Burnt jaggery, rose, pistachio dust" },
    ],
  } satisfies Record<MealId, { name: string; note: string }[]>,

  meals: [
    { id: "breakfast", label: "Breakfast", hours: "7:00 – 10:30" },
    { id: "lunch", label: "Lunch", hours: "12:30 – 3:00" },
    { id: "dinner", label: "Dinner", hours: "7:00 – 10:00" },
  ] satisfies { id: MealId; label: string; hours: string }[],

  routes: [
    { from: "Riverford", mode: "By road", time: "2 hr 40 min", x: 70, y: 300 },
    { from: "Pine Junction", mode: "By rail + road", time: "4 hr 15 min", x: 330, y: 330 },
    { from: "Valley Airport", mode: "By air + road", time: "1 hr 50 min", x: 300, y: 80 },
  ],

  reviews: [
    {
      quote:
        "We came for two nights and stayed five. I don't think I looked at my phone after the first morning.",
      name: "Ananya & Rohan",
      from: "Riverford",
    },
    {
      quote:
        "Breakfast on the villa deck with mist lifting off the lake is something I will think about for a long time.",
      name: "Meera S.",
      from: "Pine Junction",
    },
    {
      quote: "Quiet in the best way. The staff seem to know what you need before you do.",
      name: "Daniel K.",
      from: "Overseas",
    },
  ],

  footer: {
    links: [
      { label: "Journal", href: "#" },
      { label: "Careers", href: "#" },
      { label: "Press", href: "#" },
      { label: "Privacy", href: "#" },
    ],
    note: "A fictional resort, built as a design study. All details are placeholders.",
  },
};

export type Site = typeof site;

export const formatINR = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
