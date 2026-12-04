import test from 'node:test';
import assert from 'node:assert/strict';
import {generateImagePrompt} from '../core/prompt-generator.js';
import {resolveQualityText,deduplicateQualityBlocks} from '../core/quality-prompt-compiler.js';

test('quality mode is concise and retains selected identity, wardrobe, background and light',()=>{
  const input={sceneType:'cafe_selfie',location:'ordinary Saudi coffee shop',clothing:'navy wool thobe',jacketId:'tan_vest',lighting:'mixed cafe practical ceiling lighting',seed:42};
  const full=generateImagePrompt(input);
  const q=generateImagePrompt({...input,mode:'quality'});
  assert.equal(q.mode,'quality');
  assert.ok(q.prompt.length<full.prompt.length);
  assert.equal(q.validation.valid,true,q.validation.errors.join(' '));
  for(const token of ['navy wool thobe','wearing tan quilted suede vest','hair density','ordinary mismatched casual clothes','mixed cafe practical ceiling lighting','visible skin pores']) assert.ok(q.prompt.includes(token),token);
  assert.notEqual(q.sections.length,23);
});
test('quality compiler removes duplicate sentences across blocks without dropping unique text',()=>{
  const r=deduplicateQualityBlocks(['A real room. Keep hair density.','Keep hair density. Preserve clothing.']);
  assert.equal(r.removed,1);
  assert.deepEqual(r.paragraphs,['A real room. Keep hair density.','Preserve clothing.']);
});
test('quality conflict resolver prioritizes selected camera and exclusive light, keeps negative constraints',()=>{
  const r=resolveQualityText('dark navy thobe, visible phone, add a warm cabin lamp, skin smoothing, no beauty filters, relaxed posture',{captureType:'front-camera selfie',lighting:'phone screen only'});
  assert.equal(r.removed.length,3);
  assert.match(r.text,/dark navy thobe/);
  assert.match(r.text,/no beauty filters/);
  assert.match(r.text,/relaxed posture/);
});
test('quality output records conflicts rather than silently losing them',()=>{
  const q=generateImagePrompt({mode:'quality',sceneType:'bedroom_selfie',lighting:'phone-screen-only lighting',customConstraints:'dark navy thobe, visible phone, add a warm cabin lamp, skin smoothing'});
  assert.equal(q.optimization.conflicts_removed.length,3);
  assert.ok(q.validation.warnings.some(x=>x.includes('visible phone')));
  assert.doesNotMatch(q.prompt,/add a warm cabin lamp/);
});
test('quality bedroom uses current reference layout, not obsolete fixture and size rules',()=>{
  const q=generateImagePrompt({mode:'quality',sceneType:'bedroom_selfie'});
  assert.match(q.prompt,/high LEFT-wall split air conditioner/);
  assert.match(q.prompt,/chair near the BACK curtains/);
  assert.doesNotMatch(q.prompt,/160 x 200 cm|Six recessed ceiling spotlights|fixed two-by-three grid|chair is fixed against the FRONT wall/i);
});
test('legacy and ultra-short modes remain available',()=>{
  assert.equal(generateImagePrompt({mode:'full'}).sections.length,23);
  assert.ok(generateImagePrompt({mode:'ultra-short'}).prompt.split(/\s+/).filter(Boolean).length<=80);
});
