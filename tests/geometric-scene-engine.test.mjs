import test from 'node:test';
import assert from 'node:assert/strict';
import {projectionFor,parseDistance,solveArmReach,planSelfieDistance,buildGeometricScene,resolveCameraProfile} from '../core/geometric-scene-engine.js';
import {generateImagePrompt} from '../core/prompt-generator.js';

test('pinhole projection follows aspect ratio and focal length',()=>{
  const p=projectionFor('xiaomi15_front','9:16'),wide=projectionFor('xiaomi15_front','16:9'),long=projectionFor('smartphone_rear','9:16');
  assert.ok(p.vertical_fov_deg>p.horizontal_fov_deg);
  assert.equal(p.vertical_fov_deg,wide.horizontal_fov_deg);
  assert.ok(long.vertical_fov_deg<p.vertical_fov_deg);
});
test('explicit distance parser distinguishes units and ranges',()=>{
  assert.equal(parseDistance('45 cm').mid_m,.45);
  assert.equal(parseDistance('45–60 cm').mid_m,.525);
  assert.equal(parseDistance('0.5 m').mid_m,.5);
  assert.equal(parseDistance('unknown'),null);
});
test('two-link solver rejects unreachable lengths and validates bent arm',()=>{
  assert.equal(solveArmReach(2).reachable,false);
  assert.equal(solveArmReach(.5).reachable,true);
  assert.equal(solveArmReach(.68).reachable,false);
});
test('direct selfie repairs unreachable distance and standing full-body framing',()=>{
  const r=planSelfieDistance(2,projectionFor('xiaomi15_front','9:16'),'full_body');
  assert.equal(r.valid,true);
  assert.equal(r.distance_repaired,true);
  assert.equal(r.framing_repaired,true);
  assert.ok(r.distance_m<.75);
});
test('mirror and third-person use rear camera without direct-arm constraints',()=>{
  for(const captureType of ['mirror selfie','third-person smartphone photograph']){
    const r=buildGeometricScene({captureType,camera:'xiaomi15_front',cameraDistance:'2 m',framing:'full_body'});
    assert.equal(r.camera.resolved,'smartphone_rear');
    assert.equal(r.reach,null);
    assert.equal(r.framing,'full_body');
  }
});
test('scene graph captures hand limits, seat side, illumination and support',()=>{
  const r=buildGeometricScene({captureType:'front-camera selfie',camera:'xiaomi15_front',carSeatRole:'passenger',lighting:'phone screen only',poseHands:1,propHands:1,jacketPlacement:'held'});
  assert.equal(r.valid,false);
  assert.equal(r.seat,'front-right');
  assert.equal(r.lighting.exclusive,true);
  assert.ok(r.graph.relations.some(x=>x.type==='occupies front-right'));
});
test('quality generator publishes resolved geometry and does not emit unreachable user distance',()=>{
  const r=generateImagePrompt({mode:'quality',sceneType:'front_selfie',cameraDistance:'3 m',framing:'full_body',camera:'xiaomi15_front'});
  assert.equal(r.geometry.valid,true);
  assert.ok(r.geometry.repairs.some(x=>x.field==='camera_distance'));
  assert.ok(r.geometry.repairs.some(x=>x.field==='framing'));
  assert.equal(r.config.framing,r.geometry.framing);
  assert.match(r.prompt,/plausible eye-to-camera distance of about \d+ cm/);
  assert.doesNotMatch(r.prompt,/Camera distance: 3 m/);
});
test('quality mirror switches camera profile while retaining reflection constraints',()=>{
  const r=generateImagePrompt({mode:'quality',sceneType:'mirror_selfie',camera:'xiaomi15_front'});
  assert.equal(r.config.camera,'smartphone_rear');
  assert.equal(r.geometry.kind,'mirror');
  assert.match(r.prompt,/physically valid reflection/);
  assert.doesNotMatch(r.prompt,/Xiaomi 15 Ultra front-camera optical profile/);
});
