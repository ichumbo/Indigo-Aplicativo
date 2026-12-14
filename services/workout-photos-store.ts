import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";

export type WorkoutPhoto = {
  id: string;
  uri: string;
  takenAt: string; // ISO
  caption?: string;
};

export const WORKOUT_PHOTO_CAPTION_MAX = 120;
const PHOTO_DIR = "workout-photos";

export const workoutPhotosKey = (studentId: string) => `@dragoncorp/workout_photos:${studentId}`;

function isPhoto(v: unknown): v is WorkoutPhoto {
  const p = v as WorkoutPhoto;
  return !!p && typeof p.id === "string" && typeof p.uri === "string" && typeof p.takenAt === "string";
}

/** Fotos do aluno, da mais recente para a mais antiga. */
export async function listWorkoutPhotos(studentId: string): Promise<WorkoutPhoto[]> {
  try {
    const raw = await AsyncStorage.getItem(workoutPhotosKey(studentId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isPhoto).sort((a, b) => b.takenAt.localeCompare(a.takenAt));
  } catch {
    return [];
  }
}

async function save(studentId: string, photos: WorkoutPhoto[]) {
  await AsyncStorage.setItem(workoutPhotosKey(studentId), JSON.stringify(photos));
}

/** blob:/http(s): -> data URL, que sobrevive a recarregar a página (web). */
async function toDataUrl(uri: string): Promise<string | null> {
  try {
    if (typeof FileReader === "undefined" || typeof fetch === "undefined") return null;
    const blob = await (await fetch(uri)).blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Persiste a imagem: data: fica como está; blob:/http (web) vira data URL;
 * file:// (nativo) é copiado para o diretório do app. Em falha mantém a uri original.
 */
async function persistImage(sourceUri: string, id: string): Promise<string> {
  if (sourceUri.startsWith("data:")) return sourceUri;
  if (/^(blob:|https?:)/.test(sourceUri)) return (await toDataUrl(sourceUri)) ?? sourceUri;
  try {
    const dir = new Directory(Paths.document, PHOTO_DIR);
    if (!dir.exists) dir.create({ intermediates: true });
    const ext = /\.(png|jpe?g|heic|webp)(\?|$)/i.exec(sourceUri)?.[1]?.toLowerCase() ?? "jpg";
    const dest = new File(dir, `${id}.${ext}`);
    await new File(sourceUri).copy(dest);
    return dest.uri;
  } catch {
    return sourceUri;
  }
}

function deleteStoredFile(uri: string) {
  if (!uri.includes(`/${PHOTO_DIR}/`)) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // arquivo já ausente ou plataforma sem FS
  }
}

export async function addWorkoutPhoto(
  studentId: string,
  input: { sourceUri: string; caption?: string; takenAt?: Date }
): Promise<WorkoutPhoto> {
  const id = `wp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const uri = await persistImage(input.sourceUri, id);
  const caption = input.caption?.trim().slice(0, WORKOUT_PHOTO_CAPTION_MAX) || undefined;
  const photo: WorkoutPhoto = { id, uri, takenAt: (input.takenAt ?? new Date()).toISOString(), caption };
  const current = await listWorkoutPhotos(studentId);
  await save(studentId, [photo, ...current]);
  return photo;
}

export async function removeWorkoutPhoto(studentId: string, id: string): Promise<void> {
  const current = await listWorkoutPhotos(studentId);
  const target = current.find((p) => p.id === id);
  if (!target) return;
  deleteStoredFile(target.uri);
  await save(studentId, current.filter((p) => p.id !== id));
}

/** Chave yyyy-mm-dd no fuso local. */
export function photoDateKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function photosInMonth(photos: WorkoutPhoto[], year: number, month: number) {
  return photos.filter((p) => {
    const d = new Date(p.takenAt);
    return d.getFullYear() === year && d.getMonth() === month;
  });
}
