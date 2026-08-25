// Track list, grouped the way the in-game Grand Prix cups are organized.
// Edit this if the game's track list changes or you want to add custom tracks.
const TRACK_GROUPS = [
  { cup: "Donpa GP", tracks: ["E-Stadium", "Rainbow Garden", "Water Palace"] },
  { cup: "Wisp GP", tracks: ["Metal Harbor", "Sand Road", "Colorful Mall"] },
  { cup: "Boom Boo GP", tracks: ["Mystic Jungle", "Apotos", "Wonder Museum"] },
  { cup: "Pumpkin GP", tracks: ["Crystal Mine", "Ocean View", "Pumpkin Mansion"] },
  { cup: "Coral GP", tracks: ["Urban Canyon", "Market Street", "Coral Town"] },
  { cup: "Crystal GP", tracks: ["Blizzard Valley", "Radical Highway", "Chao Park"] },
  { cup: "Egg GP", tracks: ["Donpa Factory", "Aqua Forest", "Eggman Expo"] },
  { cup: "Secret GP", tracks: ["Kronos Island", "Northstar Islands", "White Space"] },
  { cup: "CrossWorlds", tracks: [
      "Cyber Space", "Digital Circuit", "Dinosaur Jungle", "Dragon Road",
      "Galactic Parade", "Golden Temple", "Hidden World", "Holoska",
      "Kraken Bay", "Magma Planet", "Roulette Road", "Sky Road",
      "Steampunk City", "Sweet Mountain", "White Cave",
  ]},
];

const ALL_TRACKS = TRACK_GROUPS.flatMap(g => g.tracks);
