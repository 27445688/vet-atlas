// The model picker: one <optgroup> per platform, in the order the platforms first appear.
import { esc } from '../util.js';

export function modelOptions(models, selected) {
  const option = (m) => `<option value="${esc(m.id)}"${m.id === selected ? ' selected' : ''}>${esc(m.label)}</option>`;
  if (!models.every((m) => m.group)) return models.map(option).join('');
  const groups = [...new Set(models.map((m) => m.group))];
  return groups.map((g) => `<optgroup label="${esc(g)}">${models.filter((m) => m.group === g).map(option).join('')}</optgroup>`).join('');
}
