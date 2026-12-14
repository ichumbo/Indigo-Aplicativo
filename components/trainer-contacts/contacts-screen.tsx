import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { memo, useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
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
import { getWhatsAppUrl } from "@/services/student-profile-store";
import type { ThemeColors } from "@/services/theme-store";
import { TrainerHomeStudentSummary, getTrainerHomeDashboard } from "@/services/trainer-home-store";
import { IconSquare, PillRail, openExternal, type IoniconName } from "./contact-ui";

type ContactFilter = "all" | "active" | "pending" | "no-phone";

const FILTERS: { id: ContactFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "active", label: "Ativos" },
  { id: "pending", label: "Pendentes" },
  { id: "no-phone", label: "Sem telefone" },
];

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function ContactsScreen() {
  const layout = useResponsiveLayout();
  const { session, loadingSession } = useCurrentSession();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const color = primaryColor || theme.primary;

  const [students, setStudents] = useState<TrainerHomeStudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ContactFilter>("all");

  const load = useCallback(
    async (asRefresh = false) => {
      if (!session) return;
      if (session.user.role !== "TRAINER") {
        setError("Área disponível para profissionais.");
        setLoading(false);
        return;
      }
      if (asRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const dashboard = await getTrainerHomeDashboard(session.user.id);
        setStudents(dashboard.students);
      } catch {
        setError("Não foi possível carregar os contatos.");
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

  const counts = useMemo(
    () => ({
      total: students.length,
      active: students.filter((s) => s.status === "ativo").length,
      whatsapp: students.filter((s) => Boolean(getWhatsAppUrl(s.whatsapp ?? s.phone))).length,
    }),
    [students]
  );

  const filtered = useMemo(() => {
    const q = normalize(query);
    return students.filter((student) => {
      if (filter === "active" && student.status !== "ativo") return false;
      if (filter === "pending" && student.pendingCount <= 0) return false;
      if (filter === "no-phone" && (student.phone || student.whatsapp)) return false;
      if (!q) return true;
      return student.searchText.includes(q) || normalize(student.name).includes(q) || normalize(student.email ?? "").includes(q);
    });
  }, [students, query, filter]);

  const openStudent = useCallback((studentId: string) => {
    router.push({ pathname: "/profile" as never, params: { studentId } });
  }, []);

  const header = (
    <HomeReveal index={0}>
      <View style={styles.summaryRow}>
        <Summary value={counts.total} label="alunos" theme={theme} />
        <Summary value={counts.active} label="ativos" theme={theme} />
        <Summary value={counts.whatsapp} label="com WhatsApp" theme={theme} />
      </View>

      <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        <Ionicons name="search-outline" size={18} color={color} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar por nome, e-mail ou telefone"
          placeholderTextColor={theme.textMuted}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {query ? (
          <TouchableOpacity activeOpacity={0.75} onPress={() => setQuery("")} accessibilityLabel="Limpar busca">
            <Ionicons name="close-circle" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.filters}>
        <PillRail options={FILTERS} active={filter} onChange={setFilter} color={color} theme={theme} />
      </View>

      <Text style={[styles.count, { color: theme.textMuted }]}>
        {filtered.length} {filtered.length === 1 ? "contato" : "contatos"}
      </Text>
    </HomeReveal>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <StandardScreenHeader
        title="Cadastros & Contatos"
        onBack={() => router.back()}
        actions={[
          { icon: "link-outline", onPress: () => router.push("/trainer-registration-link" as never), accessibilityLabel: "Link de cadastro" },
        ]}
      />
      {loadingSession || (loading && !refreshing) ? (
        <View style={styles.center}>
          <ActivityIndicator color={color} />
          <Text style={[styles.centerText, { color: theme.textSecondary }]}>Carregando contatos...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={40} color={theme.textMuted} />
          <Text style={[styles.centerText, { color: theme.textSecondary }]}>{error}</Text>
          <TouchableOpacity activeOpacity={0.75} style={[styles.button, { backgroundColor: color }]} onPress={() => load()}>
            <Text style={styles.buttonText}>Tentar novamente</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          contentContainerStyle={[
            styles.listContent,
            { paddingHorizontal: layout.horizontalPadding, paddingBottom: layout.tabBarContentPadding, maxWidth: layout.contentMaxWidth },
          ]}
          ItemSeparatorComponent={Separator}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={color} />}
          renderItem={({ item }) => <ContactCard student={item} color={color} theme={theme} onOpen={openStudent} />}
          ListEmptyComponent={
            <View style={[styles.empty, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <IconSquare icon={students.length ? "search-outline" : "people-outline"} color={color} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>
                {students.length ? "Nenhum contato encontrado" : "Nenhum aluno cadastrado"}
              </Text>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {students.length ? "Ajuste a busca ou os filtros." : "Envie seu link de cadastro para os primeiros alunos."}
              </Text>
              <TouchableOpacity
                activeOpacity={0.75}
                style={[styles.button, { backgroundColor: color }]}
                onPress={
                  students.length
                    ? () => {
                        setQuery("");
                        setFilter("all");
                      }
                    : () => router.push("/trainer-registration-link" as never)
                }
              >
                <Text style={styles.buttonText}>{students.length ? "Limpar filtros" : "Abrir link de cadastro"}</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
}

function Separator() {
  return <View style={{ height: 10 }} />;
}

function Summary({ value, label, theme }: { value: number; label: string; theme: ThemeColors }) {
  return (
    <View style={[styles.summary, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <Text style={[styles.summaryValue, { color: theme.text }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.summaryLabel, { color: theme.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function statusOf(student: TrainerHomeStudentSummary): { label: string; tone: string } {
  if (student.status === "ativo") return { label: student.pendingCount > 0 ? `Ativo · ${student.pendingCount} pend.` : "Ativo", tone: "#22C55E" };
  return { label: student.statusLabel || "Pendente", tone: "#F59E0B" };
}

const ContactCard = memo(function ContactCard({
  student,
  color,
  theme,
  onOpen,
}: {
  student: TrainerHomeStudentSummary;
  color: string;
  theme: ThemeColors;
  onOpen: (id: string) => void;
}) {
  const phone = student.phone ?? student.whatsapp;
  const whatsappUrl = getWhatsAppUrl(student.whatsapp ?? student.phone);
  const status = statusOf(student);

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <TouchableOpacity
        activeOpacity={0.75}
        style={styles.cardHead}
        onPress={() => onOpen(student.id)}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${student.name}`}
      >
        <UserAvatar uri={student.avatar} name={student.name} size={44} />
        <View style={styles.cardCopy}>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
            {student.name}
          </Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: status.tone }]} />
            <Text style={[styles.statusText, { color: theme.textSecondary }]} numberOfLines={1}>
              {status.label}
            </Text>
          </View>
          <Text style={[styles.meta, { color: theme.textMuted }]} numberOfLines={1}>
            {[phone, student.email].filter(Boolean).join(" · ") || "Sem telefone ou e-mail"}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
      </TouchableOpacity>

      <View style={styles.actions}>
        <QuickAction
          icon="logo-whatsapp"
          label="WhatsApp"
          tint={whatsappUrl ? "#22C55E" : undefined}
          disabled={!whatsappUrl}
          theme={theme}
          onPress={() => openExternal(whatsappUrl, "Este aluno não tem WhatsApp válido.")}
        />
        <QuickAction
          icon="call-outline"
          label="Ligar"
          disabled={!phone}
          theme={theme}
          onPress={() => openExternal(phone ? `tel:${phone.replace(/\D/g, "")}` : null)}
        />
        <QuickAction
          icon="mail-outline"
          label="E-mail"
          disabled={!student.email}
          theme={theme}
          onPress={() => openExternal(student.email ? `mailto:${student.email}` : null)}
        />
        <QuickAction
          icon="chatbubble-ellipses-outline"
          label="Chat"
          tint={color}
          theme={theme}
          onPress={() => router.push({ pathname: "/messages" as never, params: { studentId: student.id } })}
        />
      </View>
    </View>
  );
});

function QuickAction({
  icon,
  label,
  onPress,
  theme,
  tint,
  disabled,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  theme: ThemeColors;
  tint?: string;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      disabled={disabled}
      style={[styles.quick, { opacity: disabled ? 0.35 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Ionicons name={icon} size={18} color={tint ?? theme.textSecondary} />
      <Text style={[styles.quickText, { color: theme.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  centerText: { fontSize: 14, textAlign: "center" },
  listContent: { paddingTop: 14, width: "100%", alignSelf: "center" },
  summaryRow: { flexDirection: "row", gap: 8 },
  summary: { flex: 1, minWidth: 0, borderRadius: 18, borderWidth: 1, padding: 12 },
  summaryValue: { fontSize: 22, fontWeight: "800", letterSpacing: -0.6 },
  summaryLabel: { fontSize: 11.5, fontWeight: "600", marginTop: 1 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, minHeight: 48, marginTop: 14 },
  searchInput: { flex: 1, fontSize: 14.5, paddingVertical: 10 },
  filters: { marginTop: 10 },
  count: { fontSize: 12, fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase", marginTop: 18, marginBottom: 10 },
  card: { borderRadius: 20, borderWidth: 1, padding: 14 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardCopy: { flex: 1, minWidth: 0 },
  name: { fontSize: 15.5, fontWeight: "800" },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
  statusDot: { width: 7, height: 7, borderRadius: 999 },
  statusText: { fontSize: 12, fontWeight: "700", flexShrink: 1 },
  meta: { fontSize: 12, marginTop: 3 },
  actions: { flexDirection: "row", gap: 6, marginTop: 12, backgroundColor: "#0E0E0E", borderRadius: 16, padding: 4 },
  quick: { flex: 1, minWidth: 0, height: 54, borderRadius: 12, alignItems: "center", justifyContent: "center", gap: 3 },
  quickText: { fontSize: 11.5, fontWeight: "700" },
  empty: { borderRadius: 20, borderWidth: 1, padding: 20, alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: "800", textAlign: "center", marginTop: 4 },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 18 },
  button: { borderRadius: 999, paddingHorizontal: 18, height: 44, justifyContent: "center", marginTop: 8 },
  buttonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
