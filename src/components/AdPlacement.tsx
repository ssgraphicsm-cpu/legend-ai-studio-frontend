import React, {useEffect} from 'react';

interface AdPlacementProps {
  slotId?: string;
  adsenseClientId?: string;
  compact?: boolean;
}

export const AdPlacement: React.FC<AdPlacementProps> = ({
  slotId = '0000000000',
  adsenseClientId,
  compact = false,
}) => {
  const clientId = adsenseClientId || import.meta.env.VITE_ADSENSE_CLIENT_ID || '';

  useEffect(() => {
    if (!clientId) return;
    try {
      const w = window as unknown as {adsbygoogle?: unknown[]};
      w.adsbygoogle = w.adsbygoogle || [];
      w.adsbygoogle.push({});
    } catch {
      // AdSense script not injected yet
    }
  }, [clientId]);

  if (clientId) {
    return (
      <div
        aria-label="Advertisement"
        className={`w-full rounded-lg border border-white/[0.06] bg-[#10131B] overflow-hidden ${
          compact ? 'p-2' : 'p-3'
        }`}
      >
        <div className="text-[10px] text-slate-500 mb-1">Sponsored · Free Plan Support</div>
        <ins
          className="adsbygoogle block"
          style={{display: 'block'}}
          data-ad-client={clientId}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    );
  }

  return (
    <div
      aria-label="Google AdSense placement"
      className={`w-full rounded-lg border border-dashed border-white/[0.1] bg-[#10131B]/80 flex items-center justify-between gap-3 ${
        compact ? 'px-3 py-2' : 'px-4 py-2.5'
      }`}
    >
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-slate-300">
          Free Plan · AdSense Placement Ready
        </div>
        <div className="text-[10px] text-slate-500 truncate">
          Configure VITE_ADSENSE_CLIENT_ID to serve verified Google AdSense units here.
        </div>
      </div>
      <span className="text-[10px] font-mono-tabular text-slate-500 shrink-0">Ad Slot</span>
    </div>
  );
};
