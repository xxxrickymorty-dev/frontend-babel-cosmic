export const VISUAL_TOKENS = {
  // Nocturnal Gravitational Cosmic Palette + 10-Tier Biome Stops
  colors: {
    spaceObsidian: '#0E1013',
    spaceFog: '#0E1013',
    stardustChampagne: '#E8D5B5',
    starWhite: '#F4F4F5',
    ivoryStep: '#F6F5F0',
    pureZenithWhite: '#FFFFFF',
    lightOakRibbon: '#CFAF87',
    brushedBrass: '#C6A96C',
    charcoalInk: '#18181B',
    orbitalLineGray: '#71717A',
    draftingRed: '#DC2626',
    forestGreen: '#15803D',
    daylightWarm: '#FFF8EB',
    neutralBookSpines: ['#F0EEE8', '#E4E0D8', '#D6D1C7', '#EAE7DF'] as const,
    // 10-Tier Vertical Biome Colors
    abyssalSeabed: '#1B4D5C',
    travertineGround: '#E6E2D8',
    skylineMist: '#DCE4EC',
    troposphereSky: '#8FAEC9',
    stratosphereIndigo: '#14233C',
    auroraMint: '#76D7C4',
    lunarRegolith: '#CFCBC2',
    saturnSand: '#DFC89E',
    heavenDome: '#FFFFFF',
    towerStone: '#D8DCE2',
    cloudWarmWhite: '#F7F5F0',
    // Strictly isolated inside uncalibrated specimen slopGroup
    slopPurple: '#7C3AED',
    slopBlue: '#3B82F6',
  },

  // Material Presets
  materials: {
    ivoryMatte: { roughness: 0.90, metalness: 0.0 },
    lightOak: { roughness: 0.78, metalness: 0.04 },
    brushedBrass: { roughness: 0.32, metalness: 0.78 },
    bookPaper: { roughness: 0.88, metalness: 0.0 },
    slopGlass: {
      roughness: 0.15,
      metalness: 0.3,
      transparent: true,
      opacity: 0.78,
    },
  },

  // Astronomical Whiteprint Linework & Selective Bloom
  linework: {
    brassOrbitOpacity: 0.55,
    subOrbitOpacity: 0.24,
    xrayRedOpacity: 0.75,
    calibratedGreenOpacity: 0.80,
    sanctuaryDashedOpacity: 0.50,
  },

  lighting: {
    envIntensity: 0.55,
    zenithLightColor: '#FFF8EB',
    zenithLightIntensity: 2.4,
    ambientBounceColor: '#27272A',
    ambientBounceIntensity: 0.45,
    bloomThreshold: 1.1,
    bloomIntensity: 0.45,
    volumetricConeOpacity: 0.12,
  },

  // 10-Tier Spiral Geometry Constants (Aligned to M0 Monumental Blueprint)
  spiral: {
    totalFloors: 10, // 1F..9F learning orbits + 10F sanctuary
    floorHeight: 10.5, // Total vertical span 94.5m (36.2% architectural solidity)
    stairRadius: 4.8,
    ribbonRadius: 9.2,
    specimenRadius: 7.2,
    observatoryRadius: 11.2,
    bookcaseHeight: 3.8, // 3-tier monumental oak bookcase
    turnsPerFloor: 1.0, // 9.0 exact helical turns so bridges tie cleanly at every bay angle
    bookPullDistance: 0.42,
    cullFloorRange: 2,
    lerpSpeed: 8.0,
  },
} as const;
