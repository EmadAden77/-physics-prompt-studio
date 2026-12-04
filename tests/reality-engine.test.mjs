import test from 'node:test';
import assert from 'node:assert/strict';
import {generateImagePrompt} from '../core/prompt-generator.js';
import {BEDROOM_ANCHOR} from '../core/scene-builder.js';

const v3=(input={})=>generateImagePrompt({mode:'quality',seed:42,...input});
test('V3 independently exposes a resolved scene and a compact coherent prompt',()=>{
  const r=v3({sceneType:'cafe_selfie',location:'ordinary Saudi cafe',clothing:'navy wool thobe',jacketId:'tan_vest'});
  assert.equal(r.engine_version,'3.0.0');
  assert.equal(r.scene_state.clothing.placement,'worn');
  assert.equal(r.validation.valid,true,r.validation.errors.join(' '));
  assert.match(r.prompt,/wearing tan quilted suede vest/);
  assert.match(r.prompt,/ordinary mismatched casual clothes/);
  assert.ok(r.sections.length<23);
  assert.equal(r.optimization.original_words,undefined);
});
test('V3 deterministic and retains camera facing and explicit distance for mirror and direct captures',()=>{
  const input={sceneType:'mirror_selfie',camera:'xiaomi15_front',cameraDistance:'1 m'};
  assert.deepEqual(v3(input),v3(input));
  assert.equal(v3(input).config.camera,'smartphone_rear');
  const direct=v3({sceneType:'front_selfie',cameraDistance:'2 m',framing:'full_body'});
  assert.ok(direct.geometry.repairs.some(r=>r.field==='camera_distance'));
  assert.ok(direct.geometry.repairs.some(r=>r.field==='framing'));
  assert.match(direct.prompt,/phone remains outside/);
});
test('V3 resolves removed jacket without consuming an unavailable hand',()=>{
  const r=v3({sceneType:'bedroom_selfie',poseValue:'bedroom-phone-only',jacketId:'tan_vest',isWearingJacket:false});
  assert.equal(r.config.jacket_placement,'set_aside');
  assert.equal(r.geometry.hands.jacket,0);
  assert.match(r.prompt,/set aside off-frame/);
});
test('V3 resolves direct rear flash and suppresses conflicting cosmetic requests',()=>{
  const r=v3({sceneType:'bedroom_selfie',lighting:'pitch-dark bedroom with phone rear LED flash as the only light source',lightingNotes:'add a lamp',customConstraints:'skin smoothing, visible phone, no beauty filters'});
  assert.equal(r.scene_state.light.profile,'screen-only');
  assert.equal(r.scene_state.light.notes,'');
  assert.ok(r.optimization.conflicts_removed.some(x=>x.text==='skin smoothing'));
  assert.ok(r.optimization.geometry_repairs.some(x=>x.field==='lighting'));
  assert.match(r.prompt,/screen only/);
});
test('V3 keeps current bedroom geometry in both production and legacy modes',()=>{
  assert.match(BEDROOM_ANCHOR.air_conditioner,/LEFT wall/);
  assert.match(BEDROOM_ANCHOR.bedroom_chair,/BACK curtains/);
  for(const r of [v3({sceneType:'bedroom_selfie'}),generateImagePrompt({sceneType:'bedroom_selfie',mode:'full'})]){
    assert.doesNotMatch(r.prompt,/air conditioner is fixed high on the FRONT wall|160 x 200 cm|Six recessed ceiling spotlights|two shoe pairs|dark tufted headboard/i);
  }
});
test('V3 selected vehicle and driver side remain authoritative',()=>{
  const r=v3({sceneType:'inside_car_selfie',poseValue:'driver_seat',vehicleDescription:'ordinary white sedan'});
  assert.equal(r.geometry.seat,'front-left');
  assert.match(r.prompt,/ordinary white sedan/);
  assert.doesNotMatch(r.prompt,/Range Rover Sport/);
});
test('V3 quiet background is not populated by generic profile defaults',()=>{
  const r=v3({sceneType:'bedroom_selfie',backgroundActivity:'lively'});
  assert.equal(r.scene_state.background.count,0);
  assert.match(r.prompt,/No other people appear/);
  assert.doesNotMatch(r.prompt,/ordinary mismatched casual clothes/);
});


test('V3 selected hair direction cannot be inverted by a negative clause',()=>{
  for(const hairStyle of ['hair-back-separated','hair-back-natural','hair-side-part-left','hair-messy-natural']){
    const r=v3({hairStyle});
    assert.doesNotMatch(r.prompt,/Maintain the selected forward strand direction/i,hairStyle);
  }
  assert.match(v3({hairStyle:'hair-forward-natural'}).prompt,/Maintain the selected forward strand direction/i);
});
test('V3 passenger angle cannot inherit driver-side steering geometry',()=>{
  const r=v3({sceneType:'inside_car_passenger_selfie',angle:'driver_eye_level'});
  assert.equal(r.geometry.seat,'front-right');
  assert.doesNotMatch(r.prompt,/driver-held|steering-wheel perspective/i);
});
test('V3 preserves explicit third-person distance rather than a default selfie distance',()=>{
  const r=v3({sceneType:'third_person_portrait',cameraDistance:'2 m'});
  assert.equal(r.config.camera_distance_m,2);
  assert.match(r.prompt,/Camera-to-subject distance approximately 2 m/i);
});
