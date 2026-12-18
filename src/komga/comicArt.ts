import type { ReadingDirection } from '@/komga/types';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLines(text: string, maxChars: number, maxLines: number = 3): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function renderWrappedText(
  x: number,
  y: number,
  text: string,
  maxChars: number,
  lineHeight: number,
  attrs: string,
  maxLines: number = 3,
): string {
  const lines = wrapLines(text, maxChars, maxLines);
  return lines
    .map(
      (line, idx) =>
        `<text x="${x}" y="${y + idx * lineHeight}" ${attrs}>${escapeXml(line)}</text>`,
    )
    .join('');
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface StoryPageSpec {
  readonly style: 'manga' | 'bd' | 'noir' | 'zine';
  readonly seriesTitle: string;
  readonly issueLabel: string;
  readonly pageNumber: number;
  readonly totalPages: number;
  readonly chapterTitle: string;
  readonly panels: readonly {
    readonly caption?: string;
    readonly speech?: string;
    readonly speaker?: string;
    readonly sfx?: string;
    readonly scene:
      | 'train'
      | 'station'
      | 'cockpit'
      | 'skyline'
      | 'duel'
      | 'cliffhanger'
      | 'airship'
      | 'compass'
      | 'islands'
      | 'observatory'
      | 'storm'
      | 'harbor'
      | 'alley'
      | 'office'
      | 'clue'
      | 'bridge'
      | 'suspect'
      | 'stall'
      | 'bowl'
      | 'broth'
      | 'lantern'
      | 'notebook'
      | 'midnight';
  }[];
}

const ART_CACHE = new Map<string, string>();

const STARTER_COVERS: Record<string, () => string> = {
  'cover:kurogane': () => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900">
  <defs>
    <pattern id="tone-k" width="8" height="8" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.4" fill="#1e293b" opacity="0.28"/>
    </pattern>
    <linearGradient id="sky-k" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0b0f19"/>
      <stop offset="58%" stop-color="#1d2438"/>
      <stop offset="100%" stop-color="#ff0335"/>
    </linearGradient>
  </defs>
  <rect width="600" height="900" fill="url(#sky-k)"/>
  <rect width="600" height="900" fill="url(#tone-k)"/>
  <!-- Dramatic Manga Speedlines -->
  <g stroke="#ffffff" stroke-opacity="0.16" stroke-width="2">
    <line x1="300" y1="430" x2="0" y2="60"/>
    <line x1="300" y1="430" x2="120" y2="0"/>
    <line x1="300" y1="430" x2="480" y2="0"/>
    <line x1="300" y1="430" x2="600" y2="110"/>
    <line x1="300" y1="430" x2="600" y2="700"/>
    <line x1="300" y1="430" x2="0" y2="690"/>
  </g>
  <!-- Crimson Moon -->
  <circle cx="300" cy="390" r="185" fill="#ff0335"/>
  <circle cx="300" cy="390" r="165" fill="#0d111a" opacity="0.18"/>
  <!-- Neo-Tokyo Skyline -->
  <path d="M0 540 L55 540 L55 430 L95 430 L95 520 L140 520 L140 370 L185 370 L185 510 L420 510 L420 350 L470 350 L470 490 L520 490 L520 420 L565 420 L565 540 L600 540 L600 900 L0 900 Z" fill="#090d16"/>
  <!-- Armored Express Locomotive Silhouette -->
  <polygon points="95,620 265,440 365,440 525,620 525,715 95,715" fill="#111827" stroke="#f8fafc" stroke-width="5"/>
  <polygon points="155,610 278,470 350,470 465,610" fill="#1e293b" stroke="#ff0335" stroke-width="3"/>
  <rect x="278" y="495" width="72" height="36" rx="4" fill="#fec000"/>
  <circle cx="205" cy="645" r="24" fill="#fec000" stroke="#ffffff" stroke-width="4"/>
  <circle cx="425" cy="645" r="24" fill="#fec000" stroke="#ffffff" stroke-width="4"/>
  <!-- Rails -->
  <line x1="170" y1="715" x2="20" y2="900" stroke="#f8fafc" stroke-width="7"/>
  <line x1="450" y1="715" x2="585" y2="900" stroke="#f8fafc" stroke-width="7"/>
  <line x1="120" y1="770" x2="495" y2="770" stroke="#ff0335" stroke-width="5"/>
  <line x1="75" y1="830" x2="538" y2="830" stroke="#ff0335" stroke-width="6"/>
  <!-- Top Band -->
  <rect x="34" y="34" width="136" height="34" rx="4" fill="#ff0335"/>
  <text x="102" y="57" text-anchor="middle" fill="#ffffff" font-family="Impact, sans-serif" font-size="18" letter-spacing="2">MANGA · RTL</text>
  <text x="562" y="59" text-anchor="end" fill="#fec000" font-family="sans-serif" font-weight="800" font-size="19">黒鉄特急</text>
  <!-- Title Typography -->
  <text x="42" y="156" fill="#ffffff" font-family="Impact, Arial Black, sans-serif" font-size="78" letter-spacing="2">KUROGANE</text>
  <text x="44" y="220" fill="#fec000" font-family="Impact, Arial Black, sans-serif" font-size="56" letter-spacing="8">EXPRESS</text>
  <rect x="44" y="236" width="220" height="6" fill="#ff0335"/>
  <text x="44" y="868" fill="#cbd5e1" font-family="sans-serif" font-weight="700" font-size="20" letter-spacing="2">KENJI TAKAHASHI · IRONLINE PRESS</text>
</svg>`,

  'cover:starlight': () => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900">
  <defs>
    <linearGradient id="sky-s" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0b3b8c"/>
      <stop offset="52%" stop-color="#2c7be5"/>
      <stop offset="100%" stop-color="#f6d6a8"/>
    </linearGradient>
  </defs>
  <rect width="600" height="900" fill="#fcf6e8"/>
  <rect x="24" y="24" width="552" height="852" fill="url(#sky-s)" stroke="#1a1f2e" stroke-width="6"/>
  <!-- Astrolabe Rings -->
  <g fill="none" stroke="#fde68a" stroke-opacity="0.72" stroke-width="2.5">
    <circle cx="300" cy="435" r="210"/>
    <circle cx="300" cy="435" r="162" stroke-dasharray="10 7"/>
    <ellipse cx="300" cy="435" rx="210" ry="72" transform="rotate(-18 300 435)"/>
    <ellipse cx="300" cy="435" rx="210" ry="72" transform="rotate(24 300 435)"/>
  </g>
  <!-- Floating Terracotta Islands -->
  <path d="M55 690 Q135 615 215 675 L190 770 L95 755 Z" fill="#c96b45" stroke="#1a1f2e" stroke-width="4"/>
  <path d="M62 686 Q135 628 208 672 L185 692 L85 694 Z" fill="#52a373" stroke="#1a1f2e" stroke-width="3"/>
  <path d="M385 650 Q468 582 545 642 L515 745 L418 725 Z" fill="#b45a3a" stroke="#1a1f2e" stroke-width="4"/>
  <path d="M392 646 Q468 594 538 640 L515 660 L414 660 Z" fill="#52a373" stroke="#1a1f2e" stroke-width="3"/>
  <!-- Ligne Claire Airship -->
  <ellipse cx="305" cy="420" rx="145" ry="62" fill="#fcf6e8" stroke="#1a1f2e" stroke-width="5"/>
  <path d="M168 420 Q305 390 442 420" fill="none" stroke="#d97706" stroke-width="7"/>
  <path d="M175 435 Q305 415 435 435" fill="none" stroke="#005ed3" stroke-width="4"/>
  <rect x="258" y="494" width="96" height="36" rx="8" fill="#d97706" stroke="#1a1f2e" stroke-width="4"/>
  <line x1="272" y1="478" x2="272" y2="494" stroke="#1a1f2e" stroke-width="3"/>
  <line x1="338" y1="478" x2="338" y2="494" stroke="#1a1f2e" stroke-width="3"/>
  <!-- Clouds -->
  <path d="M24 795 Q110 740 210 778 Q315 725 425 776 Q510 742 576 785 L576 876 L24 876 Z" fill="#fcf6e8" stroke="#1a1f2e" stroke-width="4"/>
  <!-- Header Title Banner -->
  <rect x="44" y="46" width="512" height="162" rx="10" fill="#fcf6e8" stroke="#1a1f2e" stroke-width="5"/>
  <text x="300" y="92" text-anchor="middle" fill="#005ed3" font-family="Georgia, serif" font-weight="700" font-size="22" letter-spacing="5">BANDE DESSINÉE · INTEGRALE</text>
  <text x="300" y="146" text-anchor="middle" fill="#1a1f2e" font-family="Georgia, serif" font-weight="900" font-size="52">STARLIGHT</text>
  <text x="300" y="190" text-anchor="middle" fill="#c96b45" font-family="Georgia, serif" font-weight="800" font-size="31" letter-spacing="3">CARTOGRAPHER</text>
  <text x="300" y="844" text-anchor="middle" fill="#1a1f2e" font-family="Georgia, serif" font-weight="700" font-size="22">CLAIRE MOREAU · ÉDITIONS AZUR</text>
</svg>`,

  'cover:nocturne': () => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900">
  <defs>
    <radialGradient id="lamp-n" cx="76%" cy="38%" r="48%">
      <stop offset="0%" stop-color="#fde047" stop-opacity="0.9"/>
      <stop offset="40%" stop-color="#f59e0b" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#090d16" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="600" height="900" fill="#090d16"/>
  <rect width="600" height="900" fill="url(#lamp-n)"/>
  <!-- Noir Rain Streaks -->
  <g stroke="#94a3b8" stroke-opacity="0.28" stroke-width="1.6">
    <line x1="80" y1="120" x2="40" y2="300"/>
    <line x1="160" y1="200" x2="120" y2="390"/>
    <line x1="250" y1="90" x2="210" y2="270"/>
    <line x1="390" y1="160" x2="350" y2="350"/>
    <line x1="510" y1="100" x2="470" y2="280"/>
    <line x1="540" y1="400" x2="495" y2="610"/>
    <line x1="130" y1="520" x2="90" y2="710"/>
  </g>
  <!-- Alley Buildings -->
  <polygon points="0,240 165,290 165,860 0,900" fill="#111827"/>
  <polygon points="600,220 435,295 435,860 600,900" fill="#0f172a"/>
  <!-- Streetlamp -->
  <line x1="468" y1="340" x2="468" y2="790" stroke="#334155" stroke-width="10"/>
  <path d="M468 340 Q468 310 426 318" fill="none" stroke="#334155" stroke-width="8"/>
  <circle cx="422" cy="332" r="18" fill="#fef08a"/>
  <!-- Detective Silhouette -->
  <ellipse cx="282" cy="492" rx="64" ry="13" fill="#020617" stroke="#f59e0b" stroke-width="2"/>
  <path d="M244 488 L256 446 L308 446 L320 488 Z" fill="#020617"/>
  <path d="M225 538 Q282 518 342 538 L372 785 L196 785 Z" fill="#030712" stroke="#1e293b" stroke-width="3"/>
  <!-- Wet Cobblestone Reflections -->
  <ellipse cx="385" cy="818" rx="95" ry="12" fill="#f59e0b" opacity="0.45"/>
  <ellipse cx="290" cy="846" rx="130" ry="9" fill="#38bdf8" opacity="0.22"/>
  <!-- Hardboiled Title -->
  <rect x="36" y="42" width="166" height="32" fill="#f59e0b"/>
  <text x="119" y="64" text-anchor="middle" fill="#090d16" font-family="Impact, sans-serif" font-size="18" letter-spacing="2">NOIR DETECTIVE</text>
  <text x="36" y="156" fill="#f8fafc" font-family="Impact, Arial Black, sans-serif" font-size="78" letter-spacing="3">NOCTURNE</text>
  <text x="38" y="216" fill="#f59e0b" font-family="Impact, Arial Black, sans-serif" font-size="50" letter-spacing="6">ALLEY</text>
  <text x="36" y="870" fill="#cbd5e1" font-family="Courier New, monospace" font-weight="700" font-size="19">M. VANCE &amp; S. KOWALSKI · MIDNIGHT INK</text>
</svg>`,

  'cover:ramenzine': () => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900">
  <rect width="600" height="900" fill="#fdf5e6"/>
  <rect x="20" y="20" width="560" height="860" fill="none" stroke="#0f766e" stroke-width="6" stroke-dasharray="14 6"/>
  <!-- Noren Curtains -->
  <g fill="#0f766e">
    <rect x="44" y="44" width="118" height="128" rx="6"/>
    <rect x="176" y="44" width="118" height="128" rx="6"/>
    <rect x="308" y="44" width="118" height="128" rx="6"/>
    <rect x="440" y="44" width="118" height="128" rx="6"/>
  </g>
  <text x="103" y="122" text-anchor="middle" fill="#fdf5e6" font-family="sans-serif" font-weight="900" font-size="42">京</text>
  <text x="235" y="122" text-anchor="middle" fill="#fdf5e6" font-family="sans-serif" font-weight="900" font-size="42">都</text>
  <text x="367" y="122" text-anchor="middle" fill="#fdf5e6" font-family="sans-serif" font-weight="900" font-size="42">拉</text>
  <text x="499" y="122" text-anchor="middle" fill="#fdf5e6" font-family="sans-serif" font-weight="900" font-size="42">麺</text>
  <!-- Steam Spirals -->
  <g fill="none" stroke="#e14b32" stroke-width="7" stroke-linecap="round" opacity="0.82">
    <path d="M210 470 Q180 420 218 372 Q250 325 215 280"/>
    <path d="M300 455 Q272 405 310 350 Q342 302 304 252"/>
    <path d="M390 470 Q365 422 400 374 Q428 330 392 288"/>
  </g>
  <!-- Risograph Ramen Bowl -->
  <path d="M105 510 L495 510 Q475 685 300 685 Q125 685 105 510 Z" fill="#e14b32" stroke="#182226" stroke-width="6"/>
  <ellipse cx="300" cy="510" rx="195" ry="44" fill="#f59e0b" stroke="#182226" stroke-width="5"/>
  <!-- Toppings -->
  <circle cx="222" cy="508" r="32" fill="#fdf5e6" stroke="#182226" stroke-width="4"/>
  <circle cx="222" cy="508" r="15" fill="#f97316"/>
  <circle cx="355" cy="506" r="38" fill="#b45309" stroke="#182226" stroke-width="4"/>
  <path d="M262 518 Q302 490 342 522" fill="none" stroke="#fef08a" stroke-width="8"/>
  <rect x="405" y="458" width="58" height="44" rx="4" fill="#0f766e" stroke="#182226" stroke-width="4" transform="rotate(-12 405 458)"/>
  <!-- Chopsticks -->
  <line x1="150" y1="452" x2="490" y2="424" stroke="#182226" stroke-width="8" stroke-linecap="round"/>
  <line x1="155" y1="468" x2="495" y2="452" stroke="#182226" stroke-width="8" stroke-linecap="round"/>
  <!-- Zine Typography -->
  <text x="300" y="758" text-anchor="middle" fill="#182226" font-family="Georgia, serif" font-weight="900" font-size="56">KYOTO RAMEN</text>
  <rect x="195" y="778" width="210" height="40" rx="20" fill="#0f766e"/>
  <text x="300" y="805" text-anchor="middle" fill="#fdf5e6" font-family="sans-serif" font-weight="800" font-size="20" letter-spacing="3">WEBTOON ZINE</text>
  <text x="300" y="856" text-anchor="middle" fill="#0f766e" font-family="sans-serif" font-weight="700" font-size="18">HANA SATO · KAMOGAWA RISO STUDIO</text>
</svg>`,
};

function renderPanelArtwork(
  scene: StoryPageSpec['panels'][number]['scene'],
  style: StoryPageSpec['style'],
  x: number,
  y: number,
  w: number,
  h: number,
): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const palette =
    style === 'manga'
      ? { bg: '#f8fafc', dark: '#0f172a', mid: '#475569', accent: '#ff0335', highlight: '#fec000' }
      : style === 'bd'
        ? { bg: '#dbeafe', dark: '#1e293b', mid: '#3b82f6', accent: '#d97706', highlight: '#fef3c7' }
        : style === 'noir'
          ? { bg: '#111827', dark: '#030712', mid: '#334155', accent: '#f59e0b', highlight: '#fef08a' }
          : { bg: '#fdf5e6', dark: '#182226', mid: '#0f766e', accent: '#e14b32', highlight: '#f59e0b' };

  const base = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${palette.bg}"/>`;

  switch (scene) {
    case 'train':
      return `${base}
        <line x1="${x}" y1="${y + h * 0.78}" x2="${x + w}" y2="${y + h * 0.78}" stroke="${palette.dark}" stroke-width="3"/>
        <polygon points="${x + w * 0.12},${y + h * 0.78} ${x + w * 0.35},${y + h * 0.32} ${x + w * 0.92},${y + h * 0.32} ${x + w * 0.92},${y + h * 0.78}" fill="${palette.dark}"/>
        <rect x="${x + w * 0.42}" y="${y + h * 0.42}" width="${w * 0.14}" height="${h * 0.16}" fill="${palette.highlight}"/>
        <rect x="${x + w * 0.62}" y="${y + h * 0.42}" width="${w * 0.14}" height="${h * 0.16}" fill="${palette.highlight}"/>
        <circle cx="${x + w * 0.25}" cy="${y + h * 0.64}" r="14" fill="${palette.accent}"/>
        <line x1="${x}" y1="${y + h * 0.22}" x2="${x + w * 0.55}" y2="${y + h * 0.18}" stroke="${palette.accent}" stroke-width="3"/>`;
    case 'station':
    case 'skyline':
      return `${base}
        <rect x="${x}" y="${y + h * 0.52}" width="${w * 0.22}" height="${h * 0.48}" fill="${palette.dark}"/>
        <rect x="${x + w * 0.26}" y="${y + h * 0.34}" width="${w * 0.2}" height="${h * 0.66}" fill="${palette.mid}"/>
        <rect x="${x + w * 0.52}" y="${y + h * 0.26}" width="${w * 0.24}" height="${h * 0.74}" fill="${palette.dark}"/>
        <rect x="${x + w * 0.8}" y="${y + h * 0.44}" width="${w * 0.2}" height="${h * 0.56}" fill="${palette.mid}"/>
        <circle cx="${x + w * 0.82}" cy="${y + h * 0.2}" r="22" fill="${palette.accent}"/>`;
    case 'cockpit':
    case 'observatory':
      return `${base}
        <circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) * 0.34}" fill="none" stroke="${palette.dark}" stroke-width="4"/>
        <circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) * 0.22}" fill="none" stroke="${palette.accent}" stroke-width="3" stroke-dasharray="8 6"/>
        <line x1="${cx - 60}" y1="${cy}" x2="${cx + 60}" y2="${cy}" stroke="${palette.dark}" stroke-width="2"/>
        <line x1="${cx}" y1="${cy - 60}" x2="${cx}" y2="${cy + 60}" stroke="${palette.dark}" stroke-width="2"/>
        <circle cx="${cx}" cy="${cy}" r="8" fill="${palette.accent}"/>`;
    case 'duel':
    case 'cliffhanger':
      return `${base}
        <line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${palette.dark}" stroke-opacity="0.25" stroke-width="3"/>
        <line x1="${cx}" y1="${cy}" x2="${x + w}" y2="${y}" stroke="${palette.dark}" stroke-opacity="0.25" stroke-width="3"/>
        <line x1="${cx}" y1="${cy}" x2="${x}" y2="${y + h}" stroke="${palette.dark}" stroke-opacity="0.25" stroke-width="3"/>
        <line x1="${cx}" y1="${cy}" x2="${x + w}" y2="${y + h}" stroke="${palette.dark}" stroke-opacity="0.25" stroke-width="3"/>
        <polygon points="${cx - 70},${y + h} ${cx - 25},${cy - 20} ${cx + 25},${cy - 20} ${cx + 70},${y + h}" fill="${palette.dark}"/>
        <circle cx="${cx}" cy="${cy - 45}" r="24" fill="${palette.dark}"/>
        <path d="M${x + 24} ${cy + 20} L${x + w - 24} ${cy - 32}" stroke="${palette.accent}" stroke-width="6"/>`;
    case 'airship':
    case 'islands':
    case 'harbor':
      return `${base}
        <path d="M${x} ${y + h * 0.8} Q${cx} ${y + h * 0.62} ${x + w} ${y + h * 0.78} L${x + w} ${y + h} L${x} ${y + h} Z" fill="${palette.highlight}" stroke="${palette.dark}" stroke-width="3"/>
        <ellipse cx="${cx}" cy="${cy - 10}" rx="${w * 0.28}" ry="${h * 0.18}" fill="#ffffff" stroke="${palette.dark}" stroke-width="4"/>
        <line x1="${cx - w * 0.25}" y1="${cy - 10}" x2="${cx + w * 0.25}" y2="${cy - 10}" stroke="${palette.accent}" stroke-width="5"/>
        <rect x="${cx - 26}" y="${cy + h * 0.14}" width="52" height="18" rx="4" fill="${palette.accent}" stroke="${palette.dark}" stroke-width="3"/>`;
    case 'compass':
    case 'storm':
      return `${base}
        <polygon points="${cx},${y + 22} ${cx + 24},${cy} ${cx},${y + h - 22} ${cx - 24},${cy}" fill="${palette.accent}" stroke="${palette.dark}" stroke-width="3"/>
        <polygon points="${x + 28},${cy} ${cx},${cy - 22} ${x + w - 28},${cy} ${cx},${cy + 22}" fill="${palette.highlight}" stroke="${palette.dark}" stroke-width="3"/>
        <circle cx="${cx}" cy="${cy}" r="14" fill="${palette.dark}"/>`;
    case 'alley':
    case 'bridge':
    case 'suspect':
      return `${base}
        <polygon points="${x},${y} ${x + w * 0.28},${y + h * 0.18} ${x + w * 0.28},${y + h} ${x},${y + h}" fill="${palette.dark}"/>
        <polygon points="${x + w},${y} ${x + w * 0.72},${y + h * 0.18} ${x + w * 0.72},${y + h} ${x + w},${y + h}" fill="${palette.dark}"/>
        <circle cx="${cx + 42}" cy="${y + h * 0.26}" r="16" fill="${palette.highlight}"/>
        <ellipse cx="${cx}" cy="${y + h * 0.56}" rx="34" ry="8" fill="${palette.dark}" stroke="${palette.accent}" stroke-width="2"/>
        <path d="M${cx - 32} ${y + h} L${cx - 20} ${y + h * 0.58} L${cx + 20} ${y + h * 0.58} L${cx + 32} ${y + h} Z" fill="${palette.dark}"/>`;
    case 'office':
    case 'clue':
      return `${base}
        <rect x="${x + 24}" y="${y + 24}" width="${w - 48}" height="${h - 48}" fill="${palette.mid}" opacity="0.35"/>
        <line x1="${x + 24}" y1="${y + h * 0.35}" x2="${x + w - 24}" y2="${y + h * 0.35}" stroke="${palette.dark}" stroke-width="6"/>
        <line x1="${x + 24}" y1="${y + h * 0.5}" x2="${x + w - 24}" y2="${y + h * 0.5}" stroke="${palette.dark}" stroke-width="6"/>
        <line x1="${x + 24}" y1="${y + h * 0.65}" x2="${x + w - 24}" y2="${y + h * 0.65}" stroke="${palette.dark}" stroke-width="6"/>
        <circle cx="${cx}" cy="${cy}" r="28" fill="none" stroke="${palette.accent}" stroke-width="5"/>
        <line x1="${cx + 20}" y1="${cy + 20}" x2="${cx + 48}" y2="${cy + 48}" stroke="${palette.accent}" stroke-width="6"/>`;
    case 'bowl':
    case 'broth':
      return `${base}
        <path d="M${cx - 88} ${cy + 8} L${cx + 88} ${cy + 8} Q${cx + 72} ${cy + 78} ${cx} ${cy + 78} Q${cx - 72} ${cy + 78} ${cx - 88} ${cy + 8} Z" fill="${palette.accent}" stroke="${palette.dark}" stroke-width="4"/>
        <ellipse cx="${cx}" cy="${cy + 8}" rx="88" ry="22" fill="${palette.highlight}" stroke="${palette.dark}" stroke-width="4"/>
        <circle cx="${cx - 28}" cy="${cy + 8}" r="15" fill="#ffffff" stroke="${palette.dark}" stroke-width="3"/>
        <circle cx="${cx - 28}" cy="${cy + 8}" r="7" fill="${palette.accent}"/>
        <path d="M${cx - 20} ${cy - 22} Q${cx - 34} ${cy - 50} ${cx - 12} ${cy - 74}" fill="none" stroke="${palette.mid}" stroke-width="4"/>
        <path d="M${cx + 16} ${cy - 22} Q${cx + 4} ${cy - 50} ${cx + 24} ${cy - 74}" fill="none" stroke="${palette.mid}" stroke-width="4"/>`;
    case 'stall':
    case 'lantern':
    case 'notebook':
    case 'midnight':
    default:
      return `${base}
        <rect x="${x + 28}" y="${y + 22}" width="${w - 56}" height="44" fill="${palette.mid}"/>
        <circle cx="${x + w * 0.26}" cy="${cy + 14}" r="26" fill="${palette.accent}" stroke="${palette.dark}" stroke-width="4"/>
        <circle cx="${x + w * 0.74}" cy="${cy + 14}" r="26" fill="${palette.highlight}" stroke="${palette.dark}" stroke-width="4"/>
        <rect x="${x + 42}" y="${y + h - 42}" width="${w - 84}" height="18" fill="${palette.dark}"/>`;
  }
}

function renderStoryPageSvg(spec: StoryPageSpec): string {
  const isNoir = spec.style === 'noir';
  const isZine = spec.style === 'zine';
  const pageBg = isNoir ? '#0b0f18' : isZine ? '#fdf5e6' : spec.style === 'bd' ? '#fcf6e8' : '#ffffff';
  const borderInk = isNoir ? '#e2e8f0' : '#0f172a';
  const accentColor =
    spec.style === 'manga'
      ? '#ff0335'
      : spec.style === 'bd'
        ? '#005ed3'
        : isNoir
          ? '#f59e0b'
          : '#0f766e';

  // 3-panel structured comic page layout (760 x 1100)
  const boxes =
    spec.panels.length >= 3
      ? [
          { x: 38, y: 86, w: 684, h: 318 },
          { x: 38, y: 424, w: 332, h: 318 },
          { x: 390, y: 424, w: 332, h: 318 },
          ...(spec.panels.length >= 4 ? [{ x: 38, y: 762, w: 684, h: 274 }] : []),
        ]
      : [
          { x: 38, y: 86, w: 684, h: 455 },
          { x: 38, y: 561, w: 684, h: 475 },
        ];

  const panelsSvg = spec.panels
    .slice(0, boxes.length)
    .map((panel, idx) => {
      const b = boxes[idx];
      const clipId = `clip-p-${spec.pageNumber}-${idx}`;
      const art = renderPanelArtwork(panel.scene, spec.style, b.x, b.y, b.w, b.h);

      const captionBox = panel.caption
        ? `<rect x="${b.x + 14}" y="${b.y + 14}" width="${Math.min(b.w - 28, 360)}" height="62" rx="4" fill="${
            isNoir ? '#f59e0b' : '#fef9c3'
          }" stroke="#0f172a" stroke-width="2.5"/>
          ${renderWrappedText(
            b.x + 24,
            b.y + 36,
            panel.caption,
            38,
            19,
            'fill="#0f172a" font-family="Georgia, serif" font-weight="700" font-size="15"',
            2,
          )}`
        : '';

      const bubbleW = Math.min(b.w - 34, 310);
      const bubbleX = b.x + b.w - bubbleW - 16;
      const bubbleY = b.y + b.h - 94;
      const speechBubble = panel.speech
        ? `<rect x="${bubbleX}" y="${bubbleY}" width="${bubbleW}" height="76" rx="22" fill="#ffffff" stroke="#0f172a" stroke-width="3"/>
          <polygon points="${bubbleX + 42},${bubbleY + 75} ${bubbleX + 64},${bubbleY + 75} ${bubbleX + 34},${bubbleY + 91}" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
          ${
            panel.speaker
              ? `<text x="${bubbleX + 18}" y="${bubbleY + 21}" fill="${accentColor}" font-family="sans-serif" font-weight="800" font-size="12" letter-spacing="1">${escapeXml(panel.speaker.toUpperCase())}</text>`
              : ''
          }
          ${renderWrappedText(
            bubbleX + 18,
            bubbleY + (panel.speaker ? 41 : 30),
            panel.speech,
            32,
            18,
            'fill="#0f172a" font-family="sans-serif" font-weight="700" font-size="14"',
            2,
          )}`
        : '';

      const sfxTag = panel.sfx
        ? `<text x="${b.x + 22}" y="${b.y + b.h - 22}" fill="${accentColor}" stroke="#ffffff" stroke-width="4" paint-order="stroke" font-family="Impact, Arial Black, sans-serif" font-size="34" letter-spacing="2">${escapeXml(panel.sfx)}</text>`
        : '';

      return `
        <clipPath id="${clipId}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/></clipPath>
        <g clip-path="url(#${clipId})">${art}</g>
        <rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="none" stroke="${borderInk}" stroke-width="4.5"/>
        ${captionBox}
        ${sfxTag}
        ${speechBubble}
      `;
    })
    .join('\n');

  const headerTextColor = isNoir ? '#e2e8f0' : '#0f172a';
  const mutedTextColor = isNoir ? '#94a3b8' : '#475569';

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 1100">
  <rect width="760" height="1100" fill="${pageBg}"/>
  <text x="38" y="48" fill="${headerTextColor}" font-family="sans-serif" font-weight="900" font-size="22" letter-spacing="1">${escapeXml(spec.seriesTitle.toUpperCase())} · ${escapeXml(spec.issueLabel)}</text>
  <text x="722" y="48" text-anchor="end" fill="${accentColor}" font-family="sans-serif" font-weight="800" font-size="18">${escapeXml(spec.chapterTitle)}</text>
  <line x1="38" y1="64" x2="722" y2="64" stroke="${borderInk}" stroke-width="2.5"/>
  ${panelsSvg}
  <text x="38" y="1074" fill="${mutedTextColor}" font-family="sans-serif" font-weight="700" font-size="15">KOMGA ILLUSTRATED EDITION</text>
  <text x="722" y="1074" text-anchor="end" fill="${headerTextColor}" font-family="sans-serif" font-weight="900" font-size="16">PAGE ${spec.pageNumber} / ${spec.totalPages}</text>
</svg>`;
}

const STARTER_PAGE_SPECS: Record<string, StoryPageSpec> = {
  // === KUROGANE EXPRESS — VOL. 1 (6 pages) ===
  'page:kurogane-v1:1': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 1',
    pageNumber: 1,
    totalPages: 6,
    chapterTitle: 'CH. 01 · IRON DEPARTURE',
    panels: [
      { scene: 'station', caption: 'Sector 9 Orbital Railhead — 02:14 JST. Acid drizzle hits the iron canopy.', sfx: 'ゴゴゴ' },
      { scene: 'train', speaker: 'Ren', speech: 'Engine 04 is pressurized! Hold the gantry locks!' },
      { scene: 'cockpit', speaker: 'Sora', speech: 'Pressure stable. Clearance code verified for Shin-Kobe.' },
      { scene: 'skyline', caption: 'Ahead lies the flooded viaduct — and three corporate interceptors.', sfx: 'WHOOSH!' },
    ],
  },
  'page:kurogane-v1:2': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 1',
    pageNumber: 2,
    totalPages: 6,
    chapterTitle: 'CH. 01 · IRON DEPARTURE',
    panels: [
      { scene: 'train', caption: 'The magnetic rails ignite beneath sixty tons of riveted steel.', sfx: 'KA-THOOM!' },
      { scene: 'cockpit', speaker: 'Sora', speech: 'Thermal spike on car three! Someone cut the coupling.' },
      { scene: 'duel', speaker: 'Ren', speech: 'Stay on the throttle! I am heading onto the roof.' },
      { scene: 'cliffhanger', caption: 'Through the neon fog, a crimson signal flare splits the night.', sfx: 'バァン!' },
    ],
  },
  'page:kurogane-v1:3': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 1',
    pageNumber: 3,
    totalPages: 6,
    chapterTitle: 'CH. 01 · IRON DEPARTURE',
    panels: [
      { scene: 'skyline', caption: 'At 240 km/h, every rooftop bolt vibrates like a snare drum.' },
      { scene: 'duel', speaker: 'Kuro', speech: 'Hand over the rail manifest, courier, and nobody falls.' },
      { scene: 'train', speaker: 'Ren', speech: 'This train does not stop for syndicate tolls!' },
      { scene: 'cockpit', caption: 'Sora flips the auxiliary shunt—sparks cascade off the pantograph.', sfx: 'ZZZAP!' },
    ],
  },
  'page:kurogane-v1:4': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 1',
    pageNumber: 4,
    totalPages: 6,
    chapterTitle: 'CH. 01 · IRON DEPARTURE',
    panels: [
      { scene: 'duel', caption: 'Magnetized boots lock onto the armored roof plates.', sfx: 'CLANG!' },
      { scene: 'cockpit', speaker: 'Sora', speech: 'Tunnel mouth in fifteen seconds! Duck NOW, Ren!' },
      { scene: 'train', speaker: 'Ren', speech: 'Right on cue—catch the draft!' },
      { scene: 'station', caption: 'The interceptor slips backward into the storm as the express dives underground.' },
    ],
  },
  'page:kurogane-v1:5': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 1',
    pageNumber: 5,
    totalPages: 6,
    chapterTitle: 'CH. 01 · IRON DEPARTURE',
    panels: [
      { scene: 'cockpit', caption: 'Inside the dimly lit control cab, the encrypted brass cylinder pulses softly.' },
      { scene: 'station', speaker: 'Ren', speech: 'What did the Archive Guild actually load into Car Two?' },
      { scene: 'cockpit', speaker: 'Sora', speech: 'Not cargo. A star-chart engine core from the old line.' },
      { scene: 'skyline', caption: 'Beyond the tunnel exit, the coastal bridge glimmers gold at dawn.' },
    ],
  },
  'page:kurogane-v1:6': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 1',
    pageNumber: 6,
    totalPages: 6,
    chapterTitle: 'CH. 01 · END OF VOL. 1',
    panels: [
      { scene: 'train', caption: 'Kurogane Express clears the Bay Bridge at full steam.', sfx: 'FSHHHH!' },
      { scene: 'cliffhanger', speaker: 'Director', speech: 'Deploy Engine 09. That core must never reach Hakodate.' },
      { scene: 'skyline', speaker: 'Ren', speech: 'Next stop: the Frost Line. Buckle up, Sora.' },
      { scene: 'station', caption: 'To be continued in Volume 2: Signals in the Snow!' },
    ],
  },

  // === KUROGANE EXPRESS — VOL. 2 (6 pages) ===
  'page:kurogane-v2:1': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 2',
    pageNumber: 1,
    totalPages: 6,
    chapterTitle: 'CH. 02 · SIGNALS IN SNOW',
    panels: [
      { scene: 'station', caption: 'Northern Frost Line. Visibility drops below thirty meters.' },
      { scene: 'cockpit', speaker: 'Sora', speech: 'Radar shows a twin-boiler shadow pacing us on track B.' },
      { scene: 'train', speaker: 'Ren', speech: 'Engine 09? Already?! Reroute steam to the plow!' },
      { scene: 'skyline', caption: 'Snow plumes erupt fifty feet high across the iron trestle.', sfx: 'ROAAAR!' },
    ],
  },
  'page:kurogane-v2:2': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 2',
    pageNumber: 2,
    totalPages: 6,
    chapterTitle: 'CH. 02 · SIGNALS IN SNOW',
    panels: [
      { scene: 'train', caption: 'Twin express locomotives thunder side-by-side through the gorge.' },
      { scene: 'duel', speaker: 'Captain', speech: 'Surrender the archive core and take safe passage!' },
      { scene: 'cockpit', speaker: 'Ren', speech: 'Tell the board the tracks belong to the people who built them!' },
      { scene: 'cliffhanger', sfx: 'CRACK!', caption: 'An avalanche bell chimes ahead—switchyard 14 is icing over.' },
    ],
  },
  'page:kurogane-v2:3': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 2',
    pageNumber: 3,
    totalPages: 6,
    chapterTitle: 'CH. 02 · SIGNALS IN SNOW',
    panels: [
      { scene: 'cockpit', speaker: 'Sora', speech: 'If we bank across the old mountain spur, we lose Engine 09.' },
      { scene: 'train', speaker: 'Ren', speech: 'That bridge has not carried freight since 2079! Do it!' },
      { scene: 'skyline', sfx: 'SCREEECH!', caption: 'Sparks shower across the frost as the flange catches the spur rail.' },
      { scene: 'station', caption: 'Below the gorge, warm lanterns flicker inside the hidden repair depot.' },
    ],
  },
  'page:kurogane-v2:4': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 2',
    pageNumber: 4,
    totalPages: 6,
    chapterTitle: 'CH. 02 · SIGNALS IN SNOW',
    panels: [
      { scene: 'station', caption: 'Inside the subterranean roundhouse, retired engineers greet the steam.' },
      { scene: 'cockpit', speaker: 'Master Goro', speech: 'Look at that brass seal. Your grandfather machined that lock.' },
      { scene: 'duel', speaker: 'Ren', speech: 'Then help us decode the route map before dawn!' },
      { scene: 'skyline', caption: 'Blueprints unroll across the oil-stained oak table.' },
    ],
  },
  'page:kurogane-v2:5': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 2',
    pageNumber: 5,
    totalPages: 6,
    chapterTitle: 'CH. 02 · SIGNALS IN SNOW',
    panels: [
      { scene: 'cockpit', caption: 'The core projects a holographic railway spanning the Pacific shelf.' },
      { scene: 'station', speaker: 'Sora', speech: 'It is not a weapon—it is the missing trans-oceanic timetable!' },
      { scene: 'train', speaker: 'Ren', speech: 'Stoke the furnace. Hakodate is only the beginning.' },
      { scene: 'cliffhanger', sfx: 'CHOO-CHOO!', caption: 'The roundhouse doors grind open into crystal winter sunlight.' },
    ],
  },
  'page:kurogane-v2:6': {
    style: 'manga',
    seriesTitle: 'Kurogane Express',
    issueLabel: 'Vol. 2',
    pageNumber: 6,
    totalPages: 6,
    chapterTitle: 'CH. 02 · FINALE',
    panels: [
      { scene: 'train', caption: 'Freshly painted cobalt and crimson, Engine 04 rockets north.' },
      { scene: 'skyline', speaker: 'Sora', speech: 'All junctions green. Full speed ahead!' },
      { scene: 'duel', speaker: 'Ren', speech: 'Let us put every forgotten town back on the map.' },
      { scene: 'station', caption: 'End of Volume 2 — Thank you for riding Kurogane Express.' },
    ],
  },

  // === STARLIGHT CARTOGRAPHER — ISSUE #1 (6 pages) ===
  'page:starlight-1:1': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #01',
    pageNumber: 1,
    totalPages: 6,
    chapterTitle: 'THE BRASS COMPASS',
    panels: [
      { scene: 'harbor', caption: 'Port-Celeste, 1928. Every autumn, the sky-barges weigh anchor at dawn.' },
      { scene: 'airship', speaker: 'Elise', speech: 'Rigging taut, barometer steady—today we chart the Seventh Arch!' },
      { scene: 'compass', speaker: 'Henri', speech: 'Careful, Elise. No vessel has returned with ink dry from that latitude.' },
      { scene: 'islands', caption: 'Above the cobalt cloudbank, terracotta islets drift like amber pearls.' },
    ],
  },
  'page:starlight-1:2': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #01',
    pageNumber: 2,
    totalPages: 6,
    chapterTitle: 'THE BRASS COMPASS',
    panels: [
      { scene: 'airship', caption: 'The dirigible Alouette climbs smoothly into the trade winds.' },
      { scene: 'observatory', speaker: 'Elise', speech: 'Look through the sextant—the starlight bends twice around that spire!' },
      { scene: 'compass', speaker: 'Henri', speech: 'The compass needle is spinning clockwise toward the eastern shoals.' },
      { scene: 'storm', caption: 'Golden static crackles along the brass handrail.' },
    ],
  },
  'page:starlight-1:3': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #01',
    pageNumber: 3,
    totalPages: 6,
    chapterTitle: 'THE BRASS COMPASS',
    panels: [
      { scene: 'islands', caption: 'A terraced orchard floats silently beneath a ruined clockwork lighthouse.' },
      { scene: 'harbor', speaker: 'Elise', speech: 'Drop the linen mooring line—there are frescoes carved into the stone!' },
      { scene: 'observatory', speaker: 'Henri', speech: 'They mapped the wind currents three centuries before our guild existed.' },
      { scene: 'compass', caption: 'Elise sketches every meridian cleanly in India ink.' },
    ],
  },
  'page:starlight-1:4': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #01',
    pageNumber: 4,
    totalPages: 6,
    chapterTitle: 'THE BRASS COMPASS',
    panels: [
      { scene: 'storm', caption: 'Without warning, an indigo squall seals off the western pass.', sfx: 'FWOOSH!' },
      { scene: 'airship', speaker: 'Henri', speech: 'Ballast trimmed! Ride the thermal crest above the anvil cloud!' },
      { scene: 'compass', speaker: 'Elise', speech: 'Hold steady two points north—the ancient chart marks a calm eye!' },
      { scene: 'islands', caption: 'Like clockwork, the clouds part to reveal a sapphire lagoon in the sky.' },
    ],
  },
  'page:starlight-1:5': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #01',
    pageNumber: 5,
    totalPages: 6,
    chapterTitle: 'THE BRASS COMPASS',
    panels: [
      { scene: 'observatory', caption: 'Inside the dome, crystalline lenses align automatically with the twilight stars.' },
      { scene: 'compass', speaker: 'Elise', speech: 'It is a living atlas—every constellation projects a safe aerial harbor.' },
      { scene: 'harbor', speaker: 'Henri', speech: 'The Royal Society will never believe a word without your sketchbook.' },
      { scene: 'airship', caption: 'Twilight paints the canvas hull in warm vermilion and gold.' },
    ],
  },
  'page:starlight-1:6': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #01',
    pageNumber: 6,
    totalPages: 6,
    chapterTitle: 'END OF ISSUE #01',
    panels: [
      { scene: 'airship', caption: 'Alouette turns toward the uncharted Southern Horizon.' },
      { scene: 'islands', speaker: 'Elise', speech: 'One atlas finished—and ten more skies waiting to be drawn.' },
      { scene: 'observatory', speaker: 'Henri', speech: 'Brew the espresso, Captain. The stars are clear tonight.' },
      { scene: 'harbor', caption: 'Continue the voyage in Issue #02: The Meridian Glass.' },
    ],
  },

  // === STARLIGHT CARTOGRAPHER — ISSUE #2 (6 pages) ===
  'page:starlight-2:1': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #02',
    pageNumber: 1,
    totalPages: 6,
    chapterTitle: 'THE MERIDIAN GLASS',
    panels: [
      { scene: 'harbor', caption: 'Six months later, Elise unveils the folded linen chart in Marseille.' },
      { scene: 'observatory', speaker: 'Curator', speech: 'This glass lens matches the missing crown piece of the Southern Dome.' },
      { scene: 'compass', speaker: 'Elise', speech: 'Then our second expedition leaves on the morning tide.' },
      { scene: 'airship', caption: 'Fresh canvas sails billow over the limestone harbor.' },
    ],
  },
  'page:starlight-2:2': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #02',
    pageNumber: 2,
    totalPages: 6,
    chapterTitle: 'THE MERIDIAN GLASS',
    panels: [
      { scene: 'islands', caption: 'Twin basalt arches frame the sunlit corridor to the South.' },
      { scene: 'airship', speaker: 'Henri', speech: 'Wind speed forty knots—smooth as silk along your ink lines!' },
      { scene: 'observatory', speaker: 'Elise', speech: 'There it is! The Mirror Spire rising above the cumuli.' },
      { scene: 'compass', caption: 'The meridian glass clicks neatly into its bronze bezel.' },
    ],
  },
  'page:starlight-2:3': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #02',
    pageNumber: 3,
    totalPages: 6,
    chapterTitle: 'THE MERIDIAN GLASS',
    panels: [
      { scene: 'observatory', caption: 'Refracted beams sketch golden latitude arcs across the entire valley.' },
      { scene: 'islands', speaker: 'Elise', speech: 'Every lighthouse across the archipelago is answering the beacon!' },
      { scene: 'harbor', speaker: 'Henri', speech: 'Look below—merchant schooners are already steering by the light.' },
      { scene: 'storm', caption: 'Even distant squalls glow softly along the mapped corridors.' },
    ],
  },
  'page:starlight-2:4': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #02',
    pageNumber: 4,
    totalPages: 6,
    chapterTitle: 'THE MERIDIAN GLASS',
    panels: [
      { scene: 'compass', caption: 'In the final folio, Elise signs the shared open-sky treaty.' },
      { scene: 'airship', speaker: 'Elise', speech: 'Maps belong to every traveler, never locked in a private vault.' },
      { scene: 'observatory', speaker: 'Curator', speech: 'Agreed. We will print three thousand folio editions by winter.' },
      { scene: 'harbor', caption: 'Lanterns rise across Port-Celeste to celebrate the open skies.' },
    ],
  },
  'page:starlight-2:5': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #02',
    pageNumber: 5,
    totalPages: 6,
    chapterTitle: 'THE MERIDIAN GLASS',
    panels: [
      { scene: 'islands', caption: 'Autumn geese escort Alouette past the glowing brass towers.' },
      { scene: 'airship', speaker: 'Henri', speech: 'Where to next, Chief Cartographer?' },
      { scene: 'compass', speaker: 'Elise', speech: 'The blank margin on the far left of the page.' },
      { scene: 'observatory', caption: 'A crisp star chart unfurls against the twilight blue.' },
    ],
  },
  'page:starlight-2:6': {
    style: 'bd',
    seriesTitle: 'Starlight Cartographer',
    issueLabel: 'Issue #02',
    pageNumber: 6,
    totalPages: 6,
    chapterTitle: 'FIN · COMPLETED SERIES',
    panels: [
      { scene: 'harbor', caption: 'And so the Great Sky Atlas entered every library from Lyon to Lisbon.' },
      { scene: 'airship', speaker: 'Elise', speech: 'Fair winds to everyone who turns these pages.' },
      { scene: 'compass', caption: 'FIN — Starlight Cartographer Complete Two-Issue Edition.' },
    ],
  },

  // === NOCTURNE ALLEY DETECTIVE — ISSUE #1 (5 pages) ===
  'page:nocturne-1:1': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #01',
    pageNumber: 1,
    totalPages: 5,
    chapterTitle: 'CASE OF THE SILENT TRAM',
    panels: [
      { scene: 'alley', caption: 'Rain washes chalk outlines off 4th Street, never guilt.' },
      { scene: 'office', speaker: 'Marlowe', speech: 'Two knocks at midnight mean either trouble or unpaid rent.' },
      { scene: 'clue', speaker: 'Clara', speech: 'My brother left this brass tram token before vanishing at Pier 6.' },
      { scene: 'bridge', caption: 'The token bears a stamp from a line closed twelve years ago.' },
    ],
  },
  'page:nocturne-1:2': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #01',
    pageNumber: 2,
    totalPages: 5,
    chapterTitle: 'CASE OF THE SILENT TRAM',
    panels: [
      { scene: 'bridge', caption: 'Fog hugs the iron piers like an alibi nobody dares question.' },
      { scene: 'suspect', speaker: 'Watchman', speech: 'No trams run past the warehouse—just delivery trucks at three.' },
      { scene: 'clue', speaker: 'Marlowe', speech: 'Funny. Wet steel tracks do not shine by themselves.' },
      { scene: 'alley', caption: 'Fresh grease glints beside switch lever seven.', sfx: 'CLICK!' },
    ],
  },
  'page:nocturne-1:3': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #01',
    pageNumber: 3,
    totalPages: 5,
    chapterTitle: 'CASE OF THE SILENT TRAM',
    panels: [
      { scene: 'office', caption: 'Back in the neon haze, the old transit ledger tells the whole story.' },
      { scene: 'clue', speaker: 'Marlowe', speech: 'Three missing shipments—every single one moved during storm surges.' },
      { scene: 'suspect', speaker: 'Clara', speech: 'Then my brother found their secret depot under the customs house!' },
      { scene: 'bridge', caption: 'Grab your umbrella. Midnight dispatch rolls in twenty minutes.' },
    ],
  },
  'page:nocturne-1:4': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #01',
    pageNumber: 4,
    totalPages: 5,
    chapterTitle: 'CASE OF THE SILENT TRAM',
    panels: [
      { scene: 'alley', caption: 'Under the sodium lamp, a dark green tram glides out without a bell.' },
      { scene: 'suspect', speaker: 'Marlowe', speech: 'End of the line, gentlemen. The harbor master is right behind me.' },
      { scene: 'bridge', speaker: 'Clara', speech: 'Leo! You are safe—the ledger pages are still intact!' },
      { scene: 'clue', sfx: 'WEEE-OOO!', caption: 'Red cruiser lights ripple across the rain-slick cobblestones.' },
    ],
  },
  'page:nocturne-1:5': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #01',
    pageNumber: 5,
    totalPages: 5,
    chapterTitle: 'CASE CLOSED · ISSUE #01',
    panels: [
      { scene: 'office', caption: 'By 04:00 the coffee is cold, the blinds are tilted, and the city exhales.' },
      { scene: 'alley', speaker: 'Marlowe', speech: 'Keep the brass token, Clara. Next case starts whenever it rains.' },
      { scene: 'bridge', caption: 'Continued in Issue #02: The Amber Typewriter.' },
    ],
  },

  // === NOCTURNE ALLEY DETECTIVE — ISSUE #2 (5 pages) ===
  'page:nocturne-2:1': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #02',
    pageNumber: 1,
    totalPages: 5,
    chapterTitle: 'THE AMBER TYPEWRITER',
    panels: [
      { scene: 'office', caption: 'An unsigned manuscript slides beneath the frosted glass door.' },
      { scene: 'clue', speaker: 'Marlowe', speech: 'Notice the crooked letter "E"—only one press in town prints like that.' },
      { scene: 'alley', speaker: 'Editor', speech: 'That typewriter vanished from the Gazette newsroom last Tuesday.' },
      { scene: 'suspect', caption: 'Someone is printing tomorrow’s headlines tonight.' },
    ],
  },
  'page:nocturne-2:2': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #02',
    pageNumber: 2,
    totalPages: 5,
    chapterTitle: 'THE AMBER TYPEWRITER',
    panels: [
      { scene: 'alley', caption: 'Printer’s ink leaves blue ghosts on every rain-soaked doorknob.' },
      { scene: 'clue', speaker: 'Marlowe', speech: 'Basement of the old bindery. Follow the smell of linseed oil.' },
      { scene: 'suspect', speaker: 'Typesetter', speech: 'Wait—we are not blackmailers! We are printing the harbor audit!' },
      { scene: 'office', caption: 'Stacks of freshly inked broadsheets tremble in the draft.' },
    ],
  },
  'page:nocturne-2:3': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #02',
    pageNumber: 3,
    totalPages: 5,
    chapterTitle: 'THE AMBER TYPEWRITER',
    panels: [
      { scene: 'bridge', caption: 'Two hired heavies block the alley stairs just as the press finishes.' },
      { scene: 'alley', speaker: 'Marlowe', speech: 'Take the fire escape to the newsstands—I will handle the doorway.' },
      { scene: 'clue', sfx: 'THUD!', caption: 'A swinging brass lamp kills the basement breaker cleanly.' },
      { scene: 'office', caption: 'By sunrise, every corner kiosk carries the morning extra.' },
    ],
  },
  'page:nocturne-2:4': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #02',
    pageNumber: 4,
    totalPages: 5,
    chapterTitle: 'THE AMBER TYPEWRITER',
    panels: [
      { scene: 'office', caption: 'The Gazette restores the missing amber typewriter to the front desk.' },
      { scene: 'clue', speaker: 'Editor', speech: 'You saved the paper, Marlowe. Put it on our retainer.' },
      { scene: 'alley', speaker: 'Marlowe', speech: 'Just spell my name right in the footnote.' },
      { scene: 'bridge', caption: 'Dawn breaks pale silver above Nocturne Alley.' },
    ],
  },
  'page:nocturne-2:5': {
    style: 'noir',
    seriesTitle: 'Nocturne Alley Detective',
    issueLabel: 'Issue #02',
    pageNumber: 5,
    totalPages: 5,
    chapterTitle: 'END OF ISSUE #02',
    panels: [
      { scene: 'alley', caption: 'Case file #142 stamped CLOSED in faded crimson ink.' },
      { scene: 'office', speaker: 'Marlowe', speech: 'Two sugars, black coffee, and a quiet Friday. Maybe next week.' },
      { scene: 'clue', caption: 'Next issue coming soon in Nocturne Alley Detective.' },
    ],
  },

  // === KYOTO RAMEN ZINE — ISSUE #1 (6 vertical webtoon zine pages) ===
  'page:ramenzine-1:1': {
    style: 'zine',
    seriesTitle: 'Kyoto Ramen Zine',
    issueLabel: 'Zine #01',
    pageNumber: 1,
    totalPages: 6,
    chapterTitle: 'MIDNIGHT SHIO BROTH',
    panels: [
      { scene: 'stall', caption: '23:30 along the Kamo River. Seven wooden stools glow under paper lanterns.' },
      { scene: 'lantern', speaker: 'Chef Ken', speech: 'Welcome in! Cold drizzle tonight—shall I warm a clear yuzu shio?' },
      { scene: 'bowl', caption: 'First note in my sketchpad: golden chicken tare, toasted sesame, crisp scallion.' },
    ],
  },
  'page:ramenzine-1:2': {
    style: 'zine',
    seriesTitle: 'Kyoto Ramen Zine',
    issueLabel: 'Zine #01',
    pageNumber: 2,
    totalPages: 6,
    chapterTitle: 'MIDNIGHT SHIO BROTH',
    panels: [
      { scene: 'broth', caption: 'The secret is gentle simmering—never a harsh rolling boil.', sfx: 'SIMMER~' },
      { scene: 'notebook', speaker: 'Hana', speech: 'Kombu kelp steeped overnight plus smoked bonito flakes for ten minutes.' },
      { scene: 'bowl', caption: 'Every ripple carries bright citrus steam across the cedar counter.' },
    ],
  },
  'page:ramenzine-1:3': {
    style: 'zine',
    seriesTitle: 'Kyoto Ramen Zine',
    issueLabel: 'Zine #01',
    pageNumber: 3,
    totalPages: 6,
    chapterTitle: 'MIDNIGHT SHIO BROTH',
    panels: [
      { scene: 'stall', caption: 'Stool #3 belongs to a retired bookbinder who reads manga while waiting.' },
      { scene: 'bowl', speaker: 'Bookbinder', speech: 'Soft-boiled egg marinated in mirin—that is true craftsmanship.' },
      { scene: 'lantern', speaker: 'Chef Ken', speech: 'Extra bamboo shoots on the house tonight, Sensei!' },
    ],
  },
  'page:ramenzine-1:4': {
    style: 'zine',
    seriesTitle: 'Kyoto Ramen Zine',
    issueLabel: 'Zine #01',
    pageNumber: 4,
    totalPages: 6,
    chapterTitle: 'NOODLE ANATOMY',
    panels: [
      { scene: 'notebook', caption: 'Low-hydration wheat noodles: 45 seconds in brisk water, crisp snap.' },
      { scene: 'broth', speaker: 'Hana', speech: 'Quick lift with the mesh basket—shake twice so the broth stays pure!' },
      { scene: 'bowl', sfx: 'SLURP!', caption: 'Folded neatly like calligraphy ribbon inside the ceramic glaze.' },
    ],
  },
  'page:ramenzine-1:5': {
    style: 'zine',
    seriesTitle: 'Kyoto Ramen Zine',
    issueLabel: 'Zine #01',
    pageNumber: 5,
    totalPages: 6,
    chapterTitle: 'RECIPE CARD',
    panels: [
      { scene: 'notebook', caption: 'Home bowl ratio: 300ml dashi + 25ml shio tare + 1 tsp yuzu zest oil.' },
      { scene: 'bowl', speaker: 'Hana', speech: 'Top with seared chashu, ajitama egg, nori sheet, and green negi.' },
      { scene: 'midnight', caption: 'Best shared after finishing a good volume on a rainy evening.' },
    ],
  },
  'page:ramenzine-1:6': {
    style: 'zine',
    seriesTitle: 'Kyoto Ramen Zine',
    issueLabel: 'Zine #01',
    pageNumber: 6,
    totalPages: 6,
    chapterTitle: 'COLOPHON · ZINE #01',
    panels: [
      { scene: 'lantern', caption: 'Noren curtains fold away at 01:00. The cedar counter smells of yuzu.' },
      { scene: 'stall', speaker: 'Chef Ken', speech: 'See you next autumn for the Roasted Miso special!' },
      { scene: 'midnight', caption: 'Printed in 2-color teal & vermilion risograph. End of Zine #01.' },
    ],
  },
};

function renderDynamicCatalogCover(
  title: string,
  subtitle: string,
  direction: ReadingDirection,
): string {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  const palettes = [
    { bg1: '#0f172a', bg2: '#005ed3', accent: '#fec000', tag: '#ff0335' },
    { bg1: '#1e1b4b', bg2: '#4f46e5', accent: '#38bdf8', tag: '#f43f5e' },
    { bg1: '#14292b', bg2: '#0f766e', accent: '#fbbf24', tag: '#e14b32' },
    { bg1: '#27141f', bg2: '#9d174d', accent: '#fde047', tag: '#0ea5e9' },
  ];
  const p = palettes[hash % palettes.length];
  const dirLabel = direction === 'RTL' ? 'MANGA · RTL' : direction === 'VERTICAL' ? 'WEBTOON' : 'COMIC · LTR';
  const titleLines = wrapLines(title.toUpperCase(), 13, 3);

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900">
  <defs>
    <linearGradient id="dyn-${hash}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${p.bg1}"/>
      <stop offset="100%" stop-color="${p.bg2}"/>
    </linearGradient>
  </defs>
  <rect width="600" height="900" fill="url(#dyn-${hash})"/>
  <circle cx="465" cy="230" r="190" fill="${p.accent}" opacity="0.16"/>
  <circle cx="150" cy="700" r="220" fill="${p.tag}" opacity="0.18"/>
  <rect x="34" y="34" width="532" height="832" fill="none" stroke="#ffffff" stroke-opacity="0.24" stroke-width="3"/>
  <rect x="52" y="58" width="154" height="34" rx="4" fill="${p.tag}"/>
  <text x="129" y="81" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-weight="800" font-size="16" letter-spacing="1.5">${escapeXml(dirLabel)}</text>
  <polygon points="52,445 548,370 548,570 52,645" fill="#000000" opacity="0.25"/>
  <rect x="52" y="428" width="140" height="8" fill="${p.accent}"/>
  ${titleLines
    .map(
      (line, i) =>
        `<text x="52" y="${210 + i * 74}" fill="#ffffff" font-family="Impact, Arial Black, sans-serif" font-size="62" letter-spacing="1.5">${escapeXml(line)}</text>`,
    )
    .join('')}
  ${renderWrappedText(
    52,
    740,
    subtitle || 'Cataloged Comic Edition',
    36,
    28,
    'fill="#e2e8f0" font-family="sans-serif" font-weight="700" font-size="22"',
    2,
  )}
  <text x="52" y="838" fill="${p.accent}" font-family="sans-serif" font-weight="800" font-size="18" letter-spacing="2">KOMGA LOCAL ARCHIVE</text>
</svg>`;
}

function renderDynamicCatalogPage(
  seriesTitle: string,
  issueLabel: string,
  pageNumber: number,
  totalPages: number,
  summary: string,
  direction: ReadingDirection,
): string {
  const style: StoryPageSpec['style'] =
    direction === 'RTL' ? 'manga' : direction === 'VERTICAL' ? 'zine' : 'bd';
  const scenes: StoryPageSpec['panels'][number]['scene'][] = [
    'skyline',
    'airship',
    'compass',
    'station',
    'alley',
    'observatory',
  ];
  const baseScene = scenes[(pageNumber - 1) % scenes.length];
  const secondScene = scenes[pageNumber % scenes.length];
  return renderStoryPageSvg({
    style,
    seriesTitle,
    issueLabel,
    pageNumber,
    totalPages,
    chapterTitle: pageNumber === 1 ? 'SERIES PROLOGUE' : `STORYBOARD PLATE ${pageNumber}`,
    panels: [
      {
        scene: baseScene,
        caption:
          pageNumber === 1
            ? summary || `${seriesTitle} — Opening catalog sequence.`
            : `${seriesTitle} (${issueLabel}) — Scene ${pageNumber}.`,
      },
      {
        scene: secondScene,
        speaker: 'Narrator',
        speech:
          pageNumber === totalPages
            ? 'Drop a local .cbz or image folder anytime to attach full scan pages.'
            : `Panel preview ${pageNumber} of ${totalPages} in ${direction} reading order.`,
      },
    ],
  });
}

/**
 * Resolves any starter or dynamic `artKey` into a cached inline SVG data URL.
 */
export function resolveArtDataUrl(
  artKey: string | undefined,
  fallbackMeta?: {
    readonly title: string;
    readonly subtitle?: string;
    readonly issueLabel?: string;
    readonly pageNumber?: number;
    readonly totalPages?: number;
    readonly direction?: ReadingDirection;
  },
): string {
  if (artKey && ART_CACHE.has(artKey)) {
    return ART_CACHE.get(artKey)!;
  }

  let svg: string | null = null;
  if (artKey && STARTER_COVERS[artKey]) {
    svg = STARTER_COVERS[artKey]();
  } else if (artKey && STARTER_PAGE_SPECS[artKey]) {
    svg = renderStoryPageSvg(STARTER_PAGE_SPECS[artKey]);
  } else if (artKey?.startsWith('dynamic-page:')) {
    svg = renderDynamicCatalogPage(
      fallbackMeta?.title ?? 'Komga Issue',
      fallbackMeta?.issueLabel ?? 'Vol. 1',
      fallbackMeta?.pageNumber ?? 1,
      fallbackMeta?.totalPages ?? 3,
      fallbackMeta?.subtitle ?? '',
      fallbackMeta?.direction ?? 'LTR',
    );
  } else {
    svg = renderDynamicCatalogCover(
      fallbackMeta?.title ?? 'Untitled Series',
      fallbackMeta?.subtitle ?? 'Komga Library',
      fallbackMeta?.direction ?? 'LTR',
    );
  }

  const dataUrl = svgToDataUrl(svg);
  if (artKey) {
    ART_CACHE.set(artKey, dataUrl);
  }
  return dataUrl;
}
