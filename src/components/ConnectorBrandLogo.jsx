import React, { useState } from 'react';

const BRAND_PALETTE = {
  telegram: '#26A5E4',
  gmail: '#EA4335',
  'google-drive': '#0F9D58',
  cloudflare: '#F38020',
  figma: '#A259FF',
  github: '#181717',
  notion: '#111827',
  replit: '#F26207',
  youtube: '#FF0000',
  'google-calendar': '#4285F4',
  'google-sheets': '#0F9D58',
  'google-docs': '#4285F4',
  whatsapp: '#25D366',
  discord: '#5865F2',
  spotify: '#1DB954',
  trello: '#0052CC',
  'web-search': '#1A73E8',
  'google-maps': '#34A853'
};

export function ConnectorEntryVectorIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3" />
    </svg>
  );
}

function FallbackVectorMark({ brandKey, name }) {
  const color = BRAND_PALETTE[brandKey] || '#2563eb';
  switch (brandKey) {
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-label={name}>
          <path d="M21.2 4.4 2.9 11.5c-.9.35-.89 1.63.02 1.96l4.64 1.66 1.78 5.45c.26.78 1.24.99 1.78.38l2.58-2.92 4.86 3.55c.72.52 1.74.13 1.92-.74L22.9 5.75c.2-.97-.72-1.74-1.7-1.35Z" fill={color} />
          <path d="m9.4 14.5 8.1-6.2-6.1 7.6-.3 3.2-1.7-4.6Z" fill="#ffffff" fillOpacity="0.9" />
        </svg>
      );
    case 'gmail':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-label={name}>
          <rect x="2" y="5" width="20" height="14" rx="2.5" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1" />
          <path d="M3 7.5 12 14l9-6.5" stroke="#EA4335" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'google-drive':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-label={name}>
          <path d="M8.5 3.5h7l6 10.5h-7L8.5 3.5Z" fill="#FFBA00" />
          <path d="M8.5 3.5 2.5 14l3.5 6 6-10.5-3.5-6Z" fill="#00AC47" />
          <path d="M9.5 14h12l-3.5 6H6l3.5-6Z" fill="#2684FC" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-label={name}>
          <rect x="3" y="3" width="18" height="18" rx="5" fill={color} fillOpacity="0.14" stroke={color} strokeWidth="1.8" />
          <text x="12" y="15.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={color}>
            {String(name || '?').slice(0, 2).toUpperCase()}
          </text>
        </svg>
      );
  }
}

export default function ConnectorBrandLogo({ brandKey, name, logo }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (logo && !imgFailed) {
    return (
      <img
        src={logo}
        alt={name}
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
      />
    );
  }

  return <FallbackVectorMark brandKey={brandKey} name={name} />;
}
