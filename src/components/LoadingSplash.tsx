import React from 'react';

interface LoadingSplashProps {
  statusText?: string;
}

export const LoadingSplash: React.FC<LoadingSplashProps> = ({
  statusText = 'Connecting to server...',
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen w-full bg-black text-slate-100 flex flex-col items-center justify-center px-6 py-8"
    >
      <div className="w-full max-w-[460px] flex flex-col items-center justify-center text-center">
        <img
          src="/assets/aistudio/3d13283880af0a40528358b434cad89d341ef8f3_3141873f.gif"
          alt="OG TRADE Loading"
          referrerPolicy="no-referrer"
          className="w-full max-w-[440px] h-auto object-contain select-none"
        />
        <p className="mt-4 font-display text-sm font-bold tracking-[0.22em] text-cyan-300">
          OG TRADE
        </p>
        <p className="mt-1.5 text-xs font-medium tracking-wide text-slate-300">
          {statusText}
        </p>
      </div>
    </div>
  );
};
