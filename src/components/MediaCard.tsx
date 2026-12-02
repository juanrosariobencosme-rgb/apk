import React, { useState } from 'react';
import { IllustrationKind } from '../types';

interface MediaCardProps {
  imageUrl?: string;
  illustration: IllustrationKind;
  alt: string;
  className?: string;
  grayscale?: boolean;
}

const PALETTES: Record<IllustrationKind, { bg: string; accent: string; secondary: string; label: string }> = {
  seafood: { bg: '#e0f2fe', accent: '#0284c7', secondary: '#38bdf8', label: 'Mariscos' },
  fish: { bg: '#e0f2fe', accent: '#0369a1', secondary: '#7dd3fc', label: 'Pescado' },
  shrimp: { bg: '#ffedd5', accent: '#ea580c', secondary: '#fdba74', label: 'Camarones' },
  lobster: { bg: '#fee2e2', accent: '#dc2626', secondary: '#fca5a5', label: 'Langosta' },
  octopus: { bg: '#f3e8ff', accent: '#7e22ce', secondary: '#d8b4fe', label: 'Pulpo' },
  crab: { bg: '#ffedd5', accent: '#c2410c', secondary: '#fb923c', label: 'Cangrejo' },
  plantains: { bg: '#e9f2e6', accent: '#2d6a4f', secondary: '#74c69d', label: 'Plátano' },
  avocados: { bg: '#e8f1e4', accent: '#1b4332', secondary: '#95d5b2', label: 'Aguacate' },
  tomatoes: { bg: '#faece8', accent: '#c94a38', secondary: '#e07a5f', label: 'Tomate' },
  cheese: { bg: '#f6f3eb', accent: '#2d6a4f', secondary: '#d8f3dc', label: 'Lácteo' },
  coffee: { bg: '#f3ede7', accent: '#5a302f', secondary: '#a5826a', label: 'Café' },
  yuca: { bg: '#f4efe7', accent: '#7c5c3e', secondary: '#d9c5b2', label: 'Yuca' },
  lemon: { bg: '#f4f7e4', accent: '#4d7c0f', secondary: '#bef264', label: 'Limón' },
  cacao: { bg: '#f3eae3', accent: '#673a39', secondary: '#d4a373', label: 'Cacao' },
  mango: { bg: '#fdf0e4', accent: '#d97706', secondary: '#fbbf24', label: 'Mango' },
  combo: { bg: '#eaf4ec', accent: '#1b4332', secondary: '#e07a5f', label: 'Combo' },
  eggs: { bg: '#f7f1e7', accent: '#9a6b3b', secondary: '#ebd5b8', label: 'Huevos' },
  farm: { bg: '#e6f2ea', accent: '#1b4332', secondary: '#52b788', label: 'Finca' },
};

function BotanicalSvg({ kind }: { kind: IllustrationKind }) {
  const p = PALETTES[kind] || PALETTES.farm;

  return (
    <div
      className="w-full h-full flex items-center justify-center relative overflow-hidden select-none"
      style={{ backgroundColor: p.bg }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 120" className="w-3/4 h-3/4 max-w-[110px] max-h-[110px]">
        <circle cx="60" cy="60" r="44" fill={p.secondary} fillOpacity="0.28" />
        {(kind === 'fish' || kind === 'seafood') && (
          <g>
            <path
              d="M26 60 C38 42, 70 40, 92 60 C70 80, 38 78, 26 60 Z"
              fill={p.accent}
            />
            <polygon points="90,60 102,46 102,74" fill={p.accent} />
            <circle cx="44" cy="56" r="3" fill="#ffffff" />
            <path d="M58 50 C62 58, 62 62, 58 70" stroke={p.secondary} strokeWidth="2" fill="none" />
          </g>
        )}
        {kind === 'shrimp' && (
          <g>
            <path
              d="M40 76 C32 60, 42 42, 60 40 C76 38, 86 48, 82 62 C78 72, 66 74, 58 70"
              stroke={p.accent}
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="36" cy="74" r="3" fill="#111" />
            <path d="M34 76 C24 78, 20 72, 16 66" stroke={p.accent} strokeWidth="1.5" fill="none" />
          </g>
        )}
        {kind === 'lobster' && (
          <g>
            <ellipse cx="60" cy="62" rx="14" ry="24" fill={p.accent} />
            <circle cx="45" cy="40" r="8" fill={p.accent} />
            <circle cx="75" cy="40" r="8" fill={p.accent} />
            <path d="M48 48 L56 56 M72 48 L64 56" stroke={p.secondary} strokeWidth="3" />
            <path d="M50 84 L42 96 M70 84 L78 96 M60 86 L60 98" stroke={p.accent} strokeWidth="2.5" />
          </g>
        )}
        {kind === 'crab' && (
          <g>
            <ellipse cx="60" cy="64" rx="24" ry="16" fill={p.accent} />
            <circle cx="38" cy="44" r="8" fill={p.accent} />
            <circle cx="82" cy="44" r="8" fill={p.accent} />
            <path d="M42 50 L48 58 M78 50 L72 58" stroke={p.secondary} strokeWidth="3" />
            <path d="M40 76 L30 84 M48 80 L44 92 M72 80 L76 92 M80 76 L90 84" stroke={p.accent} strokeWidth="2.5" />
          </g>
        )}
        {kind === 'octopus' && (
          <g>
            <ellipse cx="60" cy="50" rx="18" ry="16" fill={p.accent} />
            <circle cx="54" cy="50" r="2.5" fill="#ffffff" />
            <circle cx="66" cy="50" r="2.5" fill="#ffffff" />
            <path d="M46 64 C42 74, 38 86, 34 88 M54 66 C52 78, 48 88, 48 92 M66 66 C68 78, 72 88, 72 92 M74 64 C78 74, 82 86, 86 88" stroke={p.accent} strokeWidth="3.5" strokeLinecap="round" fill="none" />
          </g>
        )}
        {kind === 'lemon' && (
          <g>
            <ellipse cx="60" cy="64" rx="24" ry="18" transform="rotate(-18 60 64)" fill="#84cc16" />
            <ellipse cx="55" cy="59" rx="16" ry="10" transform="rotate(-18 55 59)" fill="#bef264" fillOpacity="0.5" />
            <path d="M68 45 C74 34, 88 32, 92 40 C85 48, 74 49, 68 45 Z" fill={p.accent} />
          </g>
        )}
        {kind === 'yuca' && (
          <g>
            <path d="M28 74 C40 52, 74 44, 92 52 C88 68, 56 86, 28 74 Z" fill="#8b5e3c" />
            <path d="M36 72 C46 58, 70 52, 84 56 C78 68, 56 79, 36 72 Z" fill="#f5efe6" />
            <path d="M60 46 L66 30 M66 30 L78 26 M66 30 L56 22" stroke={p.accent} strokeWidth="3" strokeLinecap="round" />
          </g>
        )}
        {kind === 'cacao' && (
          <g>
            <ellipse cx="60" cy="62" rx="20" ry="30" transform="rotate(14 60 62)" fill="#b45309" />
            <path d="M65 34 C61 52, 57 72, 53 90" stroke="#78350f" strokeWidth="2.5" fill="none" />
            <path d="M53 38 C50 54, 48 68, 45 84" stroke="#78350f" strokeWidth="1.5" fill="none" />
            <path d="M74 40 C70 56, 66 72, 62 88" stroke="#78350f" strokeWidth="1.5" fill="none" />
          </g>
        )}
        {kind === 'mango' && (
          <g>
            <path d="M44 40 C66 32, 84 48, 78 72 C72 90, 48 92, 40 76 C34 62, 34 45, 44 40 Z" fill="#f59e0b" />
            <path d="M44 40 C56 36, 68 42, 68 54 C60 58, 46 52, 44 40 Z" fill="#e07a5f" fillOpacity="0.65" />
            <path d="M56 38 C60 28, 72 26, 76 32" stroke={p.accent} strokeWidth="3" strokeLinecap="round" fill="none" />
          </g>
        )}
        {kind === 'eggs' && (
          <g>
            <ellipse cx="47" cy="64" rx="14" ry="19" fill="#f3dfc1" stroke="#c8a986" strokeWidth="1.5" />
            <ellipse cx="71" cy="62" rx="14" ry="19" fill="#ebd0ab" stroke="#c8a986" strokeWidth="1.5" />
            <ellipse cx="59" cy="70" rx="14" ry="19" fill="#faedcd" stroke="#c8a986" strokeWidth="1.5" />
          </g>
        )}
        {kind === 'combo' && (
          <g>
            <path d="M30 62 H90 L82 90 H38 Z" fill="#8b5e3c" />
            <rect x="26" y="56" width="68" height="8" rx="4" fill="#6f4e37" />
            <circle cx="48" cy="48" r="11" fill="#e07a5f" />
            <circle cx="68" cy="46" r="12" fill="#2d6a4f" />
            <circle cx="58" cy="39" r="9" fill="#eab308" />
          </g>
        )}
        {(kind === 'plantains' ||
          kind === 'avocados' ||
          kind === 'tomatoes' ||
          kind === 'cheese' ||
          kind === 'coffee' ||
          kind === 'farm') && (
          <g>
            <path
              d="M60 88 C60 88, 34 72, 36 46 C38 30, 56 26, 60 36 C64 26, 82 30, 84 46 C86 72, 60 88, 60 88 Z"
              fill={p.accent}
              fillOpacity="0.85"
            />
            <path d="M60 36 V84" stroke={p.bg} strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </div>
  );
}

export const MediaCard: React.FC<MediaCardProps> = ({
  imageUrl,
  illustration,
  alt,
  className = '',
  grayscale = false,
}) => {
  const [failed, setFailed] = useState(false);

  if (!imageUrl || failed) {
    return (
      <div className={`${className} ${grayscale ? 'grayscale' : ''}`} role="img" aria-label={alt}>
        <BotanicalSvg kind={illustration} />
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${grayscale ? 'grayscale' : ''} ${className}`}
    />
  );
};
