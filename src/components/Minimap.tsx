import { armendarizPath } from '../game/armendariz';
import { useEffect, useRef } from 'react';
import type { MapWaypoint, MinimapBlip, MissionState } from '../game/types';
import { buildWaypointRoute } from '../game/mapRouting';
import { MALL } from '../game/mall';
import { getMapFootprints, SERVICE_ICONS } from '../game/mapFootprints';
import { AIRPORT, AIRPORT_ROADS } from '../game/airportLayout';
import { HILL_LOOP, HILL_LINKS, HILL_VILLAGE_LINKS } from '../game/terrain';
import { INTERIOR_MARKER_LOCATIONS, RIMAC_BRIDGE_XS, TOWER_ROUNDABOUT } from '../game/world';

interface MinimapProps {
  playerX:number; playerZ:number; playerYaw:number; camYaw:number; wanted:number;
  health:number; maxHealth:number; armor:number; maxArmor:number; stamina:number;
  nitro:number; inVehicle:boolean; mission:MissionState|null;
  waypoint:MapWaypoint|null; blips:MinimapBlip[];
}

export function Minimap({playerX,playerZ,playerYaw,camYaw,wanted,health,maxHealth,armor,maxArmor,stamina,nitro,inVehicle,mission,waypoint,blips}:MinimapProps) {
 const canvasRef=useRef<HTMLCanvasElement|null>(null);
 useEffect(()=>{
  const canvas=canvasRef.current,ctx=canvas?.getContext('2d'); if(!canvas||!ctx)return;
  const w=420,h=224,cx=w/2,cy=h/2,scale=.4,flash=Math.floor(performance.now()/220)%2===0;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#383838';ctx.fillRect(0,0,w,h);
  ctx.save();ctx.translate(cx,cy);ctx.rotate(camYaw);
  const p=(x:number,z:number)=>({x:(x-playerX)*scale,y:(z-playerZ)*scale});
  const road=(pts:Array<[number,number]>,width:number,color='#c9cacc')=>{
   ctx.beginPath();pts.forEach(([x,z],i)=>{const q=p(x,z);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);});
   ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#242526';ctx.lineWidth=width+5;ctx.stroke();
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  };
  // Costa Verde, playa y canal del Rímac: mismas coordenadas del escenario 3D.
  const coastTop=p(-386,-1090),coastBottom=p(-386,420);
  ctx.fillStyle='#17445b';ctx.fillRect(coastTop.x-220,coastTop.y,220,coastBottom.y-coastTop.y);
  const cliffTop=p(-386,-1090),cliffBottom=p(-290,420);
  ctx.fillStyle='#71675a';ctx.fillRect(cliffTop.x,cliffTop.y,cliffBottom.x-cliffTop.x,cliffBottom.y-cliffTop.y);
  const riverA=p(-290,-402),riverB=p(405,-358);
  ctx.fillStyle='#176b8b';ctx.fillRect(riverA.x,riverA.y,riverB.x-riverA.x,riverB.y-riverA.y);
  const mouthA=p(-337,-409),mouthB=p(-432,-397);
  ctx.beginPath();ctx.moveTo(mouthA.x,mouthA.y);ctx.lineTo(mouthB.x,mouthB.y);ctx.lineWidth=58*scale;ctx.strokeStyle='#176b8b';ctx.stroke();
  // Huellas reales de edificios y manzanas, sin bloques inventados ni calles diagonales antiguas.
  for(const b of getMapFootprints()){
   const a=p(b.x-b.w/2,b.z-b.d/2),q=p(b.x+b.w/2,b.z+b.d/2);
   ctx.fillStyle=b.color;
   ctx.fillRect(a.x,a.y,q.x-a.x,q.y-a.y);
   if(b.kind==='venue'){ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=1;ctx.strokeRect(a.x,a.y,q.x-a.x,q.y-a.y);}
  }
  for(const ic of SERVICE_ICONS){const q=p(ic.x,ic.z);ctx.fillStyle=ic.color;ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(q.x,q.y,6.5,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#fff';ctx.font='bold 9px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(ic.symbol,q.x,q.y+0.5);}
  {const h=p(195,-535);ctx.fillStyle='#f8fafc';ctx.fillRect(h.x-7,h.y-5,14,10);ctx.fillStyle='#dc2626';ctx.fillRect(h.x-1.5,h.y-4,3,8);ctx.fillRect(h.x-5,h.y-1.5,10,3);}
  {const a=p(MALL.x-MALL.w/2,MALL.z-MALL.d/2),q=p(MALL.x+MALL.w/2,MALL.z+MALL.d/2);ctx.fillStyle='#d9a0c0';ctx.fillRect(a.x,a.y,q.x-a.x,q.y-a.y);}
  const xs=[-265,-130,0,130,260,390],zs=[-855,-725,-595,-465,-325,-195,-65,65,195,325];
  const north=-855;
  xs.forEach(x=>{
   if(RIMAC_BRIDGE_XS.includes(x))road([[x,north],[x,420]],7);
   else {road([[x,north],[x,-402]],7);road([[x,-358],[x,420]],7);}
  });
  zs.forEach(z=>road([[-265,z],[390,z]],7));
  {const c=p(TOWER_ROUNDABOUT.x,TOWER_ROUNDABOUT.z);
   ctx.fillStyle='#383838';ctx.beginPath();ctx.arc(c.x,c.y,(TOWER_ROUNDABOUT.inner+1)*scale,0,Math.PI*2);ctx.fill();
   ctx.beginPath();ctx.arc(c.x,c.y,TOWER_ROUNDABOUT.r*scale,0,Math.PI*2);ctx.strokeStyle='#242526';ctx.lineWidth=TOWER_ROUNDABOUT.width*scale+5;ctx.stroke();
   ctx.strokeStyle='#c9cacc';ctx.lineWidth=TOWER_ROUNDABOUT.width*scale;ctx.stroke();
   ctx.fillStyle='#3f6b46';ctx.beginPath();ctx.arc(c.x,c.y,(TOWER_ROUNDABOUT.inner-3)*scale,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='#9aa3a8';ctx.fillRect(c.x-3,c.y-3,6,6);}
  road([[0,-250],[0,-245]],2,'#e45b5b');road([[0,-146],[0,260]],2,'#e45b5b');
  road([[260,-470],[260,270]],2,'#56c7e9');
  for(const z of [-430,-320,230]){
   const q=p(260,z);ctx.fillStyle='#dff7ff';ctx.strokeStyle='#087eae';ctx.lineWidth=1.5;
   ctx.beginPath();ctx.arc(q.x,q.y,3.2,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  ctx.save();ctx.setLineDash([7,5]);road([[130,-470],[130,270]],2,'#c084fc');ctx.restore();
  road([[-335,-855],[-335,325]],8);
  // Aeropuerto: pista, plataforma, rodajes y acceso
  AIRPORT_ROADS.forEach(line=>road(line,6));
  road([[AIRPORT.runwayFrom,AIRPORT.runwayZ],[AIRPORT.runwayTo,AIRPORT.runwayZ]],14,'#8b9097');
  road([[-250,AIRPORT.apronZ],[30,AIRPORT.apronZ]],12,'#8b9097');
  AIRPORT.taxiwaysX.forEach(x=>road([[x,AIRPORT.apronZ],[x,AIRPORT.runwayZ]],5,'#8b9097'));
  // Bajada Armendáriz y carretera costera.
  road(armendarizPath(10),8,'#e2e0d8');
  road([[-335,225],[-335,325]],7);
  // Carreteras serranas y accesos que llegan a los pórticos de los pueblos.
  [[...HILL_LOOP,HILL_LOOP[0]],...HILL_LINKS.map(l=>[[405,l.cityZ] as [number,number],...l.points,HILL_LOOP[l.loopIndex]]),...HILL_VILLAGE_LINKS.map(l=>l.points)].forEach(line=>road(line,7,'#b7a58b'));
  HILL_LINKS.forEach(l=>road([[390,l.cityZ],[405,l.cityZ]],7,'#b7a58b'));
  // Isla Costa Verde, muelles y línea del ferry.
  const island=p(-760,-220);
  ctx.fillStyle='#b6a47d';ctx.beginPath();ctx.ellipse(island.x,island.y,100*scale,66*scale,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#58754c';ctx.beginPath();ctx.ellipse(island.x,island.y,72*scale,50*scale,0,0,Math.PI*2);ctx.fill();
  road([[-386,-220],[-428,-220]],3,'#d0b58a');
  road([[-639,-220],[-661,-220]],3,'#d0b58a');
  road([[-407,-220],[-650,-220]],2,'#e6d4ad');
  // Parques.
  [[65,0,92,82],[65,-530,96,76]].forEach(([x,z,bw,bh])=>{const q=p(x,z);ctx.fillStyle='#526f51';ctx.fillRect(q.x-bw*scale/2,q.y-bh*scale/2,bw*scale,bh*scale);});
  const target=waypoint?{x:waypoint.x,z:waypoint.z,color:'#40c9ed'}:mission?{x:mission.targetX,z:mission.targetZ,color:'#f2d34c'}:null;
  if(target){const pts=buildWaypointRoute(playerX,playerZ,target.x,target.z);ctx.beginPath();pts.forEach(([x,z],i)=>{const q=p(x,z);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);});ctx.strokeStyle=target.color;ctx.lineWidth=3.5;ctx.lineJoin='round';ctx.stroke();}
  // Negocios y servicios: iconos permanentes, incluso cuando el jugador está lejos.
  for(const poi of INTERIOR_MARKER_LOCATIONS){
   const q=p(poi.x,poi.z);
   ctx.fillStyle=poi.color;ctx.strokeStyle='#111';ctx.lineWidth=1.5;
   ctx.beginPath();ctx.arc(q.x,q.y,6.5,0,Math.PI*2);ctx.fill();ctx.stroke();
   ctx.fillStyle='#101010';ctx.font='bold 8px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(poi.symbol,q.x,q.y+0.5);
  }
  for(const b of blips){if(b.kind==='mission'||b.kind==='waypoint'||b.kind==='interior')continue;const q=p(b.x,b.z);ctx.fillStyle=b.kind==='police'?(flash?'#4abef0':'#ed4b59'):b.kind==='enemy'?'#c74343':b.kind==='pickup'?'#75b96b':'#c5c6c7';ctx.beginPath();ctx.arc(q.x,q.y,b.kind==='police'?4:2.5,0,Math.PI*2);ctx.fill();}
  const marker=(x:number,z:number,color:string,label:string)=>{const q=p(x,z);ctx.fillStyle=color;ctx.strokeStyle='#111';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(q.x-10,q.y-10,20,20,4);ctx.fill();ctx.stroke();ctx.fillStyle='#fff';ctx.font='bold 14px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,q.x,q.y+1);};
  if(mission)marker(mission.targetX,mission.targetZ,'#168ed0','A');if(waypoint)marker(waypoint.x,waypoint.z,'#159dbf','◆');
  ctx.restore();
  ctx.save();ctx.translate(cx,cy);ctx.rotate(-playerYaw+Math.PI+camYaw);ctx.fillStyle='#f5d45a';ctx.strokeStyle='#111';ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,8);ctx.lineTo(0,5);ctx.lineTo(-7,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  ctx.strokeStyle='#080808';ctx.lineWidth=7;ctx.strokeRect(2,2,w-4,h-4);
 },[playerX,playerZ,playerYaw,camYaw,wanted,mission,waypoint,blips]);
 const hp=Math.max(0,Math.min(100,health/maxHealth*100)),ap=Math.max(0,Math.min(100,armor/maxArmor*100)),sp=Math.max(0,Math.min(100,inVehicle?nitro:stamina));
 return <div className="w-[min(230px,34vw)] min-w-[170px] p-1.5 drop-shadow-[0_8px_18px_rgba(0,0,0,.6)]">
  <div className="relative mx-auto aspect-square w-full overflow-hidden rounded-full border-[6px] border-fuchsia-400 bg-black shadow-[0_0_0_2px_#000,inset_0_0_0_3px_#000]">
   <canvas ref={canvasRef} width={420} height={224} className="absolute left-1/2 top-0 block h-full w-auto max-w-none -translate-x-1/2"/>
   <div className="absolute left-1/2 top-0 -translate-x-1/2 rounded-full bg-black px-1.5 text-[11px] font-black leading-4 text-white">N</div>
  </div>
  <div className="mt-2 grid grid-cols-3 gap-1.5 px-0.5 pb-0.5">
   <div className="h-2.5 bg-[#222]"><div className="h-full bg-[#438c4a]" style={{width:`${hp}%`}}/></div>
   <div className="h-2.5 bg-[#222]"><div className="h-full bg-[#347da5]" style={{width:`${ap}%`}}/></div>
   <div className="h-2.5 bg-[#222]"><div className="h-full bg-[#b18a2b]" style={{width:`${sp}%`}}/></div>
  </div>
  <div className="mt-1 flex justify-between px-0.5 text-[9px] font-semibold uppercase tracking-wider text-neutral-500"><span>Salud</span><span>Blindaje</span><span>{inVehicle?'Nitro':'Resistencia'}</span></div>
 </div>;
}
