// Animation steps of the 3D atlas that run without WebGL (tested in Node).

const SNAP = 0.0005;

// One frame of the explode slider easing toward its target; with reduced motion it snaps.
export function stepExplode(current, target, dt, reduced = false) {
  if (reduced || Math.abs(current - target) <= SNAP) return target;
  const next = current + (target - current) * (1 - Math.exp(-dt * 9));
  return Math.abs(next - target) <= SNAP ? target : next;
}
