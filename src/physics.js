import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
export class DebrisPhysics {
  constructor(scene, materials, cellSize, maxDebris = 700) {
    this.scene = scene; this.cellSize = cellSize; this.maxDebris = maxDebris; this.items = [];
    this.materials = materials; this.meshes = new Map(); this.elapsed = 0;
    for (const [key, mat] of Object.entries(materials)) {
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, maxDebris);
      mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = `debris-${key}`;
      scene.add(mesh); this.meshes.set(key, mesh);
    }
    this.dummy = new THREE.Object3D();
  }
  add({position, size, material, velocity = new THREE.Vector3(), angular = null, mass = 1, strength = 1}) {
    if (this.items.length >= this.maxDebris) {
      // Cull the oldest slow pieces before admitting new fragments.
      let idx = this.items.findIndex(p => p.velocity.lengthSq() < 1.8);
      if (idx < 0) idx = 0;
      this.items.splice(idx, 1);
    }
    this.items.push({
      position: position.clone(), size: size.clone(), material,
      velocity: velocity.clone(), angular: angular?.clone() || new THREE.Vector3((Math.random()-.5)*5,(Math.random()-.5)*5,(Math.random()-.5)*5),
      mass: Math.max(.15, mass), strength, quaternion: new THREE.Quaternion(), settled: false
    });
  }
  impulse(origin, radius, force, direction = null) {
    for (const p of this.items) {
      const offset = p.position.clone().sub(origin); const dist = offset.length();
      if (dist >= radius) continue;
      const falloff = 1 - dist / radius;
      const dir = dist > .01 ? offset.normalize() : (direction?.clone().normalize() || UP.clone());
      p.velocity.addScaledVector(dir, force * falloff / Math.sqrt(p.mass));
      p.velocity.y += force * .19 * falloff / Math.sqrt(p.mass);
      p.angular.add(new THREE.Vector3((Math.random()-.5)*force*.08,(Math.random()-.5)*force*.08,(Math.random()-.5)*force*.08));
      p.settled = false;
    }
  }
  update(dt) {
    dt = Math.min(dt, .033); this.elapsed += dt;
    const floor = 0;
    for (let i=0;i<this.items.length;i++) {
      const p=this.items[i];
      if (!p.settled) {
        p.velocity.y -= 18 * dt;
        p.velocity.multiplyScalar(Math.exp(-.32*dt));
        p.position.addScaledVector(p.velocity,dt);
        p.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.angular.x*dt,p.angular.y*dt,p.angular.z*dt)));
        const halfY=p.size.y*.5;
        if (p.position.y-halfY<floor) {
          p.position.y=halfY; p.velocity.y=Math.abs(p.velocity.y)*.19;
          p.velocity.x*=.76; p.velocity.z*=.76; p.angular.multiplyScalar(.72);
          if (Math.abs(p.velocity.y)<.65 && p.velocity.lengthSq()<2 && p.angular.lengthSq()<2) { p.settled=true; p.velocity.set(0,0,0); p.angular.set(0,0,0); }
        }
      }
    }
    // Cheap broad dynamic collisions: nearby fragment AABBs bounce apart, sampled every second tick.
    if ((Math.floor(this.elapsed*60)&1)===0) this.resolvePairs();
    const byMat = new Map();
    for (const key of this.meshes.keys()) byMat.set(key, []);
    for (const p of this.items) { const list=byMat.get(p.material); if(list) list.push(p); }
    for (const [key, mesh] of this.meshes) {
      const list=byMat.get(key); mesh.count=list.length;
      for(let i=0;i<list.length;i++) {
        const p=list[i]; this.dummy.position.copy(p.position); this.dummy.quaternion.copy(p.quaternion); this.dummy.scale.copy(p.size); this.dummy.updateMatrix(); mesh.setMatrixAt(i,this.dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  resolvePairs() {
    // Limit expensive interactions without turning the debris field into a quadratic bottleneck.
    const n=this.items.length; if(n>260) return;
    for(let i=0;i<n;i++) { const a=this.items[i]; if(a.settled) continue;
      for(let j=i+1;j<n;j++) { const b=this.items[j]; if(b.settled) continue;
        const dx=b.position.x-a.position.x, dy=b.position.y-a.position.y, dz=b.position.z-a.position.z;
        const ox=(a.size.x+b.size.x)*.5-Math.abs(dx), oy=(a.size.y+b.size.y)*.5-Math.abs(dy), oz=(a.size.z+b.size.z)*.5-Math.abs(dz);
        if(ox<=0||oy<=0||oz<=0) continue;
        if(oy<=ox&&oy<=oz) { const sign=dy>=0?1:-1; const push=oy*.5; a.position.y-=sign*push; b.position.y+=sign*push; const av=a.velocity.y,bv=b.velocity.y; a.velocity.y=bv*.12; b.velocity.y=av*.12; }
        else if(ox<=oz) {const s=dx>=0?1:-1; a.position.x-=s*ox*.5;b.position.x+=s*ox*.5;const av=a.velocity.x,bv=b.velocity.x;a.velocity.x=bv*.22;b.velocity.x=av*.22;}
        else {const s=dz>=0?1:-1;a.position.z-=s*oz*.5;b.position.z+=s*oz*.5;const av=a.velocity.z,bv=b.velocity.z;a.velocity.z=bv*.22;b.velocity.z=av*.22;}
        a.settled=false;b.settled=false;
      }
    }
  }
}
