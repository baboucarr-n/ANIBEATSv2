import { AnibeatsAuthModal } from './components/auth/AnibeatsAuthModal';
import { BeatsUniverseSection } from './components/BeatsUniverseSection';
import { AnibeatsAuthProvider } from './context/AnibeatsAuthContext';
import { AnibeatsLibraryProvider } from './context/AnibeatsLibraryContext';

export default function App() {
  return (
    <AnibeatsAuthProvider>
      <AnibeatsLibraryProvider>
        <main className="min-h-screen bg-[#050507] text-[#F4F2EE]">
          <BeatsUniverseSection />
        </main>
        <AnibeatsAuthModal />
      </AnibeatsLibraryProvider>
    </AnibeatsAuthProvider>
  );
}
