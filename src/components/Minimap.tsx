import { useEffect, useRef } from 'react';
import type { MapWaypoint, MinimapBlip, MissionState } from '../game/types';

interface MinimapProps {
  playerX:number; playerZ:number; playerYaw:number; camYaw:number; wanted:number;
  health:number; maxHealth:number; armor:number; maxArmor:number; stamina:number;
  nitro:number; inVehicle:boolean; mission:MissionState|null;
  waypoint:MapWaypoint|null; blips:MinimapBlip[];
}
const XR=[-335,-265,-130,0,130,260,390], ZR=[-855,-725,-595,-465,-325,-195,-65,65,195,325];

export function Minimap({playerX,playerZ,playerYaw,camYaw,wanted,health,maxHealth,armor,maxArmor,stamina,nitro,inVehicle,mission,waypoint,blips}:MinimapProps) {
 const canvasRef=useRef<HTMLCanvasElement|null>(null);
 useEffect(()=>{
  const canvas=canvasRef.current,ctx=canvas?.getContext('2d'); if(!canvas||!ctx)return;
  const w=420,h=224,cx=w/2,cy=h/2,scale=.4,flash=Math.floor(performance.now()/220)%2===0;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#383838';ctx.fillRect(0,0,w,h);
  ctx.save();ctx.translate(cx,cy);ctx.rotate(camYaw);
  const p=(x:number,z:number)=>({x:(x-playerX)*scale,y:(z-playerZ)*scale});
  // Urban blocks and individual building footprints.
  for(let i=0;i<XR.length-1;i++)for(let j=0;j<ZR.length-1;j++){
   const a=p(XR[i]+10,ZR[j]+10),b=p(XR[i+1]-10,ZR[j+1]-10);
   if(b.x< -250||a.x>250||b.y< -150||a.y>150)continue;
   const seed=(i*17+j*31)%5;ctx.fillStyle=seed===0?'#56585a':'#484a4c';ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
   const cols=seed%2?2:3,rows=seed%3===0?3:2;
   for(let x=0;x<cols;x++)for(let z=0;z<rows;z++){
    const padX=5+(i+x*3)%4,padZ=5+(j+z*2)%4,bw=(b.x-a.x-padX*2)/cols-3,bh=(b.y-a.y-padZ*2)/rows-3;
    if(bw>2&&bh>2){ctx.fillStyle=(x+z+seed)%4===0?'#a1a1a1':'#858789';ctx.fillRect(a.x+padX+x*(bw+3),a.y+padZ+z*(bh+3),bw,bh);}
   }
  }
  const road=(pts:Array<[number,number]>,width:number)=>{
   ctx.beginPath();pts.forEach(([x,z],i)=>{const q=p(x,z);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);});
   ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#242526';ctx.lineWidth=width+5;ctx.stroke();
   ctx.strokeStyle='#c9cacc';ctx.lineWidth=width;ctx.stroke();
  };
  XR.forEach(x=>road([[x,-920],[x,-402],[x,-358],[x,400]],8));
  ZR.forEach(z=>road([[-430,z],[430,z]],8));
  road([[-410,-25],[-300,-18],[-190,-8],[-95,-20],[0,-62],[105,-120],[220,-170],[410,-178]],16);
  road([[-410,245],[-280,245],[-150,250],[-40,230],[60,185],[160,130],[280,85],[420,95]],13);
  road([[-365,-500],[-250,-460],[-145,-400],[-60,-310],[20,-220],[105,-140]],11);
  road([[-30,390],[-25,230],[10,90],[55,-40],[130,-160],[200,-280],[265,-410]],10);
  // Parks and waterfront.
  [[65,0,52,48],[65,-530,58,52]].forEach(([x,z,bw,bh])=>{const q=p(x,z);ctx.fillStyle='#626b62';ctx.fillRect(q.x-bw*scale/2,q.y-bh*scale/2,bw*scale,bh*scale);});
  const target=waypoint?{x:waypoint.x,z:waypoint.z,color:'#40c9ed'}:mission?{x:mission.targetX,z:mission.targetZ,color:'#f2d34c'}:null;
  if(target){const sx=XR.reduce((a,b)=>Math.abs(b-playerX)<Math.abs(a-playerX)?b:a),sz=ZR.reduce((a,b)=>Math.abs(b-playerZ)<Math.abs(a-playerZ)?b:a),ex=XR.reduce((a,b)=>Math.abs(b-target.x)<Math.abs(a-target.x)?b:a),ez=ZR.reduce((a,b)=>Math.abs(b-target.z)<Math.abs(a-target.z)?b:a),pts=[[playerX,playerZ],[sx,playerZ],[sx,ez],[ex,ez],[target.x,target.z]] as Array<[number,number]>;ctx.beginPath();pts.forEach(([x,z],i)=>{const q=p(x,z);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);});ctx.strokeStyle=target.color;ctx.lineWidth=3.5;ctx.lineJoin='round';ctx.stroke();}
  for(const b of blips){if(b.kind==='mission'||b.kind==='waypoint')continue;const q=p(b.x,b.z);ctx.fillStyle=b.kind==='police'?(flash?'#4abef0':'#ed4b59'):b.kind==='enemy'?'#c74343':b.kind==='interior'?'#f2d15b':b.kind==='pickup'?'#75b96b':'#c5c6c7';ctx.beginPath();ctx.arc(q.x,q.y,b.kind==='police'?4:2.5,0,Math.PI*2);ctx.fill();}
  const marker=(x:number,z:number,color:string,label:string)=>{const q=p(x,z);ctx.fillStyle=color;ctx.strokeStyle='#111';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(q.x-10,q.y-10,20,20,4);ctx.fill();ctx.stroke();ctx.fillStyle='#fff';ctx.font='bold 14px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,q.x,q.y+1);};
  if(mission)marker(mission.targetX,mission.targetZ,'#168ed0','A');if(waypoint)marker(waypoint.x,waypoint.z,'#159dbf','◆');
  ctx.restore();
  ctx.save();ctx.translate(cx,cy);ctx.rotate(-playerYaw+Math.PI+camYaw);ctx.fillStyle='#f5d45a';ctx.strokeStyle='#111';ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,8);ctx.lineTo(0,5);ctx.lineTo(-7,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  ctx.strokeStyle='#080808';ctx.lineWidth=7;ctx.strokeRect(2,2,w-4,h-4);
 },[playerX,playerZ,playerYaw,camYaw,wanted,mission,waypoint,blips]);
 const hp=Math.max(0,Math.min(100,health/maxHealth*100)),ap=Math.max(0,Math.min(100,armor/maxArmor*100)),sp=Math.max(0,Math.min(100,inVehicle?nitro:stamina));
 return <div className="w-[min(420px,42vw)] min-w-[250px] overflow-hidden border-[5px] border-black bg-black p-1.5 shadow-[0_12px_34px_rgba(0,0,0,.55)]">
  <canvas ref={canvasRef} width={420} height={224} className="block h-auto w-full"/>
  <div className="mt-1.5 grid grid-cols-3 gap-1.5 px-0.5 pb-0.5">
   <div className="h-2.5 bg-[#222]"><div className="h-full bg-[#438c4a]" style={{width:`${hp}%`}}/></div>
   <div className="h-2.5 bg-[#222]"><div className="h-full bg-[#347da5]" style={{width:`${ap}%`}}/></div>
   <div className="h-2.5 bg-[#222]"><div className="h-full bg-[#b18a2b]" style={{width:`${sp}%`}}/></div>
  </div>
  <div className="mt-1 flex justify-between px-0.5 text-[9px] font-semibold uppercase tracking-wider text-neutral-500"><span>Salud</span><span>Blindaje</span><span>{inVehicle?'Nitro':'Resistencia'}</span></div>
 </div>;
}
