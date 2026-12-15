/**
 * Imagem por exercício. Mesmas fotos do app (services/exercise-store.ts):
 * free-exercise-db (domínio público) mapeado por nome em pt-BR.
 * Ordem: foto própria de exercício personalizado > foto do catálogo por nome > thumbnail do backend > null (fallback com inicial).
 */
const FX = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** [palavras que precisam aparecer todas, pasta do free-exercise-db]. Específicos antes dos genéricos. */
const RULES: [string[], string][] = [
  [['supino', 'inclinado', 'halter'], 'Incline_Dumbbell_Press'],
  [['supino', 'fechado'], 'Close-Grip_Barbell_Bench_Press'],
  [['supino'], 'Barbell_Bench_Press_-_Medium_Grip'],
  [['crucifixo', 'inclinado'], 'Incline_Dumbbell_Flyes'],
  [['crucifixo', 'invertido'], 'Reverse_Flyes'],
  [['crucifixo', 'maquina'], 'Butterfly'],
  [['peck deck'], 'Butterfly'],
  [['crucifixo'], 'Dumbbell_Flyes'],
  [['crossover'], 'Cable_Crossover'],
  [['flexao de braco'], 'Pushups'],
  [['push-up'], 'Pushups'],
  [['barra fixa'], 'Pullups'],
  [['pull-up'], 'Pullups'],
  [['puxada', 'fechad'], 'Close-Grip_Front_Lat_Pulldown'],
  [['puxada alta'], 'Close-Grip_Front_Lat_Pulldown'],
  [['puxada'], 'Wide-Grip_Lat_Pulldown'],
  [['pulldown'], 'Wide-Grip_Lat_Pulldown'],
  [['remada', 'curvada'], 'Bent_Over_Barbell_Row'],
  [['remada', 'unilateral'], 'One-Arm_Dumbbell_Row'],
  [['serrote'], 'One-Arm_Dumbbell_Row'],
  [['remada', 'sentad'], 'Seated_Cable_Rows'],
  [['remada', 'baixa'], 'Seated_Cable_Rows'],
  [['face pull'], 'Face_Pull'],
  [['remada'], 'Seated_Cable_Rows'],
  [['agachamento', 'banco'], 'Bodyweight_Squat'],
  [['agachamento', 'goblet'], 'Goblet_Squat'],
  [['agachamento', 'smith'], 'Smith_Machine_Squat'],
  [['agachamento'], 'Barbell_Full_Squat'],
  [['leg press'], 'Leg_Press'],
  [['elevacao pelvica'], 'Barbell_Glute_Bridge'],
  [['hip thrust'], 'Barbell_Glute_Bridge'],
  [['stiff'], 'Stiff-Legged_Barbell_Deadlift'],
  [['terra', 'romeno'], 'Romanian_Deadlift'],
  [['levantamento terra'], 'Barbell_Deadlift'],
  [['deadlift'], 'Barbell_Deadlift'],
  [['afundo'], 'Dumbbell_Lunges'],
  [['passada'], 'Dumbbell_Lunges'],
  [['avanco'], 'Barbell_Lunge'],
  [['extensora'], 'Leg_Extensions'],
  [['flexora', 'sentad'], 'Seated_Leg_Curl'],
  [['flexora'], 'Lying_Leg_Curls'],
  [['panturrilha'], 'Standing_Calf_Raises'],
  [['abducao', 'polia'], 'Cable_Hip_Abduction'],
  [['desenvolvimento', 'barra'], 'Barbell_Shoulder_Press'],
  [['desenvolvimento'], 'Dumbbell_Shoulder_Press'],
  [['elevacao lateral'], 'Side_Lateral_Raise'],
  [['elevacao frontal'], 'Front_Dumbbell_Raise'],
  [['rosca', 'martelo'], 'Hammer_Curls'],
  [['rosca', 'halter'], 'Dumbbell_Bicep_Curl'],
  [['rosca'], 'EZ-Bar_Curl'],
  [['triceps', 'corda'], 'Triceps_Pushdown_-_Rope_Attachment'],
  [['triceps', 'testa'], 'Lying_Triceps_Press'],
  [['triceps', 'banco'], 'Dips_-_Triceps_Version'],
  [['mergulho'], 'Dips_-_Triceps_Version'],
  [['triceps'], 'Triceps_Pushdown'],
  [['rodinha'], 'Ab_Roller'],
  [['bicicleta'], 'Air_Bike'],
  [['prancha'], 'Front_Plank'],
  [['elevacao de pernas'], 'Hanging_Leg_Raise'],
  [['russian twist'], 'Russian_Twist'],
  [['abdominal'], 'Crunches'],
  [['escalador'], 'Mountain_Climbers'],
  [['mountain climber'], 'Mountain_Climbers'],
  [['corda'], 'Fast_Skipping'],
  [['kettlebell'], 'Kettlebell_Swing'],
];

const cache = new Map<string, string | null>();

/** Foto do catálogo pelo nome do exercício (null se não reconhecido). */
export function catalogImageFor(name: string): string | null {
  const key = norm(name);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const rule = RULES.find(([words]) => words.every((w) => key.includes(w)));
  const url = rule ? `${FX}${rule[1]}/0.jpg` : null;
  cache.set(key, url);
  return url;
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
