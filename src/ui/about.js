// about: the words of the family cards, opened by the (?) beside each family's name in the
// panel's Solid list. Owner: T00 (plans/T00-build.md, M6).
//
// PURPOSE: ABOUT[family id] is { title, text: [paragraphs], members: { solid id: { faces,
//          note } } } for each id of FAMILIES in src/contracts.js. `faces` opens with the
//          count of each kind of face; tests/unit/ui/about.test.mjs checks that the counts add
//          up to the planes src/core/solids.js gives the solid, and that the members are the
//          family's solids in the panel's order. The geometry and its history are public
//          mathematics, written for this card.
// USAGE:   import { ABOUT } from './about.js';
// VERSION HISTORY: 2026-12-13 first version (T00 M6).

export const ABOUT = {
  platonic: {
    title: 'Platonic solids',
    text: [
      'Convex solids whose faces are all one regular polygon, with the same number of faces meeting at every corner. There are exactly five; the last book of Euclid’s Elements proves that no others exist.',
      'They are named after Plato, whose Timaeus gives four of them to fire, earth, air and water and the fifth to the whole heaven.',
    ],
    members: {
      tetra: { faces: '4 triangles', note: 'three at each corner' },
      cube: { faces: '6 squares', note: 'three at each corner' },
      octa: { faces: '8 triangles', note: 'four at each corner' },
      dodeca: { faces: '12 pentagons', note: 'three at each corner' },
      icosa: { faces: '20 triangles', note: 'five at each corner' },
    },
  },
  archimedean: {
    title: 'Archimedean solids',
    text: [
      'Convex solids whose faces are regular polygons of two or more kinds, with every corner exactly alike. Leaving aside the endless families of prisms and antiprisms there are thirteen; four of them are here.',
      'Archimedes’ own account is lost. Pappus of Alexandria recorded that he had found them, and Kepler worked out the whole set again in 1619.',
    ],
    members: {
      cubocta: { faces: '8 triangles and 6 squares', note: 'every edge lies between a triangle and a square' },
      icosid: { faces: '20 triangles and 12 pentagons', note: 'every edge lies between a triangle and a pentagon' },
      trunci: { faces: '12 pentagons and 20 hexagons', note: 'the pattern of a football and of the carbon molecule C₆₀' },
      rhombc: { faces: '8 triangles and 18 squares', note: 'three squares and a triangle at each corner' },
    },
  },
  star: {
    title: 'Kepler–Poinsot solids',
    text: [
      'The regular star polyhedra. As in a Platonic solid every face is the same regular polygon and every corner is alike, but the faces are five-pointed stars or pass through one another, so the solid is not convex. There are four.',
      'Kepler described the two stellated dodecahedra in 1619; Louis Poinsot found the other two in 1809, and Augustin Cauchy proved in 1813 that there are no more. As lamps, their LEDs run along every ridge and valley of the surface you see.',
    ],
    members: {
      ssd: { faces: '12 pentagrams', note: 'five at each point' },
      gd: { faces: '12 pentagons', note: 'passing through one another, five at each corner' },
      gsd: { faces: '12 pentagrams', note: 'three at each point' },
      gi: { faces: '20 triangles', note: 'passing through one another, five at each corner' },
    },
  },
};
