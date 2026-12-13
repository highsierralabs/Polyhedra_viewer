// star-inside (R2 of Polyhedra Viewer): the way in and out of a star, as zoom-inside does it for the cube.
import { inAndOut } from './zoom-inside.case.mjs';

export const id = 'star-inside';
export const requirement = 'R2';
export const engines = ['chromium'];
export const timeoutMs = 120000;
export const description = 'zoom-inside on the great stellated dodecahedron, the star with the smallest central cell: outside the lit share is under 0.6 and the hook says outside; wheel notches in until the setting says inside, then the view is inside and the lit share at least 0.9; a drag turns the gaze and the view stays inside; notches out bring it outside with the lit share under 0.6.';

export async function run(ctx) {
  return inAndOut(ctx, 'gsd');
}
