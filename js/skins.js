/**
 * Stitch Design (Option 1: Hangar Destacado) — 6 Custom Inline SVG Spaceship Skins
 * Provides both:
 * 1. Showcase SVGs (for the Hangar Destacado modal & selector tiles)
 * 2. Color-tinted cached Canvas Image sprites so every ship in gameplay
 *    renders the exact Stitch silhouette in its gameplay color!
 */

import { PALETTE } from './levels.js';

export const SKINS = [
  {
    id: 'classic',
    name: 'Clásica',
    rarity: 'COMÚN',
    rarityKey: 'common',
    desc: 'Lanzadera retro confiable con cabina panorámica.',
    cost: 0,
    glow: 'rgba(59, 130, 246, 0.42)',
    defaultColor: 'cyan',
  },
  {
    id: 'delta',
    name: 'Caza Delta',
    rarity: 'RARA',
    rarityKey: 'rare',
    desc: 'Interceptor veloz con alas en flecha y cañones láser.',
    cost: 1000,
    glow: 'rgba(244, 63, 94, 0.42)',
    defaultColor: 'red',
  },
  {
    id: 'ufo',
    name: 'Platillo OVNI',
    rarity: 'ÉPICA',
    rarityKey: 'epic',
    desc: 'Cúpula abovedada con rayo tractor y piloto alien.',
    cost: 2500,
    glow: 'rgba(46, 230, 166, 0.42)',
    defaultColor: 'green',
  },
  {
    id: 'cyber',
    name: 'Cyber Neón',
    rarity: 'ÉPICA',
    rarityKey: 'epic',
    desc: 'Chasis sigiloso con circuitos holográficos neón.',
    cost: 4500,
    glow: 'rgba(34, 211, 238, 0.45)',
    defaultColor: 'purple',
  },
  {
    id: 'royal',
    name: 'Crucero Real',
    rarity: 'LEGENDARIA',
    rarityKey: 'legendary',
    desc: 'Nave insignia dorada con doble propulsor imperial.',
    cost: 7000,
    glow: 'rgba(245, 158, 11, 0.42)',
    defaultColor: 'yellow',
  },
  {
    id: 'plasma',
    name: 'Plasma Cósmico',
    rarity: 'LEGENDARIA',
    rarityKey: 'legendary',
    desc: 'Núcleo estelar viviente rodeado por anillo de plasma.',
    cost: 10000,
    glow: 'rgba(192, 132, 252, 0.48)',
    defaultColor: 'pink',
  },
];

/**
 * Generate a crisp Stitch-crafted SVG for any skin in any gameplay color.
 * Default orientation faces UP (nose at top y=12, thrusters at bottom y=108).
 */
export function buildSkinSvg(skinId, colorKey, uid = 's') {
  const pal = PALETTE[colorKey] || PALETTE.cyan;
  const f = pal.fill;
  const d = pal.dark;
  const l = pal.light;

  if (skinId === 'delta') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <defs>
        <linearGradient id="${uid}-dh" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${l}"/>
          <stop offset="45%" stop-color="${f}"/>
          <stop offset="100%" stop-color="${d}"/>
        </linearGradient>
      </defs>
      <path d="M52 94 L60 112 L68 94 Z" fill="#38BDF8"/>
      <path d="M60 12 L102 86 L74 82 L60 94 L46 82 L18 86 Z" fill="url(#${uid}-dh)" stroke="${l}" stroke-width="2"/>
      <path d="M60 22 L72 72 L60 80 L48 72 Z" fill="#1E293B"/>
      <polygon points="60,34 66,56 60,64 54,56" fill="#FBBF24" stroke="#FEF08A" stroke-width="1.2"/>
      <rect x="16" y="70" width="4.5" height="18" rx="2" fill="#38BDF8"/>
      <rect x="99.5" y="70" width="4.5" height="18" rx="2" fill="#38BDF8"/>
    </svg>`;
  }

  if (skinId === 'ufo') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <defs>
        <radialGradient id="${uid}-uh" cx="45%" cy="35%" r="65%">
          <stop offset="0%" stop-color="${l}"/>
          <stop offset="55%" stop-color="${f}"/>
          <stop offset="100%" stop-color="${d}"/>
        </radialGradient>
        <radialGradient id="${uid}-ud" cx="38%" cy="30%" r="65%">
          <stop offset="0%" stop-color="#E0F2FE"/>
          <stop offset="55%" stop-color="#38BDF8"/>
          <stop offset="100%" stop-color="#0C4A6E"/>
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="44" fill="url(#${uid}-uh)" stroke="${l}" stroke-width="2.2"/>
      <circle cx="60" cy="60" r="35" fill="none" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="1.6" stroke-dasharray="6 4"/>
      <circle cx="60" cy="20" r="3.4" fill="#FFBE0B"/>
      <circle cx="88" cy="32" r="3.4" fill="#FFFFFF"/>
      <circle cx="100" cy="60" r="3.4" fill="#FFBE0B"/>
      <circle cx="88" cy="88" r="3.4" fill="#FFFFFF"/>
      <circle cx="60" cy="100" r="3.4" fill="#FFBE0B"/>
      <circle cx="32" cy="88" r="3.4" fill="#FFFFFF"/>
      <circle cx="20" cy="60" r="3.4" fill="#FFBE0B"/>
      <circle cx="32" cy="32" r="3.4" fill="#FFFFFF"/>
      <circle cx="60" cy="60" r="24" fill="#1E293B" stroke="${l}" stroke-width="1.6"/>
      <circle cx="60" cy="60" r="18" fill="url(#${uid}-ud)" stroke="#E0F2FE" stroke-width="1.4"/>
      <circle cx="60" cy="62" r="8.5" fill="${f}"/>
      <circle cx="56" cy="59" r="2.1" fill="#0F172A"/>
      <circle cx="60" cy="57" r="2.1" fill="#0F172A"/>
      <circle cx="64" cy="59" r="2.1" fill="#0F172A"/>
      <ellipse cx="53" cy="51" rx="6" ry="3" transform="rotate(-30 53 51)" fill="#FFFFFF" fill-opacity="0.55"/>
    </svg>`;
  }

  if (skinId === 'cyber') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <path d="M50 94 L60 112 L70 94 Z" fill="${f}"/>
      <path d="M44 16 L52 46 L68 46 L76 16 L86 64 L104 86 L74 88 L60 98 L46 88 L16 86 L34 64 Z" fill="#0F172A" stroke="${f}" stroke-width="3.2"/>
      <path d="M32 68 L48 76 L60 64 L72 76 L88 68" fill="none" stroke="${l}" stroke-width="2.8" stroke-linecap="round"/>
      <polygon points="60,44 69,62 60,74 51,62" fill="${f}" stroke="${l}" stroke-width="1.4"/>
    </svg>`;
  }

  if (skinId === 'royal') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <defs>
        <linearGradient id="${uid}-rh" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${l}"/>
          <stop offset="45%" stop-color="${f}"/>
          <stop offset="100%" stop-color="${d}"/>
        </linearGradient>
      </defs>
      <path d="M24 88 L28 104 L32 88 Z" fill="#FDE047"/>
      <path d="M88 88 L92 104 L96 88 Z" fill="#FDE047"/>
      <rect x="20" y="42" width="15" height="46" rx="7" fill="#F59E0B" stroke="#FEF08A" stroke-width="1.8"/>
      <rect x="85" y="42" width="15" height="46" rx="7" fill="#F59E0B" stroke="#FEF08A" stroke-width="1.8"/>
      <path d="M60 12 L82 40 L80 92 L40 92 L38 40 Z" fill="url(#${uid}-rh)" stroke="#FBBF24" stroke-width="2.8"/>
      <polygon points="60,26 69,52 60,64 51,52" fill="#0F172A" stroke="#FEF08A" stroke-width="1.6"/>
      <circle cx="60" cy="77" r="6" fill="#FDE047"/>
    </svg>`;
  }

  if (skinId === 'plasma') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="44" fill="none" stroke="${l}" stroke-width="2.6" stroke-dasharray="14 6"/>
      <path d="M40 56 L14 68 L36 80 Z" fill="${f}" stroke="${l}" stroke-width="1.6"/>
      <path d="M80 56 L106 68 L84 80 Z" fill="${f}" stroke="${l}" stroke-width="1.6"/>
      <path d="M60 12 L80 56 L60 100 L40 56 Z" fill="${d}" stroke="#FDE047" stroke-width="2.4"/>
      <path d="M60 24 L72 56 L60 86 L48 56 Z" fill="${f}"/>
      <circle cx="60" cy="54" r="9.5" fill="#FDE047" stroke="#FFFFFF" stroke-width="1.8"/>
    </svg>`;
  }

  // Default: Clásica
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="${uid}-ch" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#F8FAFC"/>
        <stop offset="100%" stop-color="#CBD5E1"/>
      </linearGradient>
      <linearGradient id="${uid}-cw" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="${l}"/>
        <stop offset="100%" stop-color="${d}"/>
      </linearGradient>
    </defs>
    <path d="M46 92 L51 110 L56 92 Z" fill="#FFBE0B"/>
    <path d="M64 92 L69 110 L74 92 Z" fill="#FFBE0B"/>
    <path d="M36 52 L16 82 L38 86 Z" fill="url(#${uid}-cw)" stroke="${l}" stroke-width="1.6"/>
    <path d="M84 52 L104 82 L82 86 Z" fill="url(#${uid}-cw)" stroke="${l}" stroke-width="1.6"/>
    <path d="M60 14 C75 28 80 54 78 88 L42 88 C40 54 45 28 60 14 Z" fill="url(#${uid}-ch)" stroke="${f}" stroke-width="2.2"/>
    <path d="M60 14 C65 20 68 27 69 35 L51 35 C52 27 55 20 60 14 Z" fill="${f}"/>
    <ellipse cx="60" cy="54" rx="10" ry="14" fill="#0F172A" stroke="${l}" stroke-width="1.8"/>
    <ellipse cx="57" cy="48" rx="3" ry="5" fill="#FFFFFF" fill-opacity="0.65"/>
    <rect x="45" y="88" width="12" height="6" rx="2" fill="#475569"/>
    <rect x="63" y="88" width="12" height="6" rx="2" fill="#475569"/>
  </svg>`;
}

// Sprite cache for 60 FPS Canvas rendering
const spriteCache = new Map();

export function getSkinSprite(skinId, colorKey) {
  const key = `${skinId}:${colorKey}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const img = new Image();
  const svg = buildSkinSvg(skinId, colorKey, key.replace(':', '_'));
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  spriteCache.set(key, img);
  return img;
}
