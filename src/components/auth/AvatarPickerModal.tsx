import { useEffect, useState, type ChangeEvent, type RefObject } from 'react';
import { Camera, Loader2, Trash2, Upload, X } from 'lucide-react';
import { useAnibeatsAuth } from '../../context/AnibeatsAuthContext';
import { formatUserHandle, toSafeAvatarUrl } from '../../services/anibeatsBackendApi';
import { resizeImageToAvatarDataUrl } from '../../utils/avatarImage';
import { UserAvatar } from './UserAvatar';

interface AvatarPickerModalProps {
  open: boolean;
  onClose: () => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  isLegend?: boolean;
}

export function AvatarPickerModal({
  open,
  onClose,
  fileInputRef,
  isLegend = false,
}: AvatarPickerModalProps) {
  const { user, updateAvatar, removeAvatar } = useAnibeatsAuth();
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPreviewDataUrl(null);
      setProcessing(false);
      setSaving(false);
      setRemoving(false);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !removing) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, removing, onClose]);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input value so selecting the same file again still triggers onChange.
    event.target.value = '';
    if (!file) return;

    setError(null);
    setProcessing(true);
    try {
      const resized = await resizeImageToAvatarDataUrl(file);
      setPreviewDataUrl(resized);
    } catch (err) {
      setPreviewDataUrl(null);
      setError(err instanceof Error ? err.message : 'Could not process the selected image.');
    } finally {
      setProcessing(false);
    }
  };

  const triggerFilePicker = () => {
    if (saving || removing || processing) return;
    setError(null);
    fileInputRef.current?.click();
  };

  const handleSave = async () => {
    if (!previewDataUrl || saving || removing || processing) return;
    setError(null);
    setSaving(true);
    try {
      const result = await updateAvatar(previewDataUrl);
      if (result.ok) {
        onClose();
      } else {
        setError(result.error || 'Could not save profile picture.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (saving || removing || processing) return;
    setError(null);
    setRemoving(true);
    try {
      const result = await removeAvatar();
      if (result.ok) {
        onClose();
      } else {
        setError(result.error || 'Could not remove profile picture.');
      }
    } finally {
      setRemoving(false);
    }
  };

  const busy = saving || removing || processing;
  const hasSavedAvatar = Boolean(user && toSafeAvatarUrl(user.avatarUrl));

  return (
    <>
      {/* Kept mounted while signed in so clicking the dropdown avatar opens the picker in the same user gesture. */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Choose profile picture image"
      />

      {open && user && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="anibeats-avatar-modal-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              onClose();
            }
          }}
        >
          <div className="w-full max-w-sm max-h-[92dvh] flex flex-col rounded-2xl border border-white/12 bg-[#0A0B0F] text-[#F4F2EE] shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden">
            <div className="flex items-center justify-between gap-3 bg-[#070709] border-b border-white/10 px-5 py-3.5 shrink-0">
              <div>
                <h2 id="anibeats-avatar-modal-title" className="text-base font-bold text-white">
                  Profile Picture
                </h2>
                <p className="text-[11px] text-zinc-400 truncate">{formatUserHandle(user)}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                aria-label="Close profile picture dialog"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer disabled:opacity-40 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-5 overflow-y-auto flex flex-col items-center gap-4">
              <button
                type="button"
                onClick={triggerFilePicker}
                disabled={busy}
                aria-label="Choose a new profile picture"
                className="group relative rounded-full cursor-pointer disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EA843D]"
              >
                <UserAvatar
                  user={user}
                  srcOverride={previewDataUrl ?? undefined}
                  size="lg"
                  isLegend={isLegend}
                />
                <span className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 flex items-center justify-center transition-opacity">
                  {processing ? (
                    <Loader2 className="w-6 h-6 text-white animate-spin" />
                  ) : (
                    <Camera className="w-6 h-6 text-white" />
                  )}
                </span>
              </button>

              <p className="text-center text-[11px] text-zinc-400">
                {previewDataUrl
                  ? 'Preview cropped to 256×256. Click Save to update.'
                  : 'Click the circle or button below to pick a JPG, PNG, or WebP image (cropped to 256×256).'}
              </p>

              {error && (
                <div
                  role="alert"
                  className="w-full rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200 text-center"
                >
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={triggerFilePicker}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D0E14] border border-white/12 hover:border-[#EA843D]/60 text-zinc-100 hover:text-white text-xs font-semibold py-2.5 px-3 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {processing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#EA843D]" />
                )}
                <span>{previewDataUrl ? 'Choose Another Image' : 'Choose Image'}</span>
              </button>

              <div className="w-full flex items-center gap-2 pt-1">
                {hasSavedAvatar && (
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={busy}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-500/10 border border-red-500/35 hover:bg-red-500/20 text-red-200 text-xs font-semibold py-2.5 px-3 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {removing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>{removing ? 'Removing...' : 'Remove'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!previewDataUrl || busy}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#EA843D] to-[#FF6B1A] hover:brightness-110 text-[#08080A] text-xs font-bold py-2.5 px-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{saving ? 'Saving...' : 'Save'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
