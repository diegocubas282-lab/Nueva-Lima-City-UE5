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
];\n\n
const actTwo = 'ACTO II · El Imperio del Puerto y la Isla';
const actThree = 'ACTO III · Las Cumbres de la Sierra y el Oro de Gamarra';
const actFour = 'ACTO IV · Asalto a San Isidro y la Costa';
const actFive = 'ACTO V · El Trono de Nueva Lima';

const storyMission = (
  number: number, id: string, act: string, title: string, description: string,
  district: string, difficulty: MissionDefinition['difficulty'], cast: string[],
  introScene: string[], outroScene: string[], stages: MissionStageDefinition[],
): MissionDefinition => ({
  id, number, act, title, category: 'historia', description, district, difficulty,
  cast, introScene, outroScene, stages,
});

const actTwoMissions: MissionDefinition[] = [
  storyMission(21, 'travesia-isla', actTwo, 'Travesía a la Isla',
    'Diego toma el ferry hasta Isla Costa Verde para establecer contacto con los lancheros independientes.',
    'Muelle de Isla Costa Verde', 'Media', ['Diego', 'Mateo', 'Lancheros independientes'],
    ['JATO · NOCHE', 'Mateo marca una ruta marítima en el mapa.', 'MATEO: «Los lancheros conocen cada movimiento del puerto. Si conseguimos hablar con ellos, tendremos otra entrada a la historia».', 'DIEGO: «Vamos a la isla. Sin presionar a los vecinos».'],
    ['MUELLE · ISLA COSTA VERDE', 'Un lanchero acepta conversar con Diego.', 'LANCHERO: «Aquí la gente trabaja en el mar. No queremos que las mafias decidan quién puede salir».', 'DIEGO: «Entonces vamos a recuperar esa libertad».'],
    [stage('Llega al embarcadero', 'Dirígete al muelle del ferry en la isla.', 'checkpoint', -760, -220, 180), stage('Encuentra a los lancheros', 'Acércate al punto de reunión del muelle.', 'checkpoint', -760, -220, 220)]),
  storyMission(22, 'sabores-secretos', actTwo, 'Sabores y Secretos',
    'En Cevichería El Muelle, un estibador comparte información sobre la actividad irregular en el puerto.',
    'Cevichería El Muelle · Isla Costa Verde', 'Fácil', ['Diego', 'Mateo', 'Estibador'],
    ['INTERIOR · CEVICHERÍA EL MUELLE', 'El estibador reconoce a Diego y le pide hablar con discreción.', 'ESTIBADOR: «Los horarios que aparecen en los registros no coinciden con los barcos que llegan».', 'DIEGO: «Cuéntame qué has visto. Tu nombre no saldrá en esto».'],
    ['El estibador entrega una copia de sus anotaciones.', 'MATEO: «Con esto podemos comparar los movimientos del muelle con los registros oficiales».'],
    [stage('Visita la cevichería', 'Llega a Cevichería El Muelle.', 'checkpoint', -760, -220, 120), stage('Recibe las anotaciones', 'Acércate al estibador en el punto de encuentro.', 'checkpoint', -754, -214, 240)]),
  storyMission(23, 'anticuchos-isla', actTwo, 'Anticuchos y Plomo',
    'Una disputa alcanza los puestos de la isla. Diego debe proteger a los comerciantes y despejar el área de juego.',
    'Puestos de Isla Costa Verde', 'Alta', ['Diego', 'Mateo', 'Comerciantes de la isla', 'Grupo rival'],
    ['EXTERIOR · ISLA · NOCHE', 'Se escuchan avisos de emergencia entre los puestos.', 'COMERCIANTE: «¡Hay gente atrapada entre los puestos!».', 'DIEGO: «Primero ponemos a salvo a todos. Nadie se queda atrás».'],
    ['Los comerciantes vuelven a abrir sus puestos.', 'MATEO: «La isla confía un poco más en nosotros».', 'DIEGO: «Que siga siendo un lugar para la gente que trabaja aquí».'],
    [stage('Llega a los puestos', 'Acércate a la zona comercial de la isla.', 'checkpoint', -760, -220, 150), stage('Protege a los comerciantes', 'Completa el encuentro de defensa del área.', 'eliminate', -760, -220, 500, 4)]),
  storyMission(24, 'botin-aduana', actTwo, 'El Botín de la Aduana',
    'Durante un apagón ficticio en el patio de contenedores, Diego recupera documentos que prueban la conexión entre varias empresas portuarias.',
    'Patio de contenedores · Callao', 'Alta', ['Diego', 'Mateo', 'Personal portuario'],
    ['INTERIOR · JATO', 'Mateo muestra una alerta de energía en el mapa del puerto.', 'MATEO: «Hay un corte en el patio. La confusión puede permitirnos recuperar los documentos antes de que desaparezcan».', 'DIEGO: «Vamos por las pruebas y salimos. No quiero civiles involucrados».'],
    ['Diego entrega los documentos a Mateo.', 'MATEO: «Aquí aparecen las empresas que encubren los movimientos de la red».'],
    [stage('Llega al patio', 'Dirígete al patio de contenedores del Callao.', 'checkpoint', -265, -640, 180), stage('Recupera los documentos', 'Completa el encuentro y alcanza el marcador de salida.', 'eliminate', -265, -640, 600, 4)]),
  storyMission(25, 'carreras-circuito', actTwo, 'Carreras en el Circuito',
    'Diego sigue al contador del puerto por el circuito de playas y recupera las claves de registro naviero.',
    'Circuito de playas · Costa Verde', 'Alta', ['Diego', 'Mateo', 'Contador del puerto'],
    ['EXTERIOR · CIRCUITO DE PLAYAS', 'Mateo localiza un vehículo que transporta el registro.', 'MATEO: «El contador lleva las claves. Si llega al puerto, los registros pueden desaparecer».', 'DIEGO: «Lo alcanzaremos. Mantén la señal activa».'],
    ['El vehículo queda detenido y las claves son recuperadas.', 'MATEO: «Ya puedo vincular los registros con las empresas del Callao».'],
    [stage('Alcanza el circuito', 'Llega a la vía costera indicada.', 'checkpoint', -335, -150, 180), stage('Recupera las claves', 'Alcanza el punto final de la persecución.', 'courier', -295, -300, 620)]),
  storyMission(26, 'asedio-isla', actTwo, 'Asedio en la Isla',
    'Diego protege el muelle y evacúa a los trabajadores durante un ataque nocturno a Isla Costa Verde.',
    'Muelle de Isla Costa Verde', 'Alta', ['Diego', 'Mateo', 'Lancheros', 'Grupo rival'],
    ['MUELLE · ISLA · NOCHE', 'Una alarma interrumpe la actividad del embarcadero.', 'LANCHERO: «¡Están intentando tomar el muelle!».', 'DIEGO: «Evacúen a los trabajadores. Nosotros aseguramos el acceso».'],
    ['El muelle vuelve a estar bajo control de los trabajadores.', 'DIEGO: «Ninguna organización va a cerrarles el mar».'],
    [stage('Regresa al muelle', 'Llega al embarcadero de la isla.', 'checkpoint', -760, -220, 180), stage('Asegura el embarcadero', 'Completa el encuentro de defensa nocturna.', 'eliminate', -760, -220, 700, 5)]),
  storyMission(27, 'evasion-nivel-cuatro', actTwo, 'Evasión Nivel 4',
    'Diego debe salir de la zona de búsqueda y llegar al Taller Lima para reunirse con Mateo.',
    'Callao – Taller Lima', 'Alta', ['Diego', 'Mateo', 'PNP', 'SUAT'],
    ['EXTERIOR · CALLAO', 'Mateo informa que se ha activado una búsqueda policial en el sector.', 'MATEO: «La zona está cerrándose. El taller es nuestro punto seguro».', 'DIEGO: «Voy hacia allá. Mantén libre la comunicación».'],
    ['Diego llega al taller y se reúne con Mateo.', 'MATEO: «Perdimos la vigilancia de encima. Ahora toca revisar las pruebas».'],
    [stage('Sal del sector portuario', 'Conduce hasta el corredor de salida señalado.', 'courier', -130, -404, 200), stage('Llega al Taller Lima', 'Alcanza el punto de servicio del taller.', 'courier', 130, -300, 650)]),
  storyMission(28, 'fuego-cruzado-oeste', actTwo, 'Fuego Cruzado en el Oeste',
    'Diego desactiva el puesto rival del sector oeste para impedir que siga hostigando a los trabajadores portuarios.',
    'Sector oeste de Lima', 'Alta', ['Diego', 'Mateo', 'Grupo rival'],
    ['INTERIOR · TALLER LIMA', 'Mateo señala un punto de actividad en el oeste.', 'MATEO: «Desde ahí siguen enviando presión hacia el puerto».', 'DIEGO: «Vamos a terminar el hostigamiento y abrir el paso».'],
    ['La zona queda despejada y los vecinos vuelven a circular.', 'MATEO: «El puerto ya no recibe refuerzos desde ese sector».'],
    [stage('Llega al sector oeste', 'Dirígete al punto señalado en el mapa.', 'checkpoint', -130, -65, 180), stage('Despeja el punto', 'Completa el encuentro del sector.', 'eliminate', -130, -65, 650, 4)]),
  storyMission(29, 'caceria-contenedores', actTwo, 'Cacería en los Contenedores',
    'Diego y Mateo aseguran el área de grúas y recuperan el registro que conecta a los mandos de la red portuaria.',
    'Puerto del Callao', 'Alta', ['Diego', 'Mateo', 'Guardias de la red portuaria'],
    ['EXTERIOR · PUERTO DEL CALLAO', 'Mateo detecta una señal en la zona de grúas.', 'MATEO: «La señal coincide con el registro que buscamos».', 'DIEGO: «Aseguramos el área y recuperamos la información».'],
    ['El registro queda en manos de Mateo.', 'MATEO: «Ya tenemos pruebas suficientes para identificar al jefe del puerto».'],
    [stage('Llega a la zona de grúas', 'Dirígete al patio portuario.', 'checkpoint', -265, -640, 180), stage('Asegura el registro', 'Completa el encuentro del puerto.', 'eliminate', -265, -640, 700, 5)]),
  storyMission(30, 'camino-altura', actTwo, 'Camino de Altura',
    'Diego abre el frente de la Sierra de Lima y llega al portón de San Pedro de los Cerros para establecer contacto con los pueblos.',
    'Carretera de los Cerros · San Pedro', 'Alta', ['Diego', 'Mateo', 'Chacal', 'Vecinos de San Pedro'],
    ['EXTERIOR · LADERAS · AMANECER', 'Diego contempla la carretera que sube hacia la sierra.', 'DIEGO: «El puerto no era el final. La red también controla las rutas de altura».', 'MATEO: «Si conectamos los pueblos, cortaremos su influencia».'],
    ['PORTÓN · SAN PEDRO DE LOS CERROS', 'El primer retén queda atrás y el camino al pueblo vuelve a estar abierto.', 'DIEGO: «Ahora vamos a hablar con los vecinos. Este lugar no será un campo de batalla».'],
    [stage('Sube por las laderas', 'Alcanza el acceso de la Carretera de los Cerros.', 'checkpoint', 435, -65, 200), stage('Llega al portón de San Pedro', 'Sigue la carretera hasta el portón del pueblo.', 'checkpoint', 930, -435, 650)]),
  storyMission(31, 'plaza-san-pedro', actTwo, 'La Plaza de San Pedro',
    'Diego entra en la plaza sin poner en riesgo a los vecinos y negocia el fin de los cobros externos.',
    'San Pedro de los Cerros', 'Media', ['Diego', 'Mateo', 'Dirigentes locales', 'Vecinos'],
    ['EXTERIOR · PLAZA DE SAN PEDRO', 'Los dirigentes locales esperan a Diego junto a la plaza.', 'DIRIGENTE: «No queremos que los problemas de Lima lleguen a nuestras casas».', 'DIEGO: «La decisión es de ustedes. Vengo a escuchar y a ofrecer ayuda».'],
    ['Los dirigentes acuerdan organizar una defensa comunitaria y rechazar los cobros.', 'MATEO: «Tenemos aliados en el primer pueblo».'],
    [stage('Entra al pueblo', 'Llega a la plaza de San Pedro de los Cerros.', 'checkpoint', 990, -390, 180), stage('Habla con los dirigentes', 'Acércate al punto de reunión de la plaza.', 'checkpoint', 990, -390, 350)]),
  storyMission(32, 'mecanico-sierra-chacal', actTwo, 'El Mecánico de la Sierra',
    'Diego recluta a Chacal, especialista en mantenimiento y blindaje ficticio de vehículos, para apoyar al equipo.',
    'Afueras de San Pedro de los Cerros', 'Media', ['Diego', 'Mateo', 'Chacal'],
    ['EXTERIOR · TALLER DE CHACAL', 'Chacal trabaja junto a un vehículo y observa llegar a Diego.', 'CHACAL: «Me dijeron que estás ayudando a los pueblos. ¿Qué necesitas?»', 'DIEGO: «Un aliado que sepa mantener nuestros vehículos y proteger a la gente».'],
    ['Chacal acepta unirse al equipo.', 'CHACAL: «No prometo milagros, pero ningún vehículo saldrá de aquí sin una revisión».', 'MATEO: «Bienvenido al equipo».'],
    [stage('Encuentra el taller', 'Dirígete a las afueras de San Pedro.', 'checkpoint', 990, -390, 180), stage('Habla con Chacal', 'Acércate al mecánico para cerrar el encuentro.', 'checkpoint', 996, -384, 420)]),
  storyMission(33, 'rieles-altura', actTwo, 'Rieles en la Altura',
    'El equipo revisa un cargamento oculto en la estación de Metro L3 que conecta la sierra con Lima Este.',
    'Metro L3 · San Pedro de los Cerros', 'Media', ['Diego', 'Mateo', 'Chacal'],
    ['INTERIOR · JATO DE CHACAL', 'Mateo encuentra una referencia ferroviaria en los archivos.', 'MATEO: «La estación de San Pedro aparece vinculada a un envío».', 'CHACAL: «Conozco el acceso. Vamos a comprobarlo».'],
    ['El equipo recupera el manifiesto ferroviario.', 'MATEO: «La ruta conecta directamente con Lima Este. Esto amplía el mapa de la red».'],
    [stage('Llega a la estación', 'Dirígete a Metro L3 · San Pedro de los Cerros.', 'checkpoint', 912, -472, 180), stage('Recupera el manifiesto', 'Acércate al punto de carga señalado.', 'checkpoint', 912, -472, 420)]),
  storyMission(34, 'porton-la-huerta', actTwo, 'El Portón de La Huerta',
    'Diego cruza la sierra hasta Anexo La Huerta y acompaña un convoy de suministros hasta la plaza.',
    'Anexo La Huerta', 'Media', ['Diego', 'Mateo', 'Chacal', 'Transportistas'],
    ['EXTERIOR · CARRETERA DE LOS CERROS', 'Un convoy aliado espera junto al acceso de La Huerta.', 'TRANSPORTISTA: «La plaza necesita provisiones, pero la ruta no es segura».', 'DIEGO: «Iremos con ustedes hasta el pueblo».'],
    ['Los suministros llegan a la plaza.', 'CHACAL: «La gente podrá abastecerse sin depender de los cobradores».'],
    [stage('Llega al portón', 'Dirígete al acceso de Anexo La Huerta.', 'checkpoint', 1200, 20, 180), stage('Escolta el convoy', 'Acompaña el recorrido hasta la plaza del anexo.', 'courier', 1200, -40, 550)]),
  storyMission(35, 'capilla-mercado', actTwo, 'La Capilla y el Mercado',
    'Diego protege los espacios comunitarios de La Huerta y evita que el conflicto alcance a las familias.',
    'Anexo La Huerta', 'Alta', ['Diego', 'Chacal', 'Vecinos de La Huerta'],
    ['EXTERIOR · PLAZA DE LA HUERTA', 'Los vecinos se reúnen frente a la capilla y el mercado.', 'VECINA: «Queremos que nuestros hijos puedan volver a caminar por aquí».', 'DIEGO: «Vamos a proteger la plaza. Ustedes permanezcan en un lugar seguro».'],
    ['La plaza, la capilla y el mercado vuelven a estar abiertos.', 'CHACAL: «Este pueblo ya no está solo».'],
    [stage('Llega a la plaza', 'Dirígete al centro de Anexo La Huerta.', 'checkpoint', 1200, -40, 180), stage('Protege el espacio comunitario', 'Completa el encuentro defensivo en el pueblo.', 'eliminate', 1200, -40, 700, 5)]),
  storyMission(36, 'enlace-metro-l3', actTwo, 'Enlace en Metro L3',
    'Diego y Mateo acompañan a un informante desde La Huerta hasta Lima Este por la conexión ferroviaria.',
    'Metro L3 · La Huerta – Lima Este', 'Media', ['Diego', 'Mateo', 'Informante'],
    ['ESTACIÓN · ANEXO LA HUERTA', 'El informante llega nervioso al andén.', 'INFORMANTE: «Tengo nombres y registros. Si me encuentran, no podré entregarlos».', 'MATEO: «Te acompañaremos hasta un punto seguro».'],
    ['El informante llega a Lima Este y entrega sus documentos.', 'DIEGO: «Ahora podrás declarar sin que te persigan».'],
    [stage('Recoge al informante', 'Llega a Metro L3 · Anexo La Huerta.', 'checkpoint', 1190, 38, 180), stage('Acompáñalo a Lima Este', 'Alcanza la estación indicada en Lima Este.', 'courier', 402, -236, 600)]),
  storyMission(37, 'rumbo-villa-santa-rosa', actTwo, 'Rumbo a Villa Santa Rosa',
    'El equipo avanza hasta el portón de Villa Santa Rosa para localizar una vivienda vinculada a la red de contrabando.',
    'Villa Santa Rosa', 'Media', ['Diego', 'Mateo', 'Chacal'],
    ['EXTERIOR · CARRETERA DE LOS CERROS', 'Mateo muestra una dirección en el mapa.', 'MATEO: «La última referencia está en Villa Santa Rosa».', 'DIEGO: «Primero hablaremos con los vecinos. No vamos a alterar el pueblo».'],
    ['El equipo identifica la vivienda y registra su ubicación para investigarla.', 'CHACAL: «Ya sabemos dónde buscar sin involucrar a los vecinos».'],
    [stage('Llega al portón', 'Sigue la carretera hasta el acceso de Villa Santa Rosa.', 'checkpoint', 1500, -200, 180), stage('Localiza la vivienda', 'Acércate al punto señalado fuera de la plaza.', 'checkpoint', 1440, -200, 420)]),
  storyMission(38, 'plaza-villa-santa-rosa', actTwo, 'La Plaza de Villa Santa Rosa',
    'Diego investiga la red de apoyo a los contrabandistas sin poner en peligro la tranquilidad del pueblo.',
    'Villa Santa Rosa', 'Media', ['Diego', 'Mateo', 'Vecinos de Villa Santa Rosa'],
    ['EXTERIOR · PLAZA DE VILLA SANTA ROSA', 'Una vecina se acerca a Diego y señala una casa a distancia.', 'VECINA: «No queremos problemas, pero esa gente usa el pueblo para esconderse».', 'DIEGO: «No haremos nada que ponga a los vecinos en peligro».'],
    ['Mateo identifica a los colaboradores de la red en sus registros.', 'MATEO: «Ya sabemos quién les presta apoyo. La comunidad no tendrá que enfrentarlos sola».'],
    [stage('Llega a la plaza', 'Dirígete al centro de Villa Santa Rosa.', 'checkpoint', 1440, -200, 180), stage('Identifica el contacto', 'Acércate al punto de reunión indicado.', 'checkpoint', 1440, -200, 400)]),
  storyMission(39, 'anden-santa-rosa', actTwo, 'El Andén de Santa Rosa',
    'Diego protege la estación mientras Mateo identifica las transferencias que financian a la red serrana.',
    'Metro L3 · Villa Santa Rosa', 'Alta', ['Diego', 'Mateo', 'Chacal', 'Grupo rival'],
    ['ESTACIÓN · VILLA SANTA ROSA', 'Mateo conecta su equipo al registro ferroviario.', 'MATEO: «Las transferencias pasan por esta red. Necesito unos minutos».', 'DIEGO: «Tendrás el tiempo que necesitas».'],
    ['Mateo bloquea el acceso a las cuentas vinculadas y conserva las pruebas.', 'MATEO: «Ya no podrán mover esos fondos sin dejar rastro».'],
    [stage('Llega al andén', 'Dirígete a Metro L3 · Villa Santa Rosa.', 'checkpoint', 1530, -196, 180), stage('Protege el punto de enlace', 'Completa el encuentro de defensa de la estación.', 'eliminate', 1530, -196, 700, 5)]),
  storyMission(40, 'senor-callao-cumbre', actTwo, 'Señor del Callao y la Cumbre',
    'Diego enfrenta al jefe de las Mafias Portuarias y Carga y asegura el paso alto de la sierra para cerrar el segundo acto.',
    'Puerto del Callao y Carretera de los Cerros', 'Alta', ['Diego', 'Mateo', 'Chacal', 'Capo portuario'],
    ['INTERIOR · JATO', 'Mateo reúne los registros del puerto y de las estaciones de la sierra.', 'MATEO: «El jefe portuario está en el muelle. Si cae, la red pierde su centro de operaciones».', 'DIEGO: «Lo enfrentaremos y luego aseguraremos la carretera».'],
    ['MUELLE · CALLAO', 'El jefe portuario queda bajo custodia y los documentos pasan a manos de Mateo.', 'CHACAL: «El paso alto también está asegurado».', 'DIEGO: «El puerto y la sierra ya están conectados. Ahora vamos por Gamarra».', 'FIN DEL ACTO II · EL IMPERIO DEL PUERTO Y LA ISLA'],
    [stage('Llega al muelle principal', 'Dirígete al patio portuario del Callao.', 'checkpoint', -265, -640, 200), stage('Enfrenta al jefe portuario', 'Completa el encuentro final del puerto.', 'eliminate', -265, -640, 900, 6), stage('Asegura el paso alto', 'Llega al portón de San Pedro de los Cerros.', 'checkpoint', 930, -435, 500)]),
];
\nMISSION_CATALOG.push(...actTwoMissions);\n\nexport function getMissionDefinition(id: string): MissionDefinition | undefined {
  return MISSION_CATALOG.find((mission) => mission.id === id);
}
