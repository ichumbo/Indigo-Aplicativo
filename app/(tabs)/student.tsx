import { HomeReveal, PressScale } from "@/components/home-motion";
import { WeekCheckinStrip } from "@/components/week-checkin-strip";
import { WeeklySummaryCard } from "@/components/weekly-summary-card";
import { AchievementToast } from "@/components/achievements/AchievementToast";
import { checkNewAchievements, markAchievementsSeen, type Achievement } from "@/services/achievements-service";
import WaterCard from "@/components/WaterCard";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useResponsiveLayout } from "@/constants/responsive";
import { useCurrentSession } from "@/hooks/use-current-session";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { useAppTheme } from "@/hooks/use-app-theme";
import { AppMiniMenu } from "@/components/AppMiniMenu";
import { UserAvatar } from "@/components/user-avatar";
import {
  StudentHomeDashboard,
  getStudentHomeDashboard,
} from "@/services/student-home-store";
import { getActiveVersion, getStudentSessionAccess } from "@/services/training-plan-store";
import {
  AerobicConconiProtocol,
  getActiveConconiProtocolForStudent,
} from "@/services/conconi-protocol-service";
import { StudentConconiProtocolModal } from "@/components/student-conconi-protocol-modal";
import { OnboardingModal } from "@/components/OnboardingModal";

function formatBrDate(dateStr?: string): string {
  if (!dateStr) return "-";
  const clean = dateStr.trim();
  if (clean.length === 10 && clean.includes("-")) {
    const [y, m, d] = clean.split("-");
    return `${d}/${m}/${y}`;
  }
  const date = new Date(dateStr);
  if (!Number.isNaN(date.getTime())) {
    return date.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }
  return dateStr;
}

const WATER_GOAL_ML = 2000;

export default function StudentHomeScreen() {
  const { session, loadingSession } = useCurrentSession();
  const { logoSource, primaryColor, businessName } = useTrainerBranding();
  const { theme, isDark } = useAppTheme();
  const layout = useResponsiveLayout();
  const [dashboard, setDashboard] = useState<StudentHomeDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [treinoConfirmado, setTreinoConfirmado] = useState(false);
  const [confirmedDateKeys, setConfirmedDateKeys] = useState<string[]>([]);
  const [aguaBebida, setAguaBebida] = useState(1200);
  const [menuVisible, setMenuVisible] = useState(false);
  const [conconiProtocol, setConconiProtocol] = useState<AerobicConconiProtocol | null>(null);
  const [loadingProtocol, setLoadingProtocol] = useState(true);
  const [protocolError, setProtocolError] = useState("");
  const [protocolModalVisible, setProtocolModalVisible] = useState(false);
  const [achievementToast, setAchievementToast] = useState<Achievement | null>(null);
  const studentId = session?.user.id;

  useFocusEffect(
    useCallback(() => {
      if (!studentId) return;
      checkNewAchievements(studentId)
        .then((list) => {
          if (list[0]) setAchievementToast(list[0]);
        })
        .catch(() => {});
    }, [studentId])
  );

  const todayKey = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);

  const currentWeekDays = useMemo(() => {
    const now = new Date();
    const currentDayOfWeek = now.getDay();
    const distanceToMonday = currentDayOfWeek === 0 ? 6 : currentDayOfWeek - 1;
    const mondayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - distanceToMonday);
    const dayNameMap = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mondayDate.getFullYear(), mondayDate.getMonth(), mondayDate.getDate() + i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      const dateKey = `${yyyy}-${mm}-${dd}`;

      const isToday =
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear();

      const baseLabel = dayNameMap[i];
      const displayLabel = isToday ? "Hoje" : baseLabel;

      return {
        date: d,
        dateKey,
        dayNumber: d.getDate(),
        baseLabel,
        displayLabel,
        isToday,
      };
    });
  }, []);

  const executedDateKeys = useMemo(() => {
    if (!dashboard?.profile?.executedSets) return [];
    const setDates = new Set<string>();
    dashboard.profile.executedSets.forEach((set) => {
      if (set.date) {
        const cleanDate = set.date.split("T")[0];
        if (cleanDate) setDates.add(cleanDate);
      }
    });
    return Array.from(setDates);
  }, [dashboard?.profile?.executedSets]);

  const trainedKeys = useMemo(
    () => Array.from(new Set([...confirmedDateKeys, ...executedDateKeys])),
    [confirmedDateKeys, executedDateKeys]
  );

  const checkinStorageKey = useMemo(() => {
    const studentId = session?.user.id || "demo-student";
    return `@dragoncorp/student_daily_checkin:${studentId}:${todayKey}`;
  }, [session?.user.id, todayKey]);

  const loadDashboard = useCallback(async (asRefresh = false) => {
    if (!session) return;
    if (asRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const dash = await getStudentHomeDashboard(session.user.id);
      setDashboard(dash);

      const historyKey = `@dragoncorp/student_checkin_history:${session.user.id}`;
      const storedHistory = await AsyncStorage.getItem(historyKey);
      let historyList: string[] = [];
      if (storedHistory) {
        try {
          historyList = JSON.parse(storedHistory);
        } catch {
          historyList = [];
        }
      }
      const storedCheckin = await AsyncStorage.getItem(checkinStorageKey);
      if (storedCheckin && !historyList.includes(todayKey)) {
        historyList.push(todayKey);
      }
      setConfirmedDateKeys(historyList);
      setTreinoConfirmado(historyList.includes(todayKey));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Nao foi possivel carregar sua area.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }

    try {
      setLoadingProtocol(true);
      setProtocolError("");
      const proto = await getActiveConconiProtocolForStudent(
        session.user.id,
        session.user.trainerId || "trainer"
      );
      setConconiProtocol(proto);
    } catch {
      setProtocolError("Não foi possível carregar o protocolo.");
    } finally {
      setLoadingProtocol(false);
    }
  }, [checkinStorageKey, session]);

  useFocusEffect(
    useCallback(() => {
      void loadDashboard();
    }, [loadDashboard])
  );

  const firstName = useMemo(() => {
    const fullName = dashboard?.profile.registration.fullName || session?.user.name || "Aluno";
    return fullName.trim().split(/\s+/)[0] || "Aluno";
  }, [dashboard?.profile.registration.fullName, session?.user.name]);

  if (loadingSession || (loading && !refreshing)) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator color={primaryColor || theme.primary} />
        <Text style={styles.centerText}>Carregando sua area...</Text>
      </View>
    );
  }

  if (error || !dashboard || !session) {
    return (
      <View style={styles.centerState}>
        <Ionicons name="alert-circle-outline" size={42} color="#ff4444" />
        <Text style={styles.centerTitle}>Nao foi possivel carregar</Text>
        <Text style={styles.centerText}>{error || "Sessao indisponivel."}</Text>
        <TouchableOpacity style={[styles.primaryButton, { backgroundColor: primaryColor || theme.primary }]} onPress={() => loadDashboard()}>
          <Text style={[styles.primaryButtonText, { color: theme.brand.onPrimary }]}>Tentar novamente</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const todaySession = dashboard.todaySession;
  const todayVersion = todaySession ? getActiveVersion(todaySession) : undefined;
  const todayAccess = todaySession ? getStudentSessionAccess(todaySession) : undefined;
  const unreadNotifications = dashboard.notifications.filter((notification) => !notification.read).length;
  const weeklyGoal = dashboard.profile.followUp.plannedTrainingFrequency || dashboard.training.plan.frequencyPerWeek || 0;
  const weeklyDone = dashboard.profile.followUp.completedTrainingFrequency;
  const weeklyPercent = weeklyGoal > 0 ? Math.min(100, Math.round((weeklyDone / weeklyGoal) * 100)) : dashboard.weeklyProgressPercent;
  const avatar = session?.user?.avatar || dashboard.profile.registration.avatar || undefined;
  const progressGoal = Math.max(1, weeklyGoal || 4);
  const weekCheckedCount = currentWeekDays.filter(
    (d) => confirmedDateKeys.includes(d.dateKey) || executedDateKeys.includes(d.dateKey)
  ).length;
  const bottomPadding = layout.tabBarContentPadding;
  const isExecutedToday = treinoConfirmado || executedDateKeys.includes(todayKey);

  const openTraining = () => {
    if (!todaySession || !todayAccess?.canStart) {
      Alert.alert("Treino indisponivel", todayAccess?.reason ?? "Nao ha treino liberado para iniciar agora.");
      return;
    }

    router.push({
      pathname: "/training-details" as never,
      params: { sessionId: todaySession.id },
    });
  };

  const confirmTraining = async () => {
    if (treinoConfirmado) {
      Alert.alert(
        "Treino já confirmado",
        "Você já confirmou seu treino de hoje! O próximo check-in estará liberado amanhã."
      );
      return;
    }

    if (!todaySession || !todayAccess?.canStart) {
      Alert.alert("Treino indisponivel", todayAccess?.reason ?? "Nao ha treino liberado para confirmar agora.");
      return;
    }

    const nextHistory = Array.from(new Set([...confirmedDateKeys, todayKey]));
    setConfirmedDateKeys(nextHistory);
    setTreinoConfirmado(true);

    try {
      const historyKey = `@dragoncorp/student_checkin_history:${session.user.id}`;
      await AsyncStorage.setItem(historyKey, JSON.stringify(nextHistory));
      await AsyncStorage.setItem(
        checkinStorageKey,
        JSON.stringify({
          confirmedAt: new Date().toISOString(),
          sessionId: todaySession.id,
          date: todayKey,
        })
      );
    } catch (e) {
      console.warn("Erro ao salvar check-in:", e);
    }
  };

  const handleDayPress = (dayObj: (typeof currentWeekDays)[0]) => {
    const isChecked = confirmedDateKeys.includes(dayObj.dateKey) || executedDateKeys.includes(dayObj.dateKey);

    if (dayObj.isToday) {
      if (!treinoConfirmado) {
        confirmTraining();
      } else {
        Alert.alert(
          "Check-in de Hoje",
          "Você já realizou o check-in do seu treino de hoje! Excelente consistência."
        );
      }
    } else if (isChecked) {
      Alert.alert(
        "Treino Realizado",
        `Treino em ${dayObj.displayLabel} (${formatBrDate(dayObj.dateKey)}) foi registrado com sucesso.`
      );
    } else if (dayObj.date < new Date(new Date().setHours(0, 0, 0, 0))) {
      Alert.alert(
        "Sem Registro",
        `Nenhum check-in registrado em ${dayObj.displayLabel} (${formatBrDate(dayObj.dateKey)}).`
      );
    } else {
      Alert.alert(
        "Treino Programado",
        `O treino de ${dayObj.displayLabel} (${formatBrDate(dayObj.dateKey)}) estará liberado no dia.`
      );
    }
  };

  return (
    <View style={[styles.container, { paddingHorizontal: layout.horizontalPadding, backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: layout.topPadding,
            paddingBottom: bottomPadding,
            maxWidth: layout.contentMaxWidth,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadDashboard(true)} tintColor={primaryColor || theme.primary} />}
      >
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <Image source={logoSource} style={styles.logo} resizeMode="contain" />
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={[styles.notificationButton, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
                onPress={() => router.push("/notifications" as never)}
                activeOpacity={0.82}
              >
                <Ionicons name="notifications-outline" size={20} color={primaryColor} />
                {unreadNotifications > 0 ? (
                  <View style={[styles.notificationBadge, { backgroundColor: primaryColor }]}>
                    <Text style={styles.notificationBadgeText}>{unreadNotifications > 9 ? "9+" : unreadNotifications}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.notificationButton, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
                onPress={() => setMenuVisible(true)}
                activeOpacity={0.82}
                accessibilityLabel="Abrir Menu"
              >
                <Ionicons name="ellipsis-horizontal" size={20} color={primaryColor} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push("/profile" as never)} activeOpacity={0.82}>
                <UserAvatar uri={avatar} size={40} style={{ borderColor: primaryColor }} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.welcomeSection}>
            <View style={styles.welcomeTitleRow}>
              <Text style={[styles.welcome, { color: theme.text }]}>Bem-vindo,</Text>
              <Text style={[styles.name, { color: primaryColor }]}>{firstName}!</Text>
            </View>
            {businessName ? (
              <Text style={[styles.consultancySubtitle, { color: primaryColor }]}>
                {businessName}
              </Text>
            ) : null}
            <View style={styles.quickLinks}>
              <TouchableOpacity
                style={[styles.quickLink, { borderColor: theme.cardBorder, backgroundColor: theme.cardSecondary }]}
                onPress={() => router.push("/student-reminders" as never)}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel="Lembretes"
              >
                <Ionicons name="alarm-outline" size={14} color={primaryColor} />
                <Text style={[styles.quickLinkText, { color: theme.text }]}>Lembretes</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.quickLink, { borderColor: theme.cardBorder, backgroundColor: theme.cardSecondary }]}
                onPress={() => router.push("/student-achievements" as never)}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityLabel="Conquistas"
              >
                <Ionicons name="trophy-outline" size={14} color={primaryColor} />
                <Text style={[styles.quickLinkText, { color: theme.text }]}>Conquistas</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 1. TREINO DE HOJE (AÇÃO VISUAL PRINCIPAL) */}
        {todaySession ? (
          <HomeReveal index={1}>
          <View style={[styles.heroWorkoutCard, { backgroundColor: primaryColor }]}>
            <View style={styles.heroWorkoutHeader}>
              <View style={styles.heroWorkoutBadge}>
                <Ionicons
                  name={isExecutedToday ? "checkmark-circle" : todayAccess?.canStart ? "flash" : "time"}
                  size={13}
                  color="#FFFFFF"
                />
                <Text style={styles.heroWorkoutBadgeText}>
                  {isExecutedToday
                    ? "Concluído hoje"
                    : todayAccess?.canStart
                    ? "Liberado"
                    : "Aguardando liberação"}
                </Text>
              </View>
              <Text style={styles.heroWorkoutEyebrow}>TREINO DE HOJE</Text>
            </View>

            <Text style={styles.heroWorkoutTitle}>{todayVersion?.name || "Treino do Dia"}</Text>
            <PressScale
              style={[styles.heroWorkoutActionButton, !todayAccess?.canStart && styles.heroWorkoutActionDisabled]}
              onPress={openTraining}
              disabled={!todayAccess?.canStart}
              accessibilityLabel={isExecutedToday ? "Ver detalhes do treino" : "Iniciar treino"}
            >
              <Ionicons name={isExecutedToday ? "eye" : "play"} size={18} color={primaryColor} />
              <Text style={[styles.heroWorkoutActionButtonText, { color: primaryColor }]}>
                {isExecutedToday ? "Ver Detalhes do Treino" : todayAccess?.canStart ? "Iniciar Treino" : "Aguardando seu personal"}
              </Text>
            </PressScale>
          </View>
          </HomeReveal>
        ) : (
          <View style={[styles.emptyWorkoutCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={[styles.emptyWorkoutIconCircle, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}>
              <Ionicons name="fitness-outline" size={28} color={primaryColor} />
            </View>
            <Text style={[styles.emptyWorkoutTitle, { color: theme.text }]}>Nenhum treino disponível hoje</Text>
            <Text style={[styles.emptyWorkoutText, { color: theme.textSecondary }]}>
              Seu personal ainda não disponibilizou um treino.
            </Text>
            <TouchableOpacity
              style={[styles.emptyWorkoutButton, { borderColor: theme.cardBorder, backgroundColor: theme.cardSecondary }]}
              onPress={() => router.push("/training" as never)}
              activeOpacity={0.85}
            >
              <Ionicons name="list-outline" size={16} color={primaryColor} />
              <Text style={[styles.emptyWorkoutButtonText, { color: theme.text }]}>Consultar todos os treinos</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 2. PRÓXIMA AÇÃO CONTEXTUAL (se houver pendência real) */}
        <HomeReveal index={2}>
        {dashboard.pendingFeedbackCount > 0 ? (
          <TouchableOpacity
            style={[styles.nextActionCard, { backgroundColor: theme.card, borderColor: primaryColor }]}
            onPress={() => router.push("/student-feedbacks" as never)}
            activeOpacity={0.85}
          >
            <View style={[styles.nextActionIconWrapper, { backgroundColor: isDark ? "rgba(217,0,0,0.15)" : "rgba(217,0,0,0.08)" }]}>
              <Ionicons name="chatbubble-ellipses" size={20} color={primaryColor} />
            </View>
            <View style={styles.nextActionContent}>
              <Text style={[styles.nextActionTitle, { color: theme.text }]}>Feedback pendente</Text>
              <Text style={[styles.nextActionSubtitle, { color: theme.textSecondary }]}>
                Envie sua percepção do último treino para seu treinador ajustar as cargas.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={primaryColor} />
          </TouchableOpacity>
        ) : null}

        </HomeReveal>

        {/* 3. ACOMPANHAMENTO SEMANAL DE TREINOS (CHECK-IN) */}
        <HomeReveal index={3}>
        <View style={styles.checkinCardContainer}>
          <WeekCheckinStrip
            days={currentWeekDays}
            isChecked={(key) => confirmedDateKeys.includes(key) || executedDateKeys.includes(key)}
            confirmedToday={treinoConfirmado}
            canConfirm={Boolean(todaySession && todayAccess?.canStart)}
            onConfirm={confirmTraining}
            onDayPress={(d) => handleDayPress(d as (typeof currentWeekDays)[0])}
            onOpen={() => router.push("/student-activity" as never)}
            color={primaryColor}
            theme={theme}
          />
        </View>

        </HomeReveal>

        {/* 3b. RESUMO DA SEMANA (domingo, segunda até 12h ou se treinou na semana anterior) */}
        <HomeReveal index={4}>
          <WeeklySummaryCard
            trainedKeys={trainedKeys}
            trainingsGoal={progressGoal}
            waterGoalMl={WATER_GOAL_ML}
            trainerNote={/^plano migrado/i.test(dashboard.training.plan?.notes ?? "") ? undefined : dashboard.training.plan?.notes}
            color={primaryColor || theme.primary}
            onOpenActivity={() => router.push("/student-activity" as never)}
          />
        </HomeReveal>

        {/* 4. EVOLUÇÃO RECENTE */}
        <HomeReveal index={4}>
        <TouchableOpacity
          style={styles.progressContainer}
          onPress={() => router.push("/weight-progress" as never)}
          activeOpacity={0.86}
        >
          <View style={[styles.progressCard, { backgroundColor: primaryColor }]}>
            <View style={styles.progressLeft}>
              <Text style={styles.progressTitle}>Progresso Corporal</Text>
              <Text style={styles.progressSubtitle}>Registre seus treinos e acompanhe sua evolução.</Text>
              <View style={styles.progressMeta}>
                <Text style={styles.progressMetaText}>Semana</Text>
                <Text style={styles.progressMetaValue}>
                  {weekCheckedCount}/{progressGoal}
                </Text>
              </View>
              <View style={styles.progressBarContainer}>
                <View style={[styles.progressBarFill, { width: `${Math.min(100, Math.round((weekCheckedCount / progressGoal) * 100))}%` }]} />
              </View>
            </View>
          </View>
          <Image source={require("@/assets/images/person.png")} style={styles.personImage} resizeMode="contain" />
        </TouchableOpacity>

        </HomeReveal>

        {/* CARD DO PROTOCOLO AERÓBIO ATRIBUÍDO */}
        {loadingProtocol ? (
          <View style={[styles.protocolSkeletonCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <ActivityIndicator size="small" color={primaryColor || theme.primary} />
            <Text style={[styles.protocolSkeletonText, { color: theme.textSecondary }]}>Carregando protocolo aeróbio...</Text>
          </View>
        ) : protocolError ? (
          <View style={[styles.protocolCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={styles.protocolCardTop}>
              <View style={[styles.protocolIconContainer, { backgroundColor: theme.cardSecondary }]}>
                <Ionicons name="alert-circle-outline" size={22} color="#ff4444" />
              </View>
              <View style={styles.protocolInfo}>
                <Text style={[styles.protocolTitle, { color: theme.text }]}>Protocolo aeróbio</Text>
                <Text style={[styles.protocolDate, { color: "#ff4444" }]}>{protocolError}</Text>
              </View>
              <TouchableOpacity
                style={[styles.protocolRetryBtn, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }]}
                onPress={() => loadDashboard()}
              >
                <Text style={[styles.protocolRetryText, { color: theme.text }]}>Tentar</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : conconiProtocol ? (
          <TouchableOpacity
            style={[styles.protocolCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
            onPress={() => setProtocolModalVisible(true)}
            activeOpacity={0.86}
          >
            <View style={styles.protocolCardTop}>
              <View style={[styles.protocolIconContainer, { backgroundColor: theme.cardSecondary }]}>
                <Ionicons name="speedometer-outline" size={24} color={primaryColor || theme.primary} />
              </View>
              <View style={styles.protocolInfo}>
                <View style={styles.protocolTitleRow}>
                  <Text style={[styles.protocolTitle, { color: theme.text }]}>Protocolo aeróbio</Text>
                  <View style={styles.protocolStatusBadge}>
                    <Text style={styles.protocolStatusBadgeText}>Ativo</Text>
                  </View>
                </View>
                <Text style={[styles.protocolDate, { color: theme.textSecondary }]}>
                  Início: {formatBrDate(conconiProtocol.protocolDate)}
                </Text>
              </View>
            </View>

            {/* OBSERVAÇÃO DO PERSONAL (2 SEMANAS / 2 VEZES CADA TREINO) */}
            <View
              style={[
                styles.protocolNotesBox,
                {
                  backgroundColor: theme.brand?.primaryMuted || (isDark ? "rgba(217, 0, 0, 0.08)" : "rgba(217, 0, 0, 0.04)"),
                  borderColor: theme.brand?.primaryBorder || (isDark ? "rgba(217, 0, 0, 0.2)" : "rgba(217, 0, 0, 0.12)"),
                },
              ]}
            >
              <Ionicons name="information-circle-outline" size={16} color={primaryColor || theme.primary} style={{ marginTop: 1 }} />
              <Text style={[styles.protocolNotesText, { color: theme.textSecondary }]}>
                {conconiProtocol.generalNotes?.trim() || "O protocolo será atualizado a cada duas semanas, desde que cada treino seja realizado duas vezes."}
              </Text>
            </View>

            <View style={[styles.protocolActionRow, { borderTopColor: theme.divider }]}>
              <Text style={styles.protocolActionText}>Ver protocolo</Text>
              <Ionicons name="chevron-forward" size={14} color={primaryColor || theme.primary} />
            </View>
          </TouchableOpacity>
        ) : (
          <View style={[styles.protocolCardEmpty, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={[styles.protocolIconContainerEmpty, { backgroundColor: theme.cardSecondary }]}>
              <Ionicons name="speedometer-outline" size={20} color={theme.textMuted} />
            </View>
            <View style={styles.protocolInfo}>
              <Text style={[styles.protocolTitle, { color: theme.text }]}>Protocolo aeróbio</Text>
              <Text style={[styles.protocolEmptyText, { color: theme.textSecondary }]}>
                Nenhum protocolo aeróbio foi atribuído no momento.
              </Text>
            </View>
          </View>
        )}

        <WaterCard
          aguaBebida={aguaBebida}
          metaAgua={WATER_GOAL_ML}
          setAguaBebida={setAguaBebida}
          onPress={() => router.push("/hydration" as never)}
        />

        <View style={[styles.trackingSection, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <View style={styles.trackingHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.trackingTitle, { color: theme.text }]}>Minhas evoluções</Text>
              <Text style={[styles.trackingSubtitle, { color: theme.textSecondary }]}>
                {weeklyDone} de {weeklyGoal || "-"} treinos · {dashboard.profile.frequency.periodLabel}
              </Text>
            </View>
            <Text style={[styles.trackingPercentText, { color: theme.text }]}>
              {weeklyPercent}
              <Text style={[styles.trackingPercentUnit, { color: theme.textSecondary }]}>%</Text>
            </Text>
          </View>

          <View style={[styles.trackingProgressTrack, { backgroundColor: theme.cardBorder }]}>
            <View style={[styles.trackingProgressFill, { width: `${weeklyPercent}%`, backgroundColor: primaryColor || theme.primary }]} />
          </View>

          <View style={styles.trackingGrid}>
            <TrackingCard
              icon="trending-up"
              title="Cargas"
              detail="Recordes e progressão"
              value="Ver gráficos"
              color={primaryColor || theme.primary}
              onPress={() => router.push("/exercise-performance" as never)}
            />
            <TrackingCard
              icon="body"
              title="Corpo"
              detail="Peso, fotos e medidas"
              value="Registrar"
              color={primaryColor || theme.primary}
              onPress={() => router.push("/weight-progress" as never)}
            />
            <TrackingCard
              icon="chatbubble-ellipses"
              title="Feedbacks"
              detail={dashboard.recentTrainerResponse ? "Seu personal respondeu" : "Conte como foi o treino"}
              value={dashboard.pendingFeedbackCount > 0 ? `${dashboard.pendingFeedbackCount} pendente` : "Relatar"}
              highlight={dashboard.pendingFeedbackCount > 0 || Boolean(dashboard.recentTrainerResponse)}
              color={primaryColor || theme.primary}
              onPress={() => router.push("/student-feedbacks" as never)}
            />
            <TrackingCard
              icon="clipboard"
              title="Avaliações"
              detail={dashboard.nextAssessmentDays === null ? "Histórico do personal" : `Próxima em ${dashboard.nextAssessmentDays} dias`}
              value={dashboard.nextAssessment ? "Ver avaliação" : "Ver histórico"}
              color={primaryColor || theme.primary}
              onPress={() => router.push("/student-assessments" as never)}
            />
          </View>
        </View>
      </ScrollView>

      <AppMiniMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        role="STUDENT"
      />

      <StudentConconiProtocolModal
        visible={protocolModalVisible}
        protocol={conconiProtocol}
        onClose={() => setProtocolModalVisible(false)}
      />

      <OnboardingModal role="STUDENT" />

      <AchievementToast
        achievement={achievementToast}
        color={primaryColor || theme.primary}
        onHide={() => {
          if (achievementToast && studentId) void markAchievementsSeen(studentId, [achievementToast.id]);
          setAchievementToast(null);
        }}
        onPress={() => {
          setAchievementToast(null);
          router.push("/student-achievements" as never);
        }}
      />
    </View>
  );
}

function TrackingCard({
  icon,
  title,
  detail,
  value,
  color,
  highlight = false,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  value: string;
  color: string;
  highlight?: boolean;
  onPress: () => void;
}) {
  const { theme } = useAppTheme();
  return (
    <TouchableOpacity
      style={[
        styles.trackingCard,
        { backgroundColor: theme.cardSecondary, borderColor: highlight ? color : theme.cardBorder },
      ]}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${detail}. ${value}`}
    >
      <View>
        <View style={[styles.trackingIconContainer, { backgroundColor: `${color}1F` }]}>
          <Ionicons name={icon} size={18} color={color} />
        </View>
        <Text style={[styles.trackingCardTitle, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.trackingCardDetail, { color: theme.textSecondary }]} numberOfLines={2}>
          {detail}
        </Text>
      </View>
      <View style={styles.trackingCardFooter}>
        <Text style={[styles.trackingCardValue, { color }]} numberOfLines={1}>
          {value}
        </Text>
        <Ionicons name="arrow-forward" size={14} color={color} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  trackingSection: { marginTop: 16, borderRadius: 22, borderWidth: 1, padding: 18 },
  trackingHeader: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  trackingTitle: { fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  trackingSubtitle: { fontSize: 13, fontWeight: "500", marginTop: 3 },
  trackingPercentText: { fontSize: 30, fontWeight: "800", letterSpacing: -1 },
  trackingPercentUnit: { fontSize: 16, fontWeight: "700" },
  trackingProgressTrack: { height: 6, borderRadius: 999, overflow: "hidden", marginTop: 14, marginBottom: 16 },
  trackingProgressFill: { height: "100%", borderRadius: 999 },
  trackingGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10, columnGap: 0 },
  trackingCard: { width: "48.5%", height: 156, borderRadius: 18, borderWidth: 1, padding: 14, justifyContent: "space-between" },
  trackingIconContainer: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  trackingCardTitle: { fontSize: 15, fontWeight: "800" },
  trackingCardDetail: { fontSize: 12.5, lineHeight: 17, minHeight: 34, fontWeight: "500", marginTop: 2 },
  trackingCardFooter: { flexDirection: "row", alignItems: "center", gap: 4 },
  trackingCardValue: { fontSize: 13, fontWeight: "800", flexShrink: 1 },
  container: {
    flex: 1,
    backgroundColor: "#0f0f0fff",
  },
  scrollContent: {
    flexGrow: 1,
    width: "100%",
    alignSelf: "center",
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f0f0f",
    padding: 24,
  },
  centerTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "900",
    marginTop: 12,
  },
  centerText: {
    color: "#999",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginTop: 8,
  },
  primaryButton: {
    backgroundColor: "#D90000",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 18,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },
  header: {
    marginBottom: 4,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 30,
  },
  logo: {
    width: 140,
    height: 42,
  },
  quickLinks: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  quickLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  quickLinkText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  notificationButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#1c1c1c",
    borderWidth: 1,
    borderColor: "#2f2f2f",
    alignItems: "center",
    justifyContent: "center",
  },
  notificationBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: "#D90000",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  notificationBadgeText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "900",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#D90000",
  },
  welcomeSection: {
    marginBottom: 10,
  },
  welcomeTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  welcome: {
    color: "#ECEDEE",
    fontSize: 25,
    fontWeight: "700",
  },
  name: {
    color: "#D90000",
    fontSize: 30,
    fontWeight: "700",
  },
  consultancySubtitle: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginTop: 2,
  },
  progressContainer: {
    position: "relative",
    marginTop: 44,
  },
  progressCard: {
    minHeight: 112,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 16,
    overflow: "hidden",
    justifyContent: "center",
  },
  progressLeft: {
    width: "62%",
  },
  progressTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#fff",
    marginBottom: 4,
  },
  progressSubtitle: {
    fontSize: 14,
    lineHeight: 19,
    color: "rgba(255,255,255,0.85)",
    fontWeight: "500",
  },
  progressMeta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 10,
    marginBottom: 6,
  },
  progressMetaText: {
    fontSize: 12,
    fontWeight: "700",
    color: "rgba(255,255,255,0.75)",
    letterSpacing: 0.4,
  },
  progressMetaValue: {
    fontSize: 13,
    fontWeight: "800",
    color: "#fff",
  },
  progressBarContainer: {
    height: 6,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: "#fff",
    borderRadius: 999,
  },
  personImage: {
    position: "absolute",
    width: 160,
    height: 151,
    right: 0,
    bottom: 0,
  },
  checkinCardContainer: {
    marginTop: 10,
    gap: 12,
  },
  weekContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  dayButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 42,
    flex: 1,
  },
  dayButtonChecked: {
  },
  dayButtonToday: {
  },
  dayText: {
    fontWeight: "700",
    fontSize: 13,
  },
  dayTextChecked: {
    color: "#D90000",
  },
  dayTextToday: {
    color: "#D90000",
  },
  checkIcon: {
    marginTop: 2,
  },
  checkinContainer: {
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
  },
  checkinTitle: {
    fontWeight: "700",
    fontSize: 16,
  },
  checkinSubtitle: {
    fontSize: 14,
    marginTop: 6,
    marginBottom: 12,
  },
  gymCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  gymCardConfirmed: {
    borderWidth: 2,
    borderColor: "#D90000",
  },
  gymInfo: {
    flex: 1,
  },
  gymName: {
    fontWeight: "700",
    fontSize: 14,
  },
  gymSubtitle: {
    fontSize: 12,
  },
  confirmedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmedBadgeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  planilhaCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 10,
  },
  planilhaLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  planilhaIconContainer: {
    padding: 12,
    borderRadius: 15,
    marginRight: 15,
  },
  planilhaInfo: {
    flex: 1,
  },
  planilhaTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  planilhaStats: {
    flexDirection: "row",
    gap: 15,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  statText: {
    fontSize: 12,
    fontWeight: "600",
  },
  arrowContainer: {
    backgroundColor: "#D90000",
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  /* Protocolo Aeróbio Card */
  protocolCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginTop: 10,
  },
  protocolCardEmpty: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginTop: 10,
    gap: 12,
  },
  protocolIconContainerEmpty: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  protocolEmptyText: {
    fontSize: 12,
    marginTop: 2,
  },
  protocolSkeletonCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    marginTop: 10,
    gap: 10,
  },
  protocolSkeletonText: {
    fontSize: 13,
    fontWeight: "600",
  },
  protocolCardTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  protocolIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  protocolInfo: {
    flex: 1,
  },
  protocolTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  protocolTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  protocolDate: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  protocolStatusBadge: {
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.3)",
  },
  protocolStatusBadgeText: {
    color: "#10B981",
    fontSize: 11,
    fontWeight: "700",
  },
  protocolNotesBox: {
    flexDirection: "row",
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
    marginTop: 12,
    alignItems: "flex-start",
  },
  protocolNotesText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
  },
  protocolActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  protocolActionText: {
    color: "#D90000",
    fontSize: 13,
    fontWeight: "800",
  },
  protocolRetryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  protocolRetryText: {
    fontSize: 12,
    fontWeight: "700",
  },
  heroWorkoutCard: {
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
    marginTop: 10,
    marginBottom: 14,
    overflow: "hidden",
  },
  heroWorkoutHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 16,
  },
  heroWorkoutBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.18)",
    flexShrink: 1,
  },
  heroWorkoutBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  heroWorkoutEyebrow: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
  },
  heroWorkoutTitle: {
    color: "#FFFFFF",
    fontSize: 26,
    lineHeight: 31,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  heroWorkoutMuscleGroup: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "600",
    marginTop: 6,
  },
  heroWorkoutMetricsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: 18,
    marginBottom: 20,
  },
  heroMetricPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  heroMetricPillText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  heroWorkoutActionButton: {
    marginTop: 20,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  heroWorkoutActionDisabled: {
    opacity: 0.6,
  },
  heroWorkoutActionButtonText: {
    fontSize: 16,
    fontWeight: "800",
  },
  emptyWorkoutCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    marginTop: 10,
    marginBottom: 14,
    alignItems: "center",
  },
  emptyWorkoutIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyWorkoutTitle: {
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 6,
  },
  emptyWorkoutText: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 16,
  },
  emptyWorkoutButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  emptyWorkoutButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  nextActionCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    gap: 12,
  },
  nextActionIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  nextActionContent: {
    flex: 1,
  },
  nextActionTitle: {
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 2,
  },
  nextActionSubtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
});
