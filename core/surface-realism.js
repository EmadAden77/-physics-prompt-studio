// Prompt-only adaptation of documented scene integration, textile and identity skills.
// These rules describe photographic output; they do not process pixels or simulate cloth.
export const SURFACE_REALISM_SOURCES = Object.freeze([
  'https://www.skills.sh/immamdouhaboammar/designly/manipulation-director',
  'https://www.skills.sh/runware/runware-skills/composite-scene',
  'https://www.skills.sh/mengto/skills/3d-cloth-material',
  'https://www.skills.sh/runware/runware-skills/character-consistency',
  'https://www.skills.sh/runware/runware-skills/photoreal-stills',
  'https://www.skills.sh/dnviti/artcraft-skills/photocraft-images'
]);

export function backgroundSurfaceGuidance({hasPeople = false, captureType = ''} = {}) {
  const optics = /mirror/i.test(captureType)
    ? 'The reflected room and subject must share the same physically valid reflected viewpoint.'
    : 'Use one camera viewpoint and coherent perspective for the subject and all environmental depth layers.';
  return [
    optics,
    'BACKGROUND REALISM: Keep foreground, middle distance and distant background at scales consistent with camera perspective. Preserve continuous architecture, believable sightlines and correctly occluded objects. Make edges, focus transitions, noise and color response consistent with one smartphone exposure; avoid cutout halos, pasted-on backdrops and artificial portrait-mode segmentation. Ordinary wear and small incidental objects must suit the actual place, not become staged clutter. Do not invent objects outside the chosen scene or override a locked room layout.',
    hasPeople
      ? 'Background people remain secondary, independently occupied and unposed, with different everyday garments, plausible spacing, natural body language and mutual occlusion. Their faces, proportions, clothing detail and shadows must remain appropriate to their distance; do not make strangers pose for the selfie or repeat identical faces or outfits.'
      : 'Respect the resolved occupancy; do not introduce background people merely to make the scene feel lively.'
  ].join(' ');
}

const TEXTILE_RULES = Object.freeze({
  puffer:'For the padded outerwear, show the actual baffle or quilt geometry, gentle shell sheen, insulation loft and local compression at elbows and contact points. Keep seam channels continuous and preserve hardware, pocket openings and collar shape.',
  suede:'Use the short directional nap of suede rather than a woven grid or glossy leather finish. Its light and dark patches follow pile direction, pressure and lighting. Preserve the specified quilting, seam geometry and zipper.',
  wool:'Show dense wool or wool-blend yarn character, soft diffuse response and weight-dependent drape without exaggerated fuzz.',
  cotton:'Use cotton-appropriate matte diffuse response, realistic seam puckering and soft creases; preserve knit loops only for actual knitted cotton and woven structure only for woven cotton.',
  linen:'Use restrained irregular yarn and characteristic creases where resolvable, without turning the garment into a coarse mesh.',
  denim:'Use the fabric-specific twill direction, stronger seams, restrained abrasion in genuine wear zones and fold stiffness.',
  silk:'Use restrained directional sheen and thin-fabric drape appropriate to silk or satin, not mirror-like plastic gloss.'
});

export function textileSurfaceGuidance(clothing = '', {jacketId = '', jacketPlacement = 'none'} = {}) {
  const text = String(clothing).toLowerCase();
  const rules = [];
  for (const [pattern,key] of [[/\bwool\b/,'wool'],[/\bcotton\b/,'cotton'],[/\blinen\b/,'linen'],[/\bdenim\b/,'denim'],[/\b(?:silk|satin)\b/,'silk'],[/\bsuede\b/,'suede'],[/\bpuffer\b/,'puffer']]) {
    if (pattern.test(text)) rules.push(TEXTILE_RULES[key]);
  }
  const outer = jacketId === 'tan_vest' ? 'suede' : ['black_puffer','long_black_coat'].includes(jacketId) ? 'puffer' : '';
  if (outer && jacketPlacement !== 'set_aside') rules.push(TEXTILE_RULES[outer]);
  return [
    'TEXTILE REALISM: Fabric has actual thickness, continuous seams, hems and mechanically supported folds. Keep thread scale and orientation stable along folds; never stretch a printed-looking texture across unrelated panels. Tension follows shoulders, elbows, knees and fastenings; compression follows weight and contact. Fold valleys receive less light than exposed crests. Show only fiber or weave detail that the actual fabric, distance, focus and illumination resolve. Smooth synthetic shells and suede must not acquire a fictitious woven grid. Keep original garment color, cut and pattern.',
    ...new Set(rules)
  ].join(' ');
}

export function unretouchedFaceGuidance(identityReference = true) {
  return [
    identityReference
      ? 'IDENTITY FIDELITY: If a reference is attached, preserve the same person and their actual facial proportions, age cues, hairline, hair density, beard distribution, natural skin tone and asymmetry. Do not redesign features or import the reference expression, clothing, lighting or background unless selected.'
      : 'IDENTITY FIDELITY: Keep the chosen subject consistent without inventing a reference identity.',
    'UNRETOUCHED FACE: Retain irregular pore visibility, fine lines, genuine tonal variation and natural under-eye texture when optically resolvable. Preserve physically plausible skin translucency and localized natural sheen; do not manufacture pores, blemishes, age lines or facial hair. No plastic or waxy appearance, beauty filters, skin smoothing, facial reshaping, airbrushing, cosmetic relighting, artificial skin glow, eye enlargement, digital makeup or AI face enhancement. Keep normal smartphone exposure and color processing without selective cosmetic changes.'
  ].join(' ');
}

export const COMPACT_SURFACE_CUES = Object.freeze([
  'unretouched, no beauty filters',
  'coherent background perspective',
  'natural fabric folds'
]);

// Only positive requests for these effects are rejected; negative constraints
// remain valid. The established full-mode validator retains its result shape.
export const COSMETIC_BANNED_TERMS = Object.freeze([
  'plastic skin','waxy face','plastic face','skin smoothing','face reshaping',
  'beauty filters','beauty mode','airbrushing','cosmetic relighting',
  'digital makeup','ai face enhancement','face beautification',
  'artificial skin glow','eye enlargement','face slimming'
]);
