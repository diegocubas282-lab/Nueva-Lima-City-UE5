import * as THREE from 'three';

type AddCollider = (x:number,y:number,z:number,w:number,h:number,d:number,tag:string)=>void;

/** Patio de deshuesadero en Lima Norte, separado de las avenidas y con acceso de grúas. */
export function buildScrapyard(scene:THREE.Scene, addCollider:AddCollider, groundHeightAt:(x:number,z:number)=>number) {
  const ground = new THREE.MeshStandardMaterial({color:0x756b5b,roughness:1});
  const concrete = new THREE.MeshStandardMaterial({color:0x777b7b,roughness:0.92});
  const fence = new THREE.MeshStandardMaterial({color:0x4b5563,metalness:0.55,roughness:0.72});
  const rust = new THREE.MeshStandardMaterial({color:0x8b4b2d,roughness:0.9,metalness:0.12});
  const signMat = new THREE.MeshStandardMaterial({color:0xf59e0b,emissive:0x78350f,emissiveIntensity:0.25});
  const cx=430, cz=-760, w=86, d=72, baseY=groundHeightAt(cx,cz);
  const slab=new THREE.Mesh(new THREE.BoxGeometry(w,0.5,d),ground); slab.position.set(cx,baseY-0.28,cz); slab.receiveShadow=true; scene.add(slab);
  const pad=new THREE.Mesh(new THREE.BoxGeometry(46,0.16,42),concrete); pad.position.set(cx+8,baseY+0.05,cz+8); pad.receiveShadow=true; scene.add(pad);
  // Cercado perimetral con una entrada amplia al sur para camiones.
  for(const x of [cx-w/2,cx+w/2]){const m=new THREE.Mesh(new THREE.BoxGeometry(0.35,3,d),fence);m.position.set(x,baseY+1.5,cz);scene.add(m);addCollider(x,baseY+1.5,cz,0.35,3,d,'scrapyard_fence');}
  const northFence=new THREE.Mesh(new THREE.BoxGeometry(w,3,0.35),fence);northFence.position.set(cx,baseY+1.5,cz-d/2);scene.add(northFence);addCollider(cx,baseY+1.5,cz-d/2,w,3,0.35,'scrapyard_fence');
  // Dos paños al sur dejan una entrada central de 18 m para la grúa.
  const gateSide=(w-18)/2;
  for(const side of [-1,1]){const m=new THREE.Mesh(new THREE.BoxGeometry(gateSide,3,0.35),fence);m.position.set(cx+side*(9+gateSide/2),baseY+1.5,cz+d/2);scene.add(m);addCollider(m.position.x,baseY+1.5,cz+d/2,gateSide,3,0.35,'scrapyard_fence');}
  for(let i=0;i<5;i++){
    const stack=new THREE.Group();
    const body=new THREE.Mesh(new THREE.BoxGeometry(5.4,1.5,2.5),rust);body.position.y=0.85;stack.add(body);
    const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.2,2.2),concrete);cabin.position.set(-1.1,1.95,0);stack.add(cabin);
    stack.position.set(cx-27+(i%3)*13,baseY,cz-20+Math.floor(i/3)*12);stack.rotation.y=(i%2)*0.18;scene.add(stack);
  }
  for(let i=0;i<4;i++){const pile=new THREE.Mesh(new THREE.BoxGeometry(3.2,1.2,2.2),rust);pile.position.set(cx+25,baseY+0.65,cz-20+i*10);pile.rotation.y=i*0.24;scene.add(pile);}
  const sign=new THREE.Mesh(new THREE.BoxGeometry(20,3,0.6),signMat);sign.position.set(cx,baseY+7,cz+d/2-1);scene.add(sign);
  const letters=new THREE.Mesh(new THREE.BoxGeometry(16,0.22,0.08),new THREE.MeshBasicMaterial({color:0x111827}));letters.position.set(cx,baseY+7,cz+d/2-0.64);scene.add(letters);
  // Grúa de patio estacionada como referencia visual.
  const truck=new THREE.Group();
  const chassis=new THREE.Mesh(new THREE.BoxGeometry(3.2,0.8,7),new THREE.MeshStandardMaterial({color:0xeab308,roughness:0.7}));chassis.position.y=1.1;truck.add(chassis);
  const cab=new THREE.Mesh(new THREE.BoxGeometry(2.8,1.7,2.3),new THREE.MeshStandardMaterial({color:0x2563eb,roughness:0.45}));cab.position.set(0,2.25,1.7);truck.add(cab);
  const boom=new THREE.Mesh(new THREE.BoxGeometry(0.32,0.32,6.5),fence);boom.position.set(0,2.8,-3.6);boom.rotation.x=-0.18;truck.add(boom);
  for(const x of [-1.55,1.55])for(const z of [-2.2,2.2]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(0.58,0.58,0.35,12),new THREE.MeshStandardMaterial({color:0x171717}));wheel.rotation.z=Math.PI/2;wheel.position.set(x,0.65,z);truck.add(wheel);}
  truck.position.set(cx-18,baseY,cz+23);scene.add(truck);
  return {center:new THREE.Vector3(cx,0,cz), radius:34, truck};
}
