import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogImageFor, groupImageFor, MAPPED_NAME_COUNT, matchExerciseId, normalizeName } from '../src/workouts/exerciseMedia.ts';
import { createHistoryReducer, initHistory } from '../src/workouts/history.ts';

test('fotos: normalização sem acento e pontuação', () => {
  assert.equal(normalizeName('  Tríceps  Corda (Polia) – 45º '), 'triceps corda polia 45');
});

test('fotos: pelo menos 150 nomes pt-BR mapeados', () => {
  assert.ok(MAPPED_NAME_COUNT >= 150, `mapeados: ${MAPPED_NAME_COUNT}`);
});

test('fotos: nomes do catálogo do app e do seeder', () => {
  const cases = {
    'Supino Reto com Barra': 'Barbell_Bench_Press_-_Medium_Grip',
    'Supino Inclinado com Halteres': 'Incline_Dumbbell_Press',
    'Crucifixo Inclinado com Halteres': 'Incline_Dumbbell_Flyes',
    'Puxada Frontal na Polia': 'Wide-Grip_Lat_Pulldown',
    'Puxada Alta no Pulley (Lat Pulldown)': 'Wide-Grip_Lat_Pulldown',
    'Remada Curvada com Barra': 'Bent_Over_Barbell_Row',
    'Agachamento Livre com Barra (Back Squat)': 'Barbell_Full_Squat',
    'Leg Press 45º': 'Leg_Press',
    'Leg Press 45°': 'Leg_Press',
    'Rosca Direta com Barra W': 'EZ-Bar_Curl',
    'Tríceps Corda na Polia': 'Triceps_Pushdown_-_Rope_Attachment',
    'Abdominal na Rodinha': 'Ab_Roller',
    'Elevação Lateral com Halteres': 'Side_Lateral_Raise',
    'Elevação Pélvica com Barra (Hip Thrust)': 'Barbell_Hip_Thrust',
    'Prancha Frontal Isométrica': 'Plank',
    'Double Under (Pular Corda)': 'Rope_Jumping',
    'Kettlebell Swing': 'One-Arm_Kettlebell_Swings',
  };
  for (const [name, id] of Object.entries(cases)) assert.equal(matchExerciseId(name), id, name);
});

test('fotos: sinônimos, caixa e acentos', () => {
  assert.equal(matchExerciseId('CADEIRA FLEXORA'), 'Seated_Leg_Curl');
  assert.equal(matchExerciseId('mesa flexora'), 'Lying_Leg_Curls');
  assert.equal(matchExerciseId('Peck-Deck'), 'Butterfly');
  assert.equal(matchExerciseId('voador'), 'Butterfly');
  assert.equal(matchExerciseId('Búlgaro'), 'Split_Squat_with_Dumbbells');
  assert.equal(matchExerciseId('Abdução de quadril na máquina'), 'Thigh_Abductor');
  assert.equal(matchExerciseId('Rosca Scott'), 'Preacher_Curl');
});

test('fotos: busca aproximada para variações não cadastradas', () => {
  assert.equal(matchExerciseId('Supino inclinado com halteres pegada neutra'), 'Incline_Dumbbell_Press');
  assert.equal(matchExerciseId('Rosca martelo cruzada'), 'Hammer_Curls');
  assert.equal(matchExerciseId('Remada baixa com triângulo'), 'Seated_Cable_Rows');
  assert.equal(matchExerciseId('Tríceps francês unilateral'), 'Standing_Dumbbell_Triceps_Extension');
});

test('fotos: desconhecido não inventa foto; grupo dá foto genérica', () => {
  assert.equal(catalogImageFor('Airplane com apoio'), null);
  assert.equal(matchExerciseId('Remover'), null, 'remo só casa como palavra inteira');
  assert.match(groupImageFor('Glúteos'), /Barbell_Hip_Thrust\/0\.jpg$/);
  assert.match(groupImageFor('Peito'), /Bench_Press/);
  assert.equal(groupImageFor('Geral'), null);
  assert.equal(groupImageFor(null), null);
  assert.match(catalogImageFor('Supino reto'), /^https:\/\/raw\.githubusercontent\.com\/yuhonas\/free-exercise-db\/main\/exercises\/.+\/0\.jpg$/);
});

test('histórico: desfazer/refazer, agrupar digitação e limite', () => {
  const r = createHistoryReducer((s, a) => (a.v === s ? s : a.v), 3, 1000);
  let h = initHistory('');
  h = r(h, { type: 'do', action: { v: 'a' }, group: 'f', at: 0 });
  h = r(h, { type: 'do', action: { v: 'ab' }, group: 'f', at: 300 });
  h = r(h, { type: 'do', action: { v: 'abc' }, group: 'f', at: 600 });
  assert.equal(h.past.length, 1, 'digitação contínua vira um passo');
  h = r(h, { type: 'do', action: { v: 'abcd' }, group: 'f', at: 5000 });
  assert.equal(h.past.length, 2, 'pausa longa abre novo passo');
  h = r(h, { type: 'undo' });
  assert.equal(h.present, 'abc');
  h = r(h, { type: 'undo' });
  assert.equal(h.present, '');
  h = r(h, { type: 'redo' });
  assert.equal(h.present, 'abc');
  h = r(h, { type: 'do', action: { v: 'x' }, group: null, at: 6000 });
  assert.equal(h.future.length, 0, 'nova ação limpa o refazer');
  h = r(h, { type: 'do', action: { v: 'x' }, group: null, at: 6001 });
  assert.equal(h.past.length, 2, 'ação sem efeito não entra');
  for (let i = 0; i < 10; i++) h = r(h, { type: 'do', action: { v: `n${i}` }, group: null, at: 7000 + i });
  assert.equal(h.past.length, 3, 'limite respeitado');
  h = r(h, { type: 'mapAll', fn: (s) => s.toUpperCase() });
  assert.equal(h.present, 'N9');
  assert.ok(h.past.every((s) => s === s.toUpperCase()));
  h = r(h, { type: 'reset', present: 'z' });
  assert.deepEqual([h.past.length, h.future.length, h.present], [0, 0, 'z']);
});
