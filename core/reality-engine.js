import { baseSceneTypeFor, sceneMeta } from './scene-type-expansion.js';
import { resolveContextAwareConstraints, compatibleOptions, getPoseCameraHint, MIRROR_POSES, THIRD_PERSON_POSES, BEDROOM_THIRD_PERSON_POSES } from './scene-compatibility.js';
import { LOCATION_CATALOG,CLOTHING_CATALOG,HOME_CLOTHING,HAIR_STYLES,BEDROOM_POSES,SELFIE_POSES,LIGHTING_PROFILES,CLOTHING_STYLING,HAND_INTERACTIONS,MAJLIS_ANCHOR,CAR_ANCHOR,BEDROOM_ANCHOR,BEDROOM_CLUTTER_LEVELS,SAUDI_CULTURAL_DRESS_LOCK,SAUDI_SIGNAGE_RULE,LAPTOP_SCENE_CONTEXTS,LAPTOP_SCENE_SEATED_POSES,getAvailableProps,getRemainingHands,getPropHandUsage,getFurnitureGeometryForScene } from './scene-builder.js';
import { BEDROOM_REBUILD_ANCHOR,bedroomPoseOverride,bedroomCameraOverride } from './bedroom-rebuild.js';
import { resolveCameraAngle } from './camera-angle-resolver.js';
import { buildGeometricScene,captureKind,geometricCameraPrompt,parseDistance } from './geometric-scene-engine.js';
import { JACKET_OPTIONS,getJacketPrompt,resolveJacketBaseClothing } from './clothing-config.js';
import { classifyPhysicalLight,physicalLightingGuidance,candidCaptureGuidance } from './photographic-realism.js';
import { textileSurfaceGuidance } from './surface-realism.js';
import { BACKGROUND_CASUAL_CLOTHING,CANDID_BACKGROUND_BEHAVIOR,buildRealismPacket } from './realistic-image-generator.js';
import { resolveQualityText,deduplicateQualityBlocks } from './quality-prompt-compiler.js';

export const REALITY_ENGINE_VERSION='3.0.0';
const clean=v=>typeof v==='string'?v.trim():'';
const words=s=>clean(s).split(/\s+/).filter(Boolean).length;
const by=(list,value)=>list.find(x=>x.value===value||x.prompt===value);
const textOf=(list,value)=>by(list,clean(value))?.prompt||clean(value);
const sentence=s=>{const t=clean(s);return t?(/[.!?]$/.test(t)?t:t+'.'):'';};
const join=parts=>parts.filter(Boolean).map(sentence).join(' ');
const arabia=/\b(?:saudi|riyadh|jeddah|dammam|khobar|yanbu|medina|madinah|makkah|arar|al.ahsa|abha|taif|najran|qassim|jazan|tabuk)\b|السعودية|الرياض|جدة|ينبع/i;
const FRAME={close:'close face framing',chest_up:'chest-up framing',waist_up:'waist-up framing',three_quarter:'three-quarter body framing',full_body:'full-body framing with visible foot-ground contact'};
const CAMERA={xiaomi15_front:'Xiaomi 15 Ultra front camera, approximately 21 mm-equivalent',iphone15pm_front:'iPhone 15 Pro Max front camera, approximately 24 mm-equivalent planning profile',generic_front:'ordinary smartphone front camera, approximately 24 mm-equivalent',smartphone_rear:'ordinary smartphone rear camera, approximately 26 mm-equivalent planning profile'};
const POSES=[...BEDROOM_POSES,...BEDROOM_THIRD_PERSON_POSES,...MIRROR_POSES,...THIRD_PERSON_POSES,...SELFIE_POSES];
const CLOTHES=[...CLOTHING_CATALOG,...HOME_CLOTHING];

function addRepair(repairs,field,from,to,reason){
  if(from!==to)repairs.push({field,from,to,reason});
}
function poseCatalogFor(scene,kind){
  return scene==='bedroom_third_person'?BEDROOM_THIRD_PERSON_POSES:scene.startsWith('bedroom_')&&kind!=='third-person'?BEDROOM_POSES:kind==='mirror'?MIRROR_POSES:kind==='third-person'?THIRD_PERSON_POSES:SELFIE_POSES;
}
function applies(option,garment){
  return !!option&&(option.applicableTo||[]).some(tag=>tag==='all'||(garment?.garmentTags||[]).includes(tag));
}
function selectPose(input,scene,kind,repairs){
  const catalog=poseCatalogFor(scene,kind);
  let value=clean(input.poseValue);
  if(value==='bedroom-stand-window')value='bedroom-stand-curtains';
  const explicit=clean(input.pose);
  let item=by(catalog,value)||by(catalog,explicit);
  if(value&&!item&&by(POSES,value)){
    addRepair(repairs,'pose',value,'automatic','pose incompatible with selected capture');
    value='';
  }
  if(scene.startsWith('inside_car_')){
    const role=scene==='inside_car_driver_selfie'?'driver':scene==='inside_car_passenger_selfie'?'passenger':value==='driver_seat'||/\bdriver seat\b/i.test(explicit)?'driver':'passenger';
    const resolved=role+'_seat';
    addRepair(repairs,'pose',value||resolved,resolved,'stationary vehicle seat selection');
    item=by(SELFIE_POSES,resolved);
    return {value:resolved,text:join([item?.prompt||'seated naturally with real seat support']),seat:role};
  }
  const raw=item?.prompt||(!by(POSES,explicit)?explicit:'')||sceneMeta(scene)?.prompt||'relaxed natural posture appropriate to the setting';
  value=item?.value||value||'';
  return {value,text:scene.startsWith('bedroom_')?bedroomPoseOverride(value,raw):raw,seat:''};
}
function hairText(hair,identity){
  if(!hair)return 'Keep the hair naturally arranged.';
  const h=hair.toLowerCase(), id=by(HAIR_STYLES,hair)?.value||'';
  // Catalog identity is authoritative; free text is read from its affirmative opening clause.
  const opening=h.split(/[.!;]|\b(?:no|not|never|without|do not)\b/i)[0];
  const isBack=/^hair-(?:back-|slicked-back|damp-slicked|tied-back|half-tied)/.test(id)||(!id&&/\bbackward\b|slicked back/.test(opening));
  const isForward=/^hair-forward-/.test(id)||(!id&&/\bforward\b|onto the forehead/.test(opening));
  const isPart=/^hair-(?:side-|deep-side|center-)/.test(id)||(!id&&/\bparted\b|\bparting\b/.test(opening));
  const direction=isBack?'Keep the selected backward strand flow and natural hairline visibility.':isForward?'Maintain the selected forward strand direction and its specified lift or fall; never add hair mass.':isPart?'Keep the selected part and strand flow.':'Keep the selected natural strand direction.';
  return join([hair,direction,identity?'Change direction only, not the original hair mass, density, curl pattern or length.':'Keep baseline hair mass, density, curl pattern and length stable.']);
}
function roomDescription(state){
  const {requested,location,locationValue,pose,light}=state;
  const bedroom=requested.startsWith('bedroom_');
  const modernMajlis=!/traditional/i.test(location+' '+locationValue)&&(/modern.*saudi.*majlis/i.test(location+' '+locationValue)||requested.startsWith('majlis_')&&!locationValue&&!state.locationExplicit);
  const parts=['Location: '+location];
  if(bedroom){
    parts.push(BEDROOM_REBUILD_ANCHOR.room,BEDROOM_REBUILD_ANCHOR.coordinate_frame,
      BEDROOM_ANCHOR.door,BEDROOM_REBUILD_ANCHOR.bed,
      'One compact upholstered chair near the BACK curtains slightly right of center; one primary nightstand and lamp beside the bed; high LEFT-wall split air conditioner; multiple fixed recessed ceiling downlights.',
      BEDROOM_REBUILD_ANCHOR.wardrobe_mirror,BEDROOM_ANCHOR.dresser,BEDROOM_ANCHOR.curtains,BEDROOM_REBUILD_ANCHOR.rug,
      'Dark wood, dark horizontally channeled headboard, grey cotton bedding, cream walls and glossy light-beige tile. A dark bag near the rear-right storage, scattered footwear, draped clothing and a charging cable occupy stable lived-in zones. No extra furniture, visible window or duplicate fixtures.',
      state.clutter);
    if(light.exclusive)parts.push('All ceiling spots and bedside lamp are off; the selected sole source illuminates the room.');
  }else if(modernMajlis){
    parts.push(MAJLIS_ANCHOR.room,MAJLIS_ANCHOR.main_sofa,MAJLIS_ANCHOR.main_sofa_geometry,MAJLIS_ANCHOR.side_sofas,MAJLIS_ANCHOR.coffee_table,MAJLIS_ANCHOR.rug,MAJLIS_ANCHOR.tv_unit,MAJLIS_ANCHOR.decor.replace('provides ordinary residential accent light','is a fixed practical fixture, switched according to selected lighting'));
    if(/seated|sitting/i.test(pose.value+' '+requested))parts.push('Sit on the center cushion of the long right-wall run, not its return or a left-wall seat.');
  }
  if(state.vehicle){
    parts.push(state.vehicle.description,'Parked, stationary, left-hand-drive Saudi-spec vehicle; no driving action.');
    if(pose.seat==='driver')parts.push('Subject on the front LEFT driver seat, steering wheel ahead, console to the right.');
    if(pose.seat==='passenger')parts.push('Subject on the front RIGHT passenger seat, steering wheel on the other side beyond reach, console to the left.');
  }
  if(!bedroom&&!modernMajlis&&!state.vehicle)parts.push('Use ordinary place-specific architecture, practical fixtures, grounded objects, believable circulation and natural environmental depth.');
  return join(parts);
}
function compile(state){
  const {kind,identity,hair,expression,pose,geometry,clothing,light,background,custom,description}=state;
  const subject=identity?'If an identity reference is attached, use it solely to preserve the same person: face and skull proportions, age cues, natural asymmetry, skin tone, hairline, hair density, curl pattern, length, beard density and gaps. Do not inherit its pose, clothing, background or lighting.':'Keep a consistent, anatomically natural adult subject; do not invent a reference identity.';
  const camera=geometricCameraPrompt(geometry,{cameraDescription:CAMERA[geometry.camera.resolved],angle:state.angle,framingDescription:FRAME[geometry.framing]});
  const capture=kind==='mirror'?'One physically correct mirror viewpoint: phone and hand appear in the reflected scene; preserve reflection cone, lateral reversal and occlusion.':kind==='third-person'?'Photographed by another person; the subject does not hold the camera.':'One continuous phone-bearing arm, with anatomically plausible shoulder, elbow and wrist alignment; the phone remains outside the direct front-camera frame.';
  const crowd=background.count===0?'No other people appear.':join([background.count===2?'One or two distinct background people, kept secondary':'Five to seven distinct background people where the frame and available space permit',BACKGROUND_CASUAL_CLOTHING,CANDID_BACKGROUND_BEHAVIOR,'Use natural spacing, independent actions, distinct faces, grounded feet and distance-appropriate detail']);
  const raw=state.realism==='raw'?'Allow genuine low-light noise and darker midtones; no artificial shadow lifting.':'Keep restrained automatic smartphone processing, realistic local contrast and white balance.';
  const appearance='Unretouched natural skin texture, visible skin pores, fine lines, under-eye variation, and source-consistent corneal reflections only where optically resolved. Keep naturally stray hairs consistent with the chosen direction. No beauty filters, plastic skin, waxy skin, skin smoothing, face reshaping, AI face enhancement, artificial skin glow or decorative color grading.';
  const blocks=[
    join(['Generate one authentic, candid, unposed '+state.ratio.prompt+' smartphone photograph',subject,hairText(hair,identity),'Expression: '+expression]),
    join([roomDescription(state),description,crowd,state.saudi?SAUDI_SIGNAGE_RULE:'','Keep subject and environment in one continuous perspective, exposure and depth field; no cutout halos, artificial portrait blur or repeated objects']),
    join([pose.text,state.action,clothing.base,clothing.styling,clothing.outer,clothing.interaction,...state.props.map(p=>p.text),state.laptop,'Support body weight through real contact surfaces; show compression and gravity-dependent folds only where loaded',textileSurfaceGuidance(clothing.base,{jacketId:clothing.jacketId,jacketPlacement:clothing.placement})]),
    join([camera,capture,'Use natural smartphone depth of field. Mild residual chromatic aberration, barrel distortion and vignetting only where physically plausible, never as added effects']),
    join([light.text,light.notes,physicalLightingGuidance(light.text),'Exposure, ISO and HDR record existing illumination; never create light']),
    join([appearance,raw,candidCaptureGuidance(state.captureType),'Keep valid anatomy, real contact shadows and material-specific reflectance; no fused limbs, floating objects or invented micro-detail',custom])
  ];
  const compiled=deduplicateQualityBlocks(blocks);
  return {prompt:compiled.paragraphs.join('\n\n'),sections:compiled.paragraphs,duplicatesRemoved:compiled.removed};
}

// This is the production path. It never invokes the legacy prompt generator.
// Catalogs are injected by the public facade so existing exports remain compatible.
export function generateRealityPrompt(input={},catalogs){
  const repairs=[],warnings=[],removed=[];
  const requested=clean(input.sceneType)||'front_selfie';
  const scene=by(catalogs.scenes,baseSceneTypeFor(requested))||catalogs.scenes[0];
  const kind=captureKind(scene.capture);
  const ratio=by(catalogs.ratios,input.aspectRatio)||catalogs.ratios[0];
  const expression=(by(catalogs.expressions,input.expression)||catalogs.expressions[0]).prompt;
  const identity=input.identityReference!==false;
  const locationValue=clean(input.locationValue)||by(LOCATION_CATALOG,input.location)?.value||'';
  const location=textOf(LOCATION_CATALOG,input.location||locationValue)||'an ordinary, non-iconic Saudi Arabian setting appropriate to the scene';
  const saudi=arabia.test(location+' '+locationValue);
  const pose=selectPose(input,requested,kind,repairs);
  const selectedLight=textOf(LIGHTING_PROFILES,input.lighting||input.lightingValue);
  const contextual=resolveContextAwareConstraints({sceneType:scene.value,requestedSceneType:requested,location,backgroundActivity:clean(input.backgroundActivity)||'normal',lighting:selectedLight});
  warnings.push(...contextual.warnings);
  let lighting=contextual.lighting||'Available natural or practical light appropriate to the chosen location and time';
  if(kind==='direct-selfie'&&classifyPhysicalLight(lighting)==='flash-only'){
    const replacement='phone screen only, a weak near-field source in a dark setting';
    addRepair(repairs,'lighting',lighting,replacement,'rear LED points away from subject during direct front-camera capture');
    lighting=replacement;
  }
  lighting=kind==='direct-selfie'?lighting.replace(/Visible phone edges catching the light\.\s*/gi,''):lighting;
  const lightProfile=classifyPhysicalLight(lighting),exclusive=['screen-only','flash-only'].includes(lightProfile);
  const garment=by(CLOTHES,clean(input.clothingValue))||by(CLOTHES,clean(input.clothing));
  const base=textOf(CLOTHES,input.clothing||input.clothingValue)||'ordinary context-appropriate clothing with authentic textile weight and seams';
  const jacketId=Object.hasOwn(JACKET_OPTIONS,input.jacketId)?input.jacketId:'';
  const wearing=input.isWearingJacket!==false;
  const style=by(CLOTHING_STYLING[garment?.category]||[],input.clothingStyling);
  const styling=applies(style,garment)&&!(jacketId&&/\b(?:jacket|blazer|coat|vest)\b/i.test(style.prompt))?style.prompt:'';
  const candidate=by(HAND_INTERACTIONS,input.handInteraction);
  const handBefore=getRemainingHands(requested,scene.capture,'none',pose.value,'none');
  const usage=candidate?.value==='pocket-hands'?2:candidate?.value&&candidate.value!=='none'?1:0;
  const interactionFits=applies(candidate,garment)&&usage<=handBefore&&pose.value!=='bedroom-phone-only'&&!(jacketId&&/\b(?:jacket|blazer|coat|vest)\b/i.test(candidate.prompt));
  const interaction=interactionFits?candidate.prompt:'';
  const interactionValue=interactionFits?candidate.value:'none';
  if(candidate&&candidate.value!=='none'&&!interactionFits)addRepair(repairs,'hand_interaction',candidate.value,'none','incompatible garment or insufficient available hands');
  const available=getAvailableProps(requested,scene.capture,locationValue||location,pose.value,interactionValue);
  let remaining=getRemainingHands(requested,scene.capture,'none',pose.value,interactionValue);
  const poseHands=(kind==='third-person'?2:1)-remaining;
  const props=[];
  for(const [field,value] of [['heldProp',input.heldProp],['secondaryProp',input.secondaryProp]]){
    if(!value||value==='none')continue;
    const prop=by(available,value);
    const hands=prop?getPropHandUsage(prop,remaining):0;
    if(!prop||!hands||hands>remaining||props.some(p=>p.id===prop.value)){
      addRepair(repairs,field,value,'none','unavailable prop or insufficient hand budget');
      continue;
    }
    const grip=prop.grip==='one-or-two-hands'?' Use exactly '+hands+' hand(s) for this object.':'';
    props.push({id:prop.value,hands,text:prop.prompt+grip,field});remaining-=hands;
  }
  const placement=!jacketId?'none':wearing?'worn':remaining>0&&pose.value!=='bedroom-phone-only'?'held':'set_aside';
  if(jacketId&&!wearing&&placement==='set_aside')addRepair(repairs,'jacket_placement','held','set_aside','no free hand; preserve inner clothing only');
  const clothing={base:resolveJacketBaseClothing(base,jacketId),styling,interaction,jacketId,placement,outer:getJacketPrompt(jacketId,wearing,placement==='held')};
  const background={activity:contextual.backgroundActivity,count:contextual.privateContext||contextual.backgroundActivity==='quiet'?0:contextual.backgroundActivity==='lively'?7:2};
  const context={captureType:scene.capture,lighting,identityReference:identity,backgroundActivity:background.count?'normal':'quiet',jacketPlacement:placement};
  const sanitize=(field,value)=>{
    const r=resolveQualityText(value,context);
    removed.push(...r.removed.map(x=>({...x,field})));
    return r.text;
  };
  const description=sanitize('description',clean(input.description)||sceneMeta(requested)?.prompt||'');
  const custom=sanitize('customConstraints',input.customConstraints);
  const notes=exclusive?'':sanitize('lightingNotes',input.lightingNotes);
  if(exclusive&&clean(input.lightingNotes))removed.push({field:'lightingNotes',text:clean(input.lightingNotes),reason:'exclusive source takes precedence'});
  const hair=textOf(HAIR_STYLES,input.hairStyle);
  const rawAngle=resolveCameraAngle({sceneType:scene.value,requestedSceneType:requested,captureType:scene.capture,pose:pose.value||pose.text,angle:input.angle,seed:input.seed,time:input.time});
  let angle=requested.startsWith('bedroom_')?bedroomCameraOverride(pose.value,rawAngle):rawAngle;
  if(pose.seat==='passenger') angle=angle.replace(/driver-held/gi,'subject-held').replace(/steering-wheel perspective/gi,'passenger-side cabin perspective').replace(/dashboard and steering-wheel geometry/gi,'dashboard and passenger-side cabin geometry');
  const camera=clean(input.camera)||(kind==='direct-selfie'?'xiaomi15_front':'smartphone_rear');
  const frame=by(catalogs.framings,input.framing)?.value||(kind==='third-person'&&requested==='full_body_third_person'?'full_body':'chest_up');
  const geometry=buildGeometricScene({sceneType:requested,captureType:scene.capture,camera,aspectRatio:ratio.value,framing:frame,cameraDistance:input.cameraDistance,poseCameraDistance:angle,poseValue:pose.value,poseHands,propHands:props.reduce((a,p)=>a+p.hands,0),jacketPlacement:placement,carSeatRole:pose.seat,lighting,hasBackgroundPeople:background.count>0,body:input.bodyGeometry});
  repairs.push(...geometry.repairs);warnings.push(...geometry.warnings);
  const vehicle=pose.seat||requested==='door_open_car_selfie'||input.vehicleDescription?{description:clean(input.vehicleDescription)||[CAR_ANCHOR.model,CAR_ANCHOR.exterior_color,CAR_ANCHOR.interior_seats,CAR_ANCHOR.dashboard,CAR_ANCHOR.steering_wheel,CAR_ANCHOR.center_console,CAR_ANCHOR.roof,CAR_ANCHOR.windows].join(', ')}:null;
  const laptopKey=requested.startsWith('bedroom_')?'bedroom_seated':requested.startsWith('majlis_')?'majlis_seated':requested.startsWith('office_')?'office_seated':'';
  const laptop=laptopKey&&LAPTOP_SCENE_SEATED_POSES.has(pose.value)&&!props.some(p=>/^macbook-/.test(p.id))?LAPTOP_SCENE_CONTEXTS[laptopKey]:'';
  const state={requested,sceneType:scene.value,captureType:scene.capture,kind,ratio,identity,hair,expression,location,locationValue,locationExplicit:!!input.location,saudi,pose,angle,geometry,clothing,props,background,light:{profile:lightProfile,exclusive,text:lighting,notes},description,custom,vehicle,laptop,action:sanitize('action',input.action),clutter:BEDROOM_CLUTTER_LEVELS[input.clutterLevel]||BEDROOM_CLUTTER_LEVELS.moderate,realism:clean(input.realismLevel)||'strict'};
  const compiled=compile(state);
  const errors=[...geometry.errors];
  if(!compiled.prompt)errors.push('No prompt compiled.');
  if(!compiled.prompt.includes('visible skin pores'))errors.push('Natural skin fidelity missing.');
  if(jacketId&&!compiled.prompt.includes(JACKET_OPTIONS[jacketId].description))errors.push('Selected jacket description missing.');
  if(background.count&&!compiled.prompt.includes(BACKGROUND_CASUAL_CLOTHING))errors.push('Background behavior constraints missing.');
  if(kind==='direct-selfie'&&!compiled.prompt.includes('phone remains outside'))errors.push('Direct camera ownership missing.');
  if(placement==='held'&&geometry.hands.jacket!==1)errors.push('Jacket hand allocation inconsistent.');
  const packet=buildRealismPacket({sceneType:scene.value,requestedSceneType:requested,captureType:scene.capture,location,clothing:join([clothing.base,clothing.outer]),hairStyle:hair,expression,pose:pose.text,poseValue:pose.value,angle,lighting,aspectRatio:ratio.prompt,backgroundActivity:background.activity,backgroundElements:background.count?['independent background people',BACKGROUND_CASUAL_CLOTHING,CANDID_BACKGROUND_BEHAVIOR]:['no other people appear in this frame'],heldProp:props[0]?.text,secondaryProp:props[1]?.text});
  // The compatibility packet is an export only. It is not fed back into the compiler.
  packet.accessories.prop=props.length?props.map(p=>p.text).join(' '):'none';
  return {schema_version:'3.0.0',engine_version:REALITY_ENGINE_VERSION,mode:'quality',prompt:compiled.prompt,sections:compiled.sections,scene_state:state,geometry,realism_packet:packet,
    config:{requested_scene_type:requested,scene_type:scene.value,capture_type:scene.capture,camera:geometry.camera.resolved,aspect_ratio:ratio.value,expression:clean(input.expression),background_activity:background.activity,background_activity_allowed:[...contextual.backgroundActivityAllowed],realism_level:state.realism,framing:geometry.framing,identity_reference:identity,location,clothing:join([clothing.base,clothing.outer]),jacket_id:jacketId,is_wearing_jacket:jacketId?wearing:null,jacket_placement:placement,hair_style:hair,pose:pose.text,pose_value:pose.value,held_prop:props.find(p=>p.field==='heldProp')?.id||'none',secondary_prop:props.find(p=>p.field==='secondaryProp')?.id||'none',angle,angle_locked_by_pose:!!getPoseCameraHint(pose.value),lighting,lighting_notes:notes,description,custom_constraints:custom,saudi_context:saudi,camera_distance_m:geometry.camera_distance_m,context_warnings:warnings},
    optimization:{duplicates_removed:compiled.duplicatesRemoved,conflicts_removed:removed,geometry_repairs:repairs,optimized_words:words(compiled.prompt)},
    validation:{valid:errors.length===0,errors,warnings:[...warnings,...repairs.map(r=>'Geometry repair ('+r.field+'): '+r.from+' → '+r.to+' ('+r.reason+')'),...removed.map(r=>'Removed conflicting instruction ('+r.reason+'): '+r.text)]},realism_validation:{valid:errors.length===0,errors:errors.map(message=>({message})),warnings:[]}};
}
