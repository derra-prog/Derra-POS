import React from 'react';

export const DerraLogoMark: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="48" height="48" rx="12" fill="#064e3b" />
    <path
      d="M14 12H24.5C31.9558 12 38 18.0442 38 25.5C38 32.9558 31.9558 39 24.5 39H14V12Z"
      fill="#10b981"
      fillOpacity="0.25"
      stroke="#34d399"
      strokeWidth="3"
    />
    <rect
      x="11"
      y="29"
      width="24"
      height="8"
      rx="2"
      transform="rotate(-36 11 29)"
      fill="#ecfdf5"
    />
    <rect
      x="14"
      y="27"
      width="20"
      height="2.2"
      transform="rotate(-36 14 27)"
      fill="#064e3b"
    />
  </svg>
);

export const DerraFullLogo: React.FC = () => {
  const logoSrc = `${import.meta.env.BASE_URL}derra-logo.jpg`;

  return (
    <div className="flex items-center gap-2.5 select-none">
      <img
        src={logoSrc}
        alt="Derra POS"
        className="w-9 h-9 rounded-lg object-cover shrink-0"
      />
      <div className="leading-none">
        <span className="text-lg font-extrabold tracking-tight text-emerald-900">Derra </span>
        <span className="text-lg font-extrabold tracking-tight text-slate-800">POS</span>
      </div>
    </div>
  );
};
