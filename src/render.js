// Renders a view into el. If rendering throws (for example the data is missing a field the page
// expects), the fallback view is shown instead, so the visitor never gets a blank or half-drawn page.
// Returns the view that is now on screen.
// After a new version is published, a tab opened earlier asks for page code that no longer exists.
export const isStaleChunk = (e) => /dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(String(e?.message ?? e));

export function renderView(view, el, r, data, fallback) {
  try {
    view.render(el, r, data);
    return view;
  } catch (e) {
    console.error(e);
    try { view.destroy?.(); } catch { /* the broken view may not have finished setting up */ }
    fallback.render(el, r);
    return fallback;
  }
}
