import React from 'react';

interface LoadingScreenProps {
  message?: string;
  subtext?: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  message = 'Loading Derra POS...',
  subtext = 'Syncing store & inventory data',
}) => {
  const logoSrc = `${import.meta.env.BASE_URL}derra-logo.jpg`;

  return (
    <div className="fixed inset-0 z-50 bg-emerald-950 text-white flex flex-col items-center justify-center p-6 select-none">
      <div className="relative flex items-center justify-center w-36 h-36 rounded-full border-4 border-emerald-800/80 shadow-[0_0_40px_rgba(16,185,129,0.2)]">
        <div className="absolute inset-0 rounded-full border-4 border-t-emerald-400 border-r-emerald-400/30 animate-spin" />
        <img
          src={logoSrc}
          alt="Derra POS Logo"
          className="w-24 h-24 rounded-2xl object-contain bg-emerald-900/80 p-2 shadow-md"
        />
      </div>
      <p className="mt-5 text-base font-bold tracking-wide text-white">{message}</p>
      <p className="mt-1 text-xs text-emerald-300">{subtext}</p>
    </div>
  );
};
