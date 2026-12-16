import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Switch,
  Alert,
  Platform,
  Share,
  StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { createThemedStyleSheet } from "@/services/theme-store";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { shareAnamnesisAsPdf } from "@/services/student-anamnesis-pdf-service";
import { HomeReveal } from "@/components/home-motion";

interface AnamnesisData {
  medicalConditions: string[];
  injuriesOrPain: string[];
  medications: string;
  cardiacRisk: "Baixo" | "Moderado" | "Alto";
  surgeryHistory: string;
  trainingExperienceYears: string;
  weeklyAvailabilityDays: number;
  sleepHoursPerNight: number;
  stressLevel: "Baixo" | "Médio" | "Alto";
  smokingOrAlcohol: string;
  dietaryRestrictions: string;
  medicalClearance: boolean;
  notes: string;
  reviewedAt: string;
}

const DEFAULT_ANAMNESIS: AnamnesisData = {
  medicalConditions: ["Nenhuma patologia crônica declarada", "Pressão arterial normal"],
  injuriesOrPain: ["Desconforto leve no joelho esquerdo em agachamentos profundos"],
  medications: "Nenhuma medicação contínua",
  cardiacRisk: "Baixo",
  surgeryHistory: "Nenhuma cirurgia prévia",
  trainingExperienceYears: "2 anos de musculação intermitente",
  weeklyAvailabilityDays: 4,
  sleepHoursPerNight: 7,
  stressLevel: "Médio",
  smokingOrAlcohol: "Não fuma • Consumo social eventual de álcool",
  dietaryRestrictions: "Intolerância leve à lactose",
  medicalClearance: true,
  notes: "Aluno liberado para treinamento resistido com foco em hipertrofia e fortalecimento articular.",
  reviewedAt: "Hoje",
};

export default function StudentAnamnesisScreen() {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(12, insets.top + 8);
  const params = useLocalSearchParams<{ studentId?: string; studentName?: string }>();
  const { session } = useCurrentSession();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const brandColor = primaryColor || theme.brand.primary;
  const isTrainer = session?.user.role === "TRAINER";

  const storageKey = `@dragoncorp_student_anamnesis_${params.studentId || "default"}`;
  const [data, setData] = useState<AnamnesisData>(DEFAULT_ANAMNESIS);
  const [isEditing, setIsEditing] = useState(false);
  const [injuriesInput, setInjuriesInput] = useState("");
  const [medsInput, setMedsInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [medicalClearance, setMedicalClearance] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          setData(parsed);
          setInjuriesInput(parsed.injuriesOrPain?.join(", ") || "");
          setMedsInput(parsed.medications || "");
          setNotesInput(parsed.notes || "");
          setMedicalClearance(parsed.medicalClearance ?? true);
        } else {
          setInjuriesInput(DEFAULT_ANAMNESIS.injuriesOrPain.join(", "));
          setMedsInput(DEFAULT_ANAMNESIS.medications);
          setNotesInput(DEFAULT_ANAMNESIS.notes);
          setMedicalClearance(DEFAULT_ANAMNESIS.medicalClearance);
        }
      } catch {}
    })();
  }, [storageKey]);

  const handleSave = async () => {
    const updated: AnamnesisData = {
      ...data,
      injuriesOrPain: injuriesInput
        ? injuriesInput.split(",").map((s) => s.trim()).filter(Boolean)
        : [],
      medications: medsInput.trim(),
      notes: notesInput.trim(),
      medicalClearance,
      reviewedAt: new Date().toLocaleDateString("pt-BR"),
    };

    setData(updated);
    setIsEditing(false);
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(updated));
      Alert.alert("Sucesso", "Ficha de anamnese atualizada com sucesso!");
    } catch {
      Alert.alert("Erro", "Não foi possível salvar a anamnese.");
    }
  };

  const handleShareReport = async () => {
    Alert.alert(
      "Compartilhar Anamnese",
      "Como deseja compartilhar o relatório de saúde do aluno?",
      [
        {
          text: "Gerar Laudo em PDF",
          onPress: async () => {
            await shareAnamnesisAsPdf({
              trainerId: session?.user.id,
              studentName: params.studentName || "Aluno",
              trainerName: session?.user.name || "Personal Trainer",
              medicalConditions: data.medicalConditions,
              injuriesOrPain: data.injuriesOrPain,
              medications: data.medications,
              cardiacRisk: data.cardiacRisk,
              surgeryHistory: data.surgeryHistory,
              trainingExperienceYears: data.trainingExperienceYears,
              weeklyAvailabilityDays: data.weeklyAvailabilityDays,
              sleepHoursPerNight: data.sleepHoursPerNight,
              stressLevel: data.stressLevel,
              smokingOrAlcohol: data.smokingOrAlcohol,
              dietaryRestrictions: data.dietaryRestrictions,
              medicalClearance: data.medicalClearance,
              notes: data.notes,
              reviewedAt: data.reviewedAt,
            });
          },
        },
        {
          text: "Enviar no WhatsApp",
          onPress: async () => {
            const studentTitle = params.studentName ? ` - ${params.studentName}` : "";
            let message = `*RELATÓRIO CLÍNICO DE ANAMNESE${studentTitle.toUpperCase()}*\n\n`;
            message += `*Risco Cardiovascular:* ${data.cardiacRisk}\n`;
            message += `*Liberação Médica:* ${data.medicalClearance ? "Apto para treinar" : "Pendente de laudo"}\n`;
            message += `*Lesões / Desconfortos:* ${data.injuriesOrPain.join(", ") || "Nenhum"}\n`;
            message += `*Medicamentos:* ${data.medications}\n`;
            message += `*Experiência Prévia:* ${data.trainingExperienceYears}\n`;
            message += `*Frequência Semanal:* ${data.weeklyAvailabilityDays} dias/semana\n`;
            message += `*Sono / Estresse:* ${data.sleepHoursPerNight}h por noite • Estresse: ${data.stressLevel}\n\n`;
            message += `*Recomendações do Personal:*\n${data.notes}\n`;

            try {
              await Share.share({ message });
            } catch {}
          },
        },
        { text: "Cancelar", style: "cancel" },
      ]
    );
  };

  const completionChecks = [
    data.medicalConditions.length > 0,
    data.injuriesOrPain.length > 0,
    Boolean(data.medications),
    Boolean(data.cardiacRisk),
    Boolean(data.surgeryHistory),
    Boolean(data.trainingExperienceYears),
    data.weeklyAvailabilityDays > 0,
    data.sleepHoursPerNight > 0,
    Boolean(data.stressLevel),
    Boolean(data.smokingOrAlcohol),
    Boolean(data.dietaryRestrictions),
    Boolean(data.notes),
  ];
  const totalFields = completionChecks.length;
  const filledCount = completionChecks.filter(Boolean).length;
  const completion = Math.round((filledCount / totalFields) * 100);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* CABEÇALHO PADRONIZADO */}
      <StandardScreenHeader
        title="Ficha de Anamnese"
        subtitle={`${params.studentName || "Aluno"} • Saúde e Histórico`}
        onBack={() => router.back()}
        actions={[
          {
            icon: "share-social-outline",
            onPress: handleShareReport,
            color: brandColor,
            accessibilityLabel: "Compartilhar",
          },
          ...(isTrainer
            ? [
                {
                  icon: (isEditing ? "checkmark" : "create-outline") as any,
                  onPress: () => (isEditing ? handleSave() : setIsEditing(true)),
                  isPrimary: isEditing,
                  accessibilityLabel: isEditing ? "Salvar" : "Editar",
                },
              ]
            : []),
        ]}
      />

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
      >
        {/* HERO */}
        <HomeReveal index={0}>
          <View style={[styles.hero, { backgroundColor: brandColor }]}>
            <Text style={styles.heroEyebrow}>FICHA DE SAÚDE</Text>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {data.medicalClearance ? "Liberado para treinar" : "Triagem pendente"}
            </Text>
            <Text style={styles.heroSub} numberOfLines={2}>
              Revisado em {data.reviewedAt} · Risco cardiovascular {data.cardiacRisk.toLowerCase()}
            </Text>
            <View style={styles.heroProgressRow}>
              <View style={styles.heroBar}>
                <View style={[styles.heroBarFill, { width: `${completion}%` }]} />
              </View>
              <Text style={styles.heroPct} numberOfLines={1}>{completion}%</Text>
            </View>
            <Text style={styles.heroCaption}>{filledCount} de {totalFields} itens preenchidos</Text>
          </View>
        </HomeReveal>

        {/* SAÚDE */}
        <HomeReveal index={1}>
          <AnamSection icon="heart-outline" title="Saúde e condições médicas" color={brandColor}>
            <AnamQuestion label="Patologias e condições clínicas">
              <View style={styles.pillList}>
                {data.medicalConditions.map((cond, idx) => (
                  <View key={idx} style={[styles.choicePill, { backgroundColor: `${brandColor}1F` }]}>
                    <Text style={[styles.choicePillText, { color: theme.text }]}>{cond}</Text>
                  </View>
                ))}
              </View>
            </AnamQuestion>
            <AnamQuestion label="Risco cardiovascular">
              <ChoicePills options={["Baixo", "Moderado", "Alto"]} value={data.cardiacRisk} color={brandColor} />
            </AnamQuestion>
            <AnamQuestion label="Lesões, dores ou restrições articulares">
              {isEditing ? (
                <TextInput
                  style={[styles.inputBox, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.text }]}
                  value={injuriesInput}
                  onChangeText={setInjuriesInput}
                  placeholder="Ex: Joelho esquerdo, Ombro"
                  placeholderTextColor={theme.placeholder}
                />
              ) : (
                <Text style={[styles.answer, { color: theme.text }]}>
                  {data.injuriesOrPain.length > 0 ? data.injuriesOrPain.join(" · ") : "Nenhuma lesão relatada"}
                </Text>
              )}
            </AnamQuestion>
            <AnamQuestion label="Medicamentos de uso contínuo">
              {isEditing ? (
                <TextInput
                  style={[styles.inputBox, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.text }]}
                  value={medsInput}
                  onChangeText={setMedsInput}
                  placeholder="Ex: Nenhum"
                  placeholderTextColor={theme.placeholder}
                />
              ) : (
                <Text style={[styles.answer, { color: theme.text }]}>{data.medications || "Nenhum"}</Text>
              )}
            </AnamQuestion>
            <AnamQuestion label="Histórico de cirurgias" last>
              <Text style={[styles.answer, { color: theme.text }]}>{data.surgeryHistory}</Text>
            </AnamQuestion>
          </AnamSection>
        </HomeReveal>

        {/* HÁBITOS */}
        <HomeReveal index={2}>
          <AnamSection icon="barbell-outline" title="Hábitos e rotina de treino" color={brandColor}>
            <View style={styles.statsRow}>
              {[
                { value: `${data.weeklyAvailabilityDays}`, unit: "x/sem", label: "Frequência" },
                { value: `${data.sleepHoursPerNight}`, unit: "h", label: "Sono por noite" },
              ].map((s) => (
                <View key={s.label} style={[styles.statBox, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
                  <Text style={[styles.statLabel, { color: theme.textSecondary }]} numberOfLines={1}>{s.label}</Text>
                  <Text numberOfLines={1}>
                    <Text style={[styles.statNumber, { color: theme.text }]}>{s.value}</Text>
                    <Text style={[styles.statUnit, { color: theme.textMuted }]}> {s.unit}</Text>
                  </Text>
                </View>
              ))}
            </View>
            <AnamQuestion label="Nível de estresse">
              <ChoicePills options={["Baixo", "Médio", "Alto"]} value={data.stressLevel} color={brandColor} />
            </AnamQuestion>
            <AnamQuestion label="Experiência prévia com musculação">
              <Text style={[styles.answer, { color: theme.text }]}>{data.trainingExperienceYears}</Text>
            </AnamQuestion>
            <AnamQuestion label="Tabagismo e bebidas alcoólicas">
              <Text style={[styles.answer, { color: theme.text }]}>{data.smokingOrAlcohol}</Text>
            </AnamQuestion>
            <AnamQuestion label="Restrições alimentares" last>
              <Text style={[styles.answer, { color: theme.text }]}>{data.dietaryRestrictions}</Text>
            </AnamQuestion>
          </AnamSection>
        </HomeReveal>

        {/* PARECER */}
        <HomeReveal index={3}>
          <AnamSection icon="clipboard-outline" title="Parecer do personal" color={brandColor}>
            <AnamQuestion label="Recomendações" last={!isEditing}>
              {isEditing ? (
                <TextInput
                  style={[
                    styles.inputBox,
                    styles.textarea,
                    { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.text },
                  ]}
                  value={notesInput}
                  onChangeText={setNotesInput}
                  placeholder="Instruções para o treino..."
                  placeholderTextColor={theme.placeholder}
                  multiline
                  numberOfLines={4}
                />
              ) : (
                <Text style={[styles.answer, { color: theme.text }]}>{data.notes}</Text>
              )}
            </AnamQuestion>
            {isEditing ? (
              <View style={styles.clearanceRow}>
                <Text style={[styles.clearanceLabel, { color: theme.text }]}>Liberação para treino</Text>
                <Switch
                  value={medicalClearance}
                  onValueChange={setMedicalClearance}
                  trackColor={{ false: theme.cardSecondary, true: "#22C55E" }}
                  thumbColor="#FFFFFF"
                />
              </View>
            ) : null}
          </AnamSection>
        </HomeReveal>
      </ScrollView>

      {/* BOTÃO FIXO */}
      <View style={[styles.bottomBar, { backgroundColor: theme.background, borderTopColor: theme.cardBorder, paddingBottom: Math.max(12, insets.bottom) }]}>
        <TouchableOpacity
          style={[styles.bottomBtn, { backgroundColor: brandColor }]}
          onPress={isTrainer && isEditing ? handleSave : handleShareReport}
          activeOpacity={0.75}
        >
          <Ionicons name={isTrainer && isEditing ? "checkmark-sharp" : "share-social-outline"} size={18} color="#FFFFFF" />
          <Text style={styles.bottomBtnText}>{isTrainer && isEditing ? "Salvar anamnese" : "Compartilhar laudo"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function AnamSection({ icon, title, color, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; color: string; children: React.ReactNode }) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconSquare, { backgroundColor: `${color}1F` }]}>
          <Ionicons name={icon} size={17} color={color} />
        </View>
        <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={1}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function AnamQuestion({ label, last, children }: { label: string; last?: boolean; children: React.ReactNode }) {
  const { theme } = useAppTheme();
  return (
    <View style={[styles.question, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.cardBorder }]}>
      <Text style={[styles.questionLabel, { color: theme.textSecondary }]}>{label}</Text>
      {children}
    </View>
  );
}

function ChoicePills({ options, value, color }: { options: string[]; value: string; color: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.pillList}>
      {options.map((opt) => {
        const active = opt === value;
        return (
          <View
            key={opt}
            accessibilityState={{ selected: active }}
            style={[
              styles.choicePill,
              active ? { backgroundColor: color } : { backgroundColor: theme.cardSecondary, borderWidth: 1, borderColor: theme.cardBorder },
            ]}
          >
            {active ? <Ionicons name="checkmark" size={13} color="#FFFFFF" /> : null}
            <Text style={[styles.choicePillText, { color: active ? "#FFFFFF" : theme.textSecondary }]}>{opt}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = createThemedStyleSheet(StyleSheet.create({
  hero: { borderRadius: 22, padding: 20, marginBottom: 16 },
  heroEyebrow: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  heroTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "800", marginTop: 6 },
  heroSub: { color: "rgba(255,255,255,0.75)", fontSize: 13, fontWeight: "600", marginTop: 4 },
  heroProgressRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 },
  heroBar: { flex: 1, height: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.25)", overflow: "hidden" },
  heroBarFill: { height: 6, borderRadius: 999, backgroundColor: "#FFFFFF" },
  heroPct: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", minWidth: 52, textAlign: "right" },
  heroCaption: { color: "rgba(255,255,255,0.75)", fontSize: 12, fontWeight: "600", marginTop: 6 },
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  question: { paddingVertical: 14, gap: 8 },
  questionLabel: { fontSize: 12, fontWeight: "600" },
  answer: { fontSize: 15, fontWeight: "600", lineHeight: 21 },
  choicePill: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  choicePillText: { fontSize: 13, fontWeight: "700" },
  statUnit: { fontSize: 12, fontWeight: "600" },
  bottomBar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  bottomBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 16, paddingVertical: 15 },
  bottomBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  container: {
    flex: 1,
    backgroundColor: "#121212",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#202020",
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#161616",
    borderWidth: 1,
    borderColor: "#303030",
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
  },
  headerTitle: {
    color: "#D90000",
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    color: "#888888",
    fontSize: 12,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#161616",
    borderWidth: 1,
    borderColor: "#303030",
    alignItems: "center",
    justifyContent: "center",
  },
  headerSaveBtnActive: {
    backgroundColor: "#D90000",
    borderColor: "#D90000",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 60,
    gap: 16,
  },

  /* Status Banner */
  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  statusBannerGreen: {
    backgroundColor: "#142416",
    borderColor: "#1C4A22",
  },
  statusBannerYellow: {
    backgroundColor: "#262010",
    borderColor: "#4D3D14",
  },
  statusBannerTitle: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "900",
  },
  statusBannerSub: {
    color: "#A0A0A0",
    fontSize: 11.5,
    marginTop: 2,
  },

  /* Card */
  card: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 2 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 6 },
  cardTitle: { fontSize: 17, fontWeight: "800", flexShrink: 1 },
  fieldItem: {
    gap: 4,
  },
  fieldLabel: {
    color: "#888888",
    fontSize: 11.5,
    fontWeight: "700",
  },
  fieldValue: {
    color: "#DDDDDD",
    fontSize: 13,
    lineHeight: 18,
  },
  pillList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  pillBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#221414",
    borderWidth: 1,
    borderColor: "#3D1C1C",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pillBadgeText: {
    color: "#E2E2E2",
    fontSize: 11.5,
    fontWeight: "700",
  },
  inputBox: {
    backgroundColor: "#121212",
    borderWidth: 1,
    borderColor: "#282828",
    borderRadius: 10,
    color: "#FFFFFF",
    fontSize: 13,
    paddingHorizontal: 12,
    height: 40,
    marginTop: 2,
  },
  textarea: {
    height: 80,
    textAlignVertical: "top",
    paddingTop: 10,
  },

  /* Stats Row */
  statsRow: { flexDirection: "row", gap: 10, marginTop: 8, marginBottom: 4 },
  statBox: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 12, gap: 4 },
  statNumber: { fontSize: 24, fontWeight: "800" },
  statLabel: { fontSize: 12, fontWeight: "600" },

  /* Notes */
  notesText: {
    color: "#CCCCCC",
    fontSize: 13,
    lineHeight: 19,
    fontStyle: "italic",
  },
  clearanceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14 },
  clearanceLabel: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },

  /* Share CTA */
  shareReportBtn: {
    backgroundColor: "#25D366",
    borderRadius: 14,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  shareReportBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
  },
}));
