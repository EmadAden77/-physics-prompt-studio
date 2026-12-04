import { classifyPhysicalLight } from './photographic-realism.js';

// Approximate geometric planning, not biometric measurements or a ray tracer.
// Use metres and radians internally; the 35mm-equivalent gate is diagonal-fit.
const DIAGONAL_MM = Math.hypot(36,24);
const FOCAL_MM = Object.freeze({xiaomi15_front:21,iphone15pm_front:24,generic_front:24,smartphone_rear:26});
const round=(x,n=3)=>Number(x.toFixed(n));
const finite=(x)=>typeof x==='number'&&Number.isFinite(x);
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));

export function captureKind(value=''){
  const s=String(value);
  return /mirror/i.test(s)?'mirror':/third-person/i.test(s)?'third-person':/selfie/i.test(s)?'direct-selfie':'third-person';
}

export function resolveCameraProfile(captureType, camera){
  const kind=captureKind(captureType);
  const requested=Object.hasOwn(FOCAL_MM,camera)?camera:null;
  const resolved=kind==='direct-selfie'?(requested&&requested!=='smartphone_rear'?requested:'xiaomi15_front'):'smartphone_rear';
  return {requested,resolved,changed:!!requested&&requested!==resolved};
}

export function projectionFor(camera='xiaomi15_front', aspectRatio='9:16'){
  const focal=FOCAL_MM[camera]||24;
  const [a,b]=String(aspectRatio).split(':').map(Number);
  const ratio=a>0&&b>0&&Number.isFinite(a/b)?a/b:9/16;
  const height=DIAGONAL_MM/Math.hypot(ratio,1),width=height*ratio;
  const horizontal=2*Math.atan(width/(2*focal)),vertical=2*Math.atan(height/(2*focal));
  return {equivalent_focal_mm:focal,aspect:round(ratio,6),horizontal_fov_deg:round(horizontal*180/Math.PI,1),vertical_fov_deg:round(vertical*180/Math.PI,1),vertical_tan_half:Math.tan(vertical/2),assumption:'approximate diagonal-fit 35mm-equivalent pinhole; actual phone crop and correction may differ'};
}

// Only explicit values/ranges with units are interpreted. A range is not an
// exact measurement; use its midpoint for the planning check.
export function parseDistance(value){
  const s=String(value??'').trim().toLowerCase();
  const m=s.match(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?)\s*(cm|mm|m|centimet(?:er|re)s?|met(?:er|re)s?|سم|متر)(?![a-z])/i)
    ||s.match(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(cm|mm|m|centimet(?:er|re)s?|met(?:er|re)s?|سم|متر)(?![a-z])/i);
  if(!m)return null;
  const unit=m[m.length-1],scale=/^(cm|centimet|سم)/i.test(unit)?.01:unit==='mm'?.001:1;
  const low=Number(m[1])*scale,high=(m.length===4?Number(m[2])*scale:low);
  if(!finite(low)||!finite(high)||low<=0||high<low)return null;
  return {min_m:low,max_m:high,mid_m:(low+high)/2};
}

// Two-link reach model: elbow flexion 0° is straight. It checks one necessary
// reach constraint only; full shoulder/wrist articulation is not simulated.
export function solveArmReach(distance,upper=.32,lower=.36){
  if(!finite(distance)||distance<0||!finite(upper)||!finite(lower)||upper<=0||lower<=0)return {reachable:false,reason:'invalid dimensions'};
  const cos=(distance**2-upper**2-lower**2)/(2*upper*lower);
  if(cos < -1-1e-9||cos>1+1e-9)return {reachable:false,reason:'outside two-link reach'};
  const flex=Math.acos(clamp(cos,-1,1))*180/Math.PI;
  return {reachable:flex>=10&&flex<=155,elbow_flexion_deg:round(flex,1),reason:flex<10||flex>155?'outside planning flexion range':null};
}

export function planSelfieDistance(requested,projection,framing='chest_up',body={}){
  const upper=finite(body.upperArmM)&&body.upperArmM>=.2&&body.upperArmM<=.5?body.upperArmM:.32;
  const lower=finite(body.forearmHandM)&&body.forearmHandM>=.2&&body.forearmHandM<=.55?body.forearmHandM:.36;
  // Simplified shoulder at (0.18,-0.25,-0.04), lens at eye-relative
  // (0.10,0.06,z). The offsets are planning assumptions, not measurements.
  const reachAt=(d)=>{
    const z=Math.sqrt(Math.max(0,d*d-.10*.10-.06*.06));
    return solveArmReach(Math.hypot(.10-.18,.06+.25,z+.04),upper,lower);
  };
  const candidates=[];
  for(let i=35;i<=75;i++){const metres=i/100;if(reachAt(metres).reachable)candidates.push(metres);}
  if(!candidates.length)return {valid:false,distance_m:null,reason:'no feasible direct selfie distance under the simplified arm model'};
  const chosen=finite(requested)?requested:.50;
  const distance=candidates.reduce((best,x)=>Math.abs(x-chosen)<Math.abs(best-chosen)?x:best,candidates[0]);
  const extent=2*distance*projection.vertical_tan_half;
  // Approximate required subject span at the reference plane, not a hard
  // real-world crop prediction. A standard selfie cannot reliably frame a
  // standing whole body at arm reach using the selected pinhole lens.
  const spans={close:.30,chest_up:.60,waist_up:1.0,three_quarter:1.40,full_body:1.80};
  const selected=Object.hasOwn(spans,framing)?framing:'chest_up';
  const feasible=spans[selected]<=extent+.08;
  const resolved=feasible?selected:Object.keys(spans).filter(k=>spans[k]<=extent+.08).at(-1)||'close';
  return {valid:true,distance_m:round(distance),requested_m:round(chosen),distance_repaired:Math.abs(distance-chosen)>.005,range_m:[candidates[0],candidates.at(-1)],elbow_flexion_deg:reachAt(distance).elbow_flexion_deg,vertical_span_m:round(extent),framing_requested:selected,framing_resolved:resolved,framing_repaired:!feasible,assumptions:{upper_arm_m:upper,forearm_hand_m:lower,shoulder_offset_m:[.18,-.25,-.04],lens_offset_xy_m:[.10,.06],span_model:'approximate upright subject plane; not an image-space silhouette calculation'}};
}

export function buildGeometricScene(input={}){
  const kind=captureKind(input.captureType);
  const camera=resolveCameraProfile(input.captureType,input.camera);
  const projection=projectionFor(camera.resolved,input.aspectRatio);
  const explicit=parseDistance(input.cameraDistance);
  const poseText=String(input.poseCameraDistance||'');
  const labelled=poseText.match(/(?:distance(?: of)?|at)\s+((?:\d+(?:\.\d+)?\s*(?:[-–—]|to)\s*)?\d+(?:\.\d+)?\s*(?:cm|m))\s*(?:from the face|from the subject|away)/i)||poseText.match(/((?:\d+(?:\.\d+)?\s*(?:[-–—]|to)\s*)?\d+(?:\.\d+)?\s*(?:cm|m))\s+from the face/i);
  const poseDistance=labelled?parseDistance(labelled[1]):null;
  const requested=poseDistance&&input.poseValue==='bedroom-laptop-bed'?poseDistance:explicit||poseDistance;
  const repairs=[],warnings=[];
  if(explicit&&poseDistance&&input.poseValue==='bedroom-laptop-bed'&&Math.abs(explicit.mid_m-poseDistance.mid_m)>.005)repairs.push({field:'camera_distance',from:explicit.mid_m,to:poseDistance.mid_m,reason:'locked laptop pose camera geometry'});
  if(camera.changed)repairs.push({field:'camera',from:camera.requested,to:camera.resolved,reason:'capture type determines lens-facing direction'});
  if(input.cameraDistance&&!explicit)warnings.push('Camera distance was not a recognized positive value with units; use the pose-compatible default.');
  const reach=kind==='direct-selfie'?planSelfieDistance(requested?.mid_m,projection,input.framing,input.body):null;
  if(reach?.distance_repaired)repairs.push({field:'camera_distance',from:reach.requested_m,to:reach.distance_m,reason:'simplified two-link arm reach'});
  if(reach?.framing_repaired)repairs.push({field:'framing',from:reach.framing_requested,to:reach.framing_resolved,reason:'approximate projected subject span exceeds reachable camera framing'});
  if(reach&&!reach.valid)warnings.push(reach.reason);
  const budget=kind==='third-person'?2:1;
  const poseHands=Math.max(0,Number(input.poseHands)||0);
  const propHands=Math.max(0,Number(input.propHands)||0);
  const jacketHands=input.jacketPlacement==='held'?1:0;
  const remaining=budget-poseHands-propHands-jacketHands;
  const seat=input.carSeatRole==='driver'?'front-left':input.carSeatRole==='passenger'?'front-right':null;
  const pose=String(input.poseValue||'');
  const support=seat?'vehicle seat':/lying|reclin|bed-lying|bedroom-.*-bed/.test(pose)?'bed or selected support':/seated|sitting|chair|armchair|floor/.test(pose)?'selected seat or floor':/walking|standing|stand/.test(pose)?'ground':null;
  const light=classifyPhysicalLight(input.lighting);
  const exclusive=['screen-only','flash-only'].includes(light);
  const graph={
    nodes:[{id:'subject',kind:'person'},{id:'camera',kind:kind},{id:'environment',kind:input.sceneType||'selected scene'},{id:'illumination',kind:light},...(support?[{id:'support',kind:support}]:[]),...(kind==='mirror'?[{id:'mirror',kind:'reflective plane'}]:[]),...(seat?[{id:'vehicle',kind:'stationary left-hand-drive vehicle'}]:[]),...(input.jacketPlacement&&input.jacketPlacement!=='none'?[{id:'jacket',kind:input.jacketPlacement}]:[]),...(input.hasBackgroundPeople?[{id:'background_people',kind:'independent people'}]:[])],
    relations:[{from:'camera',type:kind==='mirror'?'observes via reflection':'observes',to:'subject'},{from:'illumination',type:'illuminates',to:'subject'},{from:'subject',type:'located in',to:'environment'},...(support?[{from:'subject',type:'supported by',to:'support'}]:[]),...(kind==='mirror'?[{from:'camera',type:'views',to:'mirror'},{from:'mirror',type:'reflects',to:'subject'}]:[]),...(seat?[{from:'subject',type:'occupies '+seat,to:'vehicle'}]:[]),...(input.jacketPlacement&&input.jacketPlacement!=='none'?[{from:'jacket',type:input.jacketPlacement==='worn'?'worn by':input.jacketPlacement==='held'?'held by':'set aside near',to:'subject'}]:[]),...(input.hasBackgroundPeople?[{from:'background_people',type:'located in',to:'environment'}]:[])]
  };
  const errors=[];
  if(reach&&!reach.valid)errors.push(reach.reason);
  if(remaining<0)errors.push('Allocated hands exceed the capture hand budget.');
  return {version:'2.0',valid:errors.length===0,kind,camera,projection,reach,camera_distance_m:kind==='direct-selfie'?(reach?.distance_m??null):(explicit?.mid_m??null),graph,hands:{camera:2-budget,pose:poseHands,props:propHands,jacket:jacketHands,free:remaining},seat,lighting:{profile:light,exclusive,source_description:input.lighting||null},framing:reach?.framing_resolved||input.framing||'chest_up',repairs,warnings,errors,limitations:['Approximate geometry from selected controls; no reference-image measurement, full-body IK, mesh collision or light transport simulation.']};
}

const FRAME_LABELS={close:'close face framing',chest_up:'chest-up framing',waist_up:'waist-up framing',three_quarter:'three-quarter framing',full_body:'full-body framing with ground contact'};
export function geometricCameraPrompt(plan,{cameraDescription='',angle='',framingDescription=''}={}){
  // Existing angle presets can contain their own distances. For direct selfies
  // remove those ranges, then publish the single resolved distance.
  const cleanAngle=plan.kind==='direct-selfie'?String(angle).replace(/\b\d+(?:\.\d+)?\s*(?:[–—-]|to)\s*\d+(?:\.\d+)?\s*(?:cm|mm|m)\b/gi,(m)=>/offset|lateral/i.test(String(angle).slice(Math.max(0,String(angle).indexOf(m)-25),String(angle).indexOf(m)))?m:'the resolved arm-reach distance').replace(/\b\d+(?:\.\d+)?\s*cm\s+from the face\b/gi,'at the resolved distance from the face'):angle;
  const frame=plan.reach?.framing_repaired?FRAME_LABELS[plan.framing]:(framingDescription||FRAME_LABELS[plan.framing]);
  const reach=plan.reach?.valid?'Hold the phone at a plausible eye-to-camera distance of about '+Math.round(plan.reach.distance_m*100)+' cm, within natural arm reach; the elbow stays naturally bent and the phone-bearing hand is outside the direct image.':'';
  const mirror=plan.kind==='mirror'?'Show the rear-camera handset only in the physically valid reflection; apparent depth follows the reflected optical path, not the direct arm distance.':'';
  const other=plan.kind==='third-person'?'Use an independent photographer viewpoint with no selfie arm.':'';
  const distance=plan.kind==='third-person'&&plan.camera_distance_m?'Camera-to-subject distance approximately '+plan.camera_distance_m+' m; do not alter perspective by digital zoom.':plan.kind==='mirror'&&plan.camera_distance_m?'Keep the requested physical camera-to-subject distance approximately '+plan.camera_distance_m+' m distinct from the longer reflected optical path.':'';
  return [cameraDescription,frame,cleanAngle,reach,mirror,other,distance].filter(Boolean).join('. ');
}
