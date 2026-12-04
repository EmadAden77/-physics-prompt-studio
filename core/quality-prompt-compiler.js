import { classifyPhysicalLight } from './photographic-realism.js';

export const QUALITY_MODE = 'quality';

// Deterministic, conservative rules. These target recognized contradictions;
// they are not a general-purpose language model or semantic entailment engine.
export function resolveQualityText(value, context = {}) {
  const text = String(value || '').trim();
  const light = classifyPhysicalLight(context.lighting);
  const directSelfie = /selfie/i.test(context.captureType || '') && !/mirror/i.test(context.captureType || '');
  const patterns = [
    ['cosmetic retouching', /\b(?:beauty filters?|beauty mode|skin smoothing|smooth skin|flawless skin|plastic skin|waxy skin|face slimming|face reshaping|eye enlargement|AI face enhancement|airbrushing|airbrushed skin|digital makeup|artificial skin glow|cosmetic relighting)\b/i],
    ['staged background', /\b(?:perfectly dressed background|staged background people|coordinated outfits|posed background people|perfectly coordinated background)\b/i],
    ['artificial portrait blur', /\b(?:artificial bokeh|portrait.mode blur|DSLR bokeh|fake background blur)\b/i]
  ];
  if (context.identityReference !== false) patterns.push(['reference identity lock', /\b(?:increase hair density|thicken(?: the)? hair|denser beard|change(?: the)? face shape|reconstruct(?: the)? face|de.age(?: the)? face)\b/i]);
  if (directSelfie) patterns.push(['direct selfie camera lock', /\b(?:visible phone|phone visible|phone in (?:the )?frame|selfie stick|third.person viewpoint|mirror selfie)\b/i]);
  if (light === 'screen-only' || light === 'flash-only') patterns.push(['exclusive light source', /\b(?:studio lighting|studio fill|ring light|rim light|ceiling lights? (?:on|illuminating)|(?:warm )?(?:cabin|bedside|room) lamp (?:on|illuminating)|add (?:a )?(?:warm )?(?:cabin|bedside|room) lamp|daylight entering|moonlight|ambient room light)\b/i]);
  if (context.backgroundActivity === 'quiet') patterns.push(['empty background', /\b(?:crowd|background people|pedestrians|busy patrons)\b/i]);
  if (context.jacketPlacement === 'worn') patterns.push(['jacket wearing state', /\b(?:holding|carrying|not wearing) (?:the |a )?(?:short black puffer jacket|long black puffer coat|tan quilted suede vest|jacket|coat|vest)\b/i]);
  if (['held','set_aside'].includes(context.jacketPlacement)) patterns.push(['jacket removed state', /\bwearing (?:the |a )?(?:short black puffer jacket|long black puffer coat|tan quilted suede vest|jacket|coat|vest)\b/i]);
  const removed = [];
  // Comma/semicolon/line and sentence boundaries keep negative scope local.
  const clauses = text.split(/[,;\n]+|(?<=[.!?])\s+/).map(s=>s.trim()).filter(Boolean);
  const kept = [];
  for (const clause of clauses) {
    let conflict;
    for (const [reason,pattern] of patterns) {
      const match = pattern.exec(clause);
      if (!match) continue;
      const prefix = clause.slice(0,match.index);
      if (/\b(?:no|not|without|avoid|never|do not|don't|reject)\s+(?:[\w-]+\s+){0,3}$/i.test(prefix) && !(reason==='jacket wearing state' && /^not wearing/i.test(match[0]))) continue;
      conflict=reason; break;
    }
    if (conflict) removed.push({text:clause,reason:conflict});
    else kept.push(clause);
  }
  return {text:kept.join(', '),removed};
}

function canonicalSentence(value) {
  return value.toLowerCase().replace(/^[\s-]+/,'').replace(/[.!?]+$/,'').replace(/\s+/g,' ').trim();
}
export function deduplicateQualityBlocks(blocks) {
  const seen=new Set();
  let removed=0;
  const paragraphs=[];
  for (const block of blocks) {
    const sentences=String(block || '').split(/(?<=[.!?])\s+|\n+/).map(s=>s.trim()).filter(Boolean);
    const retained=[];
    for (const sentence of sentences) {
      const key=canonicalSentence(sentence);
      if (seen.has(key)) { removed++; continue; }
      seen.add(key);
      retained.push(sentence);
    }
    if (retained.length) paragraphs.push(retained.join(' '));
  }
  return {paragraphs,removed};
}

// Each topic has a single owner: no repeated generic verification boilerplate.
// Retain concrete source decisions and merge redundant general guidance.
export function compileQualityPrompt(parts, context = {}) {
  const subject = context.identityReference !== false
    ? 'Use the attached identity reference, if present, as the sole facial identity anchor. Preserve face shape, skull proportions, natural asymmetry, apparent age, skin tone, hairline, hair density, curl pattern, hair length, beard density and natural gaps. Change only the selected hairstyle direction and expression; do not inherit reference pose, wardrobe, lighting or background.'
    : 'Keep the selected subject anatomically natural and internally consistent; no reference identity is required.';
  const skin='Unretouched skin with visible skin pores, genuine tonal variation, natural under-eye texture, source-consistent corneal reflections and naturally stray hairs consistent with the selected hairstyle, only when resolved by distance, focus and illumination. No beauty filters, plastic skin, waxy skin, smoothing, airbrushing, facial reshaping or AI face enhancement.';
  const photo='Authentic smartphone capture with natural focus depth, restrained processing, plausible sensor noise and white balance; retain mild optical imperfections only when physically appropriate. No portrait-mode segmentation, cosmetic relighting, artificial bokeh, filters or decorative effects.';
  const blocks=[
    parts.goal,
    [subject,parts.hair,parts.expression,skin].filter(Boolean).join(' '),
    [parts.scene,parts.description,parts.culture,parts.background].filter(Boolean).join('\n'),
    [parts.action,parts.pose,parts.clothing,parts.accessories].filter(Boolean).join('\n'),
    [parts.capture,parts.camera,parts.lens,parts.mirror].filter(Boolean).join('\n'),
    parts.lighting,
    [photo,parts.candid,'Respect gravity, human anatomy, real support and contact shadows, independent silhouettes and actual material response; no fused bodies, malformed hands, duplicate objects or impossible reflections.',parts.specialNegatives,parts.user].filter(Boolean).join('\n')
  ];
  const result=deduplicateQualityBlocks(blocks);
  return {prompt:result.paragraphs.join('\n\n'),sections:result.paragraphs,duplicatesRemoved:result.removed};
}
