const dimensions = {
  'ces-island': [1536, 1024],
  'character-mongol-rider': [1254, 1254],
  'character-scholar': [1254, 1254],
  'character-student-reading': [1254, 1254],
  'chinese_history_decorative_elements': [1254, 1254],
  'chinese_inventions_workshop_adventure': [1254, 1254],
  'english-island': [1254, 1254],
  'five-dynasties-island': [1536, 1024],
  'history-island': [1448, 1086],
  'history-level-11': [1448, 1086],
  'history-level-12': [1536, 1024],
  'imperial_government_district_in_motion': [1254, 1254],
  'korean-island': [1536, 1024],
  'mongolian_grasslands_adventure': [1254, 1254],
  'multicultural_silk_road_marketplace': [1254, 1254],
  'prop-bronze-ding': [1254, 1254],
  'prop-great-wall': [1254, 1254],
  'prop-junk': [1254, 1254],
  'prop-market-stall': [1254, 1254],
  'prop-palace': [1254, 1254],
  'prop-pavilion': [1254, 1254],
  'prop-terracotta-and-ding': [1254, 1254],
  'science-island': [1254, 1254],
  'song-island': [1536, 1024],
  'tang-island': [1536, 1024],
  'world-map': [1672, 941],
  'yuan-island': [1536, 1024],
  'yuan_festival_celebration_spectacular': [1254, 1254],
  'yuan_imperial_palace_celebration': [1254, 1254],
};

const imagePath = (name, width) => `./assets/responsive/${name}-${width}.webp`;
const widths = name => name === 'world-map' ? [836, 1672] : [320, 1040];

export const artworkFiles = [
  './assets/responsive/quest-icon.webp',
  ...Object.keys(dimensions).flatMap(name => widths(name).map(width => imagePath(name, width))),
];

export function illustration(name, { alt = '', sizes = '100vw', lazy = false, priority = false } = {}) {
  const [width, height] = dimensions[name];
  const [small, large] = widths(name);
  return `<img src="${imagePath(name, large)}" srcset="${imagePath(name, small)} ${small}w, ${imagePath(name, large)} ${large}w"
    sizes="${sizes}" width="${width}" height="${height}" alt="${alt}" decoding="async"
    ${lazy ? 'loading="lazy"' : ''} ${priority ? 'fetchpriority="high"' : ''}>`;
}
