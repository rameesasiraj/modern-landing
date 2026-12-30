'use client';

/**
 * Palm Springs by Nakheel: scroll-flown 3D landing page.
 *
 * How the hero works: every picture has a matching "-depth.webp" map. WebGL2 pushes
 * the picture out into a real 3D surface and flies a camera through it, so near palms
 * slide past while the horizon stays put. Scrolling moves the camera forward. On
 * the building stage a villa rises from bare ground as real 3D blocks that finish as the
 * photo, and then its glass doors slide open. Below the hero, text and pictures move in 3D.
 * No extra npm packages are needed.
 *
 * Images live in  public/the-palm-springs/
 * Note: `position: sticky` stops working if a parent has `overflow: hidden`.
 *       Use `overflow-x: clip` on body or wrappers instead.
 */

import Image from 'next/image';
import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type RefObject } from 'react';

/* ------------------------------------------------------------------ */
/* Settings to fill in                                                 */
/* ------------------------------------------------------------------ */

/** POST endpoint that receives the enquiry as JSON, e.g. https://api.yoursite.com/api/consultation/ */
const ENQUIRY_API = process.env.NEXT_PUBLIC_PALMS_ENQUIRY_API ?? '';
/** Digits only with country code, e.g. 9715XXXXXXXX. Leave empty to hide the WhatsApp button. */
const WHATSAPP = process.env.NEXT_PUBLIC_PALMS_WHATSAPP ?? '';

const IMG = '/the-palm-springs';
/** Scroll length of each scene, in screen heights. Higher = slower flight. */
const SCENE_LENGTH = 1.5;

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

export type Faq = { q: string; a: string };

type Scene = {
  id: string;
  label: string;
  title: string;
  text: string;
  alt: string;
  /** Point the camera flies towards, 0 to 1 from the top left of the picture. */
  focus: [number, number];
  /** Camera travel: start and end. The nearest ground sits at 1. A larger start than end pulls back. */
  travel: [number, number];
  /** Depth of the furthest point. */
  far: number;
  /** Sideways and vertical drift at the start of the shot. */
  drift: [number, number];
  /** True for the villa shot: the glass doors open and the camera goes in. */
  door?: boolean;
  /** True for the empty plot, where the villa is built. Must come right before the door scene. */
  build?: boolean;
  /** True for the opening shot, which carries the main heading and the clouds. */
  opening?: boolean;
  /** Picture to use, when it differs from the id. */
  image?: string;
  /** True when the flight goes back the way it came. */
  back?: boolean;
  /** Scroll length compared with a normal scene. */
  length?: number;
};

const SCENES: Scene[] = [
  {
    id: 'coast',
    label: 'Coast',
    title: 'Palm Springs by Nakheel',
    text: 'Near Palm Jebel Ali. From AED 3.8M, with a 60/40 payment plan and handover in October 2030.',
    alt: 'Aerial view over Palm Springs homes towards the palm-shaped island at sunset',
    focus: [0.43, 0.41],
    travel: [0.02, 0.74],
    far: 8,
    drift: [-0.22, 0.12],
    opening: true,
  },
  {
    id: 'lagoon',
    label: 'Club',
    title: 'Mornings by the water',
    text: 'Thousand Palms Country Club brings dining, wellness and a beach pool together.',
    alt: 'Lagoon pool with loungers and cabanas, surrounded by palms and homes',
    focus: [0.36, 0.42],
    travel: [0, 0.62],
    far: 3.6,
    drift: [-0.24, 0.08],
  },
  {
    id: 'site',
    label: 'Construction',
    title: 'From plain ground to your villa',
    text: 'An illustration of the building stages, not live progress from the site.',
    alt: 'Plain ground under a clear sky before building work',
    focus: [0.3067, 0.622],
    travel: [0.2, 0],
    far: 6,
    drift: [0.42, 0.14],
    build: true,
    length: 3,
  },
  {
    id: 'villa',
    label: 'Your villa',
    title: 'Come in, the doors are open',
    text: 'Rancho villas have four or five bedrooms. Keep scrolling to go inside.',
    alt: 'Two-storey villa with a balcony, garden and swimming pool between palm trees',
    focus: [0.3067, 0.622],
    travel: [0, 1.74],
    far: 6,
    drift: [-0.12, 0.05],
    door: true,
  },
  {
    id: 'living',
    label: 'Living',
    title: 'Light from both sides',
    text: 'Panoramic windows and sliding doors open the living space onto a private courtyard.',
    alt: 'Open living room with cream sofas, marble table, dining area and kitchen',
    focus: [0.6, 0.47],
    travel: [0.05, 0.8],
    far: 4,
    drift: [-0.18, 0.03],
  },
  {
    id: 'bedroom',
    label: 'Bedroom',
    title: 'Wake up to the palms',
    text: 'Floor-to-ceiling doors open the bedroom onto a balcony.',
    alt: 'Bedroom with rust armchair and balcony looking over palms and homes',
    focus: [0.37, 0.5],
    travel: [0.05, 0.82],
    far: 4,
    drift: [0.2, 0.03],
  },
  {
    id: 'suite',
    label: 'Balcony',
    title: 'Coffee goes outside',
    text: 'A second bedroom, with its own shaded place to sit.',
    alt: 'Second bedroom with abstract artwork and a balcony beside the bed',
    focus: [0.33, 0.52],
    travel: [0.05, 0.78],
    far: 4,
    drift: [-0.2, 0.02],
  },
  // The way back: out through the living room, out of the villa, then up through the clouds.
  // Each one is its own earlier shot played backwards, so focus, travel and drift must match it.
  {
    id: 'living-back',
    image: 'living',
    label: 'Living',
    title: '',
    text: '',
    alt: 'Open living room on the way back out',
    focus: [0.6, 0.47],
    travel: [0.05, 0.8],
    far: 4,
    drift: [-0.18, 0.03],
    back: true,
  },
  {
    id: 'villa-back',
    image: 'villa',
    label: 'Your villa',
    title: 'Now see where you will live',
    text: 'Step back outside, then rise above the palms.',
    alt: 'The villa seen from the garden again, before the drone climbs',
    focus: [0.3067, 0.622],
    travel: [0, 1.74],
    far: 6,
    drift: [-0.12, 0.05],
    door: true,
    back: true,
    length: 2,
  },
  {
    id: 'community',
    label: 'Aerial',
    title: 'All of Palm Springs, from above',
    text: '15 neighbourhoods across 382 hectares, with Canyon Park running through the middle.',
    alt: 'Drone view over the whole Palm Springs community at sunset, with Palm Jebel Ali and the sea behind it',
    focus: [0.56, 0.42],
    // Starts low over the homes and climbs until the whole community is in view
    travel: [0.74, -0.36],
    far: 8,
    drift: [0.3, -0.1],
    length: 1.8,
  },
];

/** Building stages shown during the construction scene, and when each one starts (0 to 1). */
const STAGES = [
  { name: 'Plain ground', from: 0 },
  { name: 'Frame', from: 0.05 },
  { name: 'Walls', from: 0.44 },
  { name: 'Finishes', from: 0.66 },
  { name: 'Pool and garden', from: 0.83 },
];

const FACTS = [
  { value: '382', label: 'hectares' },
  { value: '30%+', label: 'open space' },
  { value: '35 km', label: 'of cycling and jogging tracks' },
  { value: '15', label: 'neighbourhoods' },
];

const HOMES = [
  { id: 'a3', name: '3-bedroom townhouse', family: 'Aliso', floors: 'Ground + 1', area: 2328.6, plot: 2178, price: 3_800_000 },
  { id: 'a4', name: '4-bedroom townhouse', family: 'Aliso', floors: 'Ground + 1', area: 2672, plot: 3268.7, price: 4_600_000 },
  { id: 'a4c', name: '4-bedroom townhouse, three floors', family: 'Aliso', floors: 'Ground + 2', area: 3115.4, plot: 3434.8, price: 5_200_000 },
  { id: 'r4', name: '4-bedroom villa', family: 'Rancho', floors: 'Ground + 2', area: 4041.4, plot: 5157.7, price: 7_000_000 },
  { id: 'r5', name: '5-bedroom villa', family: 'Rancho', floors: 'Ground + 2', area: 4921.4, plot: 6064.5, price: 8_900_000 },
];

const PLAN = [
  { name: 'Down payment', when: 'On booking', pct: 10 },
  { name: '1st instalment', when: 'April 2027', pct: 10 },
  { name: '2nd instalment', when: 'September 2027', pct: 10 },
  { name: '3rd instalment', when: 'February 2028', pct: 10 },
  { name: '4th instalment', when: 'July 2028', pct: 10 },
  { name: '5th instalment', when: 'December 2028', pct: 5 },
  { name: '6th instalment', when: 'May 2029', pct: 5 },
  { name: 'Handover', when: 'October 2030 (estimated)', pct: 40 },
];

const PLACES = [
  { name: 'Palm Jebel Ali', min: 14 },
  { name: 'Bluewaters Island', min: 20 },
  { name: 'DWC Airport', min: 23 },
  { name: 'Palm Jumeirah', min: 25 },
  { name: 'Burj Al Arab', min: 30 },
];

const DESTINATIONS = [
  {
    name: 'Canyon Park',
    image: 'canyon',
    alt: 'Garden paths, flower beds and a pool between palm trees',
    text: 'The green centre of the community. Paths run through sensory gardens, beside waterways and across open lawns.',
  },
  {
    name: 'Thousand Palms Country Club',
    image: 'lagoon',
    alt: 'Large pool with loungers and cabanas beside the club buildings',
    text: 'Restaurants, a gym, an event lawn, a beach pool with a sand beach, a kids’ pool and a splash pad.',
  },
  {
    name: 'Silver Spur Racquet Club',
    image: 'courts',
    alt: 'Two players at the net of a clay tennis court',
    text: 'Racquet courts, a gym and a pool, for training or trying a new sport.',
  },
];

const AMENITIES = [
  { name: 'Water', items: 'Beach pool, lap pool, kids’ pools, splash pads' },
  { name: 'Fitness', items: 'Gyms, wellness centres, fitness studios, lounges' },
  { name: 'Sport', items: 'Racquet and sports courts, cycling and jogging tracks' },
  { name: 'Social', items: 'Restaurants, courtyards, event lawn, multipurpose spaces' },
  { name: 'Family', items: 'Play areas, play parks, adventure oasis, nature centre' },
  { name: 'Daily life', items: 'Schools, mosques, a hospital and shopping centres' },
];

const NAKHEEL = [
  { name: 'Palm Jumeirah', text: 'The original palm island, with villa fronds, resorts and the crescent.' },
  { name: 'Palm Jebel Ali', text: 'Seven islands and sixteen fronds, with over 90 km of beachfront. Under construction.' },
  { name: 'Dubai Islands', text: 'Islands off Deira with beaches, marinas and new homes. Under construction.' },
  { name: 'Jumeirah Park, Jumeirah Islands and Al Furjan', text: 'Established family communities, already lived in.' },
];

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });

/* ------------------------------------------------------------------ */
/* WebGL: turns picture + depth map into a surface the camera flies in */
/* ------------------------------------------------------------------ */

const VERT = `#version 300 es
precision highp float;
in vec2 g;
uniform sampler2D uDepth;
uniform vec3 uCam;      // x, y, forward travel
uniform vec2 uFocus;    // -1..1, y up
uniform vec2 uScale;    // screen scale
uniform vec2 uShift;    // screen offset
uniform float uAspect, uFar;
out vec2 vUv; out float vD; out float vW;
const float T = 0.55;
void main() {
  vec2 uv = g * 1.4 - 0.2;             // extra margin, mirrored, hides picture edges
  float d = textureLod(uDepth, uv, 0.0).r;
  float z = 1.0 / mix(1.0 / uFar, 1.0, d);
  vec2 k = vec2(uAspect * T, T);
  vec2 p = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0) * k * z;
  p -= uFocus * k * uCam.z + uCam.xy;
  float w = z - uCam.z;
  vec2 c = p * uScale / T + uShift * w;
  const float n = 0.03, f = 20.0;
  gl_Position = vec4(c, ((f + n) * w - 2.0 * f * n) / (f - n), w);
  vUv = uv; vD = d; vW = w;
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv; in float vD; in float vW;
uniform sampler2D uImg;
uniform float uOut;     // 0 = solid, 1 = gone
uniform float uDoor;    // 1 = this scene has the villa doors
uniform float uGarden;  // 0 to 1 while the pool and garden are laid, otherwise -1
uniform float uBlur;
uniform float uFade;    // overall strength
out vec4 o;
void main() {
  vec3 col = texture(uImg, vUv, uBlur).rgb;
  float a;
  if (uDoor > 0.5) {
    // Two glass panels on the ground floor, in the photo's own pixels (1376 x 768)
    vec2 p = vUv * vec2(1376.0, 768.0);
    const float L = 354.0, M = 422.0, R = 491.0;
    float slide = smoothstep(0.0, 0.62, uOut) * 66.0;
    a = 1.0;
    if (p.x > L && p.x < R && p.y > 434.0 && p.y < 534.0) {
      bool left = p.x < M;
      float from = left ? p.x + slide : p.x - slide;
      if (left ? from < M : from > M) {
        col = texture(uImg, vec2(from, p.y) / vec2(1376.0, 768.0), uBlur).rgb;
        col = mix(col, vec3(0.2, 0.17, 0.14), (1.0 - smoothstep(1.0, 1.8, abs(from - M))) * smoothstep(0.0, 0.05, uOut));
      } else a = smoothstep(522.0, 534.0, p.y);   // the terrace furniture stays in front
    }
    a *= 1.0 - smoothstep(0.7, 1.0, uOut);
  } else {
    // Distance clears first, so the next place appears behind the trees flying past
    float k = uOut * 1.45;
    a = uOut <= 0.0 ? 1.0 : smoothstep(k - 0.45, k, vD + 0.001);
  }
  a *= smoothstep(0.03, 0.12, vW) * uFade;
  if (uGarden >= 0.0) {
    vec2 g = vUv * vec2(1376.0, 768.0);
    // Pool and lawn spread from the left, trees rise from the ground. The villa is already there.
    float lawn = 1.0 - smoothstep(uGarden * 1800.0 - 160.0, uGarden * 1800.0, g.x + (g.y - 660.0) * 0.5);
    float each = 90.0 * sin(g.x * 0.021) + 50.0 * sin(g.x * 0.057 + 1.0);
    float tree = 1.0 - smoothstep(uGarden * 860.0 - 200.0, uGarden * 860.0 - 120.0, 575.0 - g.y + each);
    float house = step(243.0, g.x) * step(g.x, 933.0) * step(171.0, g.y) * step(g.y, 573.0);
    float side = step(866.0, g.x) * step(440.0, g.y);
    a *= mix(tree * (1.0 - house), lawn, max(smoothstep(571.0, 575.0, g.y), house * side));
  }
  o = vec4(col * a, a);
}`;

/* Flat cards standing in the 3D space: clouds */
const CARD_VERT = `#version 300 es
precision highp float;
in vec2 g;
uniform vec3 uPos;      // centre, and distance from the camera start
uniform vec2 uSize;     // half width, half height
uniform vec3 uCam;
uniform vec2 uFocus, uScale, uShift;
uniform float uAspect;
out vec2 vUv; out float vW;
const float T = 0.55;
void main() {
  vec2 k = vec2(uAspect * T, T);
  vec2 p = uPos.xy + vec2(g.x * 2.0 - 1.0, 1.0 - g.y * 2.0) * uSize;
  p -= uFocus * k * uCam.z + uCam.xy;
  float w = uPos.z - uCam.z;
  vec2 c = p * uScale / T + uShift * w;
  const float n = 0.03, f = 20.0;
  gl_Position = vec4(c, ((f + n) * w - 2.0 * f * n) / (f - n), w);
  vUv = g; vW = w;
}`;

const CARD_FRAG = `#version 300 es
precision highp float;
in vec2 vUv; in float vW;
uniform sampler2D uImg;
uniform vec3 uTop, uBottom;
uniform float uAlpha;
out vec4 o;
void main() {
  float a = texture(uImg, vUv).a * uAlpha * smoothstep(0.03, 0.14, vW);
  o = vec4(mix(uTop, uBottom, smoothstep(0.2, 0.8, vUv.y)) * a, a);
}`;

/* Building blocks. Each one is a box whose front face shows its own part of the villa photo. */
const BLOCK_VERT = `#version 300 es
precision highp float;
in vec3 c;               // corner of a unit box, z = 0 is the front
in vec3 n;
uniform vec4 uRect;      // left, top, right, bottom in photo pixels
uniform vec3 uGrow;      // part built so far: from the left, from the bottom, then sideways offset
uniform vec4 uBox;       // front offset, thickness, vertical offset, fly-in distance
uniform vec3 uCam;
uniform vec2 uFocus, uScale, uShift;
uniform float uAspect, uPlane;
out vec2 vPx; out vec3 vN; out float vW;
const float T = 0.55;
void main() {
  vec2 px = vec2(mix(uRect.x, mix(uRect.x, uRect.z, uGrow.x), c.x), mix(uRect.w, mix(uRect.w, uRect.y, uGrow.y), 1.0 - c.y));
  vPx = px;
  vec2 q = px + vec2(uGrow.z, uBox.z);
  vec2 k = vec2(uAspect * T, T);
  vec2 p = vec2(q.x / 688.0 - 1.0, 1.0 - q.y / 384.0) * k * uPlane;
  float z = uPlane + uBox.x + c.z * uBox.y - uBox.w;
  p -= uFocus * k * uCam.z + uCam.xy;
  float w = z - uCam.z;
  vec2 s = p * uScale / T + uShift * w;
  const float a = 0.03, f = 20.0;
  gl_Position = vec4(s, ((f + a) * w - 2.0 * f * a) / (f - a), w);
  vN = n; vW = w;
}`;

const BLOCK_FRAG = `#version 300 es
precision highp float;
in vec2 vPx; in vec3 vN; in float vW;
uniform sampler2D uImg;
uniform float uKind;     // 0 concrete, 1 blockwork, 2 steel, 3 photo
uniform float uPaint;    // height of the finished surface, in photo pixels
uniform float uAlpha;
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float light = vN.z < -0.5 ? 1.0 : (vN.y > 0.5 ? 1.12 : (vN.y < -0.5 ? 0.5 : (vN.x > 0.5 ? 0.62 : 0.78)));
  vec3 raw = vec3(0.68, 0.665, 0.64) * (0.95 + 0.07 * hash(floor(vPx / 3.5)));
  if (uKind > 0.5 && uKind < 1.5) {
    float row = floor(vPx.y / 9.0);
    vec2 cell = vec2(vPx.x / 20.0 + 0.5 * mod(row, 2.0), vPx.y / 9.0);
    vec2 e = min(fract(cell), 1.0 - fract(cell)) * vec2(20.0, 9.0);
    float joint = 1.0 - smoothstep(0.35, 1.05, min(e.x, e.y));
    raw = mix(vec3(0.72, 0.7, 0.66) * (0.9 + 0.16 * hash(floor(cell))), vec3(0.5, 0.485, 0.46), joint);
  }
  if (uKind > 1.5) raw = vec3(0.83, 0.63, 0.12);
  vec3 photo = texture(uImg, vPx / vec2(1376.0, 768.0)).rgb;
  float done = uKind > 2.5 ? 1.0 : (uKind > 1.5 ? 0.0 : smoothstep(-3.0, 3.0, vPx.y - uPaint));
  vec3 col = mix(raw, photo, done) * light;
  if (uKind < 1.5) col += vec3(1.0, 0.75, 0.15) * 0.55 * exp(-pow((vPx.y - uPaint) / 3.5, 2.0)) * step(uPaint, 578.0);
  float a = uAlpha * smoothstep(0.03, 0.14, vW);
  o = vec4(col * a, a);
}`;

/** Distance of the villa front from the camera start. Matches villa-depth.webp. */
const VILLA_PLANE = 1 / (0.58 / 6 + 0.42);
/** Where the middle of the villa sits in the photo, from its centre. */
const VILLA_MIDDLE = -0.146;

type Block = {
  /** Left, top, right, bottom in photo pixels (1376 x 768). */
  rect: [number, number, number, number];
  kind: 'concrete' | 'wall' | 'steel' | 'photo';
  /** When it starts and is complete, 0 to 1. */
  time: [number, number];
  front?: number;
  depth: number;
  /** How it arrives: rises from the ground, is laid from the left, or flies in towards the building. */
  how: 'rise' | 'lay' | 'fly';
  /** When it is taken away again (scaffolding, crane). */
  until?: number;
};

const column = (x: number, top: number, bottom: number, a: number, b: number): Block[] =>
  [0.03, 0.36].map((front) => ({
    rect: [x, top, x + 10, bottom], kind: 'concrete', time: [a, b], front, depth: 0.03, how: 'rise',
  }));
const pole = (rect: Block['rect'], a: number, how: Block['how'] = 'rise'): Block => ({
  rect, kind: 'steel', time: [a, a + 0.12], front: -0.075, depth: 0.006, how, until: 0.77,
});
const wall = (rect: Block['rect'], a: number, b: number, depth = 0.4, how: Block['how'] = 'rise'): Block => ({
  rect, kind: 'wall', time: [a, b], depth, how,
});
const glass = (rect: Block['rect'], a: number): Block => ({ rect, kind: 'photo', time: [a, a + 0.1], depth: 0.01, how: 'fly' });
const GRID = [252, 340, 480, 600, 700, 806, 914];

const BLOCKS: Block[] = [
  // Tower crane, behind the plot
  { rect: [742, 92, 749, 548], kind: 'steel', time: [0.02, 0.12], front: 0.5, depth: 0.02, how: 'rise', until: 0.86 },
  { rect: [300, 104, 880, 110], kind: 'steel', time: [0.09, 0.18], front: 0.5, depth: 0.02, how: 'lay', until: 0.84 },
  { rect: [846, 110, 872, 130], kind: 'concrete', time: [0.15, 0.18], front: 0.5, depth: 0.05, how: 'rise', until: 0.78 },
  // Foundation, first floor and roof
  { rect: [245, 566, 931, 575], kind: 'concrete', time: [0.03, 0.13], front: 0, depth: 0.42, how: 'lay' },
  { rect: [246, 412, 930, 424], kind: 'concrete', time: [0.2, 0.29], front: 0.01, depth: 0.42, how: 'lay' },
  { rect: [246, 172, 930, 182], kind: 'concrete', time: [0.38, 0.47], front: 0.01, depth: 0.42, how: 'lay' },
  // Columns
  ...GRID.flatMap((x, i) => column(x, 422, 567, 0.1 + i * 0.008, 0.2 + i * 0.008)),
  ...GRID.flatMap((x, i) => column(x, 180, 413, 0.28 + i * 0.008, 0.37 + i * 0.008)),
  // Scaffolding
  ...[238, 337, 436, 535, 634, 733, 832, 935].map((x) => pole([x, 150, x + 3, 574], 0.38)),
  ...[498, 420, 342, 264, 186].map((y) => pole([238, y, 938, y + 3], 0.42, 'lay')),
  // Ground floor walls, with openings left for the glass
  wall([245, 424, 303, 574], 0.45, 0.55),
  wall([873, 424, 932, 574], 0.46, 0.56),
  wall([570, 432, 600, 566], 0.48, 0.57, 0.3),
  wall([690, 432, 762, 566], 0.48, 0.57, 0.3),
  // Balcony front, side walls and roof
  wall([245, 381, 932, 426], 0.54, 0.6, 0.4, 'lay'),
  wall([245, 246, 303, 382], 0.57, 0.64),
  wall([875, 246, 932, 382], 0.57, 0.64),
  wall([472, 246, 488, 382], 0.57, 0.64, 0.3),
  wall([684, 246, 698, 382], 0.57, 0.64, 0.3),
  wall([245, 171, 932, 247], 0.61, 0.68, 0.4, 'lay'),
  // Glass, timber and railings
  glass([302, 245, 473, 382], 0.72),
  glass([487, 245, 685, 382], 0.735),
  glass([697, 245, 876, 382], 0.75),
  glass([302, 423, 413, 574], 0.75),
  glass([412, 423, 492, 574], 0.765),
  glass([491, 423, 600, 574], 0.78),
  glass([599, 423, 691, 574], 0.795),
  glass([690, 423, 763, 574], 0.81),
  glass([762, 423, 874, 574], 0.825),
];
const KINDS = { concrete: 0, wall: 1, steel: 2, photo: 3 } as const;

/** Clouds in the opening shot: x and y on screen (-1 to 1), distance, size, strength, and how much is there from the start. */
const CLOUDS = [
  { x: -1.0, y: 0.62, z: 0.95, size: 0.62, a: 0.75, early: 0.75 },
  { x: 1.05, y: -0.1, z: 0.82, size: 0.5, a: 0.8, early: 0.4 },
  { x: -0.55, y: -0.35, z: 0.9, size: 0.5, a: 0.9, early: 0 },
  { x: 0.45, y: 0.1, z: 1.0, size: 0.62, a: 0.95, early: 0 },
  { x: -0.1, y: 0.35, z: 1.08, size: 0.7, a: 0.95, early: 0 },
  { x: 0.15, y: -0.45, z: 1.16, size: 0.75, a: 0.95, early: 0 },
];

/** Clouds the drone climbs through between the villa and the view from above. Bigger speed means closer. */
const VEIL = [
  { x: 0, y: 0, size: 4.2, speed: 0 },
  { x: 0.3, y: 0.2, size: 3.6, speed: 0.4 },
  { x: -0.4, y: -0.2, size: 3.4, speed: 0.7 },
  { x: -0.8, y: 0.5, size: 1.5, speed: 2.2 },
  { x: 0.8, y: 0.3, size: 1.6, speed: 2.8 },
  { x: 0.1, y: -0.5, size: 1.8, speed: 3.2 },
  { x: -0.5, y: -0.8, size: 1.4, speed: 3.8 },
  { x: 0.6, y: -0.9, size: 1.5, speed: 4.4 },
];

/** Part of each scene before the next one starts to show. */
const HOLD = 0.62;
const GRID_X = 220;
const GRID_Y = 150;

const picture = (s: Scene) => s.image ?? s.id;

type Tex = { img: WebGLTexture; depth: WebGLTexture; aspect: number };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new window.Image();
    im.decoding = 'async';
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`Could not load ${src}`));
    im.src = src;
  });
}

function createFlight(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.bindAttribLocation(prog, 0, 'g');
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('Palm Springs hero:', gl.getProgramInfoLog(prog));
    return null;
  }
  gl.useProgram(prog);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const loc = {
    depth: u('uDepth'), img: u('uImg'), cam: u('uCam'), focus: u('uFocus'), scale: u('uScale'), shift: u('uShift'),
    aspect: u('uAspect'), far: u('uFar'), out: u('uOut'), fade: u('uFade'), garden: u('uGarden'), door: u('uDoor'), blur: u('uBlur'),
  };
  const cards = gl.createProgram()!;
  gl.bindAttribLocation(cards, 0, 'g');
  gl.attachShader(cards, compile(gl.VERTEX_SHADER, CARD_VERT));
  gl.attachShader(cards, compile(gl.FRAGMENT_SHADER, CARD_FRAG));
  gl.linkProgram(cards);
  if (!gl.getProgramParameter(cards, gl.LINK_STATUS)) {
    console.error('Palm Springs hero:', gl.getProgramInfoLog(cards));
    return null;
  }
  const c = (n: string) => gl.getUniformLocation(cards, n);
  const card = {
    pos: c('uPos'), size: c('uSize'), cam: c('uCam'), focus: c('uFocus'), scale: c('uScale'), shift: c('uShift'),
    aspect: c('uAspect'), top: c('uTop'), bottom: c('uBottom'), alpha: c('uAlpha'),
  };
  const blocks = gl.createProgram()!;
  gl.bindAttribLocation(blocks, 0, 'c');
  gl.bindAttribLocation(blocks, 1, 'n');
  gl.attachShader(blocks, compile(gl.VERTEX_SHADER, BLOCK_VERT));
  gl.attachShader(blocks, compile(gl.FRAGMENT_SHADER, BLOCK_FRAG));
  gl.linkProgram(blocks);
  if (!gl.getProgramParameter(blocks, gl.LINK_STATUS)) {
    console.error('Palm Springs hero:', gl.getProgramInfoLog(blocks));
    return null;
  }
  const b = (n: string) => gl.getUniformLocation(blocks, n);
  const block = {
    rect: b('uRect'), grow: b('uGrow'), box: b('uBox'), cam: b('uCam'), focus: b('uFocus'), scale: b('uScale'), shift: b('uShift'),
    aspect: b('uAspect'), plane: b('uPlane'), kind: b('uKind'), paint: b('uPaint'), alpha: b('uAlpha'),
  };
  gl.uniform1i(loc.img, 0);
  gl.uniform1i(loc.depth, 1);

  const verts = new Float32Array((GRID_X + 1) * (GRID_Y + 1) * 2);
  for (let y = 0, i = 0; y <= GRID_Y; y++)
    for (let x = 0; x <= GRID_X; x++) {
      verts[i++] = x / GRID_X;
      verts[i++] = y / GRID_Y;
    }
  const idx = new Uint16Array(GRID_X * GRID_Y * 6);
  for (let y = 0, i = 0; y < GRID_Y; y++)
    for (let x = 0; x < GRID_X; x++) {
      const a = y * (GRID_X + 1) + x;
      const b = a + GRID_X + 1;
      idx.set([a, b, a + 1, a + 1, b, b + 1], i);
      i += 6;
    }
  const mesh = gl.createVertexArray();
  gl.bindVertexArray(mesh);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // Unit box: six faces, each corner followed by the direction the face looks
  const box: number[] = [];
  for (let axis = 0; axis < 3; axis++)
    for (const side of [0, 1])
      for (const [u1, v1] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) {
        const at = [0, 0, 0];
        at[axis] = side;
        at[(axis + 1) % 3] = u1;
        at[(axis + 2) % 3] = v1;
        const dir = [0, 0, 0];
        dir[axis] = side ? 1 : -1;
        if (axis === 1) dir[1] = -dir[1]; // photo pixels count downwards
        box.push(...at, ...dir);
      }
  const cube = gl.createVertexArray();
  gl.bindVertexArray(cube);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(box), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const texture = (im: TexImageSource, mips: boolean) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    return t;
  };

  // Soft cloud: many faint round puffs, always in the same places
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 512;
  cloudCanvas.height = 256;
  const cc = cloudCanvas.getContext('2d');
  if (cc) {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 150; i++) {
      const ang = rnd() * Math.PI * 2;
      const far = Math.pow(rnd(), 0.7);
      const x = 256 + Math.cos(ang) * far * 175;
      const y = 132 + Math.sin(ang) * far * 62;
      const rad = 18 + rnd() * 44 * (1.15 - far);
      const puff = cc.createRadialGradient(x, y, 0, x, y, rad);
      puff.addColorStop(0, 'rgba(255,255,255,.17)');
      puff.addColorStop(1, 'rgba(255,255,255,0)');
      cc.fillStyle = puff;
      cc.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  const cloud = texture(cloudCanvas, true);

  const tex = new Map<string, Tex>();

  return {
    // The building scene also needs the finished villa that follows it
    ready: (i: number) => tex.has(picture(SCENES[i])) && (!SCENES[i].build || tex.has(picture(SCENES[i + 1]))),
    async load(i: number) {
      const name = picture(SCENES[i]);
      if (tex.has(name)) return;
      const [im, depth] = await Promise.all([
        loadImage(`${IMG}/${name}.webp`),
        loadImage(`${IMG}/${name}-depth.webp`),
      ]);
      if (gl.isContextLost()) return;
      gl.activeTexture(gl.TEXTURE0);
      tex.set(name, { img: texture(im, true), depth: texture(depth, false), aspect: im.naturalWidth / im.naturalHeight });
    },
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    },
    begin() {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    /** q: 0..1 along this scene's flight. out: 0..1 how far it has dissolved. rise: 0..1 climb above the villa. */
    draw(i: number, q: number, out: number, sway: { x: number; y: number; push: number }, built = 1, rise = 0) {
      const t = tex.get(picture(SCENES[i]));
      if (!t || out >= 1) return;
      const s = SCENES[i];
      gl.useProgram(prog);
      gl.bindVertexArray(mesh);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t.img);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, t.depth);

      const view = canvas.width / canvas.height;
      const k = Math.max(1, view / t.aspect) * ((s.build || s.door ? 1.11 : 1.05) + rise * 0.05);
      const fx = s.focus[0] * 2 - 1;
      const fy = 1 - s.focus[1] * 2;
      const e = smooth(clamp(q));

      // On narrow screens, pan across the picture until the target is centred.
      const spanX = (k * t.aspect) / view;
      const room = Math.max(0, spanX - 1);
      const middle = clamp(-VILLA_MIDDLE * spanX, -room, room);
      const start = s.door ? middle : clamp(-fx * spanX - s.drift[0] * 2.4, -room, room);
      const to = clamp(-fx * spanX, -room, room);
      // The building scene ends exactly where the villa scene begins
      const after = s.build ? SCENES[i + 1] : null;
      let shiftX = after ? middle : mix(start, to, e);
      // Lift the picture for these two scenes, so the ground stays clear of the text
      const lift = after || s.door ? 0.26 : 0;
      let shiftY = lift;
      if (s.door) {
        const late = smooth(clamp((q - 0.4) / 0.4));
        shiftX = mix(shiftX, -fx * spanX, late);
        shiftY = mix(lift, -fy * k, late) - rise * 0.34;
      }

      const travel = (at: number) => mix(s.travel[0], s.travel[1], s.build ? smooth(clamp(at)) : Math.pow(clamp(at), s.door ? 1 : 1.35));
      const cam = [
        mix(s.drift[0], after ? after.drift[0] : 0, e) * 0.5 + sway.x,
        mix(s.drift[1], after ? after.drift[1] : 0, e) + sway.y + rise * 0.5,
        Math.max(0, travel(q) + sway.push * (s.door ? 1 - e : 1)),
      ] as const;
      gl.uniform3f(loc.cam, ...cam);
      gl.uniform2f(loc.focus, fx, fy);
      gl.uniform2f(loc.scale, k / view, k);
      gl.uniform2f(loc.shift, shiftX, shiftY);
      gl.uniform1f(loc.aspect, t.aspect);
      gl.uniform1f(loc.far, s.far);
      gl.uniform1f(loc.out, clamp(out));
      gl.uniform1f(loc.door, s.door ? 1 : 0);
      gl.uniform1f(loc.blur, out * 1.2);
      gl.uniform1f(loc.fade, 1);
      gl.uniform1f(loc.garden, -1);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);

      const villa = s.build ? tex.get(picture(SCENES[i + 1])) : undefined;
      if (villa && built > 0) {
        /* Raise the building, block by block */
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(blocks);
        gl.bindVertexArray(cube);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, villa.img);
        gl.uniform3f(block.cam, ...cam);
        gl.uniform2f(block.focus, fx, fy);
        gl.uniform2f(block.scale, k / view, k);
        gl.uniform2f(block.shift, shiftX, shiftY);
        gl.uniform1f(block.aspect, t.aspect);
        gl.uniform1f(block.plane, VILLA_PLANE);
        gl.uniform1f(block.paint, mix(590, 160, smooth(clamp((built - 0.66) / 0.16))));
        for (const m of BLOCKS) {
          const g = smooth(clamp((built - m.time[0]) / (m.time[1] - m.time[0])));
          const gone = m.until ? smooth(clamp((built - m.until) / 0.09)) : 0;
          if (g <= 0 || gone >= 1) continue;
          const have = g * (1 - gone);
          gl.uniform4f(block.rect, ...m.rect);
          gl.uniform3f(block.grow, m.how === 'lay' ? have : 1, m.how === 'rise' ? have : 1, 0);
          gl.uniform4f(block.box, m.front ?? 0, m.depth, 0, m.how === 'fly' ? (1 - g) * 0.7 : 0);
          gl.uniform1f(block.kind, KINDS[m.kind]);
          gl.uniform1f(block.alpha, (m.how === 'fly' ? smooth(clamp(g * 1.6)) : 1) * (1 - gone));
          gl.drawArrays(gl.TRIANGLES, 0, 36);
        }
        // Lay the pool and garden, then settle into the finished photo
        const garden = clamp((built - 0.82) / 0.14);
        const settle = smooth(clamp((built - 0.95) / 0.05));
        if (garden > 0) {
          gl.useProgram(prog);
          gl.bindVertexArray(mesh);
          gl.disable(gl.DEPTH_TEST);
          gl.uniform1f(loc.garden, smooth(garden));
          gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
          if (settle > 0) {
            gl.uniform1f(loc.garden, -1);
            gl.uniform1f(loc.fade, settle);
            gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
          }
          gl.enable(gl.DEPTH_TEST);
        }
      }
      if (!s.opening) return;

      /* Clouds, placed so that they look right at the start of the shot */
      gl.useProgram(cards);
      gl.bindVertexArray(quad);
      gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform3f(card.cam, ...cam);
      gl.uniform2f(card.focus, fx, fy);
      gl.uniform2f(card.scale, k / view, k);
      gl.uniform2f(card.shift, shiftX, shiftY);
      gl.uniform1f(card.aspect, t.aspect);
      const q0 = (1 - HOLD) / (2 - HOLD); // flight position when the page opens
      const e0 = smooth(q0);
      const s0 = travel(q0);
      const shift0 = mix(start, to, e0);
      const T = 0.55;
      /** World position for a point that should sit at (x, y) on the opening screen. */
      const at = (x: number, y: number, z: number) => {
        const w = z - s0;
        return [
          ((x - shift0) * w * T * view) / k + fx * t.aspect * T * s0 + s.drift[0] * (1 - e0) * 0.5,
          (y * w * T) / k + fy * T * s0 + s.drift[1] * (1 - e0),
          z,
        ] as const;
      };

      gl.bindTexture(gl.TEXTURE_2D, cloud);
      gl.uniform3f(card.top, 1, 1, 1);
      gl.uniform3f(card.bottom, 0.98, 0.9, 0.82);
      const burst = smooth(clamp((q - 0.5) / 0.32));
      const clear = 1 - smooth(clamp((out - 0.35) / 0.6));
      for (let n = CLOUDS.length - 1; n >= 0; n--) {
        const c = CLOUDS[n];
        const w = c.z - s0;
        const width = (c.size * w * T * Math.max(view, 1.1)) / k;
        const [px, py] = at(c.x + sway.x * 1.5, c.y, c.z);
        gl.uniform3f(card.pos, px, py, c.z);
        gl.uniform2f(card.size, width, width * 0.5);
        gl.uniform1f(card.alpha, c.a * mix(c.early, 1, burst) * clear);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.enable(gl.DEPTH_TEST);
    },
    /** Clouds over the whole screen. part: 0..1 how far the drone has climbed through them. */
    veil(amount: number, part: number, time: number) {
      if (amount <= 0) return;
      const T = 0.55;
      const view = canvas.width / canvas.height;
      gl.useProgram(cards);
      gl.bindVertexArray(quad);
      gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, cloud);
      gl.uniform3f(card.cam, 0, 0, 0);
      gl.uniform2f(card.focus, 0, 0);
      gl.uniform2f(card.scale, 1 / view, 1);
      gl.uniform2f(card.shift, 0, 0);
      gl.uniform1f(card.aspect, 1);
      VEIL.forEach((c, n) => {
        const wide = c.size * (0.85 + part * 0.6);
        const y = c.y + (0.5 - part) * c.speed;
        gl.uniform3f(card.pos, (c.x + Math.sin(time * 0.2 + n) * 0.03) * T * view, y * T, 1);
        gl.uniform2f(card.size, wide * T * Math.max(view, 1.3), wide * T * 0.95);
        // The wide haze only closes at the peak, so the cloud shapes stay visible on the way in and out
        gl.uniform1f(card.alpha, c.speed < 1 ? Math.pow(amount, 2.4) : clamp(amount * 1.5));
        const lit = 1 - (n % 3) * 0.03;
        gl.uniform3f(card.top, lit, lit * 0.985, lit * 0.965);
        gl.uniform3f(card.bottom, lit * 0.95, lit * (c.speed < 1 ? 0.88 : 0.79), lit * (c.speed < 1 ? 0.8 : 0.69));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
      gl.enable(gl.DEPTH_TEST);
    },
    /** Free the GPU textures. */
    dispose() {
      tex.forEach((t) => {
        gl.deleteTexture(t.img);
        gl.deleteTexture(t.depth);
      });
      tex.clear();
      gl.deleteTexture(cloud);
      gl.deleteProgram(prog);
      gl.deleteProgram(cards);
      gl.deleteProgram(blocks);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Hero                                                                */
/* ------------------------------------------------------------------ */

const N = SCENES.length;
const SPAN = N - 1 + HOLD; // scenes flown over the full scroll
/** Scroll length of each scene, and of the whole flight, in normal scene lengths. */
const LENGTHS = SCENES.map((s, i) => (s.length ?? 1) * (i === N - 1 ? HOLD : 1));
const TOTAL = LENGTHS.reduce((a, b) => a + b, 0);

/** Stops shown on the flight bar. The way back belongs to the stop before it. */
const STOPS = SCENES.flatMap((s, at) => {
  if (s.back) return [];
  let until = at + 1;
  while (until < N && SCENES[until].back) until++;
  return [{ at, until, length: LENGTHS.slice(at, until).reduce((a, b) => a + b, 0) }];
});

/** Part of the page scroll (0 to 1) to position on the flight (0 to SPAN), and back. */
const toPos = (part: number) => {
  let left = clamp(part) * TOTAL;
  for (let i = 0; i < N; i++) {
    if (left <= LENGTHS[i] || i === N - 1) return i + Math.min(1, left / LENGTHS[i]) * (i === N - 1 ? HOLD : 1);
    left -= LENGTHS[i];
  }
  return SPAN;
};
const toPart = (pos: number) => {
  const i = Math.min(N - 1, Math.floor(pos));
  const before = LENGTHS.slice(0, i).reduce((a, b) => a + b, 0);
  return (before + (pos - i) * (SCENES[i].length ?? 1)) / TOTAL;
};

function DroneFlight() {
  const track = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const captions = useRef<(HTMLDivElement | null)[]>([]);
  const playingRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(0);
  const [stage, setStage] = useState(0);
  const [mode, setMode] = useState<'loading' | '3d' | 'flat'>('loading');

  const setPlay = useCallback((on: boolean) => {
    playingRef.current = on;
    setPlaying(on);
  }, []);

  /** Page scroll position for a point on the flight (0 to SPAN). */
  const scrollFor = (p: number) => {
    const el = track.current;
    if (!el) return 0;
    const top = el.getBoundingClientRect().top + window.scrollY;
    return top + toPart(p) * (el.offsetHeight - window.innerHeight);
  };

  const goTo = (i: number) => {
    setPlay(false);
    window.scrollTo({ top: scrollFor(i + (SCENES[i].build ? 0.02 : 0.22)), behavior: 'instant' });
  };

  const togglePlay = () => {
    if (playingRef.current) return setPlay(false);
    const el = track.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    // Restart from the top when the flight has already finished
    if (r.bottom <= window.innerHeight + 4) window.scrollTo({ top: scrollFor(0), behavior: 'instant' });
    setPlay(true);
  };

  useEffect(() => {
    const el = track.current;
    const cv = canvas.current;
    if (!el || !cv) return;

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let flight = createFlight(cv);
    let dead = false;
    let raf = 0;
    let visible = true;
    let pos = -1;
    let shown = -1;
    let stageShown = 0;
    let last = performance.now();
    let start = 0;
    let playY = 0;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

    const goFlat = () => {
      flight = null;
      setMode('flat');
    };

    if (!flight) setMode('flat');
    else {
      const f = flight;
      (async () => {
        try {
          await f.load(0);
          if (dead) return;
          start = performance.now();
          setMode('3d');
          for (let i = 1; i < N && !dead; i++) await f.load(i);
        } catch (err) {
          console.error(err);
          if (!dead) goFlat();
        }
      })();
    }

    const frame = (now: number) => {
      if (!visible || dead) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const len = el.offsetHeight - window.innerHeight;
      if (playingRef.current) {
        const end = el.getBoundingClientRect().top + window.scrollY + len;
        if (Math.abs(window.scrollY - playY) > 3) playY = window.scrollY;
        playY = Math.min(end, playY + (len / (TOTAL * 5)) * dt); // about 5 seconds per scene
        window.scrollTo({ top: playY, behavior: 'instant' });
        if (playY >= end - 1) setPlay(false);
      }

      const target = toPos(-el.getBoundingClientRect().top / len);
      if (pos < 0 || calm || Math.abs(target - pos) > 1.6) pos = target;
      pos += (target - pos) * (1 - Math.exp(-dt * 6));

      const i = Math.min(N - 1, Math.floor(pos));
      const uu = pos - i;
      const climbing = Boolean(SCENES[i].back && SCENES[i].door);
      // The view changes behind the clouds, once they cover the screen
      const next = i === N - 1 || SCENES[i].build ? 0 : climbing ? clamp((uu - 0.82) / 0.14) : clamp((uu - HOLD) / (1 - HOLD));
      const now_ = next > 0.5 ? i + 1 : i;
      if (now_ !== shown) {
        shown = now_;
        setActive(now_);
      }

      let reading = 0;
      captions.current.forEach((c, j) => {
        if (!c) return;
        const d = pos - j;
        const inn = j === 0 ? 1 : smooth(clamp((d + (j > 0 && SCENES[j - 1].back ? (SCENES[j].back ? 0.02 : -0.2) : 0.08)) / 0.16));
        const out = j === N - 1 ? 1 : 1 - smooth(clamp((d - (SCENES[j].build ? 0.86 : 0.5)) / (SCENES[j].build ? 0.1 : 0.16)));
        const o = inn * out;
        reading = Math.max(reading, o);
        c.style.opacity = o.toFixed(3);
        c.style.visibility = o < 0.01 ? 'hidden' : 'visible';
        c.style.transform = calm ? 'none' : `translate3d(0, ${((1 - inn) * 28 - (1 - out) * 28).toFixed(1)}px, 0)`;
      });
      const b = SCENES.findIndex((s) => s.build);
      const built = calm ? 1 : clamp((pos - b - 0.06) / 0.87);
      const stage = STAGES.reduce((at, s, j) => (built >= s.from ? j : at), 0);
      if (stage !== stageShown) {
        stageShown = stage;
        setStage(stage);
      }
      if (shade.current) shade.current.style.opacity = reading.toFixed(3);
      if (bar.current) bar.current.style.transform = `scaleX(${toPart(pos).toFixed(4)})`;

      if (!flight || !flight.ready(0)) return;
      mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt * 2.5));
      mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt * 2.5));
      const t = (now - start) / 1000;
      const intro = calm ? 0 : Math.pow(1 - clamp(t / 3.5), 3);
      // The camera never sits still, even when the visitor stops scrolling
      const sway = calm
        ? { x: 0, y: 0, push: 0 }
        : {
            x: Math.sin(t * 0.42) * 0.034 + mouse.x * 0.075,
            y: Math.sin(t * 0.31 + 1) * 0.018 - mouse.y * 0.035 + intro * 0.1,
            push: 0.05 * (0.5 - 0.5 * Math.cos(t * 0.36)) - intro * 0.08,
          };
      const lead = 1 - HOLD;
      // The villa scene carries straight on from the building scene, so it has no lead-in
      const along = (j: number, v: number) => {
        const s = SCENES[j];
        if (calm) return s.back && s.door ? 0 : 0.25;
        if (s.back) return s.door ? clamp(HOLD - v) : clamp((1 - v) / (1 + lead));
        return s.door ? clamp(v) : (v + lead) / (1 + lead);
      };
      const rise = climbing && !calm ? smooth(clamp((uu - 0.4) / 0.5)) : 0;
      flight.resize();
      flight.begin();
      // If a visitor scrolls faster than pictures arrive, hold on the latest one we have
      let cur = i;
      while (cur > 0 && !flight.ready(cur)) cur--;
      if (cur === i && next > 0 && flight.ready(i + 1)) {
        const to = SCENES[i + 1];
        if (to.back && to.door) {
          // Leaving the villa: its open doors come into view around the living room, then close
          flight.draw(i, along(i, uu), 0, sway, built);
          flight.draw(i + 1, along(i + 1, uu - 1), 1 - next, sway, built);
        } else {
          flight.draw(i + 1, along(i + 1, uu - 1), 0, sway, built);
          flight.draw(i, along(i, uu), next, sway, built, rise);
        }
      } else flight.draw(cur, cur === i ? along(i, uu) : 0.6, 0, sway, built, cur === i ? rise : 0);

      const above = i > 0 && SCENES[i - 1].back && SCENES[i - 1].door;
      if (climbing) flight.veil(smooth(clamp((uu - 0.56) / 0.26)), clamp((uu - 0.4) / 0.6) * 0.6, t);
      else if (above) flight.veil(1 - smooth(clamp(uu / 0.24)), 0.6 + clamp(uu / 0.24) * 0.4, t);
    };

    const io = new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry.isIntersecting;
      if (visible && !was) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
      if (!visible && playingRef.current) setPlay(false);
    });
    io.observe(el);
    raf = requestAnimationFrame(frame);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const stop = () => playingRef.current && setPlay(false);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', 'Escape'].includes(e.key)) stop();
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      goFlat();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchmove', stop, { passive: true });
    window.addEventListener('keydown', onKey);
    cv.addEventListener('webglcontextlost', onLost);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchmove', stop);
      window.removeEventListener('keydown', onKey);
      cv.removeEventListener('webglcontextlost', onLost);
      flight?.dispose();
    };
  }, [setPlay]);

  // Without 3D, show the finished villa in place of the empty plot
  const poster = mode === 'flat' ? (SCENES[active].build ? active + 1 : active) : 0;

  return (
    <section
      ref={track}
      className="flight"
      style={{ height: `${(TOTAL * SCENE_LENGTH + 1) * 100}vh` }}
      aria-label="Fly through Palm Springs"
    >
      <div className="stage">
        <Image
          key={poster}
          src={`${IMG}/${picture(SCENES[poster])}.webp`}
          alt={SCENES[poster].alt}
          fill
          priority
          sizes="100vw"
          className="poster"
          style={{ objectPosition: `${SCENES[poster].focus[0] * 100}% 50%` }}
        />
        <canvas ref={canvas} className={mode === '3d' ? 'view on' : 'view'} aria-hidden="true" />
        <div className="shade" ref={shade} aria-hidden="true" />
        <div className="floor" aria-hidden="true" />

        <div className="captions">
          {SCENES.map((s, i) => {
            const Tag = i === 0 ? 'h1' : 'h2';
            if (!s.title) return null;
            return (
              <div
                key={s.id}
                ref={(node) => {
                  captions.current[i] = node;
                }}
                className={i === 0 ? 'caption first' : 'caption'}
                style={i === 0 ? undefined : { opacity: 0, visibility: 'hidden' }}
              >
                <Tag>{s.title}</Tag>
                {s.opening && <p className="sub">Villas and townhouses by Nakheel</p>}
                {s.build && (
                  <ol className="stages">
                    {STAGES.map((g, j) => (
                      <li key={g.name} className={j <= stage ? 'on' : undefined}>
                        {g.name}
                      </li>
                    ))}
                  </ol>
                )}
                <p>{s.text}</p>
              </div>
            );
          })}
        </div>

        <div className="controls">
          <button type="button" className="play" onClick={togglePlay}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              {playing ? <path d="M6 4h4v16H6zM14 4h4v16h-4z" /> : <path d="M7 4l13 8-13 8z" />}
            </svg>
            {playing ? 'Pause' : 'Play the flight'}
          </button>
          <nav className="scrub" aria-label="Flight stops">
            <div className="rail" aria-hidden="true">
              <div ref={bar} />
            </div>
            {STOPS.map(({ at, until, length }) => (
              <button
                key={SCENES[at].id}
                type="button"
                onClick={() => goTo(at)}
                aria-label={SCENES[at].label}
                aria-current={active >= at && active < until ? 'step' : undefined}
                style={{ flexGrow: length }}
              >
                <span>{SCENES[at].label}</span>
              </button>
            ))}
          </nav>
          <a className="cta" href="#enquire">
            Register your interest
          </a>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 3D scrolling for the sections below the hero                         */
/* ------------------------------------------------------------------ */

/** Splits text into words so that each one can move by itself. */
function Words({ children }: { children: string }) {
  return children.split(' ').map((w, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="w">{w}</span>
    </Fragment>
  ));
}

/** A picture made of upright strips that arrive from different depths. */
function Slats({ src, alt, ratio }: { src: string; alt: string; ratio: number }) {
  const count = 6;
  return (
    <div className="slats" data-d="slats" style={{ aspectRatio: ratio }}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} style={{ left: `${(i * 100) / count}%`, width: `${100 / count + 0.08}%` }}>
          {/* The whole picture, moved sideways so that this strip shows its own part */}
          <div className="whole" style={{ width: `${count * 100}%`, left: `${-i * 100}%` }}>
            <Image src={src} alt={i ? '' : alt} fill sizes="(max-width: 1280px) 100vw, 1168px" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Moves every element that has a data-d attribute as it scrolls into view:
 *   words: a heading whose words fly in from far away   read: text that darkens as you read down
 *   open:  a picture that opens from a small window     slats: a picture built from strips in depth
 *   count: a number that counts up                      rise / row / card: a block that comes forward
 *   left / right: a block that comes forward from the side
 * Nothing rotates: the 3D comes from distance only. Each section also stays in place while the next
 * one slides over it, and sinks back a little.
 * Without JavaScript, or with reduced motion, everything simply stays in place.
 */
function useDepthScroll(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>('[data-d]'));
    const parts = items.map((n) =>
      n.dataset.d === 'slats' ? (Array.from(n.children) as HTMLElement[]) : Array.from(n.querySelectorAll<HTMLElement>('.w')),
    );
    const texts = items.map((n) => (n.dataset.d === 'count' ? n.textContent ?? '' : ''));
    const decks = Array.from(el.querySelectorAll<HTMLElement>('.deck'));
    el.classList.add('stack');
    let raf = 0;

    // Layout position, which transforms do not change
    const topOf = (node: HTMLElement) => {
      let y = 0;
      let n: HTMLElement | null = node;
      while (n) {
        y += n.offsetTop;
        n = n.offsetParent as HTMLElement | null;
      }
      return y;
    };

    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      const far = window.innerWidth < 900 ? 0.6 : 1; // calmer on phones
      const edges = decks.map((d) => [d.offsetHeight, d.getBoundingClientRect().top] as const);
      decks.forEach((d, i) => {
        const [height] = edges[i];
        // Tall sections scroll to their end first, then hold
        d.style.top = `${Math.min(0, vh - height)}px`;
        const covered = i < decks.length - 1 ? clamp((vh - edges[i + 1][1]) / vh) : 0;
        d.style.transformOrigin = `50% ${Math.round(height - vh / 2)}px`;
        d.style.transform = covered > 0 ? `scale(${(1 - covered * 0.09).toFixed(4)})` : 'none';
        d.style.setProperty('--dim', (covered * 0.55).toFixed(3));
      });
      const spots = items.map((n) => [topOf(n) - window.scrollY, n.offsetHeight] as const);
      items.forEach((n, i) => {
        const [top, height] = spots[i];
        const kind = n.dataset.d;
        const p = smooth(clamp((vh * 1.02 - top) / (vh * (kind === 'open' || kind === 'slats' ? 0.85 : kind === 'card' ? 0.6 : kind === 'words' || kind === 'read' ? 0.55 : 0.38))));
        const r = 1 - p;
        n.style.setProperty('--p', p.toFixed(3));
        let move = 'none';
        /** Progress of one word or strip, each starting a little after the last. */
        const step = (j: number, spread: number) => {
          const m = parts[i].length;
          return smooth(clamp(p * (1 + spread) - (m > 1 ? (j / (m - 1)) * spread : 0)));
        };
        if (kind === 'words') {
          parts[i].forEach((w, j) => {
            const o = 1 - step(j, 1.4);
            w.style.transform = o > 0 ? `perspective(700px) translate3d(0, ${(o * 0.45).toFixed(3)}em, ${(-o * 1500 * far).toFixed(0)}px)` : 'none';
            w.style.opacity = o > 0 ? clamp(1.25 - o * 1.25).toFixed(3) : '';
          });
          return;
        }
        if (kind === 'read') {
          parts[i].forEach((w, j) => {
            const o = step(j, 4);
            w.style.opacity = o < 1 ? (0.16 + o * 0.84).toFixed(3) : '';
          });
          return;
        }
        if (kind === 'slats') {
          parts[i].forEach((w, j) => {
            const o = 1 - step(j, 1.5);
            w.style.transform = o > 0 ? `perspective(1200px) translate3d(0, ${(o * 22 * (j % 2 ? 1 : -1)).toFixed(1)}%, ${(-o * 900 * far).toFixed(0)}px)` : 'none';
            w.style.opacity = o > 0 ? clamp(1.4 - o * 1.4).toFixed(3) : '';
          });
          return;
        }
        if (kind === 'count') {
          n.textContent = p < 1 ? texts[i].replace(/\d+/, (d) => String(Math.round(Number(d) * p))) : texts[i];
          return;
        }
        if (kind === 'open') {
          n.style.clipPath = r > 0 ? `inset(${(r * 26).toFixed(2)}% ${(r * 34).toFixed(2)}% ${(r * 16).toFixed(2)}% ${(r * 34).toFixed(2)}% round ${(4 + r * 26).toFixed(0)}px)` : 'none';
          n.style.setProperty('--slide', `${((clamp((vh - top) / (vh + height)) - 0.5) * -10).toFixed(2)}%`);
          n.style.setProperty('--zoom', (1.14 + r * 0.5).toFixed(3));
        } else if (r > 0) {
          const side = kind === 'left' ? -1 : kind === 'right' ? 1 : 0;
          const deep = kind === 'card' ? 900 : kind === 'row' ? 260 : 460;
          move = `perspective(1000px) translate3d(${(side * r * 140 * far).toFixed(1)}px, ${(r * (kind === 'card' ? 160 : 70)).toFixed(1)}px, ${(-r * deep * far).toFixed(0)}px)`;
        }
        if (kind === 'card') n.style.setProperty('--slide', `${((clamp((vh - top) / (vh + height)) - 0.5) * -14).toFixed(2)}%`);
        n.style.transform = move;
        n.style.opacity = r > 0 && kind !== 'open' ? clamp(p * 1.6).toFixed(3) : '';
      });
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    const size = new ResizeObserver(ask);
    size.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
      size.disconnect();
      el.classList.remove('stack');
      decks.forEach((d) => {
        d.style.top = '';
        d.style.transform = '';
        d.style.removeProperty('--dim');
      });
      items.forEach((n, i) => {
        if (n.dataset.d === 'count') n.textContent = texts[i];
        [n, ...parts[i]].forEach((m) => {
          m.style.transform = '';
          m.style.opacity = '';
        });
        n.style.clipPath = '';
        n.style.removeProperty('--zoom');
        n.style.removeProperty('--p');
        n.style.removeProperty('--slide');
      });
    };
  }, [root]);
}

/* ------------------------------------------------------------------ */
/* Enquiry form                                                        */
/* ------------------------------------------------------------------ */

const PROJECT = 'Palm Springs by Nakheel';
const INTEREST_OPTIONS = [PROJECT, ...HOMES.map((h) => h.name)];

/** Dialling codes, with how many digits a number may have after the code. */
const COUNTRIES = [
  { id: 'AE', name: 'UAE', dial: '971', min: 8, max: 9 },
  { id: 'IN', name: 'India', dial: '91', min: 10, max: 10 },
  { id: 'SA', name: 'Saudi Arabia', dial: '966', min: 8, max: 9 },
  { id: 'QA', name: 'Qatar', dial: '974', min: 8, max: 8 },
  { id: 'KW', name: 'Kuwait', dial: '965', min: 8, max: 8 },
  { id: 'BH', name: 'Bahrain', dial: '973', min: 8, max: 8 },
  { id: 'OM', name: 'Oman', dial: '968', min: 8, max: 8 },
  { id: 'GB', name: 'United Kingdom', dial: '44', min: 9, max: 10 },
  { id: 'US', name: 'USA and Canada', dial: '1', min: 10, max: 10 },
  { id: 'PK', name: 'Pakistan', dial: '92', min: 9, max: 10 },
  { id: 'FR', name: 'France', dial: '33', min: 9, max: 9 },
  { id: 'DE', name: 'Germany', dial: '49', min: 6, max: 12 },
  { id: 'ES', name: 'Spain', dial: '34', min: 9, max: 9 },
  { id: 'IT', name: 'Italy', dial: '39', min: 6, max: 11 },
  { id: 'CH', name: 'Switzerland', dial: '41', min: 9, max: 9 },
  { id: 'RU', name: 'Russia', dial: '7', min: 10, max: 10 },
  { id: 'TR', name: 'Turkey', dial: '90', min: 10, max: 10 },
  { id: 'CN', name: 'China', dial: '86', min: 10, max: 11 },
  { id: 'SG', name: 'Singapore', dial: '65', min: 8, max: 8 },
  { id: 'AU', name: 'Australia', dial: '61', min: 9, max: 9 },
  { id: 'ZA', name: 'South Africa', dial: '27', min: 9, max: 9 },
  { id: 'XX', name: 'Other country', dial: '', min: 8, max: 15 },
];

type Errors = { name?: string; phone?: string; email?: string; form?: string };

const ICONS = {
  user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  house: 'M3 10l9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-8h6v8',
  down: 'M6 9l6 6 6-6',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  spin: 'M12 3a9 9 0 1 0 9 9',
  check: 'M5 12l5 5L20 7',
};
const Icon = ({ name, size = 17 }: { name: keyof typeof ICONS; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={`icon ${name}`}>
    <path d={ICONS[name]} />
  </svg>
);

/** Lets numbers, shortcuts and editing keys through, and stops letters. */
const blockLetters = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key.length === 1 && !/\d/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) e.preventDefault();
};

function Enquiry({ interest, setInterest }: { interest: string; setInterest: (value: string) => void }) {
  const [name, setName] = useState('');
  const [country, setCountry] = useState(COUNTRIES[0].id);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const code = COUNTRIES.find((c) => c.id === country) ?? COUNTRIES[0];
  const clear = (key: keyof Errors) => setErrors((x) => (x[key] ? { ...x, [key]: undefined } : x));

  /** Keeps digits only. A pasted number with its country code loses the code, because the list already has it. */
  const keepDigits = (value: string) => {
    let digits = value.replace(/\D/g, '').replace(/^00/, '');
    if (code.dial && digits.length > code.max && digits.startsWith(code.dial)) digits = digits.slice(code.dial.length);
    setPhone(digits.slice(0, 15));
    clear('phone');
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status === 'sending') return;
    const national = code.dial ? phone.replace(/^0+/, '') : phone;
    const found: Errors = {};
    if (name.trim().length < 2) found.name = 'Enter your full name.';
    if (!phone) found.phone = 'Enter your phone number.';
    else if (national.length < code.min || national.length > code.max) found.phone = 'Check the number and the country code.';
    if (!email.trim()) found.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) found.email = 'Enter an email address like you@example.com.';
    setErrors(found);
    const first = (['name', 'phone', 'email'] as const).find((k) => found[k]);
    if (first) {
      document.getElementById(`palms-${first}`)?.focus();
      return;
    }
    if (honeypot) return setStatus('sent'); // a bot: look finished, send nothing
    if (!ENQUIRY_API) return setErrors({ form: 'This form is not connected yet. Set NEXT_PUBLIC_PALMS_ENQUIRY_API to receive enquiries.' });
    setStatus('sending');
    try {
      const res = await fetch(ENQUIRY_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: `+${code.dial}${national}`,
          email: email.trim(),
          interest,
          message: `Interested in: ${interest}`,
          project: PROJECT,
          website: honeypot,
          source: window.location.href,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setName('');
      setPhone('');
      setEmail('');
      setStatus('sent');
    } catch {
      setStatus('idle');
      setErrors({ form: 'Your details were not sent. Check your connection and try again.' });
    }
  };

  const bad = (key: 'name' | 'phone' | 'email') => ({
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `palms-${key}-error` : undefined,
  });
  const note = (key: 'name' | 'phone' | 'email') =>
    errors[key] && (
      <p className="err" id={`palms-${key}-error`}>
        {errors[key]}
      </p>
    );

  return (
    <section className="enquire" id="enquire">
      <Image src={`${IMG}/community.webp`} alt="" fill sizes="100vw" className="back" />
      <div className="wrap split">
        <div data-d="left">
          <h2>Register for Palm Springs</h2>
          <p className="lead">
            We will send you the brochure, floor plans, prices and current availability. Registering is free, and you do not
            have to buy.
          </p>
          {WHATSAPP && (
            <a
              className="whats"
              href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Hello, please send me the brochure, floor plans and availability for Palm Springs by Nakheel.')}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Message us on WhatsApp
            </a>
          )}
        </div>

        <div className="card" data-d="right">
          {status === 'sent' ? (
            <div className="sent" role="status">
              <Icon name="check" size={34} />
              <h3>Your details have been sent</h3>
              <p>We will contact you soon about {interest}.</p>
              <button type="button" className="again" onClick={() => setStatus('idle')}>
                Send another enquiry
              </button>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate>
              {/* Honeypot: hidden from people, bots fill it */}
              <div className="trap" aria-hidden="true">
                <label>
                  Website
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
                </label>
              </div>

              <div>
                <label htmlFor="palms-name">Full name</label>
                <div className={errors.name ? 'field bad' : 'field'}>
                  <Icon name="user" />
                  <input
                    id="palms-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Your full name"
                    maxLength={80}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clear('name');
                    }}
                    {...bad('name')}
                  />
                </div>
                {note('name')}
              </div>

              <div>
                <label htmlFor="palms-phone">Phone number</label>
                <div className={errors.phone ? 'field bad' : 'field'}>
                  <span className="code">
                    <span aria-hidden="true">{code.dial ? `+${code.dial}` : '+'}</span>
                    <Icon name="down" size={14} />
                    <select
                      aria-label="Country code"
                      autoComplete="tel-country-code"
                      value={country}
                      onChange={(e) => {
                        setCountry(e.target.value);
                        clear('phone');
                      }}
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.dial && `+${c.dial}`}
                        </option>
                      ))}
                    </select>
                  </span>
                  <input
                    id="palms-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder={code.dial ? '50 123 4567' : 'Country code and number'}
                    value={phone}
                    onKeyDown={blockLetters}
                    onChange={(e) => keepDigits(e.target.value)}
                    {...bad('phone')}
                  />
                </div>
                {note('phone')}
              </div>

              <div>
                <label htmlFor="palms-email">Email address</label>
                <div className={errors.email ? 'field bad' : 'field'}>
                  <Icon name="mail" />
                  <input
                    id="palms-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    maxLength={120}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clear('email');
                    }}
                    {...bad('email')}
                  />
                </div>
                {note('email')}
              </div>

              {/* Filled in with the project, or with the home the visitor clicked in the price table */}
              <div>
                <label htmlFor="palms-interest">Interested in</label>
                <div className="field">
                  <Icon name="house" />
                  <select id="palms-interest" value={interest} onChange={(e) => setInterest(e.target.value)}>
                    {INTEREST_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                  <Icon name="down" size={16} />
                </div>
              </div>

              {errors.form && (
                <p role="alert" className="alert">
                  {errors.form}
                </p>
              )}

              <button type="submit" className="cta" disabled={status === 'sending'}>
                {status === 'sending' ? 'Sending' : 'Submit'}
                <Icon name={status === 'sending' ? 'spin' : 'arrow'} size={16} />
              </button>

              <p className="promise">
                <Icon name="shield" size={14} />
                Your details are only used to contact you about Palm Springs.
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function PalmsContent({ faqs }: { faqs: Faq[] }) {
  const [home, setHome] = useState(HOMES[0].id);
  const [interest, setInterest] = useState(INTEREST_OPTIONS[0]);
  /** From the price table: fill in the home, then go to the form. */
  const enquire = (name: string) => {
    setInterest(name);
    document.getElementById('enquire')?.scrollIntoView({ block: 'start' });
    document.getElementById('palms-name')?.focus({ preventScroll: true });
  };
  const chosen = HOMES.find((h) => h.id === home) ?? HOMES[0];

  const root = useRef<HTMLDivElement>(null);
  useDepthScroll(root);

  return (
    <div className="ps" ref={root}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <DroneFlight />

      <section className="about deck">
        <div className="wrap">
          <div className="split">
            <h2 data-d="words"><Words>{'A new address near Palm Jebel Ali'}</Words></h2>
            <div>
              <p className="lead flush" data-d="read"><Words>{'Palm Springs by Nakheel brings townhouses and villas together in one planned community. Streets, parks, schools and shops are designed first, and the homes are placed around them.'}</Words></p>
              <p data-d="rise">
                Prices start from AED 3.8M, with a 60/40 payment plan. Construction is estimated to finish in October
                2030.
              </p>
            </div>
          </div>
          <div className="frame" data-d="open">
            <Image
              src={`${IMG}/park.webp`}
              alt="Families beside the waterfalls and pools of Canyon Park at Palm Springs"
              width={1600}
              height={900}
              sizes="(max-width: 1280px) 100vw, 1168px"
              />
          </div>
          <dl className="facts">
            {FACTS.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd data-d="count">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="homes deck" id="homes">
        <div className="wrap">
          <div className="split">
            <h2 data-d="words"><Words>{'Aliso townhouses and Rancho villas'}</Words></h2>
            <div>
              <p className="lead flush" data-d="read"><Words>{'Large windows and sliding doors fill every home with daylight and open onto a private courtyard.'}</Words></p>
              <p data-d="rise">
                Aliso townhouses have private gardens and walkable streets that lead to nearby parks. Phase 2 adds Aliso
                Three to Seven and Rancho Three, on the western side of Canyon Park.
              </p>
            </div>
          </div>
          <Slats
            src={`${IMG}/poolside.webp`}
            alt="Villa living and dining room with floor-to-ceiling windows facing a private pool"
            ratio={2}
          />
          <table>
            <thead>
              <tr>
                <th scope="col">Home</th>
                <th scope="col" className="hide">Floors</th>
                <th scope="col" className="roomy">Size</th>
                <th scope="col" className="hide">Plot</th>
                <th scope="col">Starting from</th>
                <th scope="col">
                  <span className="sr">Enquire</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {HOMES.map((h) => (
                <tr key={h.id} data-d="row">
                  <th scope="row">
                    {h.name}
                    <small>
                      {h.family}
                      <span className="narrow">, {num(h.area)} sq ft</span>
                    </small>
                  </th>
                  <td className="hide">{h.floors}</td>
                  <td className="roomy">{num(h.area)} sq ft</td>
                  <td className="hide">{num(h.plot)} sq ft</td>
                  <td className="price">AED {num(h.price)}</td>
                  <td className="ask">
                    <button type="button" onClick={() => enquire(h.name)} aria-label={`Enquire about the ${h.name}`}>
                      Enquire
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">Prices and availability can change. Ask us for the current list.</p>
        </div>
      </section>

      <section className="plan deck" id="payment-plan">
        <div className="wrap">
          <div className="split">
            <h2 data-d="words"><Words>{'60% during construction, 40% on handover'}</Words></h2>
            <div>
              <p className="lead flush" data-d="read"><Words>{'Choose a home to see each of the eight payments.'}</Words></p>
              <fieldset data-d="rise">
                <legend className="sr">Choose a home</legend>
                {HOMES.map((h) => (
                  <label key={h.id} className="pick">
                    <input type="radio" name="plan-home" checked={chosen.id === h.id} onChange={() => setHome(h.id)} />
                    <span>{h.name}</span>
                  </label>
                ))}
              </fieldset>
            </div>
          </div>
          <ol className="steps">
            {PLAN.map((s) => (
              <li key={s.when} data-d="row" style={{ '--h': s.pct / 40 } as CSSProperties}>
                <strong>AED {num((chosen.price * s.pct) / 100)}</strong>
                <i aria-hidden="true" />
                <b>{s.pct}%</b>
                <span>
                  {s.name}
                  <small>{s.when}</small>
                </span>
              </li>
            ))}
          </ol>
          <p className="note" aria-live="polite">
            Based on a starting price of AED {num(chosen.price)} for the {chosen.name}. Government registration fees are
            extra.
          </p>
        </div>
      </section>

      <section className="place deck" id="location">
        <div className="wrap split">
          <div>
            <h2 data-d="words"><Words>{'The gateway to Palm Jebel Ali'}</Words></h2>
            <dl className="list" data-d="left">
              <dt>By road</dt>
              <dd>Next to Sheikh Zayed Road and Al Maktoum Airport Street. Yas Island is 50 to 60 minutes away.</dd>
              <dt>By rail</dt>
              <dd>
                A metro station is planned next to the community on the Red Line extension. Etihad Rail&rsquo;s Al Yalayis
                station is close.
              </dd>
            </dl>
          </div>
          <div>
            <h3 data-d="rise">Drive times</h3>
            <ul className="drive">
              {PLACES.map((p) => (
                <li key={p.name} data-d="row" style={{ '--w': `${(p.min / 30) * 100}%` } as CSSProperties}>
                  <span>{p.name}</span>
                  <strong>{p.min} min</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="life deck" id="amenities">
        <div className="wrap">
          <h2 data-d="words"><Words>{'One park and two clubs, close to home'}</Words></h2>
          <div className="three">
            {DESTINATIONS.map((d) => (
              <article key={d.name} data-d="card">
                <div className="photo">
                  <Image src={`${IMG}/${d.image}.webp`} alt={d.alt} fill sizes="(max-width: 900px) 100vw, 380px" />
                </div>
                <div className="label">
                  <h3>{d.name}</h3>
                  <p>{d.text}</p>
                </div>
              </article>
            ))}
          </div>
          <dl className="amenities">
            {AMENITIES.map((a, i) => (
              <div key={a.name} data-d={['left', 'rise', 'right'][i % 3]}>
                <dt>{a.name}</dt>
                <dd>{a.items}</dd>
              </div>
            ))}
          </dl>
          <p className="note">Schools, mosques, the hospital and shopping centres are planned within the masterplan.</p>
        </div>
      </section>

      <section className="maker deck" id="developer">
        <div className="wrap split">
          <div>
            <h2 data-d="words"><Words>{'From the developer of Palm Jumeirah'}</Words></h2>
            <p className="lead" data-d="read"><Words>{'Nakheel is one of Dubai’s main master developers. Palm Springs is the newest community in its portfolio.'}</Words></p>
          </div>
          <dl className="list flush">
            {NAKHEEL.map((n) => (
              <div key={n.name} data-d="right">
                <dt>{n.name}</dt>
                <dd>{n.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="faq deck" id="faq">
        <div className="wrap split">
          <h2 data-d="words"><Words>{'Palm Springs questions, answered'}</Words></h2>
          <div>
            {faqs.map((f) => (
              <details key={f.q} data-d="row">
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <Enquiry interest={interest} setInterest={setInterest} />

      <p className="legal">
        Images are computer-generated impressions and the finished homes may differ. Project information is for general
        guidance only, and is subject to change and confirmation by the developer.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Styles: everything is scoped under .ps, so the rest of the site is untouched */
/* ------------------------------------------------------------------ */

const CSS = `
.ps{--ink:#0a2f26;--deep:#06271f;--leaf:#0d6b50;--mint:#dcf0e7;--g1:#ffd35c;--g2:#eeb02e;--g3:#b67d0b;--gold:linear-gradient(100deg,#ffdf7e,#f6bd3a 50%,#e79a22);--line:#0a2f2629;--display:var(--font-marcellus),"Times New Roman",serif;
  color:var(--ink);background:#fff;font-size:1.0625rem;line-height:1.6;-webkit-font-smoothing:antialiased}
.ps *,.ps *::before,.ps *::after{box-sizing:border-box}
.ps :where(h1,h2,h3,p,ul,ol,dl,dt,dd,figure,fieldset){margin:0;padding:0;border:0}
.ps :where(ol,ul){list-style:none}
.ps :where(button,input,select){font:inherit;color:inherit}
.ps :where(a,button,input,select,summary):focus-visible{outline:3px solid var(--g2);outline-offset:3px}
.ps h1,.ps h2,.ps h3{font-family:var(--display);font-weight:400;text-wrap:balance;color:inherit}
.ps h2{font-size:clamp(2.1rem,4.2vw,3.5rem);line-height:1.1;letter-spacing:-.01em}
.ps h3{font-size:1.6rem;line-height:1.25}
.ps .wrap{max-width:1280px;margin:0 auto;padding:0 clamp(20px,4vw,56px)}
.ps .split{display:grid;gap:clamp(28px,6vw,96px);grid-template-columns:minmax(0,5fr) minmax(0,6fr)}
.ps .split p+p{margin-top:16px;max-width:60ch}
.ps .lead{margin-top:20px;font-size:1.25rem;line-height:1.5;max-width:34em}
.ps .flush{margin-top:6px}
.ps .note{margin-top:20px;font-size:1rem;opacity:.78;max-width:60ch}
.ps .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.ps .cta{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 28px;border:0;border-radius:999px;background:var(--gold);color:var(--ink);font-weight:600;text-decoration:none;cursor:pointer;white-space:nowrap}
.ps .cta:hover{filter:brightness(1.08)}
.ps .cta:disabled{opacity:.6;cursor:default}

.ps .flight{position:relative;background:var(--deep)}
.ps .stage{position:sticky;top:0;height:100vh;height:100svh;overflow:hidden;color:#fff}
.ps .poster{object-fit:cover}
.ps .view{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .7s}
.ps .view.on{opacity:1}
.ps .caption .sub{margin-top:10px;font-family:var(--display);font-size:clamp(1.35rem,2.3vw,2rem);line-height:1.2}
.ps .caption h1{width:fit-content;background:linear-gradient(180deg,#fff0b0 8%,#f0c020 48%,#d4a017 88%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 1px 0 #8a6508) drop-shadow(0 3px 0 #6d4f05) drop-shadow(0 10px 18px rgba(4,36,28,.7))}
.ps .stages{display:flex;flex-wrap:wrap;gap:8px 28px;margin-top:18px;font-size:clamp(1.05rem,1.4vw,1.25rem)}
.ps .stages li{padding-top:8px;border-top:3px solid #ffffff59;color:#ffffffbf;transition:color .3s,border-color .3s}
.ps .stages .on{border-color:var(--g1);color:#fff}
.ps .shade,.ps .floor{position:absolute;inset:0;pointer-events:none}
.ps .shade{background:radial-gradient(ellipse 74% 66% at 0% 96%,rgba(4,36,28,.84) 0,rgba(4,36,28,.62) 42%,rgba(4,36,28,0) 100%)}
.ps .floor{top:auto;height:180px;background:linear-gradient(to top,rgba(4,36,28,.9) 0,rgba(4,36,28,.6) 48%,transparent)}
.ps .captions{position:absolute;left:0;right:0;bottom:128px;pointer-events:none}
.ps .caption{position:absolute;left:clamp(20px,4vw,56px);right:20px;bottom:0;max-width:1100px;will-change:opacity,transform}
.ps .caption h1{font-size:clamp(2.6rem,6.2vw,5.6rem);line-height:1.04;padding-bottom:.06em}
.ps .caption h2{font-size:clamp(2.2rem,4.4vw,3.9rem);line-height:1.04}
.ps .caption p{margin-top:14px;font-size:clamp(1.1rem,1.5vw,1.3rem);line-height:1.45;max-width:34em}
.ps .controls{position:absolute;left:clamp(20px,4vw,56px);right:clamp(20px,4vw,56px);bottom:28px;display:flex;align-items:center;gap:32px}
.ps .play{display:inline-flex;align-items:center;gap:10px;min-height:52px;min-width:164px;padding:0;border:0;background:none;cursor:pointer;font-weight:600;white-space:nowrap}
.ps .play svg{fill:var(--g1);flex:none}
.ps .scrub{position:relative;flex:1;display:flex}
.ps .rail{position:absolute;left:0;right:0;top:8px;height:3px;background:#ffffff4d}
.ps .rail div{height:100%;background:var(--gold);transform:scaleX(0);transform-origin:left}
.ps .scrub button{position:relative;flex:1 1 0;min-width:0;height:48px;padding:18px 0 0;border:0;background:none;text-align:left;font-size:1rem;cursor:pointer;opacity:.82;white-space:nowrap}
.ps .scrub button::before{content:"";position:absolute;left:0;top:4px;width:3px;height:11px;background:#fff}
.ps .scrub button:hover,.ps .scrub [aria-current]{opacity:1}
.ps .scrub [aria-current]{font-weight:600}

.ps [data-d]{transform-origin:50% 50%}
.ps .w{display:inline-block}
.ps [data-d=read] .w{display:inline}
.ps .slats{position:relative;margin-top:clamp(32px,5vw,64px)}
.ps .slats>div{position:absolute;top:0;bottom:0;overflow:hidden}
.ps .slats .whole{position:absolute;top:0;bottom:0}
.ps .slats img{object-fit:cover}

/* Sections lie on top of each other like cards in a deck */
.ps .deck,.ps .enquire{position:relative;overflow:clip;border-radius:36px 36px 0 0;margin-top:-36px;padding:clamp(80px,9vw,140px) 0 calc(clamp(80px,9vw,140px) + 36px)}
.ps.stack .deck{position:sticky;box-shadow:0 -24px 60px rgba(4,36,28,.22)}
.ps .deck::after{content:"";position:absolute;inset:0;background:var(--deep);opacity:var(--dim,0);pointer-events:none}
.ps .narrow{display:none}
.ps .ask{padding-right:0;text-align:right}
.ps .ask button{min-height:44px;margin:-10px 0;padding:0 4px;border:0;background:none;color:var(--leaf);font-weight:600;text-decoration:underline;text-decoration-color:var(--g2);text-decoration-thickness:2px;text-underline-offset:6px;cursor:pointer}
.ps .homes tbody tr:hover{background:#eefaf4}
.ps .about{background:linear-gradient(180deg,#ffd9ae 0,#ffefdc 26%,#fff 62%)}
.ps .homes{background:#fff}
.ps .plan{background:radial-gradient(ellipse 90% 80% at 82% 0,#138062 0,transparent 70%),var(--ink);color:#fff}
.ps .place{background:linear-gradient(160deg,#c9ecdf,#eefaf4 70%)}
.ps .life{background:#fff}
.ps .maker{background:linear-gradient(120deg,#ffdf7e,#f8b93c 60%,#f29a3a)}
.ps .faq{background:#fff}
.ps .frame{margin-top:clamp(32px,5vw,64px);overflow:hidden;border-radius:20px}
.ps .frame img{display:block;width:100%;height:auto;transform:translateY(var(--slide,0)) scale(var(--zoom,1.14))}
.ps .facts{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:24px 40px;padding-top:32px}
.ps .facts div{display:flex;flex-direction:column-reverse;justify-content:flex-end}
.ps .facts dd{font-family:var(--display);font-size:clamp(2.4rem,4vw,3.4rem);line-height:1.1;color:var(--leaf);text-shadow:1px 1px 0 #f2b63a,2px 2px 0 #eeb02e,3px 3px 0 #dc9c1f,4px 4px 0 #c98c18}
.ps table{width:100%;margin-top:48px;border-collapse:collapse;text-align:left}
.ps thead th{padding:0 16px 12px 0;font-size:1rem;font-weight:400;opacity:.78}
.ps tbody th,.ps tbody td{padding:20px 16px 20px 0;border-top:1px solid var(--line);vertical-align:top;font-weight:400}
.ps tbody th{font-family:var(--display);font-size:1.45rem;line-height:1.25}
.ps small{display:block;margin-top:2px;font-family:inherit;font-size:1rem;opacity:.75}
.ps .price{color:var(--leaf);font-weight:600;white-space:nowrap}
.ps td,.ps .steps,.ps .drive{font-variant-numeric:tabular-nums}

.ps fieldset{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px;min-width:0}
.ps .pick{display:flex;align-items:center;gap:10px;min-height:46px;padding:0 18px 0 14px;border:1.5px solid #ffffff73;border-radius:999px;cursor:pointer;transition:background .2s,color .2s}
.ps .pick:hover{background:#ffffff1f}
.ps .pick:has(:checked){background:var(--gold);border-color:transparent;color:var(--ink);font-weight:600}
.ps .pick input{width:17px;height:17px;margin:0;accent-color:var(--ink);flex:none}

/* Payments as solid 3D blocks: front, lit top and shaded side */
.ps .steps{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:0 34px;align-items:end;margin-top:64px;padding-right:18px}
.ps .steps li{display:flex;flex-direction:column}
.ps .steps strong{margin-bottom:28px;font-size:1rem;font-weight:600;white-space:nowrap}
.ps .steps i{position:relative;display:block;height:calc(var(--h)*var(--p,1)*300px);background:linear-gradient(180deg,#ffd666,#f0a92c)}
.ps .steps i::before{content:"";position:absolute;left:0;right:0;bottom:100%;height:18px;background:#ffeeb8;transform:skewX(-45deg);transform-origin:0 100%}
.ps .steps i::after{content:"";position:absolute;left:100%;top:0;bottom:0;width:18px;background:linear-gradient(180deg,#c9861a,#a4690d);transform:skewY(-45deg);transform-origin:0 0}
.ps .steps b{margin-top:16px;font-family:var(--display);font-size:1.9rem;font-weight:400;line-height:1.1;color:var(--g1)}
.ps .steps small{opacity:.85}
.ps .steps span{min-height:7.4em}
.ps .drive li::after{content:"";position:absolute;left:0;bottom:0;height:8px;width:var(--w);background:linear-gradient(90deg,#0d6b50,#1fa27a);box-shadow:1px 1px 0 #084a37,2px 2px 0 #084a37,3px 3px 0 #084a37,4px 4px 0 #084a37;transform:scaleX(var(--p,1));transform-origin:0 0}

.ps .list{margin-top:36px}
.ps .list.flush{margin-top:6px}
.ps .list dt,.ps .amenities dt{font-family:var(--display);font-size:1.4rem;line-height:1.25}
.ps .list dd{margin:4px 0 24px;max-width:50ch}
.ps .drive{margin-top:8px}
.ps .drive li{position:relative;display:flex;justify-content:space-between;gap:16px;padding:20px 0 20px;font-size:1.25rem}
.ps .drive strong{font-weight:600;white-space:nowrap}

.ps .three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(18px,2.4vw,32px);margin-top:52px}
.ps article{position:relative;padding-bottom:96px}
.ps .photo{position:relative;aspect-ratio:4/5;overflow:hidden;border-radius:22px}
.ps .photo img{object-fit:cover;transform:translateY(var(--slide,0)) scale(1.18)}
/* The label floats in front of the photo and moves a little faster */
.ps .label{position:absolute;left:18px;right:18px;bottom:0;min-height:186px;padding:22px;border-radius:16px;background:#fff;box-shadow:0 22px 44px -14px rgba(4,36,28,.42);transform:translateY(calc(var(--slide,0%)*1.1))}
.ps article:nth-child(2) .label{background:var(--leaf);color:#fff}
.ps article:nth-child(3) .label{background:var(--gold)}
.ps .label p{margin-top:8px}
.ps .amenities{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px clamp(24px,4vw,56px);margin-top:72px}
.ps .amenities>div{padding-top:18px;border-top:4px solid var(--g2)}
.ps .amenities>div:nth-child(even){border-color:var(--leaf)}

.ps details{border-bottom:1px solid var(--line)}
.ps summary{padding:18px 0;font-family:var(--display);font-size:1.35rem;line-height:1.3;cursor:pointer}
.ps summary::marker{color:var(--g3)}
.ps details p{padding:0 0 22px;max-width:60ch}

.ps .enquire{background:var(--deep);color:#fff;padding:clamp(64px,7vw,104px) 0;font-size:1rem}
.ps .enquire .back{object-fit:cover}
.ps .enquire::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(90deg,rgba(4,36,28,.92) 0,rgba(4,36,28,.74) 55%,rgba(4,36,28,.42))}
.ps .enquire .wrap{position:relative;z-index:2}
.ps .enquire .split{align-items:center;grid-template-columns:minmax(0,1fr) minmax(0,440px)}
.ps .enquire h2{font-size:clamp(1.9rem,3.2vw,2.7rem)}
.ps .enquire .lead{font-size:1.1rem;max-width:28em}
.ps .card{padding:26px;border-radius:22px;background:#fff;color:var(--ink);box-shadow:0 30px 70px -20px rgba(0,0,0,.55)}
.ps form{position:relative;display:flex;flex-direction:column;gap:14px}
.ps form label{display:block;margin-bottom:5px;font-size:.94rem;font-weight:600}
.ps .field{position:relative;display:flex;align-items:center;gap:10px;height:46px;padding:0 14px;border:1.5px solid #7f978d;border-radius:12px;background:#fff;transition:border-color .2s,box-shadow .2s}
.ps .field:focus-within{border-color:var(--g2);box-shadow:0 0 0 4px rgba(240,192,32,.25)}
.ps .field.bad{border-color:#c22f44}
.ps .field input,.ps .field>select{flex:1;min-width:0;width:100%;height:100%;padding:0;border:0;outline:0;background:none;color:var(--ink);appearance:none;box-shadow:none}
.ps .field>select{cursor:pointer;margin-right:-26px;padding-right:28px;text-overflow:ellipsis}
.ps .field ::placeholder{color:#5b7067;opacity:1}
.ps .icon{flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.ps .icon.house,.ps .icon.shield{color:var(--g3)}
.ps .code{position:relative;display:flex;align-items:center;gap:5px;height:26px;padding-right:12px;border-right:1px solid #c2d2ca;white-space:nowrap}
.ps .code select{position:absolute;inset:-10px 0;width:100%;opacity:0;cursor:pointer}
.ps .code:focus-within{outline:2px solid var(--g2);outline-offset:4px;border-radius:3px}
.ps .err{margin-top:5px;font-size:.9rem;color:#b3273b}
.ps .alert{padding:10px 14px;border-radius:12px;background:#fdeef0;color:#b3273b;font-size:.94rem}
.ps form .cta{width:100%;min-height:48px;gap:8px}
.ps form .cta:disabled{cursor:progress}
.ps .icon.spin{animation:ps-spin 1s linear infinite}
@keyframes ps-spin{to{transform:rotate(1turn)}}
.ps .promise{display:flex;align-items:center;justify-content:center;gap:8px;font-size:.88rem;line-height:1.4;color:#4a6057}
.ps .trap{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.ps .sent{padding:28px 8px;text-align:center}
.ps .sent .icon{color:var(--g3);stroke-width:2.2}
.ps .sent h3{margin:10px 0 6px}
.ps .again{min-height:44px;margin-top:14px;border:0;background:none;font-weight:600;text-decoration:underline;text-underline-offset:5px;cursor:pointer}
.ps .whats{display:inline-block;margin-top:28px;padding:10px 0;color:var(--g1);text-underline-offset:5px}
.ps .legal{position:relative;padding:28px clamp(20px,4vw,56px);background:var(--deep);color:#ffffffd1;font-size:.95rem;border-top:1px solid #ffffff29}

@media (max-width:1180px){
  .ps .scrub span{display:none}
}
@media (max-width:900px){
  .ps .split,.ps .three,.ps .enquire .split{grid-template-columns:minmax(0,1fr)}
  .ps .amenities,.ps .facts{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ps .hide{display:none}
  .ps .deck,.ps .enquire{border-radius:26px 26px 0 0}
  .ps .photo{aspect-ratio:4/3}
  .ps .label{min-height:0}
  .ps .steps{display:block;margin-top:36px;padding:0}
  .ps .steps li{display:grid;grid-template-columns:4.2ch 1fr auto;gap:0 14px;align-items:center;padding:16px 0 20px}
  .ps .steps strong{grid-area:1/3;margin:0}
  .ps .steps b{grid-area:1/1;margin:0;font-size:1.5rem}
  .ps .steps span{grid-area:1/2;min-height:0}
  .ps .steps i{grid-area:2/1/3/4;height:12px;width:calc(var(--h)*var(--p,1)*96%);margin-top:16px}
  .ps .steps i::before{height:7px}
  .ps .steps i::after{width:7px}
  .ps tbody th{font-size:1.15rem}
  .ps .captions{bottom:172px}
  .ps .shade{background:linear-gradient(to top,rgba(4,36,28,.88) 0,rgba(4,36,28,.62) 42%,transparent 72%)}
  .ps .controls{flex-wrap:wrap;gap:8px 10px;justify-content:space-between;bottom:20px}
  .ps .scrub{order:-1;flex:0 0 100%}
  .ps .scrub span{display:none}
  .ps .play{min-width:0}
  .ps .controls .cta{padding:0 14px}
}
@media (max-width:520px){
  .ps .card{padding:20px 16px}
  .ps .roomy{display:none}
  .ps .narrow{display:inline}
  .ps .stages{gap:6px 14px;font-size:1rem}
  .ps tbody td,.ps tbody th{padding-right:10px}
  .ps .price{font-size:.98rem}
  .ps .amenities{grid-template-columns:minmax(0,1fr)}
}
`;
