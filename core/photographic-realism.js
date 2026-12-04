// Original, prompt-only adaptation of the techniques documented in README.
// No renderer, external provider, or network dependency.
export const REALISM_SKILL_SOURCES = Object.freeze([
  'https://www.skills.sh/runware/runware-skills/photoreal-stills',
  'https://www.skills.sh/immamdouhaboammar/designly/photography-director',
  'https://www.skills.sh/scottstts/threejs-awesome-graphics-agent-skills/threejs-lighting-and-gi'
]);

export function classifyPhysicalLight(lighting = '') {
  const text = String(lighting || '').toLowerCase();
  if (/(?:rear led flash|phone led flash|led flash|flash.only)/.test(text) && /only|sole|pitch.dark/.test(text)) return 'flash-only';
  if (/(?:phone.screen|screen emission|screen.only|screen glow|dashboard)/.test(text) && /only|sole|no other light/.test(text)) return 'screen-only';
  if (/screen emission|screen glow|dashboard|phone.screen/.test(text) && /dominated by|primarily/.test(text)) return 'screen-dominant';
  if (/overcast|open shade|skylight.*primarily|lit primarily by skylight/.test(text)) return 'diffuse-daylight';
  if (/daylight.*(?:window|glazing)|(?:window|glazing).*daylight|window light/.test(text)) return 'window';
  if (/sunlight|midday sun|direct sun|golden.hour/.test(text)) return 'sun';
  if (/street|parking|storefront|fuel.station|canopy|promenade|desert.*vehicle/.test(text) && /night|led|fixture|lamp|light/.test(text)) return 'exterior-practical';
  if (/ceiling|lamp|fluorescent|led|practical|indoor/.test(text)) return 'interior-practical';
  return 'available';
}

const LIGHT_RULES = Object.freeze({
  'flash-only': 'The rear LED is a compact source adjacent to the rear lens: shadow offsets follow their physical separation, nearby surfaces are much brighter than distant ones, and specular flash reflections appear only at valid reflection angles. In a mirror shot, flash glare is confined to the actual reflected source. Do not add ambient illumination.',
  'screen-only': 'Treat the screen as a finite, weak luminous rectangle facing the subject, not a point emitter. Illumination changes with distance, screen orientation and facial surface angle. Reproduce its rectangular catchlight only where the corneal reflection permits. Keep remote surfaces dark; no additional key, rim, room or moon light. Screen light does not require the handset to appear in a direct selfie.',
  'screen-dominant': 'The nearby screens provide the primary weak light; allow only secondary sources explicitly present in the selected scene. Their relative brightness, distance, and orientation must account for every illuminated surface.',
  'diffuse-daylight': 'Use the broad sky as a distributed source; near contacts remain locally shadowed, recesses receive less sky, and the apparent source size controls penumbra. Do not introduce direct sunlight into a fully shaded or overcast scene.',
  window: 'Light enters only through the actual opening or glazing. Near-window planes receive greater irradiance; wall and floor bounce is weaker and tinted by their reflectance. The opening and surrounding geometry determine shadows and catchlights. Do not light through opaque trim, curtains or walls.',
  sun: 'Use one consistent solar direction for sunlit patches, cast shadows, sky brightness and specular highlights. Sky illumination is a separate distributed contribution and does not behave as a second sun. Direct sun is effectively directional across the scene, not a nearby point emitter.',
  'exterior-practical': 'Each real fixture creates its own bounded pool of illumination; overlap only when the actual beams intersect. For small sources in their far field use inverse-square distance falloff modified by beam direction and occlusion. Keep gaps and distant surroundings appropriately dark.',
  'interior-practical': 'Respect the actual fixture positions, luminous area and directional emission. Ceiling lights do not act as camera-axis fill. Nearby wall and floor bounce is weaker and colored by the surface. Preserve shadows under eyebrows, nose, chin and furniture according to geometry, with softer edges for larger emitters.',
  available: 'Infer only sources justified by the selected place and time. Do not invent a lighting rig or assume every visible surface is evenly illuminated.'
});

export function physicalLightingGuidance(lighting = '') {
  const profile = classifyPhysicalLight(lighting);
  return [
    LIGHT_RULES[profile],
    'Trace every highlight, cast shadow and catchlight to the same physically possible source arrangement. Shadow softness depends on apparent emitter size and occluder distance. Indirect illumination must be occluded, lose energy at each bounce, and never brighten sealed recesses as if exposed to open sky.',
    'Material response: matte fabric and painted walls scatter light; rough leather spreads specular highlights; smooth glass reflects the actual environment at valid angles; skin has restrained subsurface scattering without a wax-like finish. Exposure and white balance record the existing light; they do not replace it. Preserve local mixed color temperatures where different sources contribute.'
  ].join(' ');
}

export function candidCaptureGuidance(captureType = '') {
  const capture = String(captureType);
  if (/third-person/i.test(capture)) return 'Capture a plausible in-between moment with relaxed asymmetric posture and an ordinary photographer viewpoint; preserve the selected gaze, expression, framing and action. Avoid imposing a selfie arm.';
  if (/mirror/i.test(capture)) return 'Keep the spontaneous handheld mirror composition, the reflected phone and the chosen pose. Small natural framing variation may occur only within the selected crop; never invent a second viewpoint.';
  return 'Capture a casual subject-held moment, with small natural shoulder asymmetry, ordinary arm-length perspective and relaxed facial muscles consistent with the selected expression. Preserve the selected gaze and framing; a selfie subject may look into the lens. Keep the phone outside the direct front-camera frame and avoid a commercial hero pose.';
}

// Small atomic clauses are reserved in the short-mode budget.
export function compactLightingCue(lighting = '') {
  const profile = classifyPhysicalLight(lighting);
  return ({
    'flash-only':'rear LED flash only, steep falloff',
    'screen-only':'screen light only, steep falloff',
    'screen-dominant':'screen-dominant light, steep falloff',
    'diffuse-daylight':'diffuse daylight, soft coherent shadows',
    window:'window light, occluded weaker bounce',
    sun:'one sun direction, coherent shadows',
    'exterior-practical':'local practical lights, natural falloff',
    'interior-practical':'real fixtures, occluded natural bounce',
    available:'real light sources, coherent shadows'
  })[profile];
}
