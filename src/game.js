import * as THREE from 'three';
import {District, MATERIALS, VOXEL} from './world.js';
import {DebrisPhysics} from './physics.js';

const $=s=>document.querySelector(s);
const scene=new THREE.Scene();scene.background=new THREE.Color('#a9c1c3');scene.fog=new THREE.Fog('#a9c1c3',42,115);
const camera=new THREE.PerspectiveCamera(73,innerWidth/innerHeight,.08,180);camera.rotation.order='YXZ';
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;$('#game').appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight('#e4f2ee','#48534c',2.05));
const sun=new THREE.DirectionalLight('#fff0ce',3.2);sun.position.set(-25,38,12);sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);sun.shadow.camera.left=-38;sun.shadow.camera.right=38;sun.shadow.camera.top=42;sun.shadow.camera.bottom=-38;sun.shadow.bias=-.0004;scene.add(sun);
const fill=new THREE.DirectionalLight('#b9d1db',.8);fill.position.set(12,13,-30);scene.add(fill);
const physics=new DebrisPhysics(scene,MATERIALS,VOXEL,620);const district=new District(scene,physics);
const clock=new THREE.Clock(), raycaster=new THREE.Raycaster();raycaster.far=45;
const player={position:new THREE.Vector3(0,0,18),velocity:new THREE.Vector3(),yaw:-.10,pitch:-.04,onGround:false,enabled:false};
const keys=new Set();let selected=0,lastAction=0,damageTimer=0,shotTimer=0,held=null,chargeList=[],effects=[],viewModel=null,fireHeld=false,lookTouch=null,stickVector={x:0,y:0};
const tools=[
 {name:'BREACHER',glyph:'⌁',description:'A solid steel head. Best against brick and timber.',label:'HAMMER'},
 {name:'BREACH CHARGE',glyph:'✳',description:'Plant a timed charge. The pressure wave throws debris and strips supports.',label:'CHARGE'},
 {name:'THERMAL LANCE',glyph:'╱',description:'Sustained cutting beam. Slowly opens a precise seam through any material.',label:'CUTTER'},
 {name:'PULSE CANNON',glyph:'◉',description:'A focused kinetic punch. Knocks loose material free and launches fragments.',label:'CANNON'},
 {name:'GRAVITY RIG',glyph:'◇',description:'Lift a voxel from the structure, then hurl it like a wrecking ball.',label:'GRAB'}
];
const toolRoot=new THREE.Group();camera.add(toolRoot);toolRoot.position.set(.42,-.38,-.72);viewModel=toolRoot;
const gunMat=new THREE.MeshStandardMaterial({color:'#293336',metalness:.68,roughness:.36}),accentMat=new THREE.MeshStandardMaterial({color:'#d8ff3f',metalness:.35,roughness:.34}),woodMat=new THREE.MeshStandardMaterial({color:'#a66e42',roughness:.68});
function meshBox(parent,size,mat,pos){const m=new THREE.Mesh(new THREE.BoxGeometry(...size),mat);m.position.set(...pos);m.castShadow=true;parent.add(m);return m;}
function buildToolModel(){while(toolRoot.children.length)toolRoot.remove(toolRoot.children[0]);const base=meshBox(toolRoot,[.16,.19,.42],gunMat,[0,0,0]);base.rotation.x=-.12;
  if(selected===0){const handle=new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,.58,8),woodMat);handle.position.set(-.03,-.08,-.24);handle.rotation.x=-.35;toolRoot.add(handle);const head=meshBox(toolRoot,[.35,.17,.19],gunMat,[-.03,.14,-.38]);head.rotation.z=-.12;meshBox(toolRoot,[.04,.18,.2],accentMat,[-.2,.14,-.38]);}
  if(selected===1){meshBox(toolRoot,[.3,.28,.25],gunMat,[0,.02,-.25]);meshBox(toolRoot,[.13,.14,.08],accentMat,[0,.03,-.4]);}
  if(selected===2){meshBox(toolRoot,[.12,.13,.43],accentMat,[0,.02,-.26]);meshBox(toolRoot,[.16,.18,.17],gunMat,[0,-.02,-.49]);}
  if(selected===3){meshBox(toolRoot,[.3,.3,.5],gunMat,[0,.01,-.23]);const muzzle=new THREE.Mesh(new THREE.CylinderGeometry(.13,.17,.2,12),accentMat);muzzle.rotation.x=Math.PI/2;muzzle.position.set(0,.01,-.5);toolRoot.add(muzzle);}
  if(selected===4){meshBox(toolRoot,[.3,.2,.4],gunMat,[0,.02,-.22]);const ring=new THREE.Mesh(new THREE.TorusGeometry(.14,.035,6,16),accentMat);ring.position.set(0,0,-.46);toolRoot.add(ring);}
}
buildToolModel();
const damageTools=$('#tools');tools.forEach((t,i)=>{const b=document.createElement('button');b.className='tool';b.innerHTML=`<span class="key">${i+1}</span><span class="glyph">${t.glyph}</span>`;b.title=t.name;b.onclick=()=>selectTool(i);damageTools.appendChild(b);});
function selectTool(i){selected=(i+tools.length)%tools.length;document.querySelectorAll('.tool').forEach((el,n)=>el.classList.toggle('active',n===selected));$('#tool-name').textContent=tools[selected].name;$('#tool-description').textContent=tools[selected].description;$('#hint').innerHTML=`${tools[selected].label} <span>·</span> ${selected===0?'CLICK TO STRIKE':selected===1?'CLICK TO PLANT':'CLICK / HOLD'} <span>·</span> WASD MOVE`;buildToolModel();}
selectTool(0);
let lastToast=0;function toast(text){const el=$('#toast');el.textContent=text;el.classList.add('show');lastToast=performance.now();}
const startCard=$('#start-card');function enter(){player.enabled=true;startCard.classList.add('hidden');if(innerWidth>760&&renderer.domElement.requestPointerLock)renderer.domElement.requestPointerLock();}
$('#play-button').addEventListener('click',enter);renderer.domElement.addEventListener('mousedown',e=>{if(e.button===0&&player.enabled&&document.pointerLockElement)fireHeld=true;});document.addEventListener('mouseup',()=>fireHeld=false);renderer.domElement.addEventListener('click',()=>{if(!player.enabled){enter();return;}if(innerWidth>760&&!document.pointerLockElement){renderer.domElement.requestPointerLock();return;}performAction();});
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&innerWidth>760&&player.enabled){startCard.classList.remove('hidden');$('#hint').textContent='CLICK TO RESUME';}});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement){player.yaw-=e.movementX*.0022;player.pitch=Math.max(-1.48,Math.min(1.48,player.pitch-e.movementY*.0022));camera.rotation.set(player.pitch,player.yaw,0);}});
document.addEventListener('keydown',e=>{keys.add(e.code);if(e.code.startsWith('Digit')){const n=Number(e.code.slice(5))-1;if(n>=0&&n<5)selectTool(n);}if(e.code==='KeyQ')selectTool(selected+1);if(e.code==='Space'){e.preventDefault();if(player.enabled&&player.onGround){player.velocity.y=6.5;player.onGround=false;}}if(e.code==='KeyE'&&selected===4)performAction();});document.addEventListener('keyup',e=>keys.delete(e.code));
$('#quality').addEventListener('click',()=>{const q=$('#quality b');const low=q.textContent==='HIGH';q.textContent=low?'LOW':'HIGH';renderer.setPixelRatio(Math.min(devicePixelRatio,low?1:1.7));sun.shadow.mapSize.setScalar(low?512:1536);sun.shadow.needsUpdate=true;toast(low?'MOBILE QUALITY · 512 SHADOWS':'HIGH QUALITY · 1536 SHADOWS');});
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());renderer.domElement.addEventListener('wheel',e=>{if(player.enabled){selectTool(selected+(e.deltaY>0?1:-1));e.preventDefault();}},{passive:false});
function aim(){camera.position.set(player.position.x,player.position.y+1.58,player.position.z);camera.rotation.set(player.pitch,player.yaw,0);raycaster.setFromCamera(new THREE.Vector2(0,0),camera);return district.raycastCells(raycaster,42);}
function performAction(){if(!player.enabled)return;const now=performance.now();if(now-lastAction<110)return;lastAction=now;const hit=aim();
  if(selected===0){if(now-shotTimer<420)return;shotTimer=now;if(hit){const broken=district.destroyAt(hit.point,.56,4.7,{force:1.4});impact(hit.point,broken?'#f0d7ae':'#d8ff3f',broken?.45:.2);if(!broken)toast('SOLID IMPACT · MATERIAL RESISTED');}else impact(camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(3)),'#d8ff3f',.16);}
  if(selected===1){if(!hit){toast('NO SURFACE IN RANGE');return;}plantCharge(hit.point.clone().add(hit.point.clone().sub(camera.position).normalize().multiplyScalar(-.09)));}
  if(selected===2){if(!hit){toast('NO MATERIAL IN CUTTING RANGE');return;}const broken=district.destroyAt(hit.point,.37,1.25,{force:.3,damageScale:1.8});beam(hit.point);if(broken)impact(hit.point,'#f0985b',.2);}
  if(selected===3){const direction=camera.getWorldDirection(new THREE.Vector3());const point=hit?hit.point:camera.position.clone().addScaledVector(direction,14);const broken=district.destroyAt(point,1.24,9.5,{force:18});physics.impulse(point,9,20,direction);impact(point,'#dbff63',1.25);pulse(point);if(broken)toast(`KINETIC BREACH · ${broken} VOXELS RELEASED`);else toast('PULSE DISCHARGED');}
  if(selected===4){if(held){launchHeld();return;}if(!hit){toast('AIM AT A VOXEL TO LIFT');return;}const c=hit.cell;const material=c.material;const color=({brick:'#a75c49',wood:'#b98753',concrete:'#858b85',glass:'#76bdbc',metal:'#747f80'})[material];district.breakCell(c,c.position,false,false);held={size:new THREE.Vector3(VOXEL*.9,VOXEL*.9,VOXEL*.9),material,mesh:new THREE.Mesh(new THREE.BoxGeometry(VOXEL*.9,VOXEL*.9,VOXEL*.9),new THREE.MeshStandardMaterial({color,roughness:.7,metalness:material==='metal'?.5:0}))};scene.add(held.mesh);toast('VOXEL LIFTED · CLICK TO THROW');}
}
function launchHeld(){const dir=camera.getWorldDirection(new THREE.Vector3());physics.add({position:held.mesh.position,size:held.size,material:held.material,velocity:dir.multiplyScalar(17).add(new THREE.Vector3(0,2,0)),mass:1.1});scene.remove(held.mesh);held=null;}
function plantCharge(point){const mesh=new THREE.Mesh(new THREE.DodecahedronGeometry(.2,0),new THREE.MeshStandardMaterial({color:'#30383a',metalness:.45,roughness:.35,emissive:'#5e2c1f',emissiveIntensity:.65}));mesh.position.copy(point);mesh.castShadow=true;scene.add(mesh);chargeList.push({mesh,position:point.clone(),timer:1.65,velocity:new THREE.Vector3(0,1.2,0)});toast('CHARGE ARMED · 1.6 SEC');}
function pulse(point){const mat=new THREE.MeshBasicMaterial({color:'#deff75',transparent:true,opacity:.83,side:THREE.DoubleSide});const ring=new THREE.Mesh(new THREE.RingGeometry(.8,1,48),mat);ring.position.copy(point);ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(0,1,0));scene.add(ring);effects.push({mesh:ring,life:.42,max:.42,kind:'ring'});}
function impact(point,color,size){const flash=new THREE.Mesh(new THREE.SphereGeometry(size,8,6),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.72}));flash.position.copy(point);scene.add(flash);effects.push({mesh:flash,life:.18,max:.18,kind:'flash'});$('#impact-flash').style.opacity='.04';setTimeout(()=>$('#impact-flash').style.opacity='0',40);}
function beam(point){const start=camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(.7));const geo=new THREE.BufferGeometry().setFromPoints([start,point]);const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:'#ddff58',transparent:true,opacity:.9}));scene.add(line);effects.push({mesh:line,life:.11,max:.11,kind:'beam'});}
function updateEffects(dt){for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;const t=1-Math.max(0,e.life)/e.max;if(e.kind==='ring'){e.mesh.scale.setScalar(1+t*7);e.mesh.material.opacity=(1-t)*.8;}else if(e.kind==='flash'){e.mesh.scale.setScalar(1+t*1.8);e.mesh.material.opacity=(1-t)*.7;}else e.mesh.material.opacity=Math.max(0,e.life/e.max);if(e.life<=0){scene.remove(e.mesh);e.mesh.geometry.dispose();if(e.mesh.material.dispose)e.mesh.material.dispose();effects.splice(i,1);}}}
function updateCharges(dt){for(let i=chargeList.length-1;i>=0;i--){const c=chargeList[i];c.timer-=dt;if(c.timer>0){c.velocity.y-=12*dt;c.position.addScaledVector(c.velocity,dt);if(c.position.y<.2){c.position.y=.2;c.velocity.y*=-.2;}c.mesh.position.copy(c.position);c.mesh.rotation.x+=dt*3;c.mesh.rotation.z+=dt*2;continue;}
    const point=c.position.clone();scene.remove(c.mesh);chargeList.splice(i,1);const broken=district.destroyAt(point,3.05,13,{force:26});physics.impulse(point,13,31);pulse(point);impact(point,'#ffb266',1.8);toast(`BREACH CHARGE · ${broken} VOXELS RELEASED`);
  }}
function updateHeld(){if(!held)return;const dir=camera.getWorldDirection(new THREE.Vector3());held.mesh.position.copy(camera.position).addScaledVector(dir,2.1);held.mesh.position.y-=.13;held.mesh.rotation.set(player.pitch,player.yaw,performance.now()*.001);}
function movePlayer(dt){if(!player.enabled)return;const speed=(keys.has('ShiftLeft')||keys.has('ShiftRight')?7.4:4.6);const fwd=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-stickVector.y;const side=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+stickVector.x;const len=Math.hypot(fwd,side)||1;const sn=Math.sin(player.yaw),cs=Math.cos(player.yaw);const dx=(side*cs-fwd*sn)/len,dz=(-side*sn-fwd*cs)/len;
  player.velocity.x=THREE.MathUtils.damp(player.velocity.x,dx*speed,12,dt);player.velocity.z=THREE.MathUtils.damp(player.velocity.z,dz*speed,12,dt);player.velocity.y-=19*dt;
  const radius=.27,height=1.68;let nx=player.position.x+player.velocity.x*dt,nz=player.position.z+player.velocity.z*dt;const solids=district.queryPlayer(new THREE.Vector3(nx,player.position.y,nz),radius,height);
  const collides=(x,y,z)=>solids.some(c=>c.active&&Math.abs(x-c.position.x)<radius+VOXEL*.5&&Math.abs(z-c.position.z)<radius+VOXEL*.5&&y+height>c.position.y-VOXEL*.5&&y<c.position.y+VOXEL*.5);
  if(!collides(nx,player.position.y,player.position.z))player.position.x=nx;else player.velocity.x=0;
  if(!collides(player.position.x,player.position.y,nz))player.position.z=nz;else player.velocity.z=0;
  let ny=player.position.y+player.velocity.y*dt;if(ny<0){ny=0;player.velocity.y=0;player.onGround=true;}else player.onGround=false;
  const verticalCells=district.queryPlayer(new THREE.Vector3(player.position.x,ny,player.position.z),radius,height);if(player.velocity.y>0&&verticalCells.some(c=>c.active&&Math.abs(player.position.x-c.position.x)<radius+.2&&Math.abs(player.position.z-c.position.z)<radius+.2&&ny+height>c.position.y-VOXEL*.5&&ny+height< c.position.y+.1)){player.velocity.y=0;ny=player.position.y;}
  player.position.y=ny;if(player.position.y< -4)player.position.set(0,0,18);
}
function updateHUD(){const integrity=district.getTargetIntegrity();$('#integrity').textContent=`${integrity}%`;
  $('#damage-readout').textContent=`${100-integrity}%` ;$('#progress-fill').style.width=`${100-integrity}%`;
  $('#status-text').textContent=integrity>55?'STRUCTURE INTEGRITY':integrity>18?'LOAD PATH COMPROMISED':'STRUCTURE COLLAPSING';
  if(performance.now()-lastToast>2200)$('#toast').classList.remove('show');
}
function touchControls(){const mobile=$('#mobile-controls');const isTouch=('ontouchstart'in window)||navigator.maxTouchPoints>0;if(!isTouch)return;$('#hint').textContent='LEFT STICK MOVE · DRAG TO LOOK · FIRE TO USE';
  const stick=$('#stick'),knob=stick.querySelector('i');stick.addEventListener('pointerdown',e=>{e.preventDefault();stick.setPointerCapture(e.pointerId);updateStick(e);});stick.addEventListener('pointermove',e=>{if(e.buttons)updateStick(e);});stick.addEventListener('pointerup',()=>{stickVector={x:0,y:0};knob.style.transform='translate(0,0)';});function updateStick(e){const r=stick.getBoundingClientRect();const dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);const l=Math.min(30,Math.hypot(dx,dy)),a=Math.atan2(dy,dx);const x=Math.cos(a)*l,y=Math.sin(a)*l;knob.style.transform=`translate(${x}px,${y}px)`;stickVector={x:x/30,y:y/30};}
  renderer.domElement.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){lookTouch={x:e.clientX,y:e.clientY,id:e.pointerId};renderer.domElement.setPointerCapture(e.pointerId);}});renderer.domElement.addEventListener('pointermove',e=>{if(lookTouch&&e.pointerId===lookTouch.id){player.yaw-=(e.clientX-lookTouch.x)*.006;player.pitch=Math.max(-1.48,Math.min(1.48,player.pitch-(e.clientY-lookTouch.y)*.006));lookTouch={x:e.clientX,y:e.clientY,id:e.pointerId};}});renderer.domElement.addEventListener('pointerup',e=>{if(lookTouch?.id===e.pointerId)lookTouch=null;});
  $('#fire-touch').addEventListener('pointerdown',e=>{e.preventDefault();fireHeld=true;if(!player.enabled){enter();return;}performAction();});$('#fire-touch').addEventListener('pointerup',()=>fireHeld=false);$('#jump-touch').addEventListener('pointerdown',()=>{if(player.onGround){player.velocity.y=6.5;player.onGround=false;}});$('#interact-touch').addEventListener('click',()=>{if(selected===4)performAction();});
}
touchControls();
function animate(){requestAnimationFrame(animate);const dt=Math.min(.033,clock.getDelta());movePlayer(dt);if(player.enabled)camera.position.set(player.position.x,player.position.y+1.58,player.position.z);camera.rotation.set(player.pitch,player.yaw,0);physics.update(dt);updateCharges(dt);updateEffects(dt);updateHeld();
  if(selected===2&&fireHeld&&player.enabled&&performance.now()-damageTimer>90){damageTimer=performance.now();const h=aim();if(h){district.destroyAt(h.point,.34,.48,{force:.1,damageScale:1.75});beam(h.point);}}
  updateHUD();renderer.render(scene,camera);
}
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,$('#quality b').textContent==='LOW'?1:1.7));});
// Mobile tool buttons mirror the desktop kit without hiding the world.
if(('ontouchstart'in window)||navigator.maxTouchPoints>0){const box=$('#mobile-tools');for(let i=0;i<tools.length;i++){const b=document.createElement('button');b.className='tool';b.innerHTML=`${i+1} ${tools[i].glyph}`;b.onclick=()=>selectTool(i);box.appendChild(b);}}
animate();
