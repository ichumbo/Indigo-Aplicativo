import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Image, ImageSourcePropType, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { AppSearchModal, AppSearchStudent } from "@/components/app-search/app-search-modal";
import { UserAvatar } from "@/components/user-avatar";
import { useAppTheme } from "@/hooks/use-app-theme";

type Props = {
  logoSource: ImageSourcePropType;
  brandColor: string;
  firstName: string;
  avatar?: string;
  unreadNotifications: number;
  planLabel: string;
  isPro: boolean;
  onNotifications: () => void;
  onMenu: () => void;
  onProfile: () => void;
  onPlan: () => void;
  onAgenda: () => void;
  /** Alunos para a busca por nome (opcional). */
  searchStudents?: AppSearchStudent[];
};

/** Cabeçalho da home do personal: mesma estrutura da home do aluno (logo, ações, saudação, pílulas). */
export function TrainerHomeHeader({
  logoSource,
  brandColor,
  firstName,
  avatar,
  unreadNotifications,
  planLabel,
  isPro,
  onNotifications,
  onMenu,
  onProfile,
  onPlan,
  onAgenda,
  searchStudents,
}: Props) {
  const [searchVisible, setSearchVisible] = useState(false);
  const { theme } = useAppTheme();
  const iconButton = [styles.iconButton, { backgroundColor: theme.cardSecondary, borderColor: theme.cardBorder }];

  return (
    <View style={styles.header}>
      <View style={styles.top}>
        <Image source={logoSource} style={styles.logo} resizeMode="contain" />
        <View style={styles.actions}>
          <TouchableOpacity style={iconButton} onPress={onNotifications} activeOpacity={0.75} accessibilityLabel="Notificações">
            <Ionicons name="notifications-outline" size={20} color={brandColor} />
            {unreadNotifications > 0 ? (
              <View style={[styles.badge, { backgroundColor: brandColor }]}>
                <Text style={styles.badgeText}>{unreadNotifications > 9 ? "9+" : unreadNotifications}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
          <TouchableOpacity style={iconButton} onPress={onMenu} activeOpacity={0.75} accessibilityLabel="Abrir Menu">
            <Ionicons name="ellipsis-horizontal" size={20} color={brandColor} />
          </TouchableOpacity>
          <TouchableOpacity onPress={onProfile} activeOpacity={0.75} accessibilityLabel="Meu perfil">
            <UserAvatar uri={avatar} size={40} style={{ borderColor: brandColor }} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.welcomeRow}>
        <Text style={[styles.welcome, { color: theme.text }]}>Bem-vindo,</Text>
        <Text style={[styles.name, { color: brandColor }]} numberOfLines={1}>
          {firstName}!
        </Text>
      </View>

      <View style={styles.pills}>
        <TouchableOpacity
          style={[styles.pill, { borderColor: isPro ? brandColor : theme.cardBorder, backgroundColor: theme.cardSecondary }]}
          onPress={onPlan}
          hitSlop={{ top: 8, bottom: 8 }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`Plano ${planLabel}`}
        >
          <Ionicons name={isPro ? "star" : "ribbon-outline"} size={14} color={brandColor} />
          <Text style={[styles.pillText, { color: theme.text }]}>{planLabel}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.pill, { borderColor: theme.cardBorder, backgroundColor: theme.cardSecondary }]}
          onPress={onAgenda}
          hitSlop={{ top: 8, bottom: 8 }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Agenda"
        >
          <Ionicons name="calendar-outline" size={14} color={brandColor} />
          <Text style={[styles.pillText, { color: theme.text }]}>Agenda</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.pill, { borderColor: theme.cardBorder, backgroundColor: theme.cardSecondary }]}
          onPress={() => setSearchVisible(true)}
          hitSlop={{ top: 8, bottom: 8 }}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Buscar funções ou alunos"
        >
          <Ionicons name="search" size={14} color={brandColor} />
          <Text style={[styles.pillText, { color: theme.text }]}>Buscar</Text>
        </TouchableOpacity>
      </View>

      <AppSearchModal
        visible={searchVisible}
        onClose={() => setSearchVisible(false)}
        brandColor={brandColor}
        students={searchStudents}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 14 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 26 },
  logo: { width: 140, height: 42 },
  actions: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconButton: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: { color: "#fff", fontSize: 9, fontWeight: "900" },
  welcomeRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  welcome: { fontSize: 25, fontWeight: "700" },
  name: { fontSize: 30, fontWeight: "700", flexShrink: 1 },
  pills: { flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: { fontSize: 12.5, fontWeight: "700" },
});
