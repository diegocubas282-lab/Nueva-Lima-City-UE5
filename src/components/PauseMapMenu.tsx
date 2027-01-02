import { armendarizPath } from '../game/armendariz';
import { ControlsTable } from './ControlsTable';
import { SIERRA_METRO_STATIONS } from '../game/metroSierra';
import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Clock,
  Compass,
  MapPin,
  Radio,
  RotateCcw,
  Settings,
  Trash2,
  UserCheck,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  HUDState,
  MapWaypoint,
  PauseMenuTab,
  RadioStationId,
  WeatherMode,
} from '../game/types';
import { WEAPONS_BY_ID } from '../game/weapons';
import { HILL_LINKS, HILL_LOOP, HILL_VILLAGE_GATES, HILL_VILLAGE_LINKS, MOUNTAIN } from '../game/terrain';
import { buildWaypointRoute } from '../game/mapRouting';
import { getMapFootprints, SERVICE_ICONS } from '../game/mapFootprints';
import { AIRPORT, AIRPORT_ROADS } from '../game/airportLayout';
import { INTERIOR_MARKER_LOCATIONS, ROADWORK_ZONES, TOWER_ROUNDABOUT, getDistrictName } from '../game/world';

interface PauseMapMenuProps {
  hud: HUDState;
  onClose: () => void;
  onSetWaypoint: (wp: MapWaypoint | null) => void;
  onSetTimeOfDay: (hours: number) => void;
  onSetAutoTimeCycle: (auto: boolean) => void;
  onWeatherChange: (mode: WeatherMode) => void;
  onToggleShoulderSide: () => void;
  onToggleSoftLock: () => void;
  onSetRadioStation: (station: RadioStationId) => void;
  onToggleMute: () => void;
  onOpenSupplyMenu: () => void;
}

const WORLD_MIN_X = -900;
const WORLD_MAX_X = 1920;
const WORLD_MIN_Z = -1095;
const WORLD_MAX_Z = 420;
const X_ROADS = [-265, -130, 0, 130, 260, 390];
const Z_ROADS = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];

export function worldToMap(
  wx: number,
  wz: number,
  width: number,
  height: number,
  zoom: number,
  panX: number,
  panZ: number
): { x: number; y: number } {
  const baseScale = Math.min(width / (WORLD_MAX_X - WORLD_MIN_X), height / (WORLD_MAX_Z - WORLD_MIN_Z)) * 0.92;
  const s = baseScale * zoom;
  return {
    x: width / 2 + (wx - panX) * s,
    y: height / 2 + (wz - panZ) * s,
  };
}

export function mapToWorld(
  mx: number,
  my: number,
  width: number,
  height: number,
  zoom: number,
  panX: number,
  panZ: number
): { wx: number; wz: number } {
  const baseScale = Math.min(width / (WORLD_MAX_X - WORLD_MIN_X), height / (WORLD_MAX_Z - WORLD_MIN_Z)) * 0.92;
  const s = baseScale * zoom;
  return {
    wx: panX + (mx - width / 2) / s,
    wz: panZ + (my - height / 2) / s,
  };
}

function formatClock(hours: number): string {
  const h = Math.floor(((hours % 24) + 24) % 24);
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function PauseMapMenu({
  hud,
  onClose,
  onSetWaypoint,
  onSetTimeOfDay,
  onSetAutoTimeCycle,
  onWeatherChange,
  onToggleShoulderSide,
  onToggleSoftLock,
  onSetRadioStation,
  onToggleMute,
  onOpenSupplyMenu,
}: PauseMapMenuProps) {
  const [tab, setTab] = useState<PauseMenuTab>('map');
  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState<{ x: number; z: number }>({
    x: 730,
    z: -245,
  });
  const [filters, setFilters] = useState({
    mission: true,
    interior: true,
    npc: true,
    vehicle: true,
    pickup: true,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; origPanX: number; origPanZ: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origPanX: 730,
    origPanZ: -245,
  });

  useEffect(() => {
    if (tab !== 'map') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    const toPx = (wx: number, wz: number) => worldToMap(wx, wz, w, h, zoom, pan.x, pan.z);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#09101c';
    ctx.fillRect(0, 0, w, h);

    // Ocean Pacifico west of x = -386
    const coastWest = toPx(-386, WORLD_MIN_Z);
    ctx.fillStyle = '#0c3b5e';
    ctx.fillRect(0, 0, Math.max(0, coastWest.x), h);

    // Costa Verde coastal strip [-386, -290]
    const cliffLine = toPx(-290, WORLD_MIN_Z);
    ctx.fillStyle = '#1b2638';
    ctx.fillRect(coastWest.x, 0, Math.max(0, cliffLine.x - coastWest.x), h);

    // Sierra: retain the earthy palette, but use an irregular foothill edge
    // and layered contour bands so it blends naturally into the urban basin.
    const sierraEdge: Array<[number, number]> = [
      [405, -910], [420, -820], [448, -740], [426, -650],
      [454, -555], [430, -465], [458, -365], [432, -260],
      [462, -155], [438, -45], [468, 70], [442, 190], [458, 420],
    ];
    const edgePx = sierraEdge.map(([x, z]) => toPx(x, z));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(edgePx[0].x, edgePx[0].y);
    edgePx.forEach((p) => ctx.lineTo(p.x, p.y));
    const bottomRight = toPx(WORLD_MAX_X, WORLD_MAX_Z);
    const topRight = toPx(WORLD_MAX_X, WORLD_MIN_Z);
    ctx.lineTo(bottomRight.x, bottomRight.y);
    ctx.lineTo(topRight.x, topRight.y);
    ctx.closePath();
    const sierraGradient = ctx.createLinearGradient(edgePx[0].x - 35, 0, edgePx[0].x + 150, 0);
    sierraGradient.addColorStop(0, '#302b27');
    sierraGradient.addColorStop(0.22, '#3b3027');
    sierraGradient.addColorStop(1, '#493526');
    ctx.fillStyle = sierraGradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 155, 112, 0.28)';
    ctx.lineWidth = Math.max(2, 5 * zoom);
    ctx.beginPath();
    edgePx.forEach((p, i) => { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
    ctx.stroke();
    ctx.restore();

    // Callao Port & Nuevo Jorge Chávez tarmac
    const callaoTL = toPx(-350, -860);
    const callaoBR = toPx(-140, -455);
    ctx.fillStyle = 'rgba(30, 58, 95, 0.55)';
    ctx.fillRect(callaoTL.x, callaoTL.y, callaoBR.x - callaoTL.x, callaoBR.y - callaoTL.y);

    // Río Rímac y su desembocadura hacia el Pacífico.
    const rimacTL = toPx(-386, -402);
    const rimacBR = toPx(405, -358);
    ctx.fillStyle = '#075985';
    ctx.fillRect(rimacTL.x, rimacTL.y, rimacBR.x - rimacTL.x, rimacBR.y - rimacTL.y);
    const mouthA=toPx(-337,-409),mouthB=toPx(-432,-397);
    ctx.strokeStyle='#075985';ctx.lineWidth=Math.max(4,58*zoom);
    ctx.beginPath();ctx.moveTo(mouthA.x,mouthA.y);ctx.lineTo(mouthB.x,mouthB.y);ctx.stroke();

    // Construcciones: casas, edificios, locales con interior y lugares propios.
    for (const b of getMapFootprints()) {
      const a = toPx(b.x - b.w / 2, b.z - b.d / 2);
      const q = toPx(b.x + b.w / 2, b.z + b.d / 2);
      ctx.fillStyle = b.color;
      ctx.globalAlpha = b.kind === 'house' ? 0.75 : 0.9;
      ctx.fillRect(a.x, a.y, q.x - a.x, q.y - a.y);
      ctx.globalAlpha = 1;
      if (b.kind === 'venue') { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.strokeRect(a.x, a.y, q.x - a.x, q.y - a.y); }
    }

    // Green Parks
    ctx.fillStyle = 'rgba(22, 163, 74, 0.45)';
    const pkTL = toPx(28, -37);
    const pkBR = toPx(102, 37);
    ctx.fillRect(pkTL.x, pkTL.y, pkBR.x - pkTL.x, pkBR.y - pkTL.y);
    const smpTL = toPx(24, -571);
    const smpBR = toPx(106, -489);
    ctx.fillRect(smpTL.x, smpTL.y, smpBR.x - smpTL.x, smpBR.y - smpTL.y);

    // Nacimiento del río en la montaña
    ctx.strokeStyle = '#075985';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const spring = toPx(MOUNTAIN.x - 18, MOUNTAIN.z);
    const mouth = toPx(402, MOUNTAIN.z);
    ctx.moveTo(spring.x, spring.y);
    ctx.lineTo(mouth.x, mouth.y);
    ctx.stroke();

    // Carreteras de los cerros
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
    ctx.lineWidth = Math.max(2, 3.5 * zoom);
    [[...HILL_LOOP, HILL_LOOP[0]], ...HILL_LINKS.map((l) => [[405, l.cityZ] as [number,number], ...l.points, HILL_LOOP[l.loopIndex]]), ...HILL_VILLAGE_LINKS.map((l) => l.points)].forEach((line) => {
      ctx.beginPath();
      line.forEach(([x, z], i) => {
        const p = toPx(x, z);
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      });
      ctx.stroke();
    });

    HILL_LINKS.forEach((l) => {
      const a=toPx(390,l.cityZ),b=toPx(405,l.cityZ);
      ctx.strokeStyle='rgba(250,204,21,0.7)';ctx.lineWidth=Math.max(2,3.5*zoom);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    });

    // Street Grid: mismas calles del mapa reconstruido, sin avenidas diagonales heredadas.
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
    ctx.lineWidth = Math.max(2, 4.5 * zoom);
    X_ROADS.forEach((rx) => {
      const segments = [-130, 0, 130, 260].includes(rx)
        ? [[-855, WORLD_MAX_Z] as [number,number]]
        : [[-855, -402] as [number,number], [-358, WORLD_MAX_Z] as [number,number]];
      segments.forEach(([z0,z1]) => {
        const a = toPx(rx,z0), b = toPx(rx,z1);
        ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
      });
    });
    Z_ROADS.forEach((rz) => {
      const a = toPx(-265, rz);
      const b = toPx(390, rz);
      ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
    });
    // Rotonda de la Torre Javier Prado: anillo + isleta central sobre el cruce.
    {
      const rc = toPx(TOWER_ROUNDABOUT.x, TOWER_ROUNDABOUT.z);
      const ru = toPx(TOWER_ROUNDABOUT.x + 1, TOWER_ROUNDABOUT.z).x - rc.x;
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(rc.x, rc.y, TOWER_ROUNDABOUT.inner * ru, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)'; ctx.lineWidth = Math.max(3, TOWER_ROUNDABOUT.width * ru);
      ctx.beginPath(); ctx.arc(rc.x, rc.y, TOWER_ROUNDABOUT.r * ru, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#3f6b46'; ctx.beginPath(); ctx.arc(rc.x, rc.y, Math.max(3, (TOWER_ROUNDABOUT.inner - 3) * ru), 0, Math.PI * 2); ctx.fill();
    }
    // Aeropuerto: pista, plataforma, rodajes y acceso
    const strip = (points: Array<[number, number]>, width: number, color: string) => {
      ctx.beginPath();
      points.forEach(([x, z], i) => { const q = toPx(x, z); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, width * zoom);
      ctx.stroke();
    };
    AIRPORT_ROADS.forEach((line) => strip(line, 4, '#c9cacc'));
    strip([[AIRPORT.runwayFrom, AIRPORT.runwayZ], [AIRPORT.runwayTo, AIRPORT.runwayZ]], 11, '#8b9097');
    strip([[-250, AIRPORT.apronZ], [30, AIRPORT.apronZ]], 9, '#8b9097');
    AIRPORT.taxiwaysX.forEach((x) => strip([[x, AIRPORT.apronZ], [x, AIRPORT.runwayZ]], 4, '#8b9097'));

    // Vía costera, bajada Armendáriz, muelles y nueva isla con su ferry.
    const coastA=toPx(-335,WORLD_MIN_Z),coastB=toPx(-335,WORLD_MAX_Z);
    ctx.strokeStyle='rgba(220,220,214,0.8)';ctx.lineWidth=Math.max(3,7*zoom);
    ctx.beginPath();ctx.moveTo(coastA.x,coastA.y);ctx.lineTo(coastB.x,coastB.y);ctx.stroke();
    const rampPoints=armendarizPath(10);
    ctx.strokeStyle='#e5e7eb';ctx.lineWidth=Math.max(3,8*zoom);
    ctx.beginPath();rampPoints.forEach(([x,z],i)=>{const q=toPx(x,z);if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);});ctx.stroke();
    const mapUnit=Math.min(w/(WORLD_MAX_X-WORLD_MIN_X),h/(WORLD_MAX_Z-WORLD_MIN_Z))*0.92*zoom;
    const island=toPx(-760,-220);
    ctx.fillStyle='#b6a47d';ctx.beginPath();ctx.ellipse(island.x,island.y,100*mapUnit,66*mapUnit,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#58754c';ctx.beginPath();ctx.ellipse(island.x,island.y,72*mapUnit,50*mapUnit,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#d0b58a';ctx.lineWidth=Math.max(2,4*zoom);
    [[-386,-428],[-639,-661],[-407,-650]].forEach(([a,b])=>{
      const p1=toPx(a,-220),p2=toPx(b,-220);
      ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();
    });
    ctx.fillStyle='#f4d27a';ctx.font='600 10px sans-serif';ctx.textAlign='center';
    ctx.fillText('ISLA COSTA VERDE',island.x,island.y-10);
    // Vía Expresa Metropolitano BRT (red line)
    const brtA = toPx(0, -250);
    const brtB = toPx(0, 260);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.lineWidth = Math.max(1.5, 2.2 * zoom);
    ctx.beginPath();
    ctx.moveTo(brtA.x, brtA.y);
    ctx.lineTo(brtB.x, brtB.y);
    ctx.stroke();

    // Metro Línea 1 Viaduct (cyan dashed)
    const l1A = toPx(260, -470);
    const l1B = toPx(260, 270);
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = Math.max(1.5, 2.0 * zoom);
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(l1A.x, l1A.y);
    ctx.lineTo(l1B.x, l1B.y);
    ctx.stroke();
    ctx.restore();

    // Línea 2 underground: dashed violet route with station dots.
    const line2 = [[130, -430], [130, -320], [130, 230]] as Array<[number, number]>;
    ctx.save();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.95)';
    ctx.lineWidth = Math.max(2, 3.2 * zoom);
    ctx.setLineDash([9, 6]);
    ctx.beginPath();
    line2.forEach(([x, z], i) => {
      const p = toPx(x, z);
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    line2.forEach(([x, z], i) => {
      const p = toPx(x, z);
      ctx.fillStyle = '#e9d5ff';
      ctx.strokeStyle = '#6b21a8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(3, 4.2 * zoom), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();

    // Línea 3 (teal) desde la Estación Central hasta la sierra + combinación con L2
    {
      const l3 = SIERRA_METRO_STATIONS.map((st) => [st.x, st.z] as [number, number]);
      ctx.save();
      ctx.strokeStyle = 'rgba(20, 184, 166, 0.95)';
      ctx.lineWidth = Math.max(2, 3.2 * zoom);
      ctx.setLineDash([9, 6]);
      ctx.beginPath();
      [[130, -320] as [number, number], ...l3.slice(0, 4), l3[4]].forEach(([x, z], i) => {
        const p = toPx(x, z);
        if (i) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      l3.forEach(([x, z]) => {
        const p = toPx(x, z);
        ctx.fillStyle = '#ccfbf1';
        ctx.strokeStyle = '#0f766e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(3, 4.2 * zoom), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.restore();
    }

    // Roadworks
    for (const rw of ROADWORK_ZONES) {
      const p = toPx(rw.x, rw.z);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // District Labels
    const labels: Array<[string, number, number]> = [
      ['NUEVO JORGE CHÁVEZ', -235, -760],
      ['PUERTO DEL CALLAO', -235, -560],
      ['SAN MARTÍN DE PORRES', 65, -595],
      ['CERCADO · LÍNEA 2', 145, -195],
      ['GAMARRA · LÍNEA 1', 265, -65],
      ['MIRAFLORES · PARQUE KENNEDY', 65, 25],
      ['COSTA VERDE', -335, 110],
      ['CERROS LIMA ESTE', 445, -110],
      ['PUEBLO SAN PEDRO', 930, -435],
      ['VILLA SANTA ROSA', 1500, -200],
      ['ANEXO LA HUERTA', 1200, 20],
    ];
    ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.font = '600 10px sans-serif';
    ctx.textAlign = 'center';
    labels.forEach(([txt, lx, lz]) => {
      const p = toPx(lx, lz);
      ctx.fillText(txt, p.x, p.y);
    });

    // GPS Route to Waypoint (cyan) or Mission (yellow)
    const routeTarget = hud.waypoint
      ? { x: hud.waypoint.x, z: hud.waypoint.z, color: '#22d3ee' }
      : hud.mission
      ? { x: hud.mission.targetX, z: hud.mission.targetZ, color: '#facc15' }
      : null;

    if (routeTarget) {
      const pts = buildWaypointRoute(hud.playerX, hud.playerZ, routeTarget.x, routeTarget.z);

      ctx.strokeStyle = routeTarget.color;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([px, pz], idx) => {
        const pt = toPx(px, pz);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    // Filtered Map Blips
    for (const b of hud.blips) {
      const p = toPx(b.x, b.z);
      if (b.kind === 'interior') continue;
      if (b.kind === 'pickup' && filters.pickup) {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      } else if (b.kind === 'vehicle' && filters.vehicle) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.58)';
        ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
      } else if ((b.kind === 'enemy' || b.kind === 'citizen' || b.kind === 'police') && filters.npc) {
        ctx.fillStyle =
          b.kind === 'police' ? '#38bdf8' : b.kind === 'enemy' ? '#f43f5e' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const ic of SERVICE_ICONS) {
      const q = toPx(ic.x, ic.z);
      const r2 = Math.max(9, Math.min(15, 9 * zoom));
      ctx.save();
      ctx.fillStyle = ic.color; ctx.strokeStyle = '#08111f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(q.x, q.y, r2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ic.symbol, q.x, q.y + 0.5);
      if (zoom >= 1.2) {
        ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4, 10, 20, .9)';
        ctx.strokeText(ic.name, q.x + r2 + 5, q.y); ctx.fillText(ic.name, q.x + r2 + 5, q.y);
      }
      ctx.restore();
    }

    // Hospital Metropolitano (punto de reaparición al morir): siempre visible.
    {
      const hp = toPx(195, -520);
      const hr = Math.max(9, Math.min(15, 9 * zoom));
      ctx.save();
      ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#08111f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(hp.x, hp.y, hr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(hp.x - hr * 0.2, hp.y - hr * 0.6, hr * 0.4, hr * 1.2);
      ctx.fillRect(hp.x - hr * 0.6, hp.y - hr * 0.2, hr * 1.2, hr * 0.4);
      if (zoom >= 1.2) {
        ctx.font = 'bold 13px Arial'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4, 10, 20, .9)'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.strokeText('Hospital Metropolitano', hp.x + hr + 5, hp.y);
        ctx.fillStyle = '#fff'; ctx.fillText('Hospital Metropolitano', hp.x + hr + 5, hp.y);
      }
      ctx.restore();
    }

    // Marcadores permanentes de negocios y servicios (estilo GTA).
    if (filters.interior) {
      for (const poi of INTERIOR_MARKER_LOCATIONS) {
        const p = toPx(poi.x, poi.z);
        const radius = Math.max(8, Math.min(15, 9 * zoom));
        ctx.save();
        ctx.fillStyle = poi.color;
        ctx.strokeStyle = '#08111f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#08111f';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(poi.symbol, p.x, p.y + 0.5);
        if (zoom >= 1.45) {
          ctx.font = 'bold 13px Arial';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(4, 10, 20, .9)';
          ctx.textAlign = 'left';
          ctx.strokeText(poi.name, p.x + radius + 5, p.y - 1);
          ctx.fillStyle = '#fff';
          ctx.fillText(poi.name, p.x + radius + 5, p.y - 1);
        }
        ctx.restore();
      }
    }

    // Mission Marker
    if (hud.mission && filters.mission) {
      const mp = toPx(hud.mission.targetX, hud.mission.targetZ);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#09101c';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Custom Waypoint Marker
    if (hud.waypoint) {
      const wp = toPx(hud.waypoint.x, hud.waypoint.z);
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#09101c';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Player Marker Arrow
    const pl = toPx(hud.playerX, hud.playerZ);
    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#09101c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }, [tab, zoom, pan, filters, hud]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanZ: pan.z,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || !canvasRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      dragRef.current.moved = true;
    }
    const w = canvasRef.current.width;
    const h = canvasRef.current.height;
    const baseScale = Math.min(w / (WORLD_MAX_X - WORLD_MIN_X), h / (WORLD_MAX_Z - WORLD_MIN_Z)) * 0.92;
    const s = baseScale * zoom;
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = w / Math.max(1, rect.width);
    const scaleY = h / Math.max(1, rect.height);
    setPan({
      x: Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, dragRef.current.origPanX - (dx * scaleX) / s)),
      z: Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, dragRef.current.origPanZ - (dy * scaleY) / s)),
    });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasClick = dragRef.current.active && !dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasClick || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvasRef.current.width;
    const my = ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvasRef.current.height;
    const { wx, wz } = mapToWorld(mx, my, canvasRef.current.width, canvasRef.current.height, zoom, pan.x, pan.z);
    const boundedX = Math.round(Math.max(WORLD_MIN_X + 4, Math.min(WORLD_MAX_X - 4, wx)));
    const boundedZ = Math.round(Math.max(WORLD_MIN_Z + 4, Math.min(WORLD_MAX_Z - 4, wz)));
    const villageGate = HILL_VILLAGE_GATES.find((village) =>
      Math.hypot(boundedX - village.x, boundedZ - village.z) < 85
    );
    const nearbyPoi = INTERIOR_MARKER_LOCATIONS.find((poi) =>
      Math.hypot(boundedX - poi.x, boundedZ - poi.z) < 24
    );
    const clampedX = nearbyPoi?.x ?? (villageGate ? villageGate.gateX : boundedX);
    const clampedZ = nearbyPoi?.z ?? (villageGate ? villageGate.gateZ : boundedZ);
    const label = nearbyPoi?.name ?? villageGate?.name ?? getDistrictName(clampedX, clampedZ);
    onSetWaypoint({ x: clampedX, z: clampedZ, label });
  };

  const stations: Array<{ id: RadioStationId; name: string; genre: string; desc: string }> = [
    {
      id: 'costa_verde_fm',
      name: '101.7 Costa Verde FM',
      genre: 'Indie Costero & Synth Pop',
      desc: 'Acordes relajados ideales para recorrer el Malecón y la bajada de Armendáriz.',
    },
    {
      id: 'onda_centro',
      name: '94.3 Onda Centro',
      genre: 'Cumbia Urbana & Fusión Criolla',
      desc: 'Ritmo tradicional y guitarras eléctricas para Gamarra, Cercado y Vía Expresa.',
    },
    {
      id: 'norte_urbano',
      name: '98.9 Norte Urbano',
      genre: 'Urbano / Beats Lima Norte 2026',
      desc: 'Bajos pesados y percusión callejera de Independencia, S.M.P. y Callao.',
    },
    {
      id: 'off',
      name: 'Radio Apagada',
      genre: 'Solo Ambiente Urbano',
      desc: 'Escucha exclusivamente el motor, sirenas PNP, cláxones y garúa limeña.',
    },
  ];

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Menú de Pausa y Mapa de Lima"
    >
      <div className="flex h-[84vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b101b] text-slate-100 shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div>
            <p className="text-[11px] font-semibold text-sky-400">
              Pausa del Sistema · {hud.districtName} · {formatClock(hud.timeOfDayHours)}
            </p>
            <h2 className="font-display text-lg font-bold text-white">
              Menú Táctico · Nueva Lima 2026
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['map', 'Mapa GPS', Compass],
                ['stats', 'Estadísticas', UserCheck],
                ['inventory', 'Inventario', Briefcase],
                ['radio', 'Radio FM', Radio],
                ['settings', 'Ajustes', Settings],
              ] as Array<[PauseMenuTab, string, typeof Compass]>
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === key
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              className="ml-2 flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
              <span>Reanudar [M]</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === 'map' && (
            <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-[1fr_250px]">
              <div className="relative flex min-h-[380px] flex-col overflow-hidden rounded-xl border border-white/12 bg-[#09101c]">
                <canvas
                  ref={canvasRef}
                  width={1200}
                  height={800}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onWheel={(e) => {
                    e.preventDefault();
                    setZoom((z) => Math.max(0.55, Math.min(3.6, z - e.deltaY * 0.0015)));
                  }}
                  className="h-full w-full cursor-crosshair object-contain"
                />

                {/* Map Overlay Zoom Controls */}
                <div className="absolute right-3 top-3 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(3.6, z + 0.35))}
                    className="rounded-md border border-white/15 bg-[#0b101b] p-2 text-slate-200 hover:text-white"
                    title="Acercar"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.55, z - 0.35))}
                    className="rounded-md border border-white/15 bg-[#0b101b] p-2 text-slate-200 hover:text-white"
                    title="Alejar"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1.15);
                      setPan({ x: hud.playerX, z: hud.playerZ });
                    }}
                    className="rounded-md border border-white/15 bg-[#0b101b] p-2 text-slate-200 hover:text-white"
                    title="Centrar en jugador"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                </div>

                <div className="border-t border-white/10 bg-[#0b101b] px-3 py-2 text-[11px] text-slate-400">
                  Selecciona un negocio a la derecha para activar GPS · Clic en el mapa fija una ruta · Arrastra para explorar
                </div>
              </div>

              {/* Map Sidebar */}
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#111726] p-4 text-xs">
                <div className="space-y-4">
                  <div>
                    <div className="font-semibold text-white">Marcador GPS Activo</div>
                    {hud.waypoint ? (
                      <div className="mt-2 rounded-lg border border-cyan-400/35 bg-cyan-500/10 p-2.5">
                        <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
                          <MapPin className="h-3.5 w-3.5" />
                          <span>{hud.waypoint.label}</span>
                        </div>
                        <div className="font-mono-tabular mt-1 text-[11px] text-slate-300">
                          X: {hud.waypoint.x} m · Z: {hud.waypoint.z} m
                        </div>
                        <button
                          type="button"
                          onClick={() => onSetWaypoint(null)}
                          className="mt-2 flex w-full items-center justify-center gap-1 rounded bg-white/10 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/15"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Quitar Waypoint</span>
                        </button>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        Sin marcador personalizado. La ruta amarilla apunta a tu misión actual.
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="mb-2 font-semibold text-white">Negocios y servicios</div>
                    <div className="space-y-1.5">
                      {INTERIOR_MARKER_LOCATIONS.map((poi) => (
                        <button
                          key={poi.name}
                          type="button"
                          onClick={() => {
                            onSetWaypoint({ x: poi.x, z: poi.z, label: poi.name });
                            setPan({ x: poi.x, z: poi.z });
                            setZoom(1.9);
                          }}
                          className="flex w-full items-center gap-2 rounded-md bg-white/5 px-2.5 py-2 text-left hover:bg-white/10"
                        >
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black"
                            style={{ backgroundColor: poi.color, color: '#08111f' }}
                          >
                            {poi.symbol}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-slate-100">{poi.name}</span>
                          <span className="text-[10px] text-cyan-300">GPS</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 font-semibold text-white">Filtros de Mapa</div>
                    <div className="space-y-1.5">
                      {(
                        [
                          ['mission', 'Objetivo de Misión', '#facc15'],
                          ['interior', 'Negocios y servicios', '#f59e0b'],
                          ['npc', 'Ciudadanos, Bandas y PNP', '#38bdf8'],
                          ['vehicle', 'Parque Automotor', '#cbd5e1'],
                          ['pickup', 'Suministros en Calle', '#22c55e'],
                        ] as Array<[keyof typeof filters, string, string]>
                      ).map(([k, lbl, col]) => (
                        <label
                          key={k}
                          className="flex cursor-pointer items-center justify-between rounded-md bg-white/5 px-2.5 py-1.5"
                        >
                          <span className="flex items-center gap-2 text-slate-200">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: col }}
                            />
                            {lbl}
                          </span>
                          <input
                            type="checkbox"
                            checked={filters[k]}
                            onChange={(e) =>
                              setFilters((f) => ({ ...f, [k]: e.target.checked }))
                            }
                            className="accent-amber-400"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-white/10 pt-3 text-[11px] text-slate-400">
                  <div>Línea Roja: Metropolitano BRT</div>
                  <div>Línea Punteada Celeste: Metro L1</div>
                  <div>Violeta: Metro L2 · Verde azulado: Metro L3 (Estación Central → Sierra)</div>
                  <div>Puntos Naranja: Desvíos Obras L2</div>
                </div>
              </div>
            </div>
          )}

          {tab === 'stats' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ['Distrito Actual', hud.districtName],
                ['Control Territorial', hud.factionControl],
                ['Tráfico Metropolitano', hud.trafficPhase],
                ['Superficie Bajo Ruedas', hud.surfaceLabel],
                ['Salud / Chaleco', `${hud.health}/${hud.maxHealth} · ${hud.armor}/${hud.maxArmor}`],
                ['Efectivo / Banca Digital', `S/ ${hud.money} · S/ ${hud.bankMoney}`],
                ['Nivel de Búsqueda', `${hud.wanted} ★ (${hud.wantedTierLabel})`],
                ['Misiones Completadas', `${hud.missionsCompleted}`],
                ['Puntaje Acumulado', `${hud.score} pts (${hud.kills} bajas)`],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-xl border border-white/10 bg-[#111726] p-4"
                >
                  <div className="text-[11px] text-slate-400">{label}</div>
                  <div className="mt-1 text-sm font-semibold text-white">{val}</div>
                </div>
              ))}
            </div>
          )}

          {tab === 'inventory' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-4">
                <div>
                  <h3 className="text-sm font-semibold text-emerald-200">
                    Tienda de Suministros Tácticos [U]
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Reabastece botiquines, chalecos Kevlar y munición usando efectivo o banca digital.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenSupplyMenu}
                  className="rounded-lg bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300"
                >
                  Abrir Suministros
                </button>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-white">Arsenal Disponible</h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {hud.weapons.map((ws) => {
                    const spec = WEAPONS_BY_ID[ws.id];
                    const active = ws.id === hud.currentWeaponId;
                    return (
                      <div
                        key={ws.id}
                        className={`rounded-lg border p-3 text-xs ${
                          active
                            ? 'border-amber-400/60 bg-amber-400/10'
                            : 'border-white/10 bg-[#111726]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{spec.name}</span>
                          <span className="font-mono-tabular text-amber-300">
                            {spec.magSize === 0 ? '∞' : `${ws.ammoInMag}/${ws.reserveAmmo}`}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400">{spec.categoryLabel}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold text-white">Locales e Interiores Sin Carga</h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {[
                    ['Refugio Malecón · Miraflores', 'Depósito seguro a cuenta digital + curación gratuita.'],
                    ['Pollería Don Lucho · Av. Larco', 'Puerta abatible física y caja registradora con efectivo.'],
                    ['Banco Metropolitano · Centro', 'Bóveda principal de alto riesgo y respuesta PNP inmediata.'],
                  ].map(([title, desc]) => (
                    <div key={title} className="rounded-lg border border-white/10 bg-[#111726] p-3.5 text-xs">
                      <div className="font-semibold text-sky-300">{title}</div>
                      <p className="mt-1 text-slate-400">{desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'radio' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#111726] p-4">
                <div>
                  <div className="text-sm font-semibold text-white">Audio Maestro y Emisoras de Lima</div>
                  <div className="text-xs text-slate-400">
                    Las emisoras reaccionan al filtro acústico de interiores y Bullet Time.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
                  <span>{hud.muted ? 'Audio Silenciado' : 'Audio Activo'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {stations.map((st) => {
                  const active = hud.radioStation === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onSetRadioStation(st.id)}
                      className={`rounded-xl border p-4 text-left transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-400/12'
                          : 'border-white/10 bg-[#111726] hover:bg-[#172033]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{st.name}</span>
                        <span className="text-[11px] font-semibold text-amber-300">{st.genre}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-400">{st.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2"><ControlsTable /></div>
              <div className="rounded-xl border border-white/10 bg-[#111726] p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Clock className="h-4 w-4 text-amber-400" />
                    Ciclo Solar de Lima (24 Horas)
                  </span>
                  <span className="font-mono-tabular text-sm font-bold text-amber-300">
                    {formatClock(hud.timeOfDayHours)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={23.75}
                  step={0.25}
                  value={hud.timeOfDayHours}
                  onChange={(e) => onSetTimeOfDay(parseFloat(e.target.value))}
                  className="mt-4 w-full accent-amber-400"
                />
                <label className="mt-3 flex cursor-pointer items-center justify-between text-xs text-slate-300">
                  <span>Avance automático de día y noche</span>
                  <input
                    type="checkbox"
                    checked={hud.autoTimeCycle}
                    onChange={(e) => onSetAutoTimeCycle(e.target.checked)}
                    className="accent-amber-400"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#111726] p-4">
                <div className="text-sm font-semibold text-white">Clima Costero y Cámara OTS</div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(
                    [
                      ['panza_de_burro', 'Panza de Burro'],
                      ['garua_nocturna', 'Garúa Nocturna'],
                      ['verano_costa_verde', 'Verano Costa'],
                    ] as Array<[WeatherMode, string]>
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onWeatherChange(m)}
                      className={`rounded-lg border px-2 py-2 text-xs font-semibold ${
                        hud.weather === m
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onToggleShoulderSide}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    Hombro: {hud.shoulderSide === 'right' ? 'Derecho' : 'Izquierdo'} [X]
                  </button>
                  <button
                    type="button"
                    onClick={onToggleSoftLock}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    Soft Lock: {hud.softLockEnabled ? 'Activado' : 'Desactivado'} [G]
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
