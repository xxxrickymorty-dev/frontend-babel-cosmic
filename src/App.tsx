import { useMemo } from 'react';
import { BookExcerptDrawer } from './components/BookExcerptDrawer';
import { DirectorDebugPanel } from './components/DirectorDebugPanel';
import { LiteraryHUD } from './components/LiteraryHUD';
import { LiteraryRuler } from './components/LiteraryRuler';
import { CosmicLibraryCanvas } from './scene/CosmicLibraryScene';

export default function App() {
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
