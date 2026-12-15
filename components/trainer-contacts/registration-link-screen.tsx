import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { HomeReveal } from "@/components/home-motion";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { UserAvatar } from "@/components/user-avatar";
import { useResponsiveLayout } from "@/constants/responsive";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import {
  TrainerInviteCodeRecord,
  generateTrainerInviteCode,
  getTrainerPermanentCode,
  listTrainerInviteCodes,
} from "@/services/auth-store";
import { getWhatsAppUrl } from "@/services/student-profile-store";
import type { ThemeColors } from "@/services/theme-store";
import { TrainerHomeStudentSummary, getTrainerHomeDashboard } from "@/services/trainer-home-store";
import { IconSquare, PillRail, copyText, notify, openExternal, whatsappShareUrl, type IoniconName } from "./contact-ui";

type InviteFlow = "complete" | "quick" | "anamnesis";

const FLOWS: { id: InviteFlow; label: string }[] = [
  { id: "complete", label: "Cadastro completo" },
  { id: "quick", label: "Cadastro rápido" },
  { id: "anamnesis", label: "Anamnese primeiro" },
];

/** Mesmo formato de link da tela anterior. */
function buildRegistrationLink(trainerId: string, flow: InviteFlow) {
  return `https://dragoncorp.com.br/cadastro/${trainerId}?fluxo=${flow}`;
}

function formatExpiry(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function RegistrationLinkScreen() {
  const layout = useResponsiveLayout();
  const { session, loadingSession } = useCurrentSession();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const color = primaryColor || theme.primary;

  const [flow, setFlow] = useState<InviteFlow>("complete");
  const [permanentCode, setPermanentCode] = useState("");
  const [invites, setInvites] = useState<TrainerInviteCodeRecord[]>([]);
  const [students, setStudents] = useState<TrainerHomeStudentSummary[]>([]);
  const [trainerId, setTrainerId] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(
    async (asRefresh = false) => {
      if (!session) return;
      if (asRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [code, codes, dashboard] = await Promise.all([
          getTrainerPermanentCode(session.user.id),
          listTrainerInviteCodes(session.user.id),
          getTrainerHomeDashboard(session.user.id).catch(() => null),
        ]);
        setPermanentCode(code);
        setInvites(codes);
        setStudents(dashboard?.students ?? []);
        setTrainerId(dashboard?.trainer.id ?? session.user.id);
      } catch {
        setTrainerId(session.user.id);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [session]
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const activeInvite = useMemo(() => invites.find((i) => i.status === "active"), [invites]);
  const pending = useMemo(
    () => students.filter((s) => s.status === "aguardando_inicio" || s.hasAnamnesisPending),
    [students]
  );
  const link = buildRegistrationLink(trainerId || session?.user.id || "trainer", flow);
  const code = activeInvite?.code ?? permanentCode;
  const trainerName = session?.user.name || "seu personal";
  const message = `Olá! ${trainerName} convidou você para o DragonCorp.\n\nFaça seu cadastro: ${link}\nCódigo do personal: *${code}*${
    activeInvite ? ` (válido até ${formatExpiry(activeInvite.expiresAt)})` : ""
  }`;

  const handleCopy = async () => {
    try {
      const result = await copyText(message);
      if (result === "copied") {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      notify("Não foi possível copiar", link);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({ message });
    } catch {}
  };

  const handleRegenerate = async () => {
    if (!session) return;
    setGenerating(true);
    try {
      const { record } = await generateTrainerInviteCode(session.user.id, 24);
      setInvites((prev) => [record, ...prev.filter((i) => i.code !== record.code)]);
      notify("Novo código gerado", `${record.code} vale por 24 horas.`);
    } catch (err) {
      notify("Erro", err instanceof Error ? err.message : "Não foi possível gerar novo código.");
    } finally {
      setGenerating(false);
    }
  };

  if (loadingSession || (loading && !refreshing)) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={color} />
        <Text style={[styles.centerText, { color: theme.textSecondary }]}>Carregando link de cadastro...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <StandardScreenHeader
        title="Link de cadastro"
        onBack={() => router.back()}
        actions={[{ icon: "people-outline", onPress: () => router.push("/trainer-contacts" as never), accessibilityLabel: "Contatos" }]}
      />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingHorizontal: layout.horizontalPadding, paddingBottom: layout.tabBarContentPadding, maxWidth: layout.contentMaxWidth },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={color} />}
      >
        <HomeReveal index={0}>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={styles.cardHead}>
              <IconSquare icon="key-outline" color={color} />
              <View style={styles.flex}>
                <Text style={[styles.eyebrow, { color: theme.textMuted }]}>
                  {activeInvite ? "Código de convite (24h)" : "Código do personal"}
                </Text>
                <Text style={[styles.code, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit selectable>
                  {code || "—"}
                </Text>
                {activeInvite ? (
                  <Text style={[styles.hint, { color: theme.textSecondary }]} numberOfLines={1}>
                    Vale até {formatExpiry(activeInvite.expiresAt)} · permanente: {permanentCode}
                  </Text>
                ) : (
                  <Text style={[styles.hint, { color: theme.textSecondary }]} numberOfLines={2}>
                    O aluno digita este código no cadastro.
                  </Text>
                )}
              </View>
            </View>

            <Text style={[styles.label, { color: theme.textMuted }]}>Tipo de convite</Text>
            <PillRail options={FLOWS} active={flow} onChange={setFlow} color={color} theme={theme} />

            <View style={styles.linkBox}>
              <Ionicons name="link-outline" size={16} color={color} />
              <Text style={styles.linkText} numberOfLines={2} selectable>
                {link}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.75}
              style={[styles.bigButton, { backgroundColor: color }]}
              onPress={() => openExternal(whatsappShareUrl(message), "Não foi possível abrir o WhatsApp.")}
            >
              <Ionicons name="logo-whatsapp" size={19} color="#FFFFFF" />
              <Text style={styles.bigButtonText} numberOfLines={1}>
                Enviar no WhatsApp
              </Text>
            </TouchableOpacity>

            <View style={styles.buttonRow}>
              <SecondaryButton icon={copied ? "checkmark" : "copy-outline"} label={copied ? "Copiado" : "Copiar"} onPress={handleCopy} theme={theme} />
              <SecondaryButton icon="share-social-outline" label="Compartilhar" onPress={handleShare} theme={theme} />
            </View>
            <View style={styles.buttonRow}>
            <SecondaryButton
              icon="refresh"
              label={generating ? "Gerando..." : "Gerar novo código (24h)"}
              onPress={handleRegenerate}
              theme={theme}
              disabled={generating}
            />
            </View>
          </View>
        </HomeReveal>

        <HomeReveal index={1}>
          <Text style={[styles.section, { color: theme.textMuted }]}>Aguardando cadastro · {pending.length}</Text>
          {pending.length ? (
            <View style={styles.stack}>
              {pending.map((student) => (
                <PendingRow key={student.id} student={student} theme={theme} message={message} />
              ))}
            </View>
          ) : (
            <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <IconSquare icon="checkmark-circle-outline" color={color} />
              <View style={styles.flex}>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>Sem convites pendentes</Text>
                <Text style={[styles.hint, { color: theme.textSecondary }]}>Todos os alunos já concluíram o cadastro.</Text>
              </View>
            </View>
          )}
        </HomeReveal>

        {invites.length ? (
          <HomeReveal index={2}>
            <Text style={[styles.section, { color: theme.textMuted }]}>Códigos gerados</Text>
            <View style={[styles.card, styles.codesCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              {invites.slice(0, 6).map((invite, idx) => (
                <View key={invite.id} style={[styles.codeRow, idx > 0 && { borderTopColor: theme.cardBorder, borderTopWidth: 1 }]}>
                  <Text style={[styles.codeRowCode, { color: theme.text }]} numberOfLines={1}>
                    {invite.code}
                  </Text>
                  <Text style={[styles.codeRowMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                    {invite.status === "used"
                      ? `Usado${invite.usedByStudentName ? ` · ${invite.usedByStudentName}` : ""}`
                      : invite.status === "expired"
                        ? "Expirado"
                        : `Ativo até ${formatExpiry(invite.expiresAt)}`}
                  </Text>
                </View>
              ))}
            </View>
          </HomeReveal>
        ) : null}
      </ScrollView>
    </View>
  );
}

function SecondaryButton({
  icon,
  label,
  onPress,
  theme,
  disabled,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  theme: ThemeColors;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      disabled={disabled}
      style={[styles.secondary, { borderColor: theme.cardBorder, opacity: disabled ? 0.5 : 1 }]}
    >
      <Ionicons name={icon} size={17} color={theme.text} />
      <Text style={[styles.secondaryText, { color: theme.text }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function PendingRow({ student, theme, message }: { student: TrainerHomeStudentSummary; theme: ThemeColors; message: string }) {
  const url = getWhatsAppUrl(student.whatsapp ?? student.phone, message);
  return (
    <View style={[styles.pendingRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <UserAvatar uri={student.avatar} name={student.name} size={38} />
      <View style={styles.flex}>
        <Text style={[styles.pendingName, { color: theme.text }]} numberOfLines={1}>
          {student.name}
        </Text>
        <Text style={[styles.hint, { color: theme.textSecondary }]} numberOfLines={1}>
          {student.hasAnamnesisPending ? "Falta a anamnese" : "Falta iniciar"}
        </Text>
      </View>
      <TouchableOpacity
        activeOpacity={0.75}
        disabled={!url}
        onPress={() => openExternal(url)}
        style={[styles.pendingAction, { borderColor: theme.cardBorder, opacity: url ? 1 : 0.35 }]}
        accessibilityLabel={`Reenviar convite para ${student.name} no WhatsApp`}
      >
        <Ionicons name="logo-whatsapp" size={18} color="#22C55E" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  centerText: { fontSize: 14 },
  scroll: { paddingTop: 14, width: "100%", alignSelf: "center" },
  flex: { flex: 1, minWidth: 0 },
  card: { borderRadius: 22, borderWidth: 1, padding: 16 },
  cardHead: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  eyebrow: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  code: { fontSize: 30, fontWeight: "800", letterSpacing: 0.5, marginTop: 2 },
  hint: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  label: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", marginTop: 18, marginBottom: 8 },
  linkBox: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#0E0E0E", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 12, marginTop: 14 },
  linkText: { flex: 1, color: "#D4D4D8", fontSize: 13, lineHeight: 18 },
  bigButton: { height: 52, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 14, paddingHorizontal: 14 },
  bigButtonText: { color: "#FFFFFF", fontSize: 15.5, fontWeight: "800", flexShrink: 1 },
  buttonRow: { flexDirection: "row", gap: 10, marginTop: 10, marginBottom: 10 },
  secondary: { flex: 1, minWidth: 0, height: 48, borderRadius: 999, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 10 },
  secondaryText: { fontSize: 14, fontWeight: "800", flexShrink: 1 },
  section: { fontSize: 12, fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase", marginTop: 22, marginBottom: 10 },
  stack: { gap: 8 },
  pendingRow: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1, padding: 12 },
  pendingName: { fontSize: 14.5, fontWeight: "800" },
  pendingAction: { width: 42, height: 42, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  emptyCard: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 20, borderWidth: 1, padding: 14 },
  emptyTitle: { fontSize: 14.5, fontWeight: "800" },
  codesCard: { paddingVertical: 4 },
  codeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 12 },
  codeRowCode: { fontSize: 14, fontWeight: "800", letterSpacing: 0.4 },
  codeRowMeta: { fontSize: 12, flexShrink: 1, textAlign: "right" },
});
