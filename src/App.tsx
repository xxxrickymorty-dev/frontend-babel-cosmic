import { useEffect, useMemo } from 'react';
import { ambientSoundscape } from './audio/ambientSoundscape';
import { BookExcerptDrawer } from './components/BookExcerptDrawer';
import { DirectorDebugPanel } from './components/DirectorDebugPanel';
import { LiteraryHUD } from './components/LiteraryHUD';
import { LiteraryRuler } from './components/LiteraryRuler';
import { CosmicLibraryCanvas } from './scene/CosmicLibraryScene';
import { useWorldStore } from './store/useWorldStore';

export default function App() {
  const currentFloorIndex = useWorldStore((s) => s.currentFloorIndex);
  const soundEnabled = useWorldStore((s) => s.soundEnabled);
  const biomeId = useWorldStore(
    (s) => s.worldPack.floors[s.currentFloorIndex]?.biomeId ?? 'homer_sea'
  );

  useEffect(() => {
    ambientSoundscape.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    ambientSoundscape.setBiome(biomeId);
  }, [biomeId, currentFloorIndex]);

  useEffect(() => {
    return () => ambientSoundscape.dispose();
  }, []);
  const isCleanMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('clean') === '1';
  }, []);

  const isDebugMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('debug') === '1';
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <CosmicLibraryCanvas />
      {!isCleanMode && (
        <>
          <LiteraryHUD />
          <LiteraryRuler />
          <BookExcerptDrawer />
          {isDebugMode && <DirectorDebugPanel />}
        </>
      )}
    </div>
  );
}
