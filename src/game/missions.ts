export type MissionCategory = 'historia' | 'conduccion' | 'logistica' | 'exploracion';
export type MissionStageType = 'checkpoint' | 'courier' | 'eliminate' | 'home';

export interface MissionStageDefinition {
  title: string;
  description: string;
  type: MissionStageType;
  targetX: number;
  targetZ: number;
  reward: number;
  remainingTargets: number;
}

export interface MissionDefinition {
  id: string;
  number: number;
  act: string;
  title: string;
  category: MissionCategory;
  description: string;
  district: string;
  difficulty: 'Fácil' | 'Media' | 'Alta';
  cast: string[];
  introScene: string[];
  outroScene: string[];
  stages: MissionStageDefinition[];
}

const stage = (
  title: string, description: string, type: MissionStageType,
  targetX: number, targetZ: number, reward = 0, remainingTargets = 0,
): MissionStageDefinition => ({ title, description, type, targetX, targetZ, reward, remainingTargets });

const actOne = 'ACTO I · Regreso al Barrio y las Rutas del Norte';

export const MISSION_CATALOG: MissionDefinition[] = [
  {
    id: 'vuelo-regreso', number: 1, act: actOne, title: 'Vuelo de Regreso',
    category: 'historia', description: 'Diego vuelve de España. El aeropuerto es el primer contacto con una Lima que ha cambiado mientras él estaba fuera.',
    district: 'Aeropuerto Jorge Chávez', difficulty: 'Fácil', cast: ['Diego', 'Personal del aeropuerto'],
    introScene: ['INTERIOR · AVIÓN · ATARDECER', 'Diego observa las luces de Lima por la ventanilla.', 'DIEGO: «Pensé que nunca volvería a ver esta ciudad».', 'VOZ DEL PILOTO: «Señores pasajeros, bienvenidos a Lima. Iniciamos el descenso».'],
    outroScene: ['EXTERIOR · AEROPUERTO', 'Diego se detiene frente a la ciudad y revisa un viejo mensaje en su teléfono.', 'DIEGO: «Primero voy a casa. Después entenderé qué pasó aquí».'],
    stages: [stage('Sal de la terminal', 'Dirígete al punto de encuentro exterior del aeropuerto.', 'checkpoint', -195, -935, 100), stage('Encuentra transporte', 'Alcanza la salida señalada para iniciar el viaje hacia SMP.', 'checkpoint', -170, -900, 150)],
  },
  {
    id: 'jato-home', number: 2, act: actOne, title: 'Regresa a tu JATO',
    category: 'historia', description: 'Diego vuelve a su casa en San Martín de Porres y descubre que el barrio ya no es el mismo.',
    district: 'San Martín de Porres', difficulty: 'Fácil', cast: ['Diego', 'Vecino del barrio'],
    introScene: ['EXTERIOR · SMP · NOCHE', 'El vehículo se detiene frente a las calles conocidas. Diego reconoce su antigua casa.', 'DIEGO: «Tantos años fuera… y este lugar sigue siendo mi hogar».'],
    outroScene: ['INTERIOR · JATO', 'Diego encuentra sus pertenencias y una fotografía familiar.', 'DIEGO: «No he vuelto para escapar otra vez».', 'La casa queda habilitada como refugio y punto de guardado.'],
    stages: [stage('Vuelve al barrio', 'Llega a tu JATO en San Martín de Porres.', 'checkpoint', 65, -609, 0), stage('Entra a tu casa', 'Alcanza la entrada del refugio para recuperar tu punto seguro.', 'home', 65, -609, 200)],
  },
  {
    id: 'provisiones-barrio', number: 3, act: actOne, title: 'Provisiones en el Barrio',
    category: 'historia', description: 'Un comerciante local le cuenta a Diego cómo cambiaron las rutas y quién está presionando a los negocios.',
    district: 'Mercado Don Lucho · SMP', difficulty: 'Fácil', cast: ['Diego', 'Don Lucho'],
    introScene: ['INTERIOR · MERCADO DON LUCHO', 'Don Lucho reconoce a Diego y deja lo que está haciendo.', 'DON LUCHO: «Mira quién volvió. Han cambiado muchas cosas por aquí».', 'DIEGO: «Cuéntame quién está poniendo las reglas ahora».'],
    outroScene: ['Don Lucho le entrega una libreta con nombres y zonas de cobro.', 'DON LUCHO: «No todos están de acuerdo con ellos. Si ayudas al barrio, tendrás gente de tu lado».'],
    stages: [stage('Visita el mercado', 'Llega al Mercado Don Lucho.', 'checkpoint', 24, -86, 100), stage('Habla con el contacto', 'Acércate al marcador interior para cerrar la conversación.', 'checkpoint', 28, -82, 180)],
  },
  {
    id: 'fierros-ruedas', number: 4, act: actOne, title: 'Fierros sobre Ruedas',
    category: 'conduccion', description: 'Diego necesita recuperar un vehículo fiable. El taller puede ponerlo de nuevo en marcha.',
    district: 'Taller Lima', difficulty: 'Fácil', cast: ['Diego', 'Mecánico del Taller Lima'],
    introScene: ['EXTERIOR · TALLER LIMA', 'El mecánico examina el vehículo y niega con la cabeza.', 'MECÁNICO: «Esto necesita trabajo. Te lo puedo dejar operativo, pero dame un rato».', 'DIEGO: «Hazlo bien. Será mi movilidad por ahora».'],
    outroScene: ['El motor vuelve a encender. Diego prueba el vehículo frente al taller.', 'MECÁNICO: «Ya está. Cuídalo y vuelve si necesita mantenimiento».'],
    stages: [stage('Lleva el vehículo al taller', 'Conduce hasta Taller Lima.', 'courier', 130, -300, 150), stage('Completa la revisión', 'Detente en el punto de servicio del taller.', 'checkpoint', 130, -300, 250)],
  },
  {
    id: 'taxi-habich', number: 5, act: actOne, title: 'Servicio de Taxi · Habich',
    category: 'conduccion', description: 'Diego trabaja como taxista para escuchar conversaciones y conocer mejor el movimiento del barrio.',
    district: 'Óvalo Habich / Av. Habich', difficulty: 'Fácil', cast: ['Diego', 'Pasajero anónimo'],
    introScene: ['EXTERIOR · ÓVALO HABICH · DÍA', 'Un pasajero sube al vehículo y mira varias veces por la ventana.', 'PASAJERO: «Por aquí todos saben quién cobra, pero nadie quiere hablar».', 'DIEGO: «Tranquilo. Solo dime dónde te dejo».'],
    outroScene: ['El pasajero baja y deja un dato sobre los puntos de cobro.', 'DIEGO: «Cada viaje me acerca un poco más a la verdad».'],
    stages: [stage('Recoge al pasajero', 'Llega al punto de encuentro del parque Mayta Cápac.', 'courier', 62, -522, 180), stage('Completa el viaje', 'Conduce hasta el destino del sector Habich.', 'courier', -18, -610, 420)],
  },
  {
    id: 'esquina-mayta', number: 6, act: actOne, title: 'La Esquina de Mayta Cápac',
    category: 'historia', description: 'Diego recupera el registro de rutas que permite identificar a los responsables de los cobros ilegales.',
    district: 'Parque Mayta Cápac · SMP', difficulty: 'Media', cast: ['Diego', 'Cobradores de rutas'],
    introScene: ['EXTERIOR · PARQUE MAYTA CÁPAC · TARDE', 'Mateo aún no forma parte del equipo. Diego revisa la información que le dio Don Lucho.', 'DIEGO: «Si encontramos el registro, podremos entender cómo se mueve esta red».'],
    outroScene: ['Diego recupera el cuaderno y fotografía sus páginas.', 'DIEGO: «Esto no es solo una lista de calles. Es el mapa de cómo controlan el barrio».'],
    stages: [stage('Llega al parque', 'Dirígete al punto marcado en el parque.', 'checkpoint', 62, -522, 150), stage('Recupera el registro', 'Completa el objetivo de la zona y recoge el objeto de misión.', 'eliminate', 62, -522, 350, 3)],
  },
  {
    id: 'evitamiento', number: 7, act: actOne, title: 'Ruta Evitamiento',
    category: 'conduccion', description: 'Sigue el rastro de una carga vinculada a los cobradores del norte y consigue pruebas de su actividad.',
    district: 'Óvalo Habich / Evitamiento', difficulty: 'Media', cast: ['Diego', 'Conductor de carga'],
    introScene: ['EXTERIOR · VÍA DE EVITAMIENTO', 'Mateo todavía no está en el equipo; Diego sigue una pista del cuaderno.', 'DIEGO: «La ruta conecta demasiados puntos. Alguien está coordinando todo esto».'],
    outroScene: ['La documentación de la carga confirma la conexión entre varias zonas.', 'DIEGO: «Ahora tenemos un rastro que sí podemos seguir».'],
    stages: [stage('Alcanza el corredor', 'Llega al acceso indicado de la ruta.', 'checkpoint', 18, -560, 150), stage('Recupera la documentación', 'Llega al punto final y recoge la información.', 'checkpoint', 0, -575, 450)],
  },
  {
    id: 'corte-imagen', number: 8, act: actOne, title: 'Corte de Imagen',
    category: 'exploracion', description: 'Diego cambia su apariencia antes de moverse por otras zonas de Lima.',
    district: 'Gran Mall Nueva Lima', difficulty: 'Fácil', cast: ['Diego', 'Barbero de El Faro', 'Dependiente de Urban Lima Sport'],
    introScene: ['INTERIOR · GRAN MALL NUEVA LIMA', 'Diego observa su reflejo en una vitrina.', 'DIEGO: «Si voy a moverme por toda la ciudad, necesito pasar desapercibido».'],
    outroScene: ['El barbero termina el corte y Diego sale con ropa distinta.', 'BARBERO: «Listo. Ahora sí pareces otro».', 'DIEGO: «Eso espero».'],
    stages: [stage('Entra al Gran Mall', 'Llega al centro comercial.', 'checkpoint', -197.5, -790, 100), stage('Visita los locales', 'Acércate a Barbería El Faro y Urban Lima Sport.', 'checkpoint', -197.5, -790, 200)],
  },
  {
    id: 'cerebro-mall', number: 9, act: actOne, title: 'El Cerebro del Mall',
    category: 'historia', description: 'Diego ayuda a Mateo, un joven experto en tecnología que conoce los movimientos de la red de cobradores.',
    district: 'Gran Mall Nueva Lima / SMP', difficulty: 'Media', cast: ['Diego', 'Mateo'],
    introScene: ['INTERIOR · GRAN MALL · NOCHE', 'Mateo se esconde en un local cerrado. Su teléfono no deja de vibrar.', 'MATEO: «No trabajo para ellos. Solo encontré datos que no debía ver».', 'DIEGO: «Entonces ven conmigo. Hablaremos en un lugar seguro».'],
    outroScene: ['INTERIOR · JATO', 'Mateo conecta su equipo y abre el registro de rutas.', 'MATEO: «Puedo ordenar toda esta información. Pero si seguimos, tenemos que hacerlo con cuidado».', 'DIEGO: «Desde hoy trabajamos juntos».'],
    stages: [stage('Encuentra a Mateo', 'Llega al punto de encuentro dentro del mall.', 'checkpoint', -197.5, -790, 150), stage('Acompáñalo al JATO', 'Regresa con Mateo a la base de SMP.', 'courier', 65, -609, 500)],
  },
  {
    id: 'barrido-av-peru', number: 10, act: actOne, title: 'Barrido en Av. Perú',
    category: 'historia', description: 'Con la información de Mateo, Diego recupera pruebas y libera el paso para los comerciantes del sector.',
    district: 'Av. Perú / Lima Norte', difficulty: 'Alta', cast: ['Diego', 'Mateo', 'Células de cobradores'],
    introScene: ['INTERIOR · JATO', 'Mateo señala dos sectores en el mapa.', 'MATEO: «Los registros coinciden. Hay dos grupos presionando a los negocios».', 'DIEGO: «Vamos a recuperar la zona y sacar a los vecinos del medio».'],
    outroScene: ['Mateo actualiza el mapa con los puntos recuperados.', 'MATEO: «El barrio empieza a responder. Ya no estamos trabajando a ciegas».'],
    stages: [stage('Llega al primer sector', 'Alcanza el punto señalado de Av. Perú.', 'checkpoint', -130, -680, 150), stage('Recupera el segundo sector', 'Completa el encuentro de la zona norte.', 'eliminate', -65, -740, 650, 4)],
  },
  {
    id: 'caja-chica', number: 11, act: actOne, title: 'La Caja Chica',
    category: 'logistica', description: 'Diego organiza los ingresos legales de sus actividades y abre una cuenta para financiar la recuperación de sus operaciones.',
    district: 'Banco Metropolitano', difficulty: 'Media', cast: ['Diego', 'Ejecutivo bancario'],
    introScene: ['INTERIOR · BANCO METROPOLITANO', 'Diego conversa con un ejecutivo y presenta la documentación disponible.', 'EJECUTIVO: «La cuenta está lista. Mantenga sus movimientos documentados».', 'DIEGO: «Eso haré».'],
    outroScene: ['Mateo confirma el registro de los fondos en el sistema de gestión.', 'MATEO: «Ya tenemos una cuenta para administrar los recursos del equipo».'],
    stages: [stage('Llega al banco', 'Dirígete al Banco Metropolitano.', 'checkpoint', 274, -163, 120), stage('Confirma la cuenta', 'Acércate al punto de atención para cerrar el trámite.', 'checkpoint', 274, -163, 300)],
  },
  {
    id: 'pista-caliente', number: 12, act: actOne, title: 'Pista Caliente',
    category: 'logistica', description: 'Una entrega extraviada en el aeropuerto puede revelar quién abastece a los cobradores del norte.',
    district: 'Aeropuerto Jorge Chávez', difficulty: 'Alta', cast: ['Diego', 'Mateo', 'Personal de carga'],
    introScene: ['INTERIOR · JATO · NOCHE', 'Mateo muestra una alerta sobre un envío sin destinatario claro.', 'MATEO: «Este cargamento aparece en los registros, pero nadie reconoce haberlo recibido».', 'DIEGO: «Vamos a identificarlo y recuperar la carga».'],
    outroScene: ['La carga queda asegurada y Mateo registra sus números de inventario.', 'MATEO: «Ya tenemos una conexión entre el aeropuerto y la red del norte».'],
    stages: [stage('Llega a la zona de carga', 'Alcanza el sector de carga indicado en el aeropuerto.', 'checkpoint', -195, -982, 200), stage('Recupera el envío', 'Llega al punto final marcado en la pista de servicio.', 'checkpoint', -195, -1045, 550)],
  },
  {
    id: 'mecanico-sierra', number: 13, act: actOne, title: 'El Mecánico de la Sierra',
    category: 'exploracion', description: 'Diego viaja a San Pedro de los Cerros para conocer a Chacal, un mecánico e ingeniero de efectos especiales.',
    district: 'San Pedro de los Cerros', difficulty: 'Media', cast: ['Diego', 'Mateo', 'Chacal'],
    introScene: ['INTERIOR · JATO', 'Mateo abre un contacto antiguo en su ordenador.', 'MATEO: «Conozco a alguien en San Pedro. Puede adaptar vehículos y fabricar equipos de utilería».', 'DIEGO: «Vamos a hablar con él».'],
    outroScene: ['EXTERIOR · SAN PEDRO DE LOS CERROS', 'Chacal observa el vehículo y saluda a Diego.', 'CHACAL: «Si buscas un trabajo serio, primero quiero saber qué estás intentando construir».', 'DIEGO: «Una red que no vuelva a dejar solos a los barrios».'],
    stages: [stage('Sube a la sierra', 'Sigue la carretera hasta el portón del pueblo.', 'checkpoint', 930, -435, 200), stage('Conoce a Chacal', 'Llega al punto de encuentro en San Pedro.', 'checkpoint', 990, -390, 350)],
  },
  {
    id: 'polvora-plaza', number: 14, act: actOne, title: 'La Plaza de San Pedro',
    category: 'historia', description: 'Diego ayuda a los vecinos a proteger la plaza y evitar que el conflicto alcance las viviendas.',
    district: 'San Pedro de los Cerros', difficulty: 'Alta', cast: ['Diego', 'Chacal', 'Vecinos de San Pedro'],
    introScene: ['EXTERIOR · PLAZA DEL PUEBLO', 'Chacal advierte que un grupo rival se acerca al pueblo.', 'CHACAL: «La gente no tiene por qué pagar por esta disputa».', 'DIEGO: «Entonces nos aseguramos de que puedan ponerse a salvo».'],
    outroScene: ['Los vecinos vuelven a ocupar la plaza.', 'VECINA: «Gracias por no dejar que el problema llegue a nuestras casas».', 'DIEGO: «La plaza es de ustedes. Cuídenla».'],
    stages: [stage('Regresa a la plaza', 'Alcanza el centro del pueblo.', 'checkpoint', 990, -390, 150), stage('Protege el punto de encuentro', 'Completa el encuentro de defensa en la plaza.', 'eliminate', 990, -390, 700, 4)],
  },
  {
    id: 'carga-tren', number: 15, act: actOne, title: 'Carga en el Tren',
    category: 'logistica', description: 'Un envío olvidado cerca de la estación puede aportar pruebas sobre las rutas clandestinas.',
    district: 'Metro L3 · San Pedro de los Cerros', difficulty: 'Media', cast: ['Diego', 'Mateo', 'Chacal'],
    introScene: ['INTERIOR · TALLER DE CHACAL', 'Mateo localiza un manifiesto asociado a una carga ferroviaria.', 'MATEO: «El registro señala la estación de San Pedro».', 'CHACAL: «Puedo acompañarte hasta el acceso».'],
    outroScene: ['Diego entrega el manifiesto a Mateo.', 'MATEO: «Con esto podemos reconstruir el recorrido del envío».'],
    stages: [stage('Llega a la estación', 'Dirígete a la estación Metro L3 de San Pedro.', 'checkpoint', 912, -472, 180), stage('Recoge el manifiesto', 'Alcanza el punto de entrega señalado.', 'checkpoint', 912, -472, 420)],
  },
  {
    id: 'tunel-l3', number: 16, act: actOne, title: 'El Túnel de la L3',
    category: 'conduccion', description: 'Diego y Mateo deben llegar a Estación Central mientras una alerta de búsqueda complica el viaje.',
    district: 'Metro L3 · San Pedro – Estación Central', difficulty: 'Alta', cast: ['Diego', 'Mateo'],
    introScene: ['INTERIOR · ESTACIÓN METRO L3', 'Mateo recibe una notificación y guarda rápidamente su dispositivo.', 'MATEO: «Han detectado nuestros movimientos. Tenemos que volver a la ciudad».', 'DIEGO: «Sube. Nos movemos juntos».'],
    outroScene: ['El tren llega a Estación Central. Mateo revisa que sus datos sigan intactos.', 'MATEO: «Seguimos teniendo la información. Buen viaje».'],
    stages: [stage('Alcanza el andén', 'Llega al punto de embarque de San Pedro.', 'checkpoint', 912, -472, 150), stage('Llega a Estación Central', 'Completa el recorrido hasta el destino indicado.', 'checkpoint', 195, -260, 550)],
  },
  {
    id: 'fuego-laderas', number: 17, act: actOne, title: 'Las Laderas',
    category: 'exploracion', description: 'El equipo recupera los miradores y accesos vecinales que estaban siendo utilizados para vigilar el corredor.',
    district: 'Laderas de Lima Norte', difficulty: 'Alta', cast: ['Diego', 'Chacal', 'Vecinos'],
    introScene: ['EXTERIOR · LADERAS', 'Chacal señala los puntos de observación desde el camino.', 'CHACAL: «Desde aquí se ve toda la carretera. Los vecinos llevan tiempo evitando este paso».', 'DIEGO: «Vamos a devolverles el acceso».'],
    outroScene: ['Los accesos quedan despejados y los vecinos regresan al camino.', 'CHACAL: «Un paso más para conectar los pueblos con la ciudad».'],
    stages: [stage('Llega al primer mirador', 'Alcanza el punto elevado del sector.', 'checkpoint', 435, -65, 180), stage('Recupera el segundo acceso', 'Completa el objetivo en el siguiente mirador.', 'eliminate', 455, 65, 620, 3)],
  },
  {
    id: 'emboscada-smp', number: 18, act: actOne, title: 'Emboscada en SMP',
    category: 'historia', description: 'El grupo recibe una represalia. Diego debe mantener a salvo el JATO y a quienes lo ayudan.',
    district: 'JATO · San Martín de Porres', difficulty: 'Alta', cast: ['Diego', 'Mateo', 'Chacal', 'Vecinos'],
    introScene: ['INTERIOR · JATO · NOCHE', 'Las luces del barrio parpadean. Mateo recibe una alerta en su equipo.', 'MATEO: «Diego, hay movimiento cerca de la casa».', 'DIEGO: «Todos adentro. Nadie se queda en la calle».'],
    outroScene: ['La calma vuelve al barrio. Chacal revisa el vehículo y Mateo actualiza el mapa.', 'DIEGO: «No vamos a perder lo que hemos recuperado».'],
    stages: [stage('Vuelve al JATO', 'Regresa a la base de San Martín de Porres.', 'checkpoint', 65, -609, 150), stage('Protege el refugio', 'Completa el encuentro defensivo alrededor de la base.', 'eliminate', 95, -621, 750, 5)],
  },
  {
    id: 'ultimo-cobrador', number: 19, act: actOne, title: 'El Último Cobrador',
    category: 'conduccion', description: 'Un mensajero de la red intenta escapar con información clave. Diego debe alcanzarlo y recuperar el dispositivo.',
    district: 'Av. José Granda / SMP', difficulty: 'Alta', cast: ['Diego', 'Mateo', 'Mensajero'],
    introScene: ['INTERIOR · JATO', 'Mateo identifica una señal activa en el teléfono recuperado.', 'MATEO: «El último enlace de la red se está moviendo por José Granda».', 'DIEGO: «No podemos dejar que desaparezca».'],
    outroScene: ['Diego recupera el dispositivo y se lo entrega a Mateo.', 'MATEO: «Aquí está el contacto del jefe de la red».', 'DIEGO: «Entonces terminemos con esta etapa».'],
    stages: [stage('Sigue el rastro', 'Llega al punto donde se detectó la señal.', 'checkpoint', 195, -560, 180), stage('Recupera el dispositivo', 'Alcanza el punto final de la persecución.', 'courier', -18, -610, 650)],
  },
  {
    id: 'dueno-del-norte', number: 20, act: actOne, title: 'Dueño del Norte',
    category: 'historia', description: 'Diego enfrenta al dirigente de la red de cobro de rutas y consigue que SMP y los accesos del norte dejen de estar bajo su control.',
    district: 'Óvalo Habich / SMP', difficulty: 'Alta', cast: ['Diego', 'Mateo', 'Chacal', 'Jefe de la red norteña'],
    introScene: ['INTERIOR · JATO · AMANECER', 'Mateo proyecta el último punto del mapa. Chacal espera junto a la puerta.', 'MATEO: «Si cerramos este capítulo, las rutas del norte quedarán libres».', 'DIEGO: «Vamos a terminarlo. Y esta vez el barrio decidirá qué viene después».'],
    outroScene: ['EXTERIOR · ÓVALO HABICH · AMANECER', 'El dirigente queda bajo custodia y los vecinos observan desde una distancia segura.', 'MATEO: «El norte está conectado otra vez».', 'CHACAL: «Pero esto recién empieza. El Callao sigue esperando».', 'DIEGO: «Entonces vamos al puerto».', 'FIN DEL ACTO I · REGRESO AL BARRIO Y LAS RUTAS DEL NORTE'],
    stages: [stage('Llega al Óvalo Habich', 'Dirígete al punto de encuentro del sector.', 'checkpoint', -18, -610, 200), stage('Cierra el conflicto', 'Completa el enfrentamiento final del acto y asegura el punto.', 'eliminate', -18, -610, 1200, 6)],
  },
];

export function getMissionDefinition(id: string): MissionDefinition | undefined {
  return MISSION_CATALOG.find((mission) => mission.id === id);
}
