import { Loader2 } from 'lucide-react';
import { useAnibeatsAuth } from '../../context/AnibeatsAuthContext';

export function ServerWakeBanner() {
  const { serverWake } = useAnibeatsAuth();

  if (!serverWake.active) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[80] max-w-[calc(100vw-2rem)] pointer-events-none"
    >
      <div className="inline-flex items-center gap-2.5 rounded-full border border-[#F5B041]/45 bg-[#12100B]/95 backdrop-blur-md px-4 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.75)] text-xs text-[#F5B041]">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span className="font-medium text-[#F4F2EE] whitespace-nowrap">
          {serverWake.message || 'Waking up server... retrying'}
        </span>
        {serverWake.secondsRemaining > 0 && (
          <span className="font-data font-bold tabular-nums text-[#F5B041] shrink-0">
            {serverWake.secondsRemaining}s
          </span>
        )}
      </div>
    </div>
  );
}
