import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AnibeatsAuthModal } from './components/auth/AnibeatsAuthModal';
import { ServerWakeBanner } from './components/auth/ServerWakeBanner';
import { BeatsUniverseSection } from './components/BeatsUniverseSection';
import { AddToPlaylistModal } from './components/library/AddToPlaylistModal';
import { AnibeatsAuthProvider } from './context/AnibeatsAuthContext';
import { AnibeatsLibraryProvider } from './context/AnibeatsLibraryContext';

export default function App() {
  return (
    <AppErrorBoundary>
      <AnibeatsAuthProvider>
        <AnibeatsLibraryProvider>
          <main className="min-h-screen bg-[#050507] text-[#F4F2EE]">
            <BeatsUniverseSection />
          </main>
          <AnibeatsAuthModal />
          <AddToPlaylistModal />
          <ServerWakeBanner />
        </AnibeatsLibraryProvider>
      </AnibeatsAuthProvider>
    </AppErrorBoundary>
  );
}
