// Pointer input of the 3D atlas that runs without WebGL (tested in Node): which gestures count as a
// tap (select) and which meshes a tap may land on.

export const TAP_SLOP = 6; // px a pointer may wander and still count as a tap

// A gesture is everything from the first pointer going down to the last one coming up. It is a tap
// only if exactly one pointer took part, it was the primary button, and it never wandered further
// than `slop` from where it went down (dragging out and back is still a rotation).
export class TapTracker {
  constructor({ slop = TAP_SLOP } = {}) { this.slop = slop; this.pointers = new Map(); this.multi = false; this.spoiled = false; }
  down(e) {
    // A primary pointer starts a new gesture; also drops entries whose release we never saw.
    if (e.isPrimary || !this.pointers.size) { this.pointers.clear(); this.multi = false; this.spoiled = false; }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (this.pointers.size > 1) this.multi = true;
    if (e.button !== 0) this.spoiled = true; // right / middle click, pen barrel button
  }
  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > this.slop) this.spoiled = true;
    if (p.type === 'mouse' && (e.buttons & ~1)) this.spoiled = true; // another button chorded in
  }
  // True when this release completes a tap.
  up(e) {
    if (!this.pointers.has(e.pointerId)) return false;
    this.move(e);
    this.pointers.delete(e.pointerId);
    return !this.multi && !this.spoiled && !this.pointers.size;
  }
  cancel(e) { if (this.pointers.delete(e.pointerId)) this.spoiled = true; }
}

// Meshes a tap may land on, in order of preference: [undimmed meshes while focusing, solid meshes, skin].
export function pickCandidates(meshes, { focusing = false, isDim = () => false } = {}) {
  const solid = meshes.filter((m) => m.visible && m.userData.kind !== 'skin');
  const own = focusing ? solid.filter((m) => !isDim(m.userData)) : [];
  // A skin faded out with 皮肤轮廓 (or by focus and explode) must not catch clicks meant for what's inside.
  const skin = meshes.filter((m) => m.visible && m.userData.kind === 'skin' && m.material.uniforms.opacity.value >= SKIN_PICK_MIN);
  return [own, solid, skin];
}

// Opacity of the skin outline: the 皮肤轮廓 slider, faded further when another structure is in focus
// and as the model is exploded. Below SKIN_PICK_MIN it is effectively invisible.
export const SKIN_PICK_MIN = 0.05;
export const skinAlpha = (skin, dimmed, explode) => skin * (dimmed ? 0.22 : 1) * (1 - explode * 0.85);
