import { ListMusic, ListPlus } from 'lucide-react';
import { useAnibeatsLibrary } from '../../context/AnibeatsLibraryContext';
import type { SongMetadataInput } from '../../types/anibeatsBackend';

interface AddToPlaylistButtonProps {
  song: SongMetadataInput;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'box' | 'ghost';
  icon?: 'listPlus' | 'listMusic';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', { button: string; icon: string }> = {
  xs: { button: 'w-7 h-7 rounded-md', icon: 'w-3.5 h-3.5' },
  sm: { button: 'w-8 h-8 rounded-lg', icon: 'w-3.5 h-3.5' },
  md: { button: 'w-9 h-9 rounded-lg', icon: 'w-4 h-4' },
};

const VARIANT_CLASSES: Record<'box' | 'ghost', string> = {
  box: 'bg-[#0D0E14] border border-white/10 text-zinc-300 hover:text-[#EA843D] hover:border-[#EA843D]/60 hover:bg-[#16110D]',
  ghost: 'text-zinc-400 hover:text-[#EA843D] hover:bg-white/[0.06]',
};

export function AddToPlaylistButton({
  song,
  size = 'sm',
  variant = 'ghost',
  icon = 'listPlus',
  className = '',
}: AddToPlaylistButtonProps) {
  const { openAddToPlaylist } = useAnibeatsLibrary();

  const hasMeta = Boolean(song.songTitle?.trim() && song.artist?.trim());
  const Icon = icon === 'listMusic' ? ListMusic : ListPlus;
  const sizing = SIZE_CLASSES[size];

  return (
    <button
      type="button"
      disabled={!hasMeta}
      onClick={(event) => {
        event.stopPropagation();
        if (!hasMeta) return;
        openAddToPlaylist(song);
      }}
      aria-label={hasMeta ? `Add ${song.songTitle} to playlist` : 'Add to playlist'}
      title="Add to playlist"
      className={`inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${sizing.button} ${VARIANT_CLASSES[variant]} ${className}`}
    >
      <Icon className={sizing.icon} />
    </button>
  );
}
