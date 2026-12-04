// Reference-based outerwear, independent of the existing base-clothing catalog.
export const JACKET_OPTIONS = Object.freeze({
  black_puffer: Object.freeze({
    label: 'جاكيت أسود قصير مبطن',
    description: 'short black puffer jacket, stand collar, snap button front, horizontal quilted stitching, side pockets'
  }),
  long_black_coat: Object.freeze({
    label: 'معطف أسود طويل بغطاء رأس',
    description: 'long black puffer coat with hood, full zip and snap closure, side zip pockets'
  }),
  tan_vest: Object.freeze({
    label: 'فيست شمواه بني جملي مبطن',
    description: 'tan quilted suede vest, stand collar, full zip, diamond stitching on chest, horizontal stitching on lower body'
  })
});

export function getJacketPrompt(jacketId, isWearing = true, canHold = true) {
  if (!Object.hasOwn(JACKET_OPTIONS, jacketId)) return '';
  const desc = JACKET_OPTIONS[jacketId].description;
  if (isWearing !== false) return 'wearing ' + desc;
  if (canHold) return 'not wearing a jacket, inner layers visible, holding ' + desc;
  return 'not wearing a jacket, inner layers visible, ' + desc + ' set aside off-frame';
}

// Existing clothing choices may already include a coat or blazer. The reference
// outerwear overrides that outer layer only, not the selected inner garments.
export function resolveJacketBaseClothing(clothing, jacketId) {
  if (!Object.hasOwn(JACKET_OPTIONS, jacketId)) return clothing;
  if (/\b(?:jacket|coat|blazer|bomber|vest|suit|bisht|outerwear)\b/i.test(clothing)) {
    return 'Use only the inner garments from the selected outfit; omit its original outerwear. Selected outfit: ' + clothing;
  }
  return clothing;
}
