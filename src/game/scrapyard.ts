import * as THREE from 'three';

type AddCollider = (x:number,y:number,z:number,w:number,h:number,d:number,tag:string)=>void;

/** Patio de deshuesadero en Lima Norte, separado de las avenidas y con acceso de grúas. */
export function buildScrapyard(scene:THREE.Scene, addCollider:AddCollider, groundHeightAt:(x:number,z:number)=>number) {
  const ground = new THREE.MeshStandardMaterial({color:0x756b5b,roughness:1});
  const concrete = new THREE.MeshStandardMaterial({color:0x777b7b,roughness:0.92});
  const fence = new THREE.MeshStandardMaterial({color:0x4b5563,metalness:0.55,roughness:0.72});
  const signMat = new THREE.MeshStandardMaterial({color:0xf59e0b,emissive:0x78350f,emissiveIntensity:0.25});
  // El patio queda dentro de la manzana: 19 m libres respecto a la avenida x=390
  // y 16 m respecto a la transversal z=-725. La entrada mira hacia esa calle.
  const cx=455, cz=-785, w=78, d=74, baseY=groundHeightAt(cx,cz);
  const slab=new THREE.Mesh(new THREE.BoxGeometry(w,0.5,d),ground); slab.position.set(cx,baseY-0.28,cz); slab.receiveShadow=true; scene.add(slab);
  // Plataforma de estacionamiento amplia y plana para vehículos conducibles y recepciones de grúa.
  const pad=new THREE.Mesh(new THREE.BoxGeometry(62,0.16,58),concrete); pad.position.set(cx,baseY+0.05,cz); pad.receiveShadow=true; scene.add(pad);
  // Cercado perimetral con una entrada amplia al sur para camiones.
  for(const x of [cx-w/2,cx+w/2]){const m=new THREE.Mesh(new THREE.BoxGeometry(0.35,3,d),fence);m.position.set(x,baseY+1.5,cz);scene.add(m);addCollider(x,baseY+1.5,cz,0.35,3,d,'scrapyard_fence');}
  const northFence=new THREE.Mesh(new THREE.BoxGeometry(w,3,0.35),fence);northFence.position.set(cx,baseY+1.5,cz-d/2);scene.add(northFence);addCollider(cx,baseY+1.5,cz-d/2,w,3,0.35,'scrapyard_fence');
  // Dos paños al sur dejan una entrada central de 18 m para la grúa.
  const gateSide=(w-18)/2;
  for(const side of [-1,1]){const m=new THREE.Mesh(new THREE.BoxGeometry(gateSide,3,0.35),fence);m.position.set(cx+side*(9+gateSide/2),baseY+1.5,cz+d/2);scene.add(m);addCollider(m.position.x,baseY+1.5,cz+d/2,gateSide,3,0.35,'scrapyard_fence');}
  // Los vehículos del patio se crean en engine.ts con los mismos modelos conducibles
  // del tráfico. No usar cajas como falsos autos o chatarra.
  const sign=new THREE.Mesh(new THREE.BoxGeometry(20,3,0.6),signMat);sign.position.set(cx,baseY+7,cz+d/2-1);scene.add(sign);
  const letters=new THREE.Mesh(new THREE.BoxGeometry(16,0.22,0.08),new THREE.MeshBasicMaterial({color:0x111827}));letters.position.set(cx,baseY+7,cz+d/2-0.64);scene.add(letters);
  // Acceso despejado para grúas y camiones; los autos reales se aparcan desde engine.ts.
  return {center:new THREE.Vector3(cx,baseY,cz), radius:34};
}
