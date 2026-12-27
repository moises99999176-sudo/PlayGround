import * as THREE from 'three';

export const VOXEL = .58;
export const MATERIALS = {
  brick: new THREE.MeshStandardMaterial({color:0xffffff,roughness:.92}),
  wood: new THREE.MeshStandardMaterial({color:0xffffff,roughness:.84}),
  concrete: new THREE.MeshStandardMaterial({color:0xffffff,roughness:.96}),
  glass: new THREE.MeshStandardMaterial({color:0xffffff,roughness:.22,metalness:.08}),
  metal: new THREE.MeshStandardMaterial({color:0xffffff,roughness:.46,metalness:.58})
};
const BASE_COLORS={brick:new THREE.Color('#a75c49'),wood:new THREE.Color('#b98753'),concrete:new THREE.Color('#858b85'),glass:new THREE.Color('#76bdbc'),metal:new THREE.Color('#747f80')};
export const STRENGTH={glass:.24,wood:.85,brick:1.75,concrete:3.6,metal:5.5};
const key=(x,y,z)=>`${x},${y},${z}`;
const mix=(a,b,t)=>a+(b-a)*t;

export class District {
  constructor(scene, physics) {
    this.scene=scene; this.physics=physics; this.buildings=[]; this.cellCount=0; this.hitCells=0; this.cellGeo=new THREE.BoxGeometry(VOXEL*.985,VOXEL*.985,VOXEL*.985);
    this.staticMeshes=new Map(); this.spatial=new Map(); this.decals=[]; this._buildGround(); this._buildCity(); this._buildInstances();
  }
  _buildGround(){
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(230,230),new THREE.MeshStandardMaterial({color:'#879b91',roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;this.scene.add(ground);
    const road=new THREE.Mesh(new THREE.PlaneGeometry(22,180),new THREE.MeshStandardMaterial({color:'#343d3d',roughness:1}));road.rotation.x=-Math.PI/2;road.position.set(0,-.08,0);road.receiveShadow=true;this.scene.add(road);
    const sidewalkMat=new THREE.MeshStandardMaterial({color:'#b6b5a8',roughness:1});
    for(const x of [-12.5,12.5]){const curb=new THREE.Mesh(new THREE.BoxGeometry(2,.25,180),sidewalkMat);curb.position.set(x,.04,0);curb.receiveShadow=true;this.scene.add(curb);}
    const stripeMat=new THREE.MeshStandardMaterial({color:'#d2c68d',roughness:1});
    for(let z=-85;z<=85;z+=7){const dash=new THREE.Mesh(new THREE.BoxGeometry(.14,.02,3),stripeMat);dash.position.set(0,.01,z);this.scene.add(dash);}
    const grid=new THREE.GridHelper(180,120,0x82948b,0x82948b);grid.position.y=-.105;grid.material.transparent=true;grid.material.opacity=.035;this.scene.add(grid);
    this._addStreetFurniture();
  }
  _addStreetFurniture(){
    const metal=new THREE.MeshStandardMaterial({color:'#303a3b',metalness:.6,roughness:.4}), lamp=new THREE.MeshStandardMaterial({color:'#e4ddaa',emissive:'#5c5030',emissiveIntensity:.45});
    for(const z of [-18,-5,9,24]) for(const side of [-1,1]){
      const x=side*14.2;const pole=new THREE.Mesh(new THREE.CylinderGeometry(.075,.12,5.7,8),metal);pole.position.set(x,2.85,z);pole.castShadow=true;this.scene.add(pole);
      const arm=new THREE.Mesh(new THREE.BoxGeometry(.8,.09,.09),metal);arm.position.set(x-side*.32,5.48,z);arm.rotation.z=side*.18;this.scene.add(arm);
      const bulb=new THREE.Mesh(new THREE.BoxGeometry(.34,.13,.24),lamp);bulb.position.set(x-side*.63,5.36,z);this.scene.add(bulb);
      if(z===-5){const light=new THREE.PointLight('#f5dc9a',8,9,2);light.position.set(x-side*.6,5.1,z);this.scene.add(light);}
    }
    this._makeCar(-9,0,13,'#c45137');this._makeCar(8.5,0,-12,'#d0b852');
  }
  _makeCar(x,y,z,color){
    const paint=new THREE.MeshStandardMaterial({color,roughness:.36,metalness:.35}),glass=new THREE.MeshStandardMaterial({color:'#526d70',roughness:.2,metalness:.18}),tire=new THREE.MeshStandardMaterial({color:'#202526',roughness:.9});
    const body=new THREE.Mesh(new THREE.BoxGeometry(2.15,.72,4.2),paint);body.position.set(x,.72,z);body.castShadow=true;body.receiveShadow=true;this.scene.add(body);
    const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.65,.75,2.25),glass);cabin.position.set(x,1.38,z-.15);cabin.castShadow=true;this.scene.add(cabin);
    for(const wx of [-.98,.98])for(const wz of [-1.4,1.4]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.38,.38,.2,12),tire);wheel.rotation.z=Math.PI/2;wheel.position.set(x+wx,.4,z+wz);wheel.castShadow=true;this.scene.add(wheel);}
  }
  _buildCity(){
    // The test house is the central target: brick shell, concrete floor plates, timber gable roof.
    this.addBuilding({name:'TEST HOUSE',origin:new THREE.Vector3(-4.64,0,-7.54),nx:16,nz:13,floors:2,material:'brick',roof:'gable',windowed:true,accent:true});
    this.addBuilding({name:'TIMBER ANNEX',origin:new THREE.Vector3(14.5,0,3.8),nx:13,nz:12,floors:1,material:'wood',roof:'flat',windowed:true});
    this.addBuilding({name:'CONCRETE WORKSHOP',origin:new THREE.Vector3(-21,0,11),nx:17,nz:13,floors:1,material:'concrete',roof:'flat',windowed:false});
    this.addBuilding({name:'ROW HOUSE',origin:new THREE.Vector3(16,0,-22),nx:12,nz:13,floors:2,material:'brick',roof:'gable',windowed:true});
    this.addBuilding({name:'CORNER BLOCK',origin:new THREE.Vector3(-22,0,-24),nx:15,nz:12,floors:2,material:'concrete',roof:'flat',windowed:true});
    // Low voxel boundary walls add destructible cover and make the streets feel inhabited.
    this._addWall(-10,6,24,2,'brick');this._addWall(10,-6,11,2,'wood');
  }
  _addWall(x,z,length,height,material){const b={name:'WALL',origin:new THREE.Vector3(x,0,z),nx:length,nz:1,floors:1,material, cells:new Map(), destroyed:0,total:0,kind:'wall'};for(let i=0;i<length;i++)for(let y=0;y<height;y++)this._cell(b,i,y,0,material);this.buildings.push(b);}
  addBuilding(cfg){
    const b={...cfg,cells:new Map(),destroyed:0,total:0,kind:'building',id:this.buildings.length};
    const nx=cfg.nx,nz=cfg.nz,height=cfg.floors===1?10:17, brickMat=cfg.material;
    for(let y=0;y<height;y++){
      for(let x=0;x<nx;x++)for(let z=0;z<nz;z++){
        const onX=x===0||x===nx-1,onZ=z===0||z===nz-1;
        let material=brickMat;
        if(y===0||y===5||y===10||y===15){ if((y===0||y===5||y===10||y===15)&&((x%2===0&&z%2===0)||onX||onZ)){material='concrete';this._cell(b,x,y,z,material);} }
        if((onX||onZ)&&y<height){
          // Wide window openings at eye level. Their glass panes are separate, brittle voxels.
          const wallPos=onX?z:x; const span=onX?nz:nx; const windowBand=(y%5===2||y%5===3)&& y>0 && y<height-1;
          const windowHere=cfg.windowed&&windowBand&&wallPos>2&&wallPos<span-3&&wallPos%6>=2&&wallPos%6<=4;
          if(windowHere){if((y%5===2)&&wallPos%6===3)this._cell(b,x,y,z,'glass');}
          else if(!(y===0||y===5||y===10||y===15)&&((x%2===0&&z%2===0)||onX||onZ)) this._cell(b,x,y,z,material);
        }
      }
    }
    // Interior bearing spine and cross-wall: break these to disconnect roof/floor sections.
    const midX=Math.floor(nx/2),midZ=Math.floor(nz/2);
    for(let y=1;y<height;y++){
      for(let z=1;z<nz-1;z++)if(z%2===0)this._cell(b,midX,y,z,brickMat==='wood'?'wood':'brick');
      for(let x=1;x<nx-1;x++)if(x%2===0&&y<6)this._cell(b,x,y,midZ,brickMat==='wood'?'wood':'brick');
    }
    // Gable voxels step upward toward the ridge, forming a roof that can physically peel away.
    if(cfg.roof==='gable'){
      const peak=Math.floor(nx/2);
      for(let x=0;x<nx;x++)for(let z=0;z<nz;z++){
        const rise=Math.max(0,Math.floor((peak-Math.abs(x-peak))/2));
        const y=height+rise;if(x%2===0||z===0||z===nz-1)this._cell(b,x,y,z,'wood');
      }
    }else{
      const roofY=height;for(let x=0;x<nx;x++)for(let z=0;z<nz;z++)if(x%2===0&&z%2===0)this._cell(b,x,roofY,z,'concrete');
    }
    b.total=b.cells.size;this.buildings.push(b);return b;
  }
  _cell(b,x,y,z,material){
    const id=key(x,y,z); if(b.cells.has(id))return;
    const p=new THREE.Vector3(b.origin.x+x*VOXEL+VOXEL/2,b.origin.y+y*VOXEL+VOXEL/2,b.origin.z+z*VOXEL+VOXEL/2);
    const jitter=(Math.sin((x+1)*127.1+(z+2)*311.7+(y+3)*74.7)*43758.5)%1;
    const shade=.91+Math.abs(jitter)*.13;const c=BASE_COLORS[material].clone().multiplyScalar(shade);
    const cell={building:b,x,y,z,material,position:p,active:true,hp:STRENGTH[material],color:c,instance:null};b.cells.set(id,cell);b.total++;this.cellCount++;
  }
  _buildInstances(){
    const byMat={};for(const m of Object.keys(MATERIALS))byMat[m]=[];
    for(const b of this.buildings)for(const c of b.cells.values())byMat[c.material].push(c);
    const dummy=new THREE.Object3D();
    for(const [key,cells] of Object.entries(byMat)){
      const mesh=new THREE.InstancedMesh(this.cellGeo,MATERIALS[key],cells.length);mesh.name=`intact-${key}`;mesh.castShadow=true;mesh.receiveShadow=true;mesh.count=cells.length;mesh.frustumCulled=false;
      for(let i=0;i<cells.length;i++){const c=cells[i];dummy.position.copy(c.position);dummy.scale.setScalar(1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,c.color);c.instance={mesh,index:i};this._registerSpatial(c);}
      mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;this.scene.add(mesh);this.staticMeshes.set(key,mesh);
    }
  }
  _registerSpatial(c){const k=this._spaceKey(c.position);if(!this.spatial.has(k))this.spatial.set(k,[]);this.spatial.get(k).push(c);}
  _spaceKey(p){return `${Math.floor(p.x/1.16)},${Math.floor(p.y/1.16)},${Math.floor(p.z/1.16)}`;}
  queryPlayer(pos,radius,height){const out=[];const minX=Math.floor((pos.x-radius)/1.16),maxX=Math.floor((pos.x+radius)/1.16),minY=Math.floor(pos.y/1.16),maxY=Math.floor((pos.y+height)/1.16),minZ=Math.floor((pos.z-radius)/1.16),maxZ=Math.floor((pos.z+radius)/1.16);for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++)for(let z=minZ;z<=maxZ;z++){const a=this.spatial.get(`${x},${y},${z}`);if(a)out.push(...a);}return out;}
  destroyAt(point,radius,power,{force=0,shards=true,damageScale=1}={}){
    const candidates=[];const r2=radius*radius;
    for(const b of this.buildings){
      const minX=Math.floor((point.x-radius-b.origin.x)/VOXEL),maxX=Math.ceil((point.x+radius-b.origin.x)/VOXEL),minY=Math.floor((point.y-radius-b.origin.y)/VOXEL),maxY=Math.ceil((point.y+radius-b.origin.y)/VOXEL),minZ=Math.floor((point.z-radius-b.origin.z)/VOXEL),maxZ=Math.ceil((point.z+radius-b.origin.z)/VOXEL);
      for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++)for(let z=minZ;z<=maxZ;z++){const c=b.cells.get(key(x,y,z));if(!c?.active)continue;const d2=c.position.distanceToSquared(point);if(d2<=r2)candidates.push({c,d:Math.sqrt(d2)});}
    }
    let removed=0;
    candidates.sort((a,b)=>a.d-b.d);
    for(const {c,d} of candidates){
      const fall=1-d/radius;const damage=power*damageScale*(.45+.7*fall);c.hp-=damage;
      if(c.hp<=0){this.breakCell(c,point,force,shards);removed++;}
    }
    if(removed){this.hitCells+=removed;for(const b of this.buildings)this._checkSupport(b);}
    return removed;
  }
  breakCell(c,origin,force=0,shards=true){
    if(!c.active)return;c.active=false;c.building.destroyed++;const inst=c.instance;const zero=new THREE.Matrix4().makeScale(0,0,0);inst.mesh.setMatrixAt(inst.index,zero);inst.mesh.instanceMatrix.needsUpdate=true;
    if(shards){const center=c.position;const count=c.material==='glass'?2:1+(Math.random()<.28?1:0);for(let i=0;i<count;i++){
      const size=VOXEL*(count===1?.83:.43+Math.random()*.25);const pos=center.clone().add(new THREE.Vector3((Math.random()-.5)*.16,(Math.random()-.5)*.16,(Math.random()-.5)*.16));const dir=pos.clone().sub(origin);if(dir.lengthSq()<.01)dir.set(Math.random()-.5,.7,Math.random()-.5);dir.normalize();dir.y+=.35;dir.normalize();const vel=dir.multiplyScalar(1.2+force*.23+Math.random()*1.7);vel.y+=Math.random()*1.7;this.physics.add({position:pos,size:new THREE.Vector3(size,size*(.7+Math.random()*.55),size),material:c.material,velocity:vel,mass:size*size*size*5});
    }}
  }
  _checkSupport(b){
    const active=[];for(const c of b.cells.values())if(c.active)active.push(c);if(active.length<1)return;
    const visited=new Set(),unsupported=[];const byId=b.cells;
    for(const c of active){const id=key(c.x,c.y,c.z);if(visited.has(id))continue;const stack=[c],component=[];visited.add(id);let grounded=false;
      while(stack.length){const a=stack.pop();component.push(a);if(a.y<=0)grounded=true;for(const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const nkey=key(a.x+dx,a.y+dy,a.z+dz);if(visited.has(nkey))continue;const n=byId.get(nkey);if(n?.active){visited.add(nkey);stack.push(n);}}}
      if(!grounded)unsupported.push(component);
    }
    for(const component of unsupported){
      // A detached cluster becomes physical, rather than vanishing. Split large slabs into voxel-sized pieces.
      for(const c of component)this.breakCell(c,c.position.clone().add(new THREE.Vector3(0,-1,0)),1.5,true);
    }
  }
  getIntegrity(){let total=0,remaining=0;for(const b of this.buildings)if(b.kind==='building'){total+=b.total;remaining+=b.total-b.destroyed;}return total?Math.round(remaining/total*100):0;}
  getTargetIntegrity(){const b=this.buildings[0];return b?Math.round((b.total-b.destroyed)/b.total*100):100;}
  raycastCells(raycaster,maxDistance=40){let best=null;for(const b of this.buildings)for(const c of b.cells.values())if(c.active){const half=VOXEL*.5;const box=new THREE.Box3(c.position.clone().addScalar(-half),c.position.clone().addScalar(half));const hit=raycaster.ray.intersectBox(box,new THREE.Vector3());if(hit){const d=raycaster.ray.origin.distanceTo(hit);if(d<maxDistance&&(!best||d<best.distance))best={cell:c,point:hit,distance:d};}}return best;}
}
