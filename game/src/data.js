// Cloudhook — content data: cloud-sea species, sky islands, gear, weather.
// Layers: 0 Mist (just under the surface), 1 Rain, 2 Storm, 3 Starlight Deep.
// Rarity: 0 common, 1 uncommon, 2 rare, 3 epic, 4 mythic.

export const LAYERS = [
  { name: 'Mist', depth: [4, 26], valueMul: 1, fightMul: 1 },
  { name: 'Rain', depth: [26, 52], valueMul: 1.25, fightMul: 1.2 },
  { name: 'Storm', depth: [52, 78], valueMul: 1.8, fightMul: 1.7 },
  { name: 'Starlight Deep', depth: [78, 100], valueMul: 2.6, fightMul: 2.2 },
];

export const RARITY = [
  { name: 'Common', color: '#cfd8dc', weight: 100 },
  { name: 'Uncommon', color: '#7fe0a8', weight: 46 },
  { name: 'Rare', color: '#5ec8ff', weight: 19 },
  { name: 'Epic', color: '#c792ff', weight: 6.5 },
  { name: 'Mythic', color: '#ffd166', weight: 1.6 },
];

// body/fin/glow colours, pattern: plain|stripe|spot|band|glow|fin
const F = (name, rarity, layer, kg, coins, body, fin, pattern, islands, blurb) =>
  ({ name, rarity, layer, kg, coins, body, fin, pattern, islands, blurb });

export const SPECIES = [
  F('Puff Minnow', 0, 0, [0.1, 0.6], 4, '#e8f4ff', '#9fd0ff', 'plain', [0, 1, 2, 3, 4, 5], 'Mostly cloud. Barely fish.'),
  F('Dewdrop Dace', 0, 0, [0.2, 0.9], 6, '#bfe9ff', '#6fb7e8', 'spot', [0, 1, 4], 'Wears the morning on its back.'),
  F('Cirrus Sardine', 0, 0, [0.2, 1.1], 7, '#dfe9f5', '#8fa8c8', 'stripe', [0, 2, 5], 'Travels in ribbons a mile long.'),
  F('Mist Carp', 0, 0, [0.8, 3.2], 12, '#c9d6c5', '#7d9b76', 'band', [0, 1, 3], 'Slow, round, and unbothered.'),
  F('Rainbow Smelt', 1, 0, [0.3, 1.4], 18, '#ffd9ec', '#7fe0d4', 'stripe', [0, 4], 'Only shows its colours after rain.'),
  F('Kitefish', 1, 0, [0.5, 2.0], 22, '#ffe3b3', '#ff9d5c', 'fin', [0, 2, 3], 'Sails more than it swims.'),
  F('Halo Tetra', 1, 0, [0.1, 0.5], 26, '#fff6d8', '#ffd166', 'glow', [4, 0], 'A ring of light follows it home.'),
  F('Drizzle Trout', 0, 1, [0.6, 2.8], 16, '#a8c8b8', '#4f7d68', 'spot', [1, 0, 5], 'Tastes faintly of petrichor.'),
  F('Umbrella Ray', 1, 1, [1.5, 6.0], 34, '#b8c4e8', '#5c6fb8', 'plain', [1, 2], 'Opens over the rain, never under it.'),
  F('Puddle Pike', 1, 1, [1.0, 4.5], 30, '#9db89a', '#55704e', 'stripe', [1, 3], 'Ambushes from puddles that float.'),
  F('Monsoon Eel', 2, 1, [1.2, 5.5], 64, '#7fd4c1', '#2e7d6b', 'band', [1, 2], 'Arrives with the wet season, leaves with it.'),
  F('Glasswing Perch', 2, 1, [0.4, 1.8], 58, '#d8f6ff', '#8fd8ff', 'fin', [1, 4], 'You see the clouds through it.'),
  F('Sleet Salmon', 1, 1, [1.4, 5.0], 40, '#e8b8c8', '#b85c7d', 'spot', [5, 1], 'Swims up waterfalls of falling snow.'),
  F('Thunderhead Tuna', 2, 2, [4, 16], 120, '#5c7fb8', '#2e4470', 'stripe', [2, 1], 'Its tailbeat sounds like distant thunder.'),
  F('Static Sturgeon', 2, 2, [3, 12], 105, '#8a93b8', '#4a5278', 'band', [2, 5], 'Crackles when it turns. Handle gently.'),
  F('Cyclone Marlin', 3, 2, [6, 24], 260, '#4a6fd4', '#ffd166', 'fin', [2], 'It does not flee the storm. It is the storm.'),
  F('Hailstone Hake', 1, 2, [0.8, 3.4], 44, '#eef4ff', '#a8c4e8', 'spot', [2, 5], 'Cold enough to frost the line.'),
  F('Squall Shark', 3, 2, [8, 30], 320, '#6b7f9e', '#2c3a52', 'plain', [2, 3], 'The fin above the clouds is the warning.'),
  F('Lightning Loach', 2, 2, [0.3, 1.2], 88, '#fff3a8', '#ffb703', 'glow', [2, 4], 'Blinks in Morse. Nobody has translated it.'),
  F('Ember Koi', 2, 1, [0.7, 3.0], 92, '#ff9d5c', '#d64541', 'spot', [3], 'Warm to the touch, even in rain.'),
  F('Thermal Glider', 1, 0, [0.6, 2.4], 36, '#ffd9a8', '#e07b39', 'fin', [3, 0], 'Rides rising air between islands.'),
  F('Cinder Catfish', 2, 2, [2, 9], 130, '#7a5c4f', '#ff7b54', 'band', [3], 'Whiskers like burnt matchsticks.'),
  F('Phoenix Tetra', 3, 1, [0.2, 0.8], 210, '#ffb703', '#fb8500', 'glow', [3], 'Sheds a feather of light each spring.'),
  F('Magma Grouper', 3, 3, [5, 20], 340, '#8c3b2e', '#ffb703', 'spot', [3], 'Lives where the sky remembers fire.'),
  F('Aurora Angelfish', 2, 0, [0.4, 1.6], 96, '#b8ffe3', '#7fe0a8', 'fin', [4], 'Curtains of green follow its fins.'),
  F('Prism Tetra', 2, 1, [0.1, 0.6], 84, '#f6d8ff', '#c792ff', 'stripe', [4], 'Splits lantern light into seven fish.'),
  F('Moonmoth Ray', 3, 2, [3, 11], 290, '#e6e0ff', '#9d8cff', 'glow', [4], 'Drawn to any light left burning.'),
  F('Starfall Sturgeon', 3, 3, [4, 18], 380, '#3a4470', '#ffd166', 'spot', [4, 5], 'Its spots are a map of last winter.'),
  F('Frostbite Cod', 1, 2, [1.5, 6.5], 52, '#dff2ff', '#7fb8d8', 'band', [5], 'Bites back, politely, with cold.'),
  F('Glacier Pike', 2, 2, [2.5, 10], 140, '#a8d8ea', '#3d7ea6', 'stripe', [5], 'Older than the island it circles.'),
  F('Whiteout Whalefish', 3, 3, [10, 40], 460, '#f4f9ff', '#b8d4ea', 'plain', [5], 'You hear it long before the fog parts.'),
  F('Abyssal Lanternfish', 2, 3, [0.5, 2.2], 150, '#2e3a5c', '#7fe0d4', 'glow', [5, 2, 4], 'Carries its own small dawn.'),
  F('Void Koi', 4, 3, [1, 4], 900, '#1c1c2e', '#c792ff', 'glow', [5, 4], 'Blacker than the deep it swims in.'),
  F('The First Cloud', 4, 3, [20, 80], 2400, '#ffffff', '#ffd166', 'glow', [0, 1, 2, 3, 4, 5], 'Sailors say every cloud descends from it.'),
  F('Golden Cumulus', 4, 0, [2, 8], 1100, '#ffd166', '#fb8500', 'band', [0, 3], 'It rains coins when it shakes. Almost.'),
  F('Tempest Leviathan', 4, 2, [15, 60], 1800, '#33507a', '#5ec8ff', 'fin', [2], 'The storm has a heartbeat. This is it.'),
];

export const ISLANDS = [
  { name: 'Dawn Drift', cost: 0, sky: ['#2b4a7a', '#f7b267'], cloud: '#ffe8d6', deep: '#35507a', accent: '#ffd166',
    desc: 'A sleepy raft of grass above the first light. Gentle fish, gentle weather.' },
  { name: 'Rainmarket', cost: 150, sky: ['#274156', '#7fb8a4'], cloud: '#cfe8dd', deep: '#1f3a4d', accent: '#7fe0a8',
    desc: 'Stalls under awnings, rain that never quite stops, eels in every gutter.' },
  { name: 'Stormwall', cost: 600, sky: ['#1c2340', '#5c6fb8'], cloud: '#a8b4d8', deep: '#141c33', accent: '#5ec8ff',
    desc: 'A cliff of thunderheads. The big ones circle here, and they know it.' },
  { name: 'Ember Thermals', cost: 1400, sky: ['#3a1f2e', '#e07b39'], cloud: '#ffd9b8', deep: '#4d2436', accent: '#ffb703',
    desc: 'Warm updrafts carry ash, petals, and fish that glow like coals.' },
  { name: 'Aurora Shelf', cost: 3000, sky: ['#0d2137', '#2e7d6b'], cloud: '#c8f2e0', deep: '#0a1a2e', accent: '#7fe0d4',
    desc: 'Night most of the year. The sky performs; the fish applaud with light.' },
  { name: 'The Deep Below', cost: 6500, sky: ['#0a0f24', '#33507a'], cloud: '#93a7c9', deep: '#05081a', accent: '#c792ff',
    desc: 'Below the weather, below the maps. Things down here remember stars.' },
];

export const WEATHERS = [
  { id: 'calm', name: 'Calm', biteMul: 1, luckMul: 1, valueMul: 1, wind: 0.1 },
  { id: 'breeze', name: 'Breeze', biteMul: 1.15, luckMul: 1.1, valueMul: 1, wind: 0.45 },
  { id: 'rain', name: 'Rain', biteMul: 1.45, luckMul: 1.25, valueMul: 1.1, wind: 0.3 },
  { id: 'storm', name: 'Storm', biteMul: 1.25, luckMul: 1.8, valueMul: 1.5, wind: 1 },
  { id: 'aurora', name: 'Aurora', biteMul: 1.1, luckMul: 2.2, valueMul: 1.35, wind: 0.05 },
];

export const GEAR = {
  rod: [
    { name: 'Twig Rod', cost: 0, power: 1, control: 1, desc: 'A hopeful stick.' },
    { name: 'Bamboo Caster', cost: 120, power: 1.25, control: 1.15, desc: 'Casts farther, forgives more.' },
    { name: 'Kitebone Rod', cost: 450, power: 1.5, control: 1.35, desc: 'Carved from a kitefish rib.' },
    { name: 'Stormglass Rod', cost: 1300, power: 1.8, control: 1.6, desc: 'Hums before lightning.' },
    { name: 'First-Cloud Rod', cost: 3600, power: 2.2, control: 2, desc: 'Bent from a branch of the first tree.' },
  ],
  line: [
    { name: 'Twine', cost: 0, maxDepth: 34, strength: 1, desc: 'Reaches the Mist, mostly.' },
    { name: 'Rainthread', cost: 100, maxDepth: 56, strength: 1.3, desc: 'Spun from monsoon silk.' },
    { name: 'Static Line', cost: 420, maxDepth: 80, strength: 1.7, desc: 'Sinks through the Storm layer.' },
    { name: 'Starlight Line', cost: 1200, maxDepth: 100, strength: 2.2, desc: 'Reaches the Deep. Glows faintly.' },
    { name: 'Voidweave', cost: 3200, maxDepth: 100, strength: 3, desc: 'Nearly unbreakable. Nearly.' },
  ],
  lure: [
    { name: 'Bread Crumb', cost: 0, bite: 1, luck: 1, desc: 'Cloud fish are not picky.' },
    { name: 'Dewdrop Lure', cost: 90, bite: 1.3, luck: 1.15, desc: 'Shines like morning.' },
    { name: 'Ember Lure', cost: 380, bite: 1.55, luck: 1.4, desc: 'Warm. Curious fish approve.' },
    { name: 'Aurora Lure', cost: 1100, bite: 1.8, luck: 1.8, desc: 'A bottled ribbon of sky.' },
    { name: 'Mythic Lure', cost: 3000, bite: 2.1, luck: 2.5, desc: 'Legends lean closer.' },
  ],
  charm: [
    { name: 'No Charm', cost: 0, value: 1, weatherLuck: 1, desc: 'Just you and the sky.' },
    { name: 'Coin Charm', cost: 200, value: 1.15, weatherLuck: 1, desc: 'Buyers pay a little more.' },
    { name: 'Rain Bell', cost: 700, value: 1.1, weatherLuck: 1.6, desc: 'Rings softly before good weather.' },
    { name: 'Merchant Sigil', cost: 2000, value: 1.35, weatherLuck: 1.3, desc: 'Every market knows your name.' },
  ],
};

export const TREASURES = [
  { name: 'Sunken Weather Vane', coins: [40, 90] },
  { name: 'Bottle of Bottled Dawn', coins: [60, 140] },
  { name: 'Lost Kite (Slightly Chewed)', coins: [25, 60] },
  { name: 'Brass Astrolabe', coins: [120, 260] },
  { name: 'Chest of Sky Coins', coins: [200, 500] },
];
