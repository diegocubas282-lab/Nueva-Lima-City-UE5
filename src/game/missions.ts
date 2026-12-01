export type MissionCategory = 'historia' | 'conduccion' | 'logistica' | 'exploracion';

export interface MissionStageDefinition {
  title: string;
  description: string;
  type: 'checkpoint' | 'courier' | 'eliminate' | 'home';
  targetX: number;
  targetZ: number;
  reward: number;
  remainingTargets: number;
}

export interface MissionDefinition {
  id: string;
  title: string;
  category: MissionCategory;
  description: string;
  district: string;
  difficulty: 'Fácil' | 'Media' | 'Alta';
  stages: MissionStageDefinition[];
}

export const MISSION_CATALOG: MissionDefinition[] = [
  {
    id: 'jato-home', title: 'Regresa a tu JATO', category: 'historia',
    description: 'Vuelve a casa en San Martín de Porres y activa tu punto de guardado.',
    district: 'San Martín de Porres', difficulty: 'Fácil',
    stages: [
      { title: 'Regresa al barrio', description: 'Dirígete a tu JATO en S.M.P.', type: 'checkpoint', targetX: 65, targetZ: -621, reward: 0, remainingTargets: 0 },
      { title: 'Entra al refugio', description: 'Alcanza la entrada de tu casa para guardar la partida.', type: 'home', targetX: 65, targetZ: -621, reward: 0, remainingTargets: 0 },
    ],
  },
  {
    id: 'via-expresa', title: 'Corredor Vía Expresa', category: 'conduccion',
    description: 'Completa una entrega junto al corredor del Metropolitano.',
    district: 'Vía Expresa / Javier Prado', difficulty: 'Fácil',
    stages: [
      { title: 'Llega al punto de encuentro', description: 'Conduce hasta la estación del Metropolitano.', type: 'checkpoint', targetX: 16, targetZ: -112, reward: 150, remainingTargets: 0 },
      { title: 'Entrega el paquete', description: 'Completa la entrega en el punto marcado.', type: 'courier', targetX: 16, targetZ: -125, reward: 500, remainingTargets: 0 },
    ],
  },
  {
    id: 'gamarra', title: 'Disputa de Cupos', category: 'historia',
    description: 'Investiga el conflicto que afecta a los comercios de Gamarra.',
    district: 'Gamarra / La Victoria', difficulty: 'Alta',
    stages: [
      { title: 'Llega a Gamarra', description: 'Dirígete al sector indicado bajo la Línea 1.', type: 'checkpoint', targetX: 260, targetZ: -82, reward: 200, remainingTargets: 0 },
      { title: 'Despeja la zona', description: 'Derrota a los rivales que custodian el lugar.', type: 'eliminate', targetX: 260, targetZ: -65, reward: 900, remainingTargets: 3 },
    ],
  },
  {
    id: 'callao-carga', title: 'Carga Logística', category: 'logistica',
    description: 'Recoge la documentación de una carga en el Puerto del Callao.',
    district: 'Puerto del Callao', difficulty: 'Media',
    stages: [
      { title: 'Llega al puerto', description: 'Dirígete a la zona de contenedores.', type: 'checkpoint', targetX: -265, targetZ: -620, reward: 200, remainingTargets: 0 },
      { title: 'Recoge el manifiesto', description: 'Alcanza el punto de recogida señalado.', type: 'checkpoint', targetX: -265, targetZ: -640, reward: 750, remainingTargets: 0 },
    ],
  },
  {
    id: 'evitamiento', title: 'Ruta Evitamiento', category: 'conduccion',
    description: 'Cruza el sector del Rímac y conecta con Lima Norte.',
    district: 'Óvalo Habich / S.M.P.', difficulty: 'Media',
    stages: [
      { title: 'Llega al puente', description: 'Dirígete al acceso del puente del Rímac.', type: 'checkpoint', targetX: 18, targetZ: -560, reward: 200, remainingTargets: 0 },
      { title: 'Completa el recorrido', description: 'Alcanza el punto final de la ruta.', type: 'checkpoint', targetX: 0, targetZ: -575, reward: 650, remainingTargets: 0 },
    ],
  },
  {
    id: 'costa-verde', title: 'Bajada a Costa Verde', category: 'exploracion',
    description: 'Desciende desde la ciudad hasta el circuito de playas.',
    district: 'Costa Verde / Bajada Armendáriz', difficulty: 'Media',
    stages: [
      { title: 'Llega a la bajada', description: 'Busca el acceso superior de la rampa.', type: 'checkpoint', targetX: -265, targetZ: 55, reward: 150, remainingTargets: 0 },
      { title: 'Llega al litoral', description: 'Desciende y alcanza el punto junto al circuito de playas.', type: 'courier', targetX: -335, targetZ: 225, reward: 600, remainingTargets: 0 },
    ],
  },
  {
    id: 'taxi-habich', title: 'Servicio de taxi · Habich', category: 'conduccion',
    description: 'Recoge a un pasajero en el entorno del parque Mayta Cápac y llévalo hasta el sector comercial de San Martín de Porres.',
    district: 'San Martín de Porres', difficulty: 'Fácil',
    stages: [
      { title: 'Recoge al pasajero', description: 'Llega en un vehículo al punto de encuentro del parque.', type: 'courier', targetX: 62, targetZ: -522, reward: 180, remainingTargets: 0 },
      { title: 'Completa el viaje', description: 'Conduce hasta el destino indicado en el sector comercial.', type: 'courier', targetX: -18, targetZ: -610, reward: 420, remainingTargets: 0 },
    ],
  },
  {
    id: 'reparto-callao', title: 'Reparto urbano · Callao', category: 'logistica',
    description: 'Transporta un pedido desde la zona portuaria hasta el punto de entrega del corredor oeste.',
    district: 'Callao / Lima Oeste', difficulty: 'Media',
    stages: [
      { title: 'Recoge el pedido', description: 'Llega en un vehículo al punto de despacho junto a los almacenes.', type: 'courier', targetX: -245, targetZ: -630, reward: 220, remainingTargets: 0 },
      { title: 'Entrega el pedido', description: 'Lleva el encargo al punto de recepción señalado.', type: 'courier', targetX: -65, targetZ: -735, reward: 580, remainingTargets: 0 },
    ],
  },
];

export function getMissionDefinition(id: string): MissionDefinition | undefined {
  return MISSION_CATALOG.find((mission) => mission.id === id);
}
