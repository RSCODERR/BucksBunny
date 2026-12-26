import React, { useSyncExternalStore } from 'react';
import { Loader2 } from 'lucide-react';
import { isWaking, subscribeToWaking } from '../../services/serverWake';

/** Explains the wait while a request is held for a sleeping server to start. */
export const ServerWakingNotice: React.FC = () => {
  const waking = useSyncExternalStore(subscribeToWaking, isWaking);

  return (
    <div role="status" className="fixed inset-x-4 bottom-4 z-[100] flex justify-center pointer-events-none">
      {waking && (
        <div className="flex items-start gap-3 max-w-sm p-4 rounded-xl bg-[#15241C] border border-[#2A3F33] text-white shadow-lg">
          <Loader2 className="w-5 h-5 shrink-0 mt-0.5 animate-spin motion-reduce:animate-none text-[#34D399]" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold">Starting the server</p>
            <p className="text-xs text-[#C8D5CE] leading-relaxed">
              It pauses when nobody is using BucksBunny. This can take about a minute, and you can keep this page open.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
