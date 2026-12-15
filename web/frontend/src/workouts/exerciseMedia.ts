/**
 * Imagem por exercício. Fotos do free-exercise-db (domínio público / Unlicense),
 * mapeadas por nome em pt-BR. Todas as pastas abaixo foram validadas (HEAD 200) em 15/12/2026.
 * Ordem: foto própria de exercício personalizado > foto do catálogo por nome > thumbnail do backend
 * > foto genérica do grupo muscular > inicial do grupo (fallback neutro).
 */
const FX = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
const url = (id: string) => `${FX}${id}/0.jpg`;

/** Minúsculas, sem acento, só letras/números separados por um espaço. */
export const normalizeName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Uma linha por foto: pasta do free-exercise-db | nomes e sinônimos em pt-BR (normalizados ao carregar). */
const NAMES = `
Barbell_Bench_Press_-_Medium_Grip|Supino reto|Supino reto com barra|Supino reto barra|Supino com barra|Supino plano|Bench press
Dumbbell_Bench_Press|Supino reto com halteres|Supino com halteres|Supino reto halter|Supino halteres
Barbell_Incline_Bench_Press_-_Medium_Grip|Supino inclinado|Supino inclinado com barra|Supino inclinado barra
Incline_Dumbbell_Press|Supino inclinado com halteres|Supino inclinado halter|Supino inclinado halteres
Decline_Barbell_Bench_Press|Supino declinado|Supino declinado com barra
Decline_Dumbbell_Bench_Press|Supino declinado com halteres
Close-Grip_Barbell_Bench_Press|Supino fechado|Supino pegada fechada|Supino reto pegada fechada
Smith_Machine_Bench_Press|Supino no smith|Supino reto no smith|Supino smith
Machine_Bench_Press|Supino na maquina|Supino maquina|Supino sentado na maquina
Leverage_Chest_Press|Chest press|Supino articulado|Peitoral na maquina
Leverage_Incline_Chest_Press|Supino inclinado articulado|Supino inclinado na maquina
Dumbbell_Flyes|Crucifixo|Crucifixo reto|Crucifixo com halteres|Crucifixo reto com halteres
Incline_Dumbbell_Flyes|Crucifixo inclinado|Crucifixo inclinado com halteres
Decline_Dumbbell_Flyes|Crucifixo declinado
Butterfly|Peck deck|Pec deck|Voador|Crucifixo na maquina|Fly na maquina
Cable_Crossover|Crossover|Cross over|Crucifixo na polia|Crossover polia alta
Flat_Bench_Cable_Flyes|Crucifixo na polia baixa|Crossover polia baixa
Pushups|Flexao de braco|Flexao|Push-up|Flexao de bracos
Incline_Push-Up|Flexao inclinada
Decline_Push-Up|Flexao declinada
Dips_-_Chest_Version|Paralelas|Mergulho nas paralelas|Paralela para peito
Bent-Arm_Dumbbell_Pullover|Pullover|Pullover com halter|Pull over
Pullups|Barra fixa|Barra fixa pronada|Pull-up|Pull up
Chin-Up|Barra fixa supinada|Chin-up|Chin up
Band_Assisted_Pull-Up|Barra fixa assistida|Barra assistida
Wide-Grip_Lat_Pulldown|Puxada frontal|Puxada alta|Puxada na polia|Puxada frontal na polia|Puxada aberta|Pulldown|Lat pulldown|Puxada frente
Close-Grip_Front_Lat_Pulldown|Puxada fechada|Puxada com triangulo|Puxada triangulo
Underhand_Cable_Pulldowns|Puxada supinada|Puxada invertida
Wide-Grip_Pulldown_Behind_The_Neck|Puxada por tras|Puxada atras da nuca|Puxada nuca
Straight-Arm_Pulldown|Pulldown braco estendido|Pullover na polia|Puxada com bracos estendidos
Bent_Over_Barbell_Row|Remada curvada|Remada curvada com barra|Remada curvada pronada
Bent_Over_Two-Dumbbell_Row|Remada curvada com halteres
One-Arm_Dumbbell_Row|Remada unilateral|Serrote|Remada serrote|Remada unilateral com halter
Seated_Cable_Rows|Remada baixa|Remada sentada|Remada sentada na polia|Remada na polia|Remada baixa triangulo
T-Bar_Row_with_Handle|Remada cavalinho|Remada t|Remada barra t|Cavalinho
Leverage_High_Row|Remada alta articulada|Remada articulada
Leverage_Iso_Row|Remada maquina|Remada na maquina
Smith_Machine_Bent_Over_Row|Remada no smith
Upright_Barbell_Row|Remada alta|Remada alta com barra
Standing_Dumbbell_Upright_Row|Remada alta com halteres
Face_Pull|Face pull|Puxada para o rosto
Hyperextensions_Back_Extensions|Hiperextensao|Hiperextensao lombar|Extensao lombar|Lombar no banco romano|Banco romano
Superman|Superman|Super-homem|Lombar no solo
Good_Morning|Bom dia|Good morning
Barbell_Full_Squat|Agachamento|Agachamento livre|Agachamento livre com barra|Agachamento com barra|Back squat|Agachamento livre com barra back squat
Front_Squat_Clean_Grip|Agachamento frontal|Front squat
Bodyweight_Squat|Agachamento livre sem peso|Agachamento peso corporal|Agachamento no banco
Goblet_Squat|Agachamento goblet|Goblet squat|Agachamento taca
Smith_Machine_Squat|Agachamento no smith|Agachamento smith
Hack_Squat|Hack|Hack squat|Hack machine|Agachamento hack
Plie_Dumbbell_Squat|Agachamento sumo|Agachamento sumo com halter|Sumo com halter|Plie
Split_Squat_with_Dumbbells|Agachamento bulgaro|Bulgaro|Agachamento afundo bulgaro|Split squat
Leg_Press|Leg press|Leg press 45|Leg press 45o|Leg 45|Leg press horizontal
Dumbbell_Lunges|Afundo|Passada|Afundo com halteres|Passada com halteres|Afundo passada com halteres|Lunge
Barbell_Lunge|Afundo com barra|Avanco|Avanco com barra
Barbell_Walking_Lunge|Passada andando|Avanco caminhando|Afundo caminhando
Dumbbell_Rear_Lunge|Afundo reverso|Recuo
Dumbbell_Step_Ups|Step up|Subida no banco|Subida no step
Leg_Extensions|Cadeira extensora|Extensora|Extensao de joelhos
Lying_Leg_Curls|Mesa flexora|Flexora deitada|Flexora|Leg curl
Seated_Leg_Curl|Cadeira flexora|Flexora sentada
Standing_Leg_Curl|Flexora em pe|Flexora unilateral em pe
Stiff-Legged_Barbell_Deadlift|Stiff|Stiff com barra|Levantamento terra stiff
Stiff-Legged_Dumbbell_Deadlift|Stiff com halteres
Romanian_Deadlift|Levantamento terra romeno|Terra romeno|Rdl
Barbell_Deadlift|Levantamento terra|Terra|Deadlift|Levantamento terra deadlift
Sumo_Deadlift|Levantamento terra sumo|Terra sumo|Sumo deadlift
Barbell_Hip_Thrust|Elevacao pelvica|Elevacao pelvica com barra|Hip thrust|Elevacao pelvica com barra hip thrust
Barbell_Glute_Bridge|Ponte de gluteo|Ponte gluteo|Glute bridge|Ponte
Single_Leg_Glute_Bridge|Ponte unilateral|Elevacao pelvica unilateral
Glute_Kickback|Gluteo quatro apoios|Coice|Gluteo 4 apoios|Kickback de gluteo
One-Legged_Cable_Kickback|Gluteo na polia|Coice na polia|Extensao de quadril na polia|Gluteo cabo
Thigh_Abductor|Cadeira abdutora|Abdutora|Abducao de quadril|Abducao na maquina
Thigh_Adductor|Cadeira adutora|Adutora|Aducao de quadril|Aducao na maquina
Cable_Hip_Adduction|Aducao na polia
Standing_Calf_Raises|Panturrilha em pe|Gemeos em pe|Elevacao de panturrilha|Panturrilha|Gemeos
Seated_Calf_Raise|Panturrilha sentado|Panturrilha sentada|Gemeos sentado|Soleo
Calf_Press_On_The_Leg_Press_Machine|Panturrilha no leg press|Gemeos no leg press
Donkey_Calf_Raises|Panturrilha burrinho|Burrinho
Smith_Machine_Calf_Raise|Panturrilha no smith
Dumbbell_Shoulder_Press|Desenvolvimento|Desenvolvimento com halteres|Desenvolvimento halteres|Desenvolvimento sentado com halteres
Barbell_Shoulder_Press|Desenvolvimento com barra|Desenvolvimento militar|Militar|Overhead press
Arnold_Dumbbell_Press|Desenvolvimento arnold|Arnold press|Arnold
Machine_Shoulder_Military_Press|Desenvolvimento na maquina|Desenvolvimento maquina|Desenvolvimento articulado
Side_Lateral_Raise|Elevacao lateral|Elevacao lateral com halteres|Elevacao lateral halteres|Lateral raise
Cable_Seated_Lateral_Raise|Elevacao lateral na polia|Elevacao lateral no cabo
Front_Dumbbell_Raise|Elevacao frontal|Elevacao frontal com halteres
Front_Plate_Raise|Elevacao frontal com anilha|Frontal com anilha
Reverse_Flyes|Crucifixo invertido|Crucifixo inverso|Voador invertido com halteres
Reverse_Machine_Flyes|Voador invertido|Peck deck invertido|Crucifixo invertido na maquina|Posterior na maquina
Seated_Bent-Over_Rear_Delt_Raise|Elevacao posterior|Deltoide posterior|Posterior de ombro|Crucifixo posterior
Cable_Rear_Delt_Fly|Posterior na polia|Crucifixo invertido na polia
Barbell_Shrug|Encolhimento|Encolhimento com barra|Trapezio
Dumbbell_Shrug|Encolhimento com halteres
Barbell_Curl|Rosca direta|Rosca direta com barra|Rosca direta barra reta
EZ-Bar_Curl|Rosca direta com barra w|Rosca barra w|Rosca w
Dumbbell_Bicep_Curl|Rosca com halteres|Rosca simultanea|Rosca direta com halteres
Dumbbell_Alternate_Bicep_Curl|Rosca alternada|Rosca alternada com halteres
Hammer_Curls|Rosca martelo|Rosca martelo com halteres|Martelo
Cable_Hammer_Curls_-_Rope_Attachment|Rosca martelo na corda|Rosca martelo na polia
Concentration_Curls|Rosca concentrada
Preacher_Curl|Rosca scott|Rosca scott com barra|Scott
One_Arm_Dumbbell_Preacher_Curl|Rosca scott unilateral|Rosca scott com halter
Machine_Preacher_Curls|Rosca scott na maquina
Alternate_Incline_Dumbbell_Curl|Rosca inclinada|Rosca no banco inclinado
Standing_Biceps_Cable_Curl|Rosca na polia|Rosca direta na polia|Rosca no cabo
Reverse_Barbell_Curl|Rosca inversa|Rosca pronada|Rosca invertida
Spider_Curl|Rosca spider|Rosca aranha
Triceps_Pushdown|Triceps na polia|Triceps pulley|Triceps barra|Triceps polia barra|Triceps puxada
Triceps_Pushdown_-_Rope_Attachment|Triceps corda|Triceps corda na polia|Triceps na corda|Triceps com corda
Triceps_Pushdown_-_V-Bar_Attachment|Triceps barra v|Triceps v
Cable_Rope_Overhead_Triceps_Extension|Triceps frances na polia|Triceps overhead na corda|Triceps acima da cabeca na polia
Standing_Dumbbell_Triceps_Extension|Triceps frances|Triceps frances com halter|Frances
Lying_Triceps_Press|Triceps testa|Triceps testa com barra|Testa
EZ-Bar_Skullcrusher|Triceps testa com barra w|Skull crusher
Tricep_Dumbbell_Kickback|Triceps coice|Coice triceps|Kickback|Triceps kickback
Bench_Dips|Triceps banco|Mergulho no banco|Triceps mergulho|Mergulho
Dips_-_Triceps_Version|Paralelas para triceps|Triceps paralela|Mergulho triceps
Dip_Machine|Triceps na maquina|Mergulho na maquina
Close-Grip_Push-Up_off_of_a_Dumbbell|Flexao fechada|Flexao diamante
Palms-Up_Barbell_Wrist_Curl_Over_A_Bench|Rosca punho|Flexao de punho|Antebraco
Palms-Down_Wrist_Curl_Over_A_Bench|Rosca punho invertida|Extensao de punho
Farmers_Walk|Caminhada do fazendeiro|Farmer walk|Farmers walk
Crunches|Abdominal|Abdominal crunch|Abdominal supra|Abdominal reto|Crunch|Abdominal tradicional
Cable_Crunch|Abdominal na polia|Abdominal corda|Abdominal ajoelhado na polia
Ab_Crunch_Machine|Abdominal na maquina|Abdominal maquina
Reverse_Crunch|Abdominal infra|Abdominal reverso|Infra
Hanging_Leg_Raise|Elevacao de pernas|Elevacao de pernas na barra|Abdominal na barra|Elevacao de pernas suspenso
Flat_Bench_Lying_Leg_Raise|Elevacao de pernas deitado|Abdominal infra no banco
Knee_Hip_Raise_On_Parallel_Bars|Elevacao de joelhos|Abdominal no paralelo|Elevacao de joelhos nas paralelas
Plank|Prancha|Prancha frontal|Prancha isometrica|Prancha frontal isometrica|Plank
Side_Bridge|Prancha lateral|Side plank
Russian_Twist|Russian twist|Giro russo|Abdominal russo
Oblique_Crunches_-_On_The_Floor|Abdominal obliquo|Obliquo
Dumbbell_Side_Bend|Flexao lateral com halter|Inclinacao lateral|Obliquo com halter
Air_Bike|Abdominal bicicleta|Bicicleta no solo|Abdominal bicicleta alternando bracos e pernas
Jackknife_Sit-Up|Abdominal canivete|Canivete|V-up
3_4_Sit-Up|Abdominal completo|Sit-up|Sit up
Ab_Roller|Abdominal na rodinha|Rodinha|Abdominal avancado na rodinha|Roda abdominal
Mountain_Climbers|Escalador|Mountain climber|Alpinista
Flutter_Kicks|Tesoura|Flutter kick|Abdominal tesoura
Toe_Touchers|Abdominal toque nos pes
Exercise_Ball_Crunch|Abdominal na bola|Abdominal bola suica
Rope_Jumping|Pular corda|Corda|Double under|Double under pular corda
One-Arm_Kettlebell_Swings|Kettlebell swing|Swing|Swing com kettlebell
Kettlebell_Thruster|Thruster|Thruster com kettlebell
Front_Box_Jump|Salto na caixa|Box jump|Salto no caixote
Freehand_Jump_Squat|Agachamento com salto|Jump squat|Agachamento saltado
Battling_Ropes|Corda naval|Battle rope|Cordas navais
Clean_and_Press|Arremesso|Clean and press
Power_Clean|Power clean|Clean|Levantamento olimpico
Walking_Treadmill|Esteira|Caminhada na esteira|Caminhada
Running_Treadmill|Corrida na esteira|Corrida|Corrida esteira
Bicycling_Stationary|Bicicleta ergometrica|Bike|Bicicleta|Spinning|Ergometrica
Elliptical_Trainer|Eliptico|Transport|Eliptica
Rowing_Stationary|Remo|Remo ergometro|Remo indoor|Remoergometro
Step_Mill|Escada|Simulador de escada|Escada ergometrica
Behind_Head_Chest_Stretch|Alongamento peitoral|Alongamento peitoral no solo|Along peitoral no solo
Adductor|Alongamento de adutores|Alongamento adutores
Seated_Glute|Alongamento gluteo|Alongamento gluteo sentado|Alongamento gluteo sentado figura 4|Figura 4
Calf_Stretch_Hands_Against_Wall|Alongamento de panturrilha|Alongamento panturrilha
All_Fours_Quad_Stretch|Alongamento de quadriceps|Alongamento quadriceps
Seated_Hamstring|Alongamento de posterior|Alongamento posterior de coxa|Alongamento isquiotibiais
Cat_Stretch|Gato|Alongamento gato|Gato camelo
Monster_Walk|Monster walk|Caminhada lateral com elastico|Caminhada com mini band
Band_Pull_Apart|Pull apart|Abertura com elastico|Crucifixo invertido com elastico
`;

const EXACT = new Map<string, string>();
for (const line of NAMES.split('\n')) {
  const [id, ...names] = line.split('|');
  if (!id || names.length === 0) continue;
  for (const n of names) {
    const k = normalizeName(n);
    if (k && !EXACT.has(k)) EXACT.set(k, id);
  }
}

/** Quantos nomes/sinônimos pt-BR têm foto exata (usado em teste). */
export const MAPPED_NAME_COUNT = EXACT.size;

/** Busca aproximada: [termos que precisam aparecer todos, pasta]. Específicos antes dos genéricos. */
const RULES: [string[], string][] = [
  [['supino', 'inclinad', 'halter'], 'Incline_Dumbbell_Press'],
  [['supino', 'declinad', 'halter'], 'Decline_Dumbbell_Bench_Press'],
  [['supino', 'inclinad'], 'Barbell_Incline_Bench_Press_-_Medium_Grip'],
  [['supino', 'declinad'], 'Decline_Barbell_Bench_Press'],
  [['supino', 'fechad'], 'Close-Grip_Barbell_Bench_Press'],
  [['supino', 'smith'], 'Smith_Machine_Bench_Press'],
  [['supino', 'maquina'], 'Machine_Bench_Press'],
  [['supino', 'halter'], 'Dumbbell_Bench_Press'],
  [['supino'], 'Barbell_Bench_Press_-_Medium_Grip'],
  [['crucifixo', 'invertid'], 'Reverse_Flyes'],
  [['crucifixo', 'inclinad'], 'Incline_Dumbbell_Flyes'],
  [['crucifixo', 'declinad'], 'Decline_Dumbbell_Flyes'],
  [['crucifixo', 'maquina'], 'Butterfly'],
  [['crucifixo', 'polia'], 'Cable_Crossover'],
  [['crucifixo'], 'Dumbbell_Flyes'],
  [['voador', 'invertid'], 'Reverse_Machine_Flyes'],
  [['voador'], 'Butterfly'],
  [['peck deck'], 'Butterfly'],
  [['pec deck'], 'Butterfly'],
  [['crossover'], 'Cable_Crossover'],
  [['cross over'], 'Cable_Crossover'],
  [['pullover'], 'Bent-Arm_Dumbbell_Pullover'],
  [['pull over'], 'Bent-Arm_Dumbbell_Pullover'],
  [['flexao', 'diamante'], 'Close-Grip_Push-Up_off_of_a_Dumbbell'],
  [['flexao', 'inclinad'], 'Incline_Push-Up'],
  [['flexao', 'declinad'], 'Decline_Push-Up'],
  [['flexao', 'punho'], 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench'],
  [['flexao de braco'], 'Pushups'],
  [['push up'], 'Pushups'],
  [['barra fixa', 'supinad'], 'Chin-Up'],
  [['barra fixa', 'assistid'], 'Band_Assisted_Pull-Up'],
  [['barra fixa'], 'Pullups'],
  [['pull up'], 'Pullups'],
  [['chin up'], 'Chin-Up'],
  [['puxada', 'nuca'], 'Wide-Grip_Pulldown_Behind_The_Neck'],
  [['puxada', 'supinad'], 'Underhand_Cable_Pulldowns'],
  [['puxada', 'triangulo'], 'Close-Grip_Front_Lat_Pulldown'],
  [['puxada', 'fechad'], 'Close-Grip_Front_Lat_Pulldown'],
  [['puxada', 'estendid'], 'Straight-Arm_Pulldown'],
  [['puxada'], 'Wide-Grip_Lat_Pulldown'],
  [['pulldown'], 'Wide-Grip_Lat_Pulldown'],
  [['remada', 'alta'], 'Upright_Barbell_Row'],
  [['remada', 'cavalinho'], 'T-Bar_Row_with_Handle'],
  [['remada', 'curvad', 'halter'], 'Bent_Over_Two-Dumbbell_Row'],
  [['remada', 'curvad'], 'Bent_Over_Barbell_Row'],
  [['remada', 'unilateral'], 'One-Arm_Dumbbell_Row'],
  [['remada', 'smith'], 'Smith_Machine_Bent_Over_Row'],
  [['remada', 'maquina'], 'Leverage_Iso_Row'],
  [['remada', 'articulad'], 'Leverage_High_Row'],
  [['serrote'], 'One-Arm_Dumbbell_Row'],
  [['face pull'], 'Face_Pull'],
  [['remada'], 'Seated_Cable_Rows'],
  [['hiperextens'], 'Hyperextensions_Back_Extensions'],
  [['lombar'], 'Hyperextensions_Back_Extensions'],
  [['bom dia'], 'Good_Morning'],
  [['good morning'], 'Good_Morning'],
  [['agachamento', 'bulgar'], 'Split_Squat_with_Dumbbells'],
  [['agachamento', 'sumo'], 'Plie_Dumbbell_Squat'],
  [['agachamento', 'frontal'], 'Front_Squat_Clean_Grip'],
  [['agachamento', 'hack'], 'Hack_Squat'],
  [['agachamento', 'goblet'], 'Goblet_Squat'],
  [['agachamento', 'smith'], 'Smith_Machine_Squat'],
  [['agachamento', 'salt'], 'Freehand_Jump_Squat'],
  [['agachamento', 'banco'], 'Bodyweight_Squat'],
  [['agachamento'], 'Barbell_Full_Squat'],
  [['bulgaro'], 'Split_Squat_with_Dumbbells'],
  [['hack'], 'Hack_Squat'],
  [['leg press'], 'Leg_Press'],
  [['elevacao pelvica'], 'Barbell_Hip_Thrust'],
  [['hip thrust'], 'Barbell_Hip_Thrust'],
  [['ponte'], 'Barbell_Glute_Bridge'],
  [['stiff'], 'Stiff-Legged_Barbell_Deadlift'],
  [['terra', 'romeno'], 'Romanian_Deadlift'],
  [['terra', 'sumo'], 'Sumo_Deadlift'],
  [['levantamento terra'], 'Barbell_Deadlift'],
  [['deadlift'], 'Barbell_Deadlift'],
  [['afundo'], 'Dumbbell_Lunges'],
  [['passada'], 'Dumbbell_Lunges'],
  [['avanco'], 'Barbell_Lunge'],
  [['step up'], 'Dumbbell_Step_Ups'],
  [['extensora'], 'Leg_Extensions'],
  [['flexora', 'sentad'], 'Seated_Leg_Curl'],
  [['flexora', 'em pe'], 'Standing_Leg_Curl'],
  [['flexora'], 'Lying_Leg_Curls'],
  [['alongamento'], 'Cat_Stretch'],
  [['panturrilha', 'sentad'], 'Seated_Calf_Raise'],
  [['panturrilha', 'leg'], 'Calf_Press_On_The_Leg_Press_Machine'],
  [['panturrilha'], 'Standing_Calf_Raises'],
  [['gemeos'], 'Standing_Calf_Raises'],
  [['abducao'], 'Thigh_Abductor'],
  [['abdutora'], 'Thigh_Abductor'],
  [['aducao'], 'Thigh_Adductor'],
  [['adutora'], 'Thigh_Adductor'],
  [['gluteo', 'polia'], 'One-Legged_Cable_Kickback'],
  [['gluteo', 'apoio'], 'Glute_Kickback'],
  [['desenvolvimento', 'arnold'], 'Arnold_Dumbbell_Press'],
  [['desenvolvimento', 'maquina'], 'Machine_Shoulder_Military_Press'],
  [['desenvolvimento', 'barra'], 'Barbell_Shoulder_Press'],
  [['desenvolvimento'], 'Dumbbell_Shoulder_Press'],
  [['elevacao lateral', 'polia'], 'Cable_Seated_Lateral_Raise'],
  [['elevacao lateral'], 'Side_Lateral_Raise'],
  [['elevacao frontal', 'anilha'], 'Front_Plate_Raise'],
  [['elevacao frontal'], 'Front_Dumbbell_Raise'],
  [['posterior', 'ombro'], 'Seated_Bent-Over_Rear_Delt_Raise'],
  [['deltoide posterior'], 'Seated_Bent-Over_Rear_Delt_Raise'],
  [['encolhimento'], 'Barbell_Shrug'],
  [['rosca', 'punho'], 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench'],
  [['rosca', 'martelo'], 'Hammer_Curls'],
  [['rosca', 'scott'], 'Preacher_Curl'],
  [['rosca', 'concentrad'], 'Concentration_Curls'],
  [['rosca', 'inclinad'], 'Alternate_Incline_Dumbbell_Curl'],
  [['rosca', 'alternad'], 'Dumbbell_Alternate_Bicep_Curl'],
  [['rosca', 'invers'], 'Reverse_Barbell_Curl'],
  [['rosca', 'pronad'], 'Reverse_Barbell_Curl'],
  [['rosca', 'polia'], 'Standing_Biceps_Cable_Curl'],
  [['rosca', 'halter'], 'Dumbbell_Bicep_Curl'],
  [['rosca', ' w '], 'EZ-Bar_Curl'],
  [['rosca'], 'Barbell_Curl'],
  [['triceps', 'corda'], 'Triceps_Pushdown_-_Rope_Attachment'],
  [['triceps', 'frances'], 'Standing_Dumbbell_Triceps_Extension'],
  [['triceps', 'testa'], 'Lying_Triceps_Press'],
  [['triceps', 'coice'], 'Tricep_Dumbbell_Kickback'],
  [['triceps', 'kickback'], 'Tricep_Dumbbell_Kickback'],
  [['triceps', 'banco'], 'Bench_Dips'],
  [['triceps', 'paralela'], 'Dips_-_Triceps_Version'],
  [['paralela'], 'Dips_-_Chest_Version'],
  [['mergulho'], 'Bench_Dips'],
  [['triceps'], 'Triceps_Pushdown'],
  [['rodinha'], 'Ab_Roller'],
  [['abdominal', 'bicicleta'], 'Air_Bike'],
  [['abdominal', 'canivete'], 'Jackknife_Sit-Up'],
  [['abdominal', 'infra'], 'Reverse_Crunch'],
  [['abdominal', 'obliquo'], 'Oblique_Crunches_-_On_The_Floor'],
  [['abdominal', 'polia'], 'Cable_Crunch'],
  [['abdominal', 'maquina'], 'Ab_Crunch_Machine'],
  [['prancha', 'lateral'], 'Side_Bridge'],
  [['prancha'], 'Plank'],
  [['elevacao de pernas'], 'Hanging_Leg_Raise'],
  [['elevacao de joelhos'], 'Knee_Hip_Raise_On_Parallel_Bars'],
  [['russian twist'], 'Russian_Twist'],
  [['abdominal'], 'Crunches'],
  [['escalador'], 'Mountain_Climbers'],
  [['mountain climber'], 'Mountain_Climbers'],
  [['pular corda'], 'Rope_Jumping'],
  [['corda naval'], 'Battling_Ropes'],
  [['kettlebell'], 'One-Arm_Kettlebell_Swings'],
  [['esteira'], 'Walking_Treadmill'],
  [['corrida'], 'Running_Treadmill'],
  [['bicicleta'], 'Bicycling_Stationary'],
  [['bike'], 'Bicycling_Stationary'],
  [['eliptic'], 'Elliptical_Trainer'],
  [[' remo '], 'Rowing_Stationary'],
];

/** Foto genérica por grupo muscular: [termo no nome do grupo, pasta]. */
const GROUPS: [string, string][] = [
  ['peit', 'Barbell_Bench_Press_-_Medium_Grip'],
  ['costa', 'Wide-Grip_Lat_Pulldown'],
  ['dorsa', 'Wide-Grip_Lat_Pulldown'],
  ['lombar', 'Hyperextensions_Back_Extensions'],
  ['trapezio', 'Barbell_Shrug'],
  ['ombro', 'Dumbbell_Shoulder_Press'],
  ['deltoide', 'Dumbbell_Shoulder_Press'],
  ['bicep', 'Barbell_Curl'],
  ['tricep', 'Triceps_Pushdown'],
  ['antebraco', 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench'],
  ['braco', 'Barbell_Curl'],
  ['abdom', 'Crunches'],
  ['core', 'Plank'],
  ['obliquo', 'Oblique_Crunches_-_On_The_Floor'],
  ['glute', 'Barbell_Hip_Thrust'],
  ['posterior', 'Lying_Leg_Curls'],
  ['isquio', 'Lying_Leg_Curls'],
  ['adutor', 'Thigh_Adductor'],
  ['abdutor', 'Thigh_Abductor'],
  ['panturrilha', 'Standing_Calf_Raises'],
  ['quadricep', 'Leg_Extensions'],
  ['perna', 'Barbell_Full_Squat'],
  ['coxa', 'Barbell_Full_Squat'],
  ['inferior', 'Barbell_Full_Squat'],
  ['superior', 'Barbell_Bench_Press_-_Medium_Grip'],
  ['cardio', 'Running_Treadmill'],
  ['aerobic', 'Running_Treadmill'],
  ['along', 'Cat_Stretch'],
  ['mobilidade', 'Cat_Stretch'],
  ['flexibilidade', 'Cat_Stretch'],
  ['funcional', 'One-Arm_Kettlebell_Swings'],
  ['crossfit', 'One-Arm_Kettlebell_Swings'],
  ['hiit', 'Mountain_Climbers'],
];

/** Id do free-exercise-db para um nome em pt-BR (null se não reconhecido). */
export function matchExerciseId(name: string): string | null {
  const key = normalizeName(name);
  if (!key) return null;
  const exact = EXACT.get(key);
  if (exact) return exact;
  // "Agachamento Livre com Barra (Back Squat)": tenta sem o parêntese e só o parêntese
  const paren = name.match(/^(.*?)\(([^)]*)\)\s*$/);
  if (paren) {
    const hit = EXACT.get(normalizeName(paren[1])) ?? EXACT.get(normalizeName(paren[2]));
    if (hit) return hit;
  }
  const padded = ` ${key} `;
  const rule = RULES.find(([words]) => words.every((w) => padded.includes(w)));
  return rule ? rule[1] : null;
}

const cache = new Map<string, string | null>();

/** Foto do catálogo pelo nome do exercício (null se não reconhecido). */
export function catalogImageFor(name: string): string | null {
  const hit = cache.get(name);
  if (hit !== undefined) return hit;
  const id = matchExerciseId(name);
  const out = id ? url(id) : null;
  cache.set(name, out);
  return out;
}

/** Foto genérica do grupo muscular (null para "Geral"/desconhecido). */
export function groupImageFor(group: string | null | undefined): string | null {
  const g = normalizeName(group || '');
  if (!g) return null;
  const hit = GROUPS.find(([term]) => g.includes(term));
  return hit ? url(hit[1]) : null;
}

export interface MediaSource {
  name: string;
  thumbnail_url?: string | null;
  is_system?: boolean;
}

/** URL final para um exercício (catálogo, personalizado ou item de treino). */
export function exerciseImage(ex: MediaSource): string | null {
  const own = ex.thumbnail_url || null;
  if (own && ex.is_system === false) return own;
  return catalogImageFor(ex.name) ?? own;
}

/** Inicial do grupo muscular, para o fallback neutro. */
export function groupInitial(group: string | null | undefined): string {
  const g = (group || 'Geral').trim();
  return (g[0] || 'G').toUpperCase();
}
