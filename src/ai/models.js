// The model picker: one <optgroup> per platform, in the order the platforms first appear.
import { esc } from '../util.js';

// needVision (the case has photos): models that can't see are greyed out and say so.
export function modelOptions(models, selected, { needVision = false } = {}) {
  const option = (m) => {
    const off = needVision && !m.vision;
    return `<option value="${esc(m.id)}"${m.id === selected ? ' selected' : ''}${off ? ' disabled' : ''}>${esc(m.label)}${off ? '（不能看图片）' : ''}</option>`;
  };
  if (!models.every((m) => m.group)) return models.map(option).join('');
  const groups = [...new Set(models.map((m) => m.group))];
  return groups.map((g) => `<optgroup label="${esc(g)}">${models.filter((m) => m.group === g).map(option).join('')}</optgroup>`).join('');
}

// The model to use for a case with photos: the current one if it can see them, else the first that can.
export const visionDefault = (models, current) => (models.find((m) => m.id === current)?.vision ? current : models.find((m) => m.vision)?.id ?? null);
