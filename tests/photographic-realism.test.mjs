import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPhysicalLight, physicalLightingGuidance, candidCaptureGuidance, compactLightingCue } from '../core/photographic-realism.js';
import { generateImagePrompt, buildUltraShortPrompt, REALISM_KEYWORDS } from '../core/prompt-generator.js';
import { LIGHTING_PROFILES } from '../core/scene-builder.js';

const profile = value => LIGHTING_PROFILES.find(item=>item.value===value).prompt;
test('lighting profiles distinguish finite emitters, diffuse sky, directional sun and windows', () => {
  for (const [value,expected] of [
    ['night_phone_screen','screen-only'],['screen_flash_only','screen-only'],
    ['phone_led_flash_only','flash-only'],['night_car_screen_only','screen-dominant'],['day_overcast','diffuse-daylight'],
    ['day_open_shade','diffuse-daylight'],['day_window','window'],
    ['car_daylight','window'],['golden_hour','sun'],['night_led_street','exterior-practical'],
    ['night_majlis_warm','interior-practical']
  ]) assert.equal(classifyPhysicalLight(profile(value)),expected,value);
});
test('screen and flash lighting do not invent ambient sources', () => {
  assert.match(physicalLightingGuidance(profile('night_phone_screen')), /finite, weak luminous rectangle/);
  assert.match(physicalLightingGuidance(profile('night_phone_screen')), /no additional key, rim, room or moon light/i);
  assert.match(physicalLightingGuidance(profile('phone_led_flash_only')), /Do not add ambient illumination/);
  assert.match(physicalLightingGuidance(profile('night_led_street')), /inverse-square/);
  assert.match(physicalLightingGuidance(profile('golden_hour')), /one consistent solar direction/i);
  assert.match(physicalLightingGuidance(profile('day_window')), /opaque trim, curtains or walls/);
});
test('candid capture guidance preserves capture type, selected gaze and identity-related decisions', () => {
  assert.match(candidCaptureGuidance('front-camera selfie'),/preserve the selected gaze/i);
  assert.match(candidCaptureGuidance('mirror selfie'),/reflected phone/);
  assert.match(candidCaptureGuidance('third-person smartphone photograph'),/Avoid imposing a selfie arm/);
});
test('full prompt integrates physical transport without adding sections', () => {
  const result=generateImagePrompt({sceneType:'cafe_selfie',location:'ordinary Saudi coffee shop',lighting:profile('night_cafe_mixed'),jacketId:'black_puffer'});
  assert.equal(result.sections.length,23);
  assert.equal(result.validation.valid,true);
  assert.match(result.sections.find(s=>s.startsWith('[PHYSICAL LIGHTING]')),/Indirect illumination must be occluded/);
  assert.match(result.sections.find(s=>s.startsWith('[SMARTPHONE IMAGE BEHAVIOR]')),/casual subject-held moment/);
});
test('exclusive source suppresses conflicting lighting notes in full mode', () => {
  const result=generateImagePrompt({sceneType:'bedroom_selfie',lighting:profile('screen_flash_only'),lightingNotes:'add a warm cabin lamp'});
  const lighting=result.sections.find(s=>s.startsWith('[PHYSICAL LIGHTING]'));
  assert.doesNotMatch(lighting,/add a warm cabin lamp|Visible phone edges catching/);
  assert.match(lighting,/finite, weak luminous rectangle/);
});
test('short prompts reserve source-specific cue, full jacket and background realism', () => {
  const lighting=profile('night_cafe_mixed');
  const prompt=buildUltraShortPrompt({identitySubject:'long detail '.repeat(300),scene:'busy coffee shop with people',lightingAtmosphere:lighting,jacketId:'tan_vest',isWearingJacket:false});
  assert.ok(prompt.split(/\s+/).filter(Boolean).length<=80);
  assert.ok(prompt.includes(compactLightingCue(lighting)));
  assert.match(prompt,/holding tan quilted suede vest, stand collar, full zip, diamond stitching on chest, horizontal stitching on lower body/);
  for(const keyword of REALISM_KEYWORDS) assert.ok(prompt.includes(keyword),keyword);
});
test('short exclusive screen light retains the actual source when other fields are huge', () => {
  const prompt=buildUltraShortPrompt({identitySubject:'long detail '.repeat(300),scene:'private bedroom',backgroundActivity:'quiet',lightingAtmosphere:profile('screen_flash_only')});
  assert.match(prompt,/screen light only, steep falloff/);
  assert.ok(prompt.split(/\s+/).filter(Boolean).length<=80);
});
