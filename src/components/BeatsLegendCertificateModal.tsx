import { useState } from 'react';
import { Award, Check, Download, Sparkles, X } from 'lucide-react';
import type { BeatsUserRewardProfile } from '../types/beatsRewards';

interface BeatsLegendCertificateModalProps {
  profile: BeatsUserRewardProfile | null;
  open: boolean;
  onClose: () => void;
}

function formatIssueDate(isoString: string | null): string {
  const ts = isoString ? Date.parse(isoString) : Date.now();
  const d = Number.isFinite(ts) ? new Date(ts) : new Date();
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCertificatePng(profile: BeatsUserRewardProfile): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1040;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas context unavailable'));
      return;
    }

    const bgGrad = ctx.createLinearGradient(0, 0, 1600, 1040);
    bgGrad.addColorStop(0, '#06070A');
    bgGrad.addColorStop(0.5, '#0C0B0E');
    bgGrad.addColorStop(1, '#050508');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1600, 1040);

    const glow = ctx.createRadialGradient(800, 320, 40, 800, 320, 560);
    glow.addColorStop(0, 'rgba(234, 132, 61, 0.16)');
    glow.addColorStop(1, 'rgba(234, 132, 61, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1600, 1040);

    ctx.strokeStyle = '#EA843D';
    ctx.lineWidth = 4;
    roundRectPath(ctx, 44, 44, 1512, 952, 24);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, 64, 64, 1472, 912, 16);
    ctx.stroke();

    const logoStartX = 682;
    const logoTopY = 114;
    const bars = [
      { x: 0, y: 12, h: 12, color: '#EA843D', alpha: 0.7 },
      { x: 9, y: 5, h: 26, color: '#EA843D', alpha: 0.9 },
      { x: 18, y: 0, h: 36, color: '#F4F2EE', alpha: 1 },
      { x: 27, y: 7, h: 22, color: '#EA843D', alpha: 0.9 },
      { x: 36, y: 14, h: 10, color: '#EA843D', alpha: 0.7 },
    ];
    for (const bar of bars) {
      ctx.save();
      ctx.globalAlpha = bar.alpha;
      ctx.fillStyle = bar.color;
      roundRectPath(ctx, logoStartX + bar.x, logoTopY + bar.y, 5, bar.h, 2.5);
      ctx.fill();
      ctx.restore();
    }

    ctx.font = '800 32px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4F2EE';
    ctx.fillText('ANI', logoStartX + 54, logoTopY + 30);
    const aniWidth = ctx.measureText('ANI').width;
    ctx.fillStyle = '#EA843D';
    ctx.fillText('BEATS', logoStartX + 54 + aniWidth, logoTopY + 30);

    ctx.textAlign = 'center';
    ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#EA843D';
    ctx.fillText('OFFICIAL DIPLOMA OF SUPREME AUX CORD SOVEREIGNTY', 800, 206);

    ctx.font = '700 54px Georgia, "Times New Roman", serif';
    ctx.fillStyle = '#F4F2EE';
    ctx.fillText('Certificate of Musical Greatness', 800, 278);

    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText('THIS HILARIOUSLY SERIOUS DOCUMENT CERTIFIES THAT', 800, 344);

    const goldTextGrad = ctx.createLinearGradient(520, 380, 1080, 440);
    goldTextGrad.addColorStop(0, '#FDE68A');
    goldTextGrad.addColorStop(0.5, '#F59E0B');
    goldTextGrad.addColorStop(1, '#EA843D');
    ctx.font = '800 66px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = goldTextGrad;
    ctx.fillText(profile.username, 800, 424);

    ctx.strokeStyle = 'rgba(234, 132, 61, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(430, 452);
    ctx.lineTo(1170, 452);
    ctx.stroke();

    ctx.font = '700 26px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FDE68A';
    ctx.fillText(
      `Rank: ${profile.rank.title} (${profile.rank.badge} Badge)  ·  ${profile.points.toLocaleString()} Total Points`,
      800,
      504
    );

    ctx.font = '400 24px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#D4D4D8';
    ctx.fillText(
      'For surviving dangerously addictive 2:00 AM Lo-Fi loops, wearing out the POP button,',
      800,
      572
    );
    ctx.fillText(
      'never once skipping a guitar solo, and legally seizing full Aux Cord Sovereignty',
      800,
      610
    );
    ctx.fillText(
      'across every corner of the ANIBEATS Universe.',
      800,
      648
    );

    ctx.font = 'italic 19px Georgia, serif';
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(
      '"Valid in all 8 BEATS Rooms. Void only if caught playing elevator jazz at a midnight car meet."',
      800,
      714
    );

    ctx.textAlign = 'left';
    ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#EA843D';
    ctx.fillText('VERIFIED STATS', 140, 818);
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#F4F2EE';
    ctx.fillText(
      `${profile.listensCount} Listens · ${profile.videosCount} Videos · ${profile.popsCount} POPs · ${profile.approvedUploadsCount} Uploads`,
      140,
      850
    );
    ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#71717A';
    ctx.fillText(`Serial: ${profile.certificateSerial || 'ANB-LEGEND-001'}`, 140, 886);

    ctx.save();
    ctx.translate(800, 855);
    ctx.beginPath();
    ctx.arc(0, 0, 66, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(234, 132, 61, 0.14)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#EA843D';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 54, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '800 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#FDE68A';
    ctx.fillText('OFFICIAL', 0, -14);
    ctx.font = '800 20px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#EA843D';
    ctx.fillText('LEGEND', 0, 12);
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#FDE68A';
    ctx.fillText('500+ PTS', 0, 34);
    ctx.restore();

    ctx.textAlign = 'right';
    ctx.font = 'italic 28px Georgia, serif';
    ctx.fillStyle = '#FDE68A';
    ctx.fillText('The ANIBEATS Sonic Council', 1460, 836);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(1160, 848);
    ctx.lineTo(1460, 848);
    ctx.stroke();
    ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(`Issued ${formatIssueDate(profile.certificateIssuedAt)}`, 1460, 880);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not export certificate PNG'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1
    );
  });
}

export function BeatsLegendCertificateModal({
  profile,
  open,
  onClose,
}: BeatsLegendCertificateModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadedOk, setDownloadedOk] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (!open || !profile) return null;

  const isUnlocked = profile.rank.hasCertificate;

  const handleDownloadCertificate = async () => {
    if (!isUnlocked || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      const pngBlob = await drawCertificatePng(profile);
      const slug =
        profile.username
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'legend';
      const url = URL.createObjectURL(pngBlob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `anibeats-music-legend-certificate-${slug}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setDownloadedOk(true);
      window.setTimeout(() => setDownloadedOk(false), 2400);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Unable to generate certificate image.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="beats-legend-certificate-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl bg-[#0A0B0F] border border-amber-400/30 shadow-[0_28px_72px_-18px_rgba(0,0,0,0.92)] overflow-hidden max-h-[92dvh] flex flex-col text-[#F4F2EE]"
      >
        <div className="px-5 py-3.5 border-b border-white/10 bg-[#070709] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <h3
              id="beats-legend-certificate-title"
              className="text-sm font-bold text-white truncate"
            >
              Music Legend Digital Certificate
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isUnlocked && (
              <button
                type="button"
                onClick={() => void handleDownloadCertificate()}
                disabled={downloading}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#EA843D] hover:bg-[#F39652] text-[#08080A] text-xs font-bold cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {downloadedOk ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Downloaded PNG</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloading ? 'Preparing...' : 'Download Certificate'}</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate"
              className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/12 text-zinc-300 hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto">
          {!isUnlocked ? (
            <div className="rounded-xl bg-[#07080B] border border-white/10 p-8 text-center space-y-3">
              <Sparkles className="w-7 h-7 text-[#EA843D] mx-auto" aria-hidden="true" />
              <h4 className="font-editorial text-2xl font-semibold text-white">
                Reach 500 Points to Unlock Your Music Legend Certificate
              </h4>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
                {profile.username} currently has{' '}
                <span className="font-data font-bold text-[#EA843D] tabular-nums">
                  {profile.points}
                </span>{' '}
                points ({profile.rank.title} · {profile.rank.badge}). Earn{' '}
                <span className="font-data font-bold text-amber-300 tabular-nums">
                  {profile.rank.pointsToNextRank}
                </span>{' '}
                more points to unlock Gold Name status and your custom digital certificate.
              </p>
            </div>
          ) : (
            <div className="relative rounded-2xl border-2 border-[#EA843D]/70 bg-[#06070A] p-6 sm:p-10 shadow-inner text-[#F4F2EE]">
              <div className="rounded-xl border border-amber-300/25 p-5 sm:p-8 text-center space-y-5">
                <div className="inline-flex items-center justify-center gap-2.5">
                  <svg
                    viewBox="0 0 28 24"
                    fill="none"
                    aria-hidden="true"
                    className="w-7 h-6 shrink-0 text-[#EA843D]"
                  >
                    <rect x="2" y="9" width="2.5" height="6" rx="1.25" fill="currentColor" opacity="0.65" />
                    <rect x="7" y="5" width="2.5" height="14" rx="1.25" fill="currentColor" opacity="0.85" />
                    <rect x="12" y="2" width="2.5" height="20" rx="1.25" fill="#F4F2EE" />
                    <rect x="17" y="6" width="2.5" height="12" rx="1.25" fill="currentColor" opacity="0.9" />
                    <rect x="22" y="10" width="2.5" height="4" rx="1.25" fill="currentColor" opacity="0.65" />
                  </svg>
                  <span className="text-xl font-extrabold tracking-tight text-white">
                    ANI<span className="text-[#EA843D]">BEATS</span>
                  </span>
                </div>

                <div>
                  <p className="font-data text-[11px] font-bold uppercase tracking-[0.2em] text-[#EA843D]">
                    Official Diploma of Supreme Aux Cord Sovereignty
                  </p>
                  <h4 className="font-editorial text-3xl sm:text-4xl font-bold text-white mt-2">
                    Certificate of Musical Greatness
                  </h4>
                </div>

                <div className="py-2">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-zinc-400">
                    This hilariously serious document certifies that
                  </p>
                  <p className="mt-2 font-editorial text-4xl sm:text-5xl font-bold tracking-tight text-amber-300">
                    {profile.username}
                  </p>
                  <div className="mt-3 mx-auto max-w-md h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent" />
                </div>

                <p className="font-data text-sm sm:text-base font-bold text-amber-200 tabular-nums">
                  Rank: {profile.rank.title} ({profile.rank.badge} Badge) ·{' '}
                  {profile.points.toLocaleString()} Total Points
                </p>

                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-xl mx-auto">
                  For surviving dangerously addictive 2:00 AM Lo-Fi loops, wearing out the POP button,
                  never once skipping a solo, and legally seizing full Aux Cord Sovereignty across every
                  corner of the ANIBEATS Universe.
                </p>

                <p className="font-editorial italic text-xs text-zinc-400">
                  &ldquo;Valid in all 8 BEATS Rooms. Void only if caught playing elevator jazz at a midnight car meet.&rdquo;
                </p>

                <div className="pt-5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center text-left">
                  <div className="space-y-1">
                    <p className="font-data text-[10px] font-bold uppercase tracking-wider text-[#EA843D]">
                      Verified Record
                    </p>
                    <p className="text-xs text-zinc-300 tabular-nums">
                      {profile.listensCount} Listens · {profile.videosCount} Videos ·{' '}
                      {profile.popsCount} POPs · {profile.approvedUploadsCount} Uploads
                    </p>
                    <p className="font-data text-[10px] text-zinc-500">
                      Serial: {profile.certificateSerial || 'ANB-LEGEND-001'}
                    </p>
                  </div>

                  <div className="flex justify-center">
                    <div className="w-24 h-24 rounded-full border-2 border-[#EA843D] bg-[#EA843D]/10 flex flex-col items-center justify-center text-center shadow-lg">
                      <span className="font-data text-[9px] font-bold uppercase tracking-widest text-amber-200">
                        Official
                      </span>
                      <span className="text-xs font-extrabold text-[#EA843D]">LEGEND</span>
                      <span className="font-data text-[9px] font-bold text-amber-200">
                        500+ PTS
                      </span>
                    </div>
                  </div>

                  <div className="sm:text-right space-y-1">
                    <p className="font-editorial italic text-base text-amber-200">
                      The ANIBEATS Sonic Council
                    </p>
                    <p className="font-data text-[11px] text-zinc-400">
                      Issued {formatIssueDate(profile.certificateIssuedAt)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {downloadError && (
            <p className="mt-3 text-xs text-red-400 text-center">{downloadError}</p>
          )}
        </div>
      </div>
    </div>
  );
}
