// Every image on the site is rendered from the site's own 3D models by tools/render.html.

// Disease figure for a list/entry item from the API (figure is resolved at build time from content).
export const figureOf = (d) => ({ s: d.figure.structures[0], ids: d.figure.structures, sp: d.figure.species, sex: d.figure.sex });

// Reproductive plates: dog shown female, cat shown male, so both sexes appear across the atlas.
export const PLATE_SEX = { dog: 'female', cat: 'male' };

export const plateSrc = (sp, sys) => `/img/plates/${sp}-${sys}.webp`;
export const dxSrc = (id) => `/img/dx/${id}.webp`;
export const posterSrc = (sp) => `/img/poster-${sp}.webp`;
