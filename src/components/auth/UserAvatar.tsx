import { useState } from 'react';
import type { BackendUser } from '../../types/anibeatsBackend';
import { formatUserHandle, getUserInitial, toSafeAvatarUrl } from '../../services/anibeatsBackendApi';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-6 h-6 text-[11px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-24 h-24 text-3xl',
};

interface UserAvatarProps {
  user: Pick<BackendUser, 'username' | 'email' | 'displayName' | 'avatarUrl'>;
  srcOverride?: string | null;
  size?: AvatarSize;
  isLegend?: boolean;
  className?: string;
}

export function UserAvatar({
  user,
  srcOverride,
  size = 'sm',
  isLegend = false,
  className = '',
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const candidate = srcOverride !== undefined ? srcOverride : user.avatarUrl;
  const safeSrc = toSafeAvatarUrl(candidate);
  const showImage = Boolean(safeSrc && failedSrc !== safeSrc);
  const initial = getUserInitial(user);
  const label = formatUserHandle(user);

  const ringClass = isLegend
    ? 'border-[#F5B041]/60 bg-[#F5B041]/15 text-[#F5B041]'
    : 'border-[#EA843D]/45 bg-[#EA843D]/20 text-[#EA843D]';

  return (
    <span
      className={`relative inline-flex items-center justify-center rounded-full overflow-hidden border font-bold uppercase shrink-0 select-none ${SIZE_CLASSES[size]} ${ringClass} ${className}`}
    >
      {showImage ? (
        <img
          src={safeSrc}
          alt={`${label} avatar`}
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(safeSrc ?? null)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </span>
  );
}
