// Random avatar generation using DiceBear-style SVG avatars
// Generates unique pixel art / identicon avatars entirely client-side

const AVATAR_COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
  '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#82E0AA',
  '#F8C471', '#85C1E9', '#F1948A', '#73C6B6', '#D7BDE2',
  '#A3E4D7', '#FAD7A0', '#AED6F1', '#F5B7B1', '#A2D9CE',
];

const HAIR_STYLES = ['short', 'long', 'mohawk', 'bald', 'spiky'] as const;
const EXPRESSIONS = ['happy', 'neutral', 'cool', 'wink', 'surprised'] as const;

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return s / 2147483647;
  };
}

export function generateAvatar(username: string, size: number = 120): string {
  const seed = hashString(username);
  const random = seededRandom(seed);

  const bgColor = AVATAR_COLORS[Math.floor(random() * AVATAR_COLORS.length)];
  const skinTones = ['#FDBCB4', '#F1C27D', '#E0AC69', '#C68642', '#8D5524', '#FFE0BD'];
  const skinColor = skinTones[Math.floor(random() * skinTones.length)];
  const hairColor = ['#2C1810', '#4A3728', '#8B4513', '#D4A574', '#1A1A2E', '#C0392B'][Math.floor(random() * 6)];
  const hairStyle = HAIR_STYLES[Math.floor(random() * HAIR_STYLES.length)];
  const expression = EXPRESSIONS[Math.floor(random() * EXPRESSIONS.length)];
  const accessory = random() > 0.6;

  let hairPath = '';
  switch (hairStyle) {
    case 'short':
      hairPath = `<path d="M25 40 Q30 20 60 20 Q90 20 95 40 Q95 30 60 18 Q30 18 25 40Z" fill="${hairColor}"/>`;
      break;
    case 'long':
      hairPath = `<path d="M25 40 Q30 20 60 20 Q90 20 95 40 L98 75 Q95 80 90 75 L90 45 Q85 25 60 25 Q35 25 30 45 L30 75 Q25 80 22 75Z" fill="${hairColor}"/>`;
      break;
    case 'mohawk':
      hairPath = `<path d="M50 10 Q55 5 60 10 Q65 5 70 10 L72 25 Q65 20 55 20 Q50 20 48 25Z" fill="${hairColor}"/>`;
      break;
    case 'spiky':
      hairPath = `<path d="M25 38 L30 15 L40 30 L50 10 L60 28 L70 8 L80 30 L90 15 L95 38 Q90 20 60 18 Q30 20 25 38Z" fill="${hairColor}"/>`;
      break;
    case 'bald':
      hairPath = '';
      break;
  }

  let eyePath = '';
  switch (expression) {
    case 'happy':
      eyePath = `
        <circle cx="42" cy="48" r="4" fill="#1A1A2E"/>
        <circle cx="78" cy="48" r="4" fill="#1A1A2E"/>
        <path d="M48 65 Q60 75 72 65" stroke="#1A1A2E" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      `;
      break;
    case 'neutral':
      eyePath = `
        <circle cx="42" cy="48" r="4" fill="#1A1A2E"/>
        <circle cx="78" cy="48" r="4" fill="#1A1A2E"/>
        <line x1="50" y1="67" x2="70" y2="67" stroke="#1A1A2E" stroke-width="2.5" stroke-linecap="round"/>
      `;
      break;
    case 'cool':
      eyePath = `
        <rect x="32" y="44" width="22" height="9" rx="4" fill="#1A1A2E"/>
        <rect x="66" y="44" width="22" height="9" rx="4" fill="#1A1A2E"/>
        <path d="M50 66 Q60 72 70 66" stroke="#1A1A2E" stroke-width="2" fill="none" stroke-linecap="round"/>
      `;
      break;
    case 'wink':
      eyePath = `
        <circle cx="42" cy="48" r="4" fill="#1A1A2E"/>
        <path d="M72 48 Q78 44 84 48" stroke="#1A1A2E" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <path d="M48 65 Q60 75 72 65" stroke="#1A1A2E" stroke-width="2.5" fill="none" stroke-linecap="round"/>
      `;
      break;
    case 'surprised':
      eyePath = `
        <circle cx="42" cy="48" r="5" fill="#1A1A2E"/>
        <circle cx="78" cy="48" r="5" fill="#1A1A2E"/>
        <ellipse cx="60" cy="70" rx="6" ry="5" fill="#1A1A2E"/>
      `;
      break;
  }

  const accessoryPath = accessory
    ? `<circle cx="42" cy="48" r="10" stroke="#FFD700" stroke-width="1.5" fill="none" opacity="0.8"/>
       <circle cx="78" cy="48" r="10" stroke="#FFD700" stroke-width="1.5" fill="none" opacity="0.8"/>
       <line x1="52" y1="48" x2="68" y2="48" stroke="#FFD700" stroke-width="1.5" opacity="0.8"/>`
    : '';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}">
      <defs>
        <clipPath id="circle-${seed}">
          <circle cx="60" cy="60" r="58"/>
        </clipPath>
      </defs>
      <circle cx="60" cy="60" r="60" fill="${bgColor}"/>
      <g clip-path="url(#circle-${seed})">
        <!-- Body -->
        <ellipse cx="60" cy="115" rx="35" ry="25" fill="${AVATAR_COLORS[(Math.floor(random() * AVATAR_COLORS.length))]}"/>
        <!-- Head -->
        <ellipse cx="60" cy="55" rx="32" ry="35" fill="${skinColor}"/>
        <!-- Hair -->
        ${hairPath}
        <!-- Face -->
        ${eyePath}
        <!-- Accessory -->
        ${accessoryPath}
        <!-- Cheeks -->
        <circle cx="35" cy="58" r="5" fill="#FFB6C1" opacity="0.4"/>
        <circle cx="85" cy="58" r="5" fill="#FFB6C1" opacity="0.4"/>
      </g>
    </svg>
  `;

  return `data:image/svg+xml,${encodeURIComponent(svg.trim())}`;
}

export function getAvatarUrl(username: string): string {
  return generateAvatar(username);
}
