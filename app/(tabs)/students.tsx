import { Redirect } from "expo-router";

import { TrainerStudentsScreen } from "@/components/trainer-students/trainer-students-screen";
import { useCurrentSession } from "@/hooks/use-current-session";

/** Aba "Alunos" do personal (TRAINER). */
export default function StudentsTab() {
  const { session, loadingSession } = useCurrentSession();
  if (loadingSession) return null;
  if (!session || session.user.role !== "TRAINER") return <Redirect href="/" />;
  return <TrainerStudentsScreen trainerId={session.user.id} name={session.user.name} email={session.user.email} />;
}
