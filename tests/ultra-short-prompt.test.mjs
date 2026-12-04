import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUltraShortPrompt, generateImagePrompt, generatePrompt, REALISM_KEYWORDS } from '../core/prompt-generator.js';
import { validateRealism, enforceBackgroundRealism } from '../core/realistic-image-generator.js';

const input = {
  identitySubject: 'young man taking a smartphone selfie, natural skin texture, smartphone selfie angle',
  scene: 'busy coffee shop with people in the background, warm afternoon light',
  lightingAtmosphere: 'soft natural window light, realistic atmosphere',
  cameraLens: 'front smartphone camera, slight wide-angle selfie distortion',
  userConstraints: 'photorealistic, candid, no studio lighting'
};
const words = text => text.split(/\s+/).filter(Boolean).length;
function assertShort(prompt) {
  assert.ok(words(prompt) <= 80, 'Expected <= 80 words, got ' + words(prompt));
  for (const keyword of REALISM_KEYWORDS) assert.ok(prompt.toLowerCase().includes(keyword), 'Missing ' + keyword);
  assert.doesNotThrow(() => validateRealism(prompt));
}

test('ultra-short prompt retains every realism phrase within 80 words', () => {
  assertShort(buildUltraShortPrompt(input));
});

test('long inputs cannot evict mandatory realism phrases', () => {
  assertShort(buildUltraShortPrompt({ ...input, identitySubject: 'very long detail '.repeat(200), scene: 'busy café with people ' + 'more detail '.repeat(200) }));
});

test('validator rejects each fake-perfect positive instruction before truncation', () => {
  for (const text of ['perfectly dressed background people', 'staged background people', 'coordinated outfits', 'posed background people', 'perfectly coordinated background']) {
    assert.throws(() => validateRealism(text), /Realism validation failed/);
    assert.throws(() => buildUltraShortPrompt({ ...input, userConstraints: 'detail '.repeat(200) + text }), /Realism validation failed/);
  }
  assert.doesNotThrow(() => validateRealism('unposed background people, no coordinated outfits'));
});

test('background enforcement is idempotent and respects empty scenes', () => {
  const original = { SCENE: 'busy cafe with people' };
  const once = enforceBackgroundRealism(original);
  assert.deepEqual(enforceBackgroundRealism(once), once);
  const empty = { SCENE: 'quiet bedroom, no background people' };
  assert.deepEqual(enforceBackgroundRealism(empty), empty);
  const prompt = buildUltraShortPrompt({ scene: 'private bedroom', backgroundActivity: 'quiet' });
  assert.match(prompt, /no background people/);
  assert.doesNotMatch(prompt, /mismatched casual clothes/);
});

test('existing entry point routes only explicit short modes and keeps 23 default sections', () => {
  const config = { sceneType: 'cafe_selfie', location: 'busy Saudi coffee shop', backgroundActivity: 'lively' };
  const full = generateImagePrompt(config);
  assert.equal(full.sections.length, 23);
  assert.equal(full.mode, 'auto_generate');
  assert.equal(full.validation.valid, true);
  assert.match(full.prompt, /ordinary mismatched casual clothes/);
  assert.match(full.prompt, /candid unposed background activity/);
  assert.equal(generateImagePrompt({ ...config, mode: 'full' }).prompt, full.prompt);
  for (const mode of ['ultra-short', 'short']) {
    const result = generateImagePrompt({ ...config, mode });
    assert.equal(result.mode, 'ultra-short');
    assert.equal(result.validation.valid, true);
    assertShort(result.prompt);
    assert.equal(generatePrompt({ ...config, mode }), result.prompt);
  }
});

test('quiet full and short modes do not introduce people', () => {
  const config = { sceneType: 'bedroom_selfie', backgroundActivity: 'quiet' };
  assert.doesNotMatch(generateImagePrompt(config).prompt, /ordinary mismatched casual clothes/);
  const short = generateImagePrompt({ ...config, mode: 'ultra-short' }).prompt;
  assert.match(short, /no background people/);
  assert.doesNotMatch(short, /mismatched casual clothes/);
});

test('jacket option: wearing the black puffer', () => {
  const prompt = buildUltraShortPrompt({identitySubject:'young man taking a selfie',scene:'quiet room',jacketId:'black_puffer',isWearingJacket:true});
  assert.match(prompt,/wearing short black puffer jacket/i);
  assert.match(prompt,/stand collar, snap button front, horizontal quilted stitching, side pockets/i);
  assert.doesNotMatch(prompt,/holding short black puffer jacket/i);
});

test('jacket option: not wearing the jacket (holding it)', () => {
  const prompt = buildUltraShortPrompt({identitySubject:'young man taking a selfie',scene:'quiet room',jacketId:'tan_vest',isWearingJacket:false});
  assert.match(prompt,/not wearing a jacket/i);
  assert.match(prompt,/holding tan quilted suede vest/i);
  assert.match(prompt,/diamond stitching on chest, horizontal stitching on lower body/i);
});

test('ultra-short mode reserves the complete jacket and background realism even with very long input', () => {
  const prompt = buildUltraShortPrompt({...input,identitySubject:'detail '.repeat(400),jacketId:'long_black_coat',isWearingJacket:true});
  assertShort(prompt);
  assert.match(prompt,/wearing long black puffer coat with hood, full zip and snap closure, side zip pockets/i);
});

test('full prompt keeps 23 sections and the selected jacket, with matching compact mode', () => {
  const config={sceneType:'cafe_selfie',location:'busy coffee shop',clothing:'dark navy Saudi thobe',jacketId:'black_puffer'};
  const full=generateImagePrompt(config);
  assert.equal(full.sections.length,23);
  assert.equal(full.validation.valid,true);
  assert.match(full.sections.find(s=>s.startsWith('[CLOTHING]')),/dark navy Saudi thobe.*wearing short black puffer jacket/s);
  assert.equal(full.config.jacket_placement,'worn');
  const short=generateImagePrompt({...config,mode:'ultra-short'});
  assertShort(short.prompt);
  assert.match(short.prompt,/wearing short black puffer jacket/);
});

test('jacket holding respects the existing hand budget and phone-only poses', () => {
  const config={sceneType:'bedroom_selfie',poseValue:'bedroom-phone-only',jacketId:'tan_vest',isWearingJacket:false};
  const full=generateImagePrompt(config);
  assert.equal(full.config.jacket_placement,'set_aside');
  assert.match(full.prompt,/not wearing a jacket, inner layers visible/);
  assert.doesNotMatch(full.prompt,/holding tan quilted suede vest/);
  const short=generateImagePrompt({...config,mode:'ultra-short'});
  assert.match(short.prompt,/set aside off-frame/);
  assert.ok(words(short.prompt)<=80);
});

test('unknown or absent jacket does not alter the prompt', () => {
  assert.equal(buildUltraShortPrompt({...input,jacketId:'toString'}),buildUltraShortPrompt(input));
  assert.equal(generateImagePrompt({seed:42,jacketId:'unknown'}).prompt,generateImagePrompt({seed:42}).prompt);
});
