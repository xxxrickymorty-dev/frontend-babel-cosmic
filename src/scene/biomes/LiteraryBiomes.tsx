import React from 'react';
import {
  Floor01HomerSea,
  Floor02SophoclesTheater,
  Floor03LiBaiMountains,
  Floor04DanteParadiso,
} from './Act1ClassicalBiomes';
import {
  Floor05BashoUkiyoe,
  Floor06ShakespeareGlobe,
  Floor07ProustGarden,
  Floor08HugoStorm,
} from './Act2HumanistBiomes';
import {
  Floor09DickensLondon,
  Floor10TolstoyWinter,
  Floor11MarquezMacondo,
  Floor12FitzgeraldDeco,
} from './Act3ModernistBiomes';
import {
  Floor13LittlePrinceB612,
  Floor14VerneLunar,
  Floor15AsimovFoundation,
  Floor16LiuCixinThreeBody,
} from './Act4SciFiBiomes';
import {
  Floor17KafkaCastle,
  Floor18CamusLighthouse,
  Floor19CalvinoCosmicomics,
  Floor20BorgesSanctuary,
} from './Act5InfiniteBiomes';

/**
 * Root exterior literary worlds orchestrator for all 20 author realms (`1F..20F`).
 * Each floor is strictly distance-culled via shared `CulledFloor`.
 */
export const LiteraryBiomesGroup: React.FC = () => {
  return (
    <group name="literary-biomes-20f">
      <Floor01HomerSea />
      <Floor02SophoclesTheater />
      <Floor03LiBaiMountains />
      <Floor04DanteParadiso />

      <Floor05BashoUkiyoe />
      <Floor06ShakespeareGlobe />
      <Floor07ProustGarden />
      <Floor08HugoStorm />

      <Floor09DickensLondon />
      <Floor10TolstoyWinter />
      <Floor11MarquezMacondo />
      <Floor12FitzgeraldDeco />

      <Floor13LittlePrinceB612 />
      <Floor14VerneLunar />
      <Floor15AsimovFoundation />
      <Floor16LiuCixinThreeBody />

      <Floor17KafkaCastle />
      <Floor18CamusLighthouse />
      <Floor19CalvinoCosmicomics />
      <Floor20BorgesSanctuary />
    </group>
  );
};
