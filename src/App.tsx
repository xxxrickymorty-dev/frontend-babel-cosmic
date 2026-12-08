import { useEffect, useMemo } from 'react';
import { AltitudeRuler } from './components/AltitudeRuler';
import { AuditoriumModal } from './components/AuditoriumModal';
import { BookDrawer } from './components/BookDrawer';
import { BraunConsoleModal } from './components/BraunConsoleModal';
import { DirectorDebugPanel } from './components/DirectorDebugPanel';
import { FloorKnowledgeCard } from './components/FloorKnowledgeCard';
import { MasterCodexModal } from './components/MasterCodexModal';
import { SpotlightSearch } from './components/SpotlightSearch';
import { TopHUD } from './components/TopHUD';
import { CosmicLibraryCanvas } from './scene/CosmicLibraryScene';
import { useLibraryStore } from './store/useLibraryStore';

export default function App() {
  const isCleanMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('clean') === '1';
  }, []);

  const isDebugMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('debug') === '1';
  }, []);

  useEffect(() => {
    if (isCleanMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const s = useLibraryStore.getState();
        if (s.activeModal === 'dict') s.closeAllModals();
        else s.openDictModal();
        return;
      }

      if (e.key === 'Escape') {
        const s = useLibraryStore.getState();
        s.closeAllModals();
        s.closeBookDrawer();
        return;
      }

      if (!isInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key.toLowerCase() === 'k') {
          e.preventDefault();
          const s = useLibraryStore.getState();
          if (s.activeModal === 'dict') s.closeAllModals();
          else s.openDictModal();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCleanMode]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <CosmicLibraryCanvas />
      {!isCleanMode && (
        <>
          <TopHUD />
          <AltitudeRuler />
          <FloorKnowledgeCard />
          <BookDrawer />
          <BraunConsoleModal />
          <AuditoriumModal />
          <MasterCodexModal />
          <SpotlightSearch />
          {isDebugMode && <DirectorDebugPanel />}
        </>
      )}
    </div>
  );
}
