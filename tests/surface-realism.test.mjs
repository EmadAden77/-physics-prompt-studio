import test from 'node:test';
import assert from 'node:assert/strict';
import {backgroundSurfaceGuidance,textileSurfaceGuidance,unretouchedFaceGuidance,COMPACT_SURFACE_CUES} from '../core/surface-realism.js';
import {generateImagePrompt,buildUltraShortPrompt,validateRealism,REALISM_KEYWORDS} from '../core/prompt-generator.js';

test('background uses coherent depth, occlusion and one camera viewpoint without adding people',()=>{
  const text=backgroundSurfaceGuidance({hasPeople:false});
  assert.match(text,/scales consistent with camera perspective/);
  assert.match(text,/do not introduce background people/);
  assert.doesNotMatch(text,/different everyday garments/);
  assert.match(backgroundSurfaceGuidance({hasPeople:true}),/independently occupied and unposed/);
  assert.match(backgroundSurfaceGuidance({captureType:'mirror selfie'}),/reflected viewpoint/);
});
test('textile rules are material-specific and conditional on resolvability',()=>{
  const puffer=textileSurfaceGuidance('cotton shirt',{jacketId:'black_puffer',jacketPlacement:'worn'});
  assert.match(puffer,/insulation loft/);
  assert.match(puffer,/actual fabric, distance, focus and illumination/);
  assert.match(textileSurfaceGuidance('plain thobe',{jacketId:'tan_vest',jacketPlacement:'held'}),/short directional nap of suede/);
  assert.doesNotMatch(textileSurfaceGuidance('plain thobe',{jacketId:'tan_vest',jacketPlacement:'set_aside'}),/short directional nap of suede/);
});
test('face guidance distinguishes reference identity from no-reference mode',()=>{
  assert.match(unretouchedFaceGuidance(true),/hairline, hair density/);
  assert.match(unretouchedFaceGuidance(false),/without inventing a reference identity/);
  assert.match(unretouchedFaceGuidance(true),/No plastic or waxy appearance, beauty filters, skin smoothing/);
});
test('full prompts retain all 23 sections and include background, fabric and face safeguards',()=>{
  const r=generateImagePrompt({sceneType:'cafe_selfie',location:'ordinary Saudi cafe',clothing:'wool thobe',jacketId:'tan_vest'});
  assert.equal(r.sections.length,23);
  assert.equal(r.validation.valid,true,r.validation.errors.join(' '));
  assert.match(r.sections.find(s=>s.startsWith('[OBSERVABLE BACKGROUND ELEMENTS]')),/BACKGROUND REALISM/);
  assert.match(r.sections.find(s=>s.startsWith('[CLOTHING]')),/short directional nap of suede/);
  assert.match(r.sections.find(s=>s.startsWith('[IDENTITY / SUBJECT]')),/UNRETOUCHED FACE/);
});
test('compact mode reserves anti-filter, fabric and background cues even with the longest jacket',()=>{
  const prompt=buildUltraShortPrompt({identitySubject:'long detail '.repeat(500),scene:'busy coffee shop with people',lightingAtmosphere:'phone screen only',jacketId:'tan_vest',isWearingJacket:false});
  assert.ok(prompt.split(/\s+/).filter(Boolean).length<=80);
  for(const term of [...COMPACT_SURFACE_CUES,...REALISM_KEYWORDS]) assert.ok(prompt.includes(term),term);
  assert.match(prompt,/holding tan quilted suede vest, stand collar, full zip, diamond stitching on chest, horizontal stitching on lower body/);
  assert.match(prompt,/screen light only, steep falloff/);
});
test('positive cosmetic instructions are invalid, negative instructions are allowed',()=>{
  const base='visible skin pores, chromatic aberration, corneal reflections, stray hairs.';
  assert.equal(validateRealism(base+' Apply AI face enhancement.').valid,false);
  assert.equal(validateRealism(base+' No AI face enhancement.').valid,true);
  assert.throws(()=>buildUltraShortPrompt({scene:'private bedroom',userConstraints:'Apply skin smoothing.'}),/Realism validation failed/);
  assert.doesNotThrow(()=>buildUltraShortPrompt({scene:'private bedroom',userConstraints:'No skin smoothing.'}));
});
