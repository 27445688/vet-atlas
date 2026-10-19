// Spatial math of the 3D atlas that runs without WebGL (tested in Node): exploded-view offsets,
// the model's rest bounds, and the cut planes.
import { Box3, Plane, Vector3 } from 'three';

// Exploded view: hand-placed offsets so organs are pulled out toward the default (left-oblique) camera.
const EXPLODE_ID = {
  cerebrum: [0.1, 0.42, 0], cerebellum: [0.02, 0.48, 0], brainstem: [0.06, 0.34, 0], pituitary: [0.12, 0.3, 0],
  coronary: [0.14, -0.44, -0.58], pulmonaryArteries: [0.07, 0.0, -0.52], pulmonaryVeins: [0.07, 0.0, -0.52], ductus: [0.1, -0.2, -0.55],
  carotid: [0, 0, -0.16], forelimbVessels: [0, 0, -0.16], intercostal: [0, 0, -0.08], femoralVessels: [0, 0, -0.16], azygos: [0, 0, -0.1],
  celiac: [-0.04, -0.18, -0.82], mesenteric: [-0.14, -0.4, -0.6], portalVein: [-0.08, -0.3, -0.7], renalVessels: [-0.1, 0.42, -0.32],
  thoracicDuct: [0, 0.12, -0.2], deepLymphNodes: [0, -0.12, -0.3], thymus: [0.16, -0.12, -0.5], tonsils: [0.05, -0.1, -0.1],
  vagus: [0, 0, -0.25], recurrentLaryngeal: [0, 0, -0.25], phrenic: [0, 0, -0.25], sympatheticTrunk: [0, 0, -0.25], femoralNerve: [0, 0, -0.22], opticNerve: [0.1, 0.2, 0], facialNerve: [0.05, 0, -0.12],
  tongue: [0.06, -0.2, 0], softPalate: [0.04, -0.12, 0], nasalCavity: [0.2, 0.12, 0], salivaryGlands: [0.0, -0.1, -0.12], hyoid: [0.02, -0.18, 0], tympanicBulla: [-0.02, 0.15, -0.08], eye: [0.2, 0.08, -0.05], earCanal: [-0.02, 0.24, -0.05], teeth: [0.04, -0.14, 0],
  larynx: [0.14, -0.16, -0.2], thyroid: [0.06, -0.28, -0.34], trachea: [0.05, 0.05, -0.22], esophagus: [0, 0.2, -0.1],
  lungs: [0.0, 0.44, -0.46], heart: [0.14, -0.44, -0.58], aorta: [0, 0.02, -0.08], venaCava: [0, -0.06, -0.14], diaphragm: [-0.06, 0.05, -0.32],
  liver: [0.06, -0.16, -0.78], gallbladder: [0.02, -0.32, -0.98], stomach: [-0.08, 0.22, -0.88], spleen: [-0.04, -0.4, -0.98],
  pancreas: [-0.16, -0.06, -1.04], smallIntestine: [-0.16, -0.48, -0.62], cecum: [-0.16, -0.38, -0.92], colon: [-0.26, 0.06, -0.72],
  analSacs: [-0.26, -0.06, -0.24], kidneys: [-0.1, 0.42, -0.32], adrenals: [0.0, 0.55, -0.46], ureters: [-0.1, 0.26, -0.26],
  bladder: [-0.22, -0.36, -0.46], urethra: [-0.22, -0.22, -0.3], prostate: [-0.3, -0.3, -0.5], testes: [-0.3, -0.42, -0.3],
  penis: [-0.2, -0.5, -0.3], ovaries: [-0.2, 0.3, -0.55], uterus: [-0.3, -0.12, -0.6], mammary: [0, -0.26, 0],
  spinalCord: [0, 0.3, 0], brachialPlexus: [0, 0, -0.22], sciatic: [0, 0, -0.22], jugular: [0, 0, -0.16], cephalic: [0, 0, -0.16],
  saphenous: [0, 0, -0.16], lymphNodes: [0, -0.1, -0.22],
};

// Full (100 %) explode offset of a structure; the cat is smaller, so its parts travel a little less.
export function explodeOffset(id, species) {
  return new Vector3(...(EXPLODE_ID[id] || [0, 0, 0])).multiplyScalar(species === 'cat' ? 0.9 : 1);
}

// Box around the model at rest, in the parent's space. Ignores where the explode slider has pushed
// the parts, so framing and cut positions don't depend on the explode value. Skin is left out.
export function restBounds(meshes) {
  const box = new Box3(), part = new Box3();
  for (const m of meshes) {
    if (m.userData.kind === 'skin') continue;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    part.copy(m.geometry.boundingBox);
    if (m.parent) { m.parent.updateWorldMatrix(true, false); part.applyMatrix4(m.parent.matrixWorld); }
    box.union(part);
  }
  return box;
}

// The cut plane in model space. Kept side: distanceToPoint >= 0.
export function cutPlane(mode, value, center, target = new Plane()) {
  if (mode === 'sagittal') target.set(new Vector3(0, 0, 1), -(value * 0.32));
  else if (mode === 'transverse') target.set(new Vector3(-1, 0, 0), center.x + value * 0.9);
  else if (mode === 'dorsal') target.set(new Vector3(0, -1, 0), center.y + value * 0.4);
  return target;
}

// The plane one mesh is clipped by, given its current explode offset: the base plane moved with the
// mesh, so the cut passes through each organ at the same anatomical place however far it is pulled out.
export function meshCutPlane(base, offset, target = new Plane()) {
  return target.copy(base).translate(offset);
}

// A part whose bounding sphere lies wholly on the cut-away side of its plane is not drawn at all.
export const cutAway = (plane, center, radius) => plane.distanceToPoint(center) < -radius;
