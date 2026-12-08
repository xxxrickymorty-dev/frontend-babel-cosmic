import React from 'react';
import {
  AbyssalSeabedProps,
  HighRiseSkylineProps,
  StratosphereHorizonProps,
  TravertineGroundProps,
  TroposphereCloudsProps,
} from './biomes/LowerBiomes';
import {
  DeepSpaceSingularityProps,
  HeavenSanctuaryDome,
  LunarObservatoryProps,
  MilkyWayGalaxyProps,
  SolarOrreryProps,
} from './biomes/UpperBiomes';

export { HeavenSanctuaryDome };

export const BiomePropsGroup: React.FC<{
  sanctuaryY: number;
  calibratedBayIds: Set<string>;
  onOpenSanctuary: () => void;
}> = ({ sanctuaryY, calibratedBayIds, onOpenSanctuary }) => {
  return (
    <>
      <AbyssalSeabedProps />
      <TravertineGroundProps />
      <HighRiseSkylineProps />
      <TroposphereCloudsProps />
      <StratosphereHorizonProps />
      <LunarObservatoryProps />
      <SolarOrreryProps />
      <MilkyWayGalaxyProps />
      <DeepSpaceSingularityProps />
      <HeavenSanctuaryDome
        sanctuaryY={sanctuaryY}
        calibratedBayIds={calibratedBayIds}
        onOpenSanctuary={onOpenSanctuary}
      />
    </>
  );
};
