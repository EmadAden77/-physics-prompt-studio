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
