import type { ExercisePerformancePoint } from "@/services/exercise-performance";

export const fmtNum = (v: number, digits = 1) =>
  (Math.round(v * 10 ** digits) / 10 ** digits).toString().replace(".", ",");

export function pointLoad(p: ExercisePerformancePoint) {
  const v = p.values.load ?? p.values.bestSet;
  return typeof v === "number" ? v : undefined;
}

export function shortDate(iso?: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function setsRepsLoad(p: ExercisePerformancePoint, unit: string) {
  const sets = p.values.sets ?? p.validSets.length;
  const totalReps = p.values.reps;
  const reps = sets && totalReps ? Math.round(totalReps / sets) : undefined;
  const load = pointLoad(p);
  const parts = [`${sets || "—"} ${sets === 1 ? "série" : "séries"}`, `${reps ?? "—"} ${reps === 1 ? "rep" : "reps"}`];
  parts.push(load !== undefined && unit !== "none" ? `${fmtNum(load)} ${unit}` : "peso corporal");
  return parts.join(" × ");
}
