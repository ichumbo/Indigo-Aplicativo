import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { HomeReveal } from "@/components/home-motion";
import { StandardScreenHeader, type ScreenHeaderAction } from "@/components/StandardScreenHeader";
import { UserAvatar } from "@/components/user-avatar";
import { useResponsiveLayout } from "@/constants/responsive";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";

type IconName = keyof typeof Ionicons.glyphMap;

const INNER_BLOCK = "#0E0E0E";
const WARN = "#F59E0B";

/** Cor da marca do personal (nunca hardcode). */
export function useListBrand() {
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  return { theme, isDark, brand: primaryColor || theme.primary };
}

/* ------------------------------------------------------------------ */
/* Tela                                                               */
/* ------------------------------------------------------------------ */

export function TrainerListScreen({
  title,
  subtitle,
  actions,
  loading,
  loadingLabel,
  error,
  refreshing,
  onRefresh,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ScreenHeaderAction[];
  loading: boolean;
  loadingLabel: string;
  error?: string;
  refreshing: boolean;
  onRefresh: () => void;
  children: ReactNode;
}) {
  const layout = useResponsiveLayout();
  const { theme, isDark, brand } = useListBrand();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <StandardScreenHeader
        title={title}
        subtitle={subtitle}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)" as never))}
        actions={actions}
        brandColor={brand}
      />
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={brand} />
          <Text style={[styles.centerText, { color: theme.textMuted }]}>{loadingLabel}</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="lock-closed-outline" size={28} color={theme.textMuted} />
          <Text style={[styles.centerText, { color: theme.textMuted }]}>{error}</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingHorizontal: layout.horizontalPadding }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={brand} />}
        >
          {children}
        </ScrollView>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Hero compacto                                                      */
/* ------------------------------------------------------------------ */

export type HeroStat = { label: string; value: number };

export function ListHero({
  eyebrow,
  value,
  unit,
  subtitle,
  stats,
}: {
  eyebrow: string;
  value: number;
  unit: string;
  subtitle: string;
  stats?: HeroStat[];
}) {
  const { brand } = useListBrand();
  return (
    <HomeReveal index={0}>
      <View style={[styles.hero, { backgroundColor: brand }]}>
        <Text style={styles.heroEyebrow} numberOfLines={1}>
          {eyebrow.toUpperCase()}
        </Text>
        <Text style={styles.heroNumber} numberOfLines={1} adjustsFontSizeToFit>
          {value}
          <Text style={styles.heroUnit}> {unit}</Text>
        </Text>
        <Text style={styles.heroSubtitle} numberOfLines={2}>
          {subtitle}
        </Text>
        {stats?.length ? (
          <View style={styles.heroStats}>
            {stats.map((stat) => (
              <View key={stat.label} style={styles.heroStat}>
                <Text style={[styles.heroStatValue, stat.value === 0 && styles.heroStatMuted]}>{stat.value}</Text>
                <Text style={styles.heroStatLabel} numberOfLines={1}>
                  {stat.label}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </HomeReveal>
  );
}

/* ------------------------------------------------------------------ */
/* Pílulas de filtro + busca                                          */
/* ------------------------------------------------------------------ */

export type PillOption<T extends string> = { id: T; label: string; count?: number };

export function FilterPills<T extends string>({
  options,
  active,
  onChange,
}: {
  options: PillOption<T>[];
  active: T;
  onChange: (id: T) => void;
}) {
  const { theme, brand } = useListBrand();
  return (
    <HomeReveal index={1}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
        {options.map((option) => {
          const selected = option.id === active;
          return (
            <TouchableOpacity
              key={option.id}
              onPress={() => onChange(option.id)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.pill,
                selected
                  ? { backgroundColor: brand, borderColor: brand }
                  : { backgroundColor: theme.card, borderColor: theme.cardBorder },
              ]}
            >
              <Text style={[styles.pillText, { color: selected ? "#FFFFFF" : theme.textSecondary }]}>{option.label}</Text>
              {typeof option.count === "number" ? (
                <View style={[styles.pillCount, { backgroundColor: selected ? "rgba(255,255,255,0.22)" : INNER_BLOCK }]}>
                  <Text style={[styles.pillCountText, { color: selected ? "#FFFFFF" : theme.textMuted }]}>{option.count}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </HomeReveal>
  );
}

export function ListSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { theme, brand } = useListBrand();
  return (
    <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <Ionicons name="search-outline" size={17} color={brand} />
      <TextInput
        style={[styles.searchInput, { color: theme.text }]}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        value={value}
        onChangeText={onChange}
        autoCapitalize="none"
        accessibilityLabel={placeholder}
      />
      {value ? (
        <TouchableOpacity onPress={() => onChange("")} hitSlop={8} accessibilityLabel="Limpar busca">
          <Ionicons name="close-circle" size={18} color={theme.textMuted} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Seções + cards                                                     */
/* ------------------------------------------------------------------ */

export type ListGroup<T> = { key: string; title: string; items: T[] };

/** Agrupa mantendo a ordem de `order`; grupos vazios são descartados. */
export function groupRows<T>(rows: T[], getKey: (row: T) => string, order: { key: string; title: string }[]): ListGroup<T>[] {
  return order
    .map((group) => ({ ...group, items: rows.filter((row) => getKey(row) === group.key) }))
    .filter((group) => group.items.length > 0);
}

export function ListSection({ title, count, index, children }: { title: string; count: number; index: number; children: ReactNode }) {
  const { theme } = useListBrand();
  return (
    <HomeReveal index={index + 2}>
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]} numberOfLines={1}>
            {title.toUpperCase()}
          </Text>
          <Text style={[styles.sectionCount, { color: theme.textMuted }]}>{count}</Text>
        </View>
        <View style={styles.sectionList}>{children}</View>
      </View>
    </HomeReveal>
  );
}

export type HighlightTone = "urgent" | "warn" | "calm";

export type CardAction = {
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  done?: boolean;
};

export function ListCard({
  name,
  avatar,
  subtitle,
  highlightValue,
  highlightLabel,
  tone,
  detail,
  primary,
  secondary,
  onOpen,
  dimmed,
}: {
  name: string;
  avatar?: string;
  subtitle: string;
  highlightValue: string;
  highlightLabel: string;
  tone: HighlightTone;
  detail?: string;
  primary: CardAction;
  secondary?: CardAction[];
  onOpen: () => void;
  dimmed?: boolean;
}) {
  const { theme, brand } = useListBrand();
  const toneColor = tone === "urgent" ? brand : tone === "warn" ? WARN : theme.textSecondary;

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }, dimmed && styles.cardDimmed]}>
      <TouchableOpacity
        style={styles.cardTop}
        onPress={onOpen}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${name}`}
      >
        <UserAvatar uri={avatar} name={name} size={42} rounded="lg" />
        <View style={styles.cardText}>
          <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={[styles.cardSubtitle, { color: theme.textMuted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <View style={styles.highlight}>
          <Text style={[styles.highlightValue, { color: toneColor }]} numberOfLines={1} adjustsFontSizeToFit>
            {highlightValue}
          </Text>
          <Text style={styles.highlightLabel} numberOfLines={1}>
            {highlightLabel}
          </Text>
        </View>
      </TouchableOpacity>

      {detail ? (
        <Text style={[styles.cardDetail, { color: theme.textSecondary }]} numberOfLines={2}>
          {detail}
        </Text>
      ) : null}

      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: brand }, primary.disabled && styles.btnDisabled]}
          onPress={primary.onPress}
          disabled={primary.disabled}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`${primary.label}: ${name}`}
        >
          <Ionicons name={primary.icon} size={16} color="#FFFFFF" />
          <Text style={styles.primaryText} numberOfLines={1}>
            {primary.label}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.openBtn, { borderColor: theme.cardBorder }]}
          onPress={onOpen}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`Abrir aluno ${name}`}
        >
          <Ionicons name="person-outline" size={17} color={theme.text} />
        </TouchableOpacity>
      </View>

      {secondary?.length ? (
        <View style={styles.actionsRow}>
          {secondary.map((action) => (
            <TouchableOpacity
              key={action.label}
              style={[styles.secondaryBtn, { borderColor: action.done ? brand : theme.cardBorder }, action.disabled && !action.done && styles.btnDisabled]}
              onPress={action.onPress}
              disabled={action.disabled}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`${action.label}: ${name}`}
            >
              <Ionicons name={action.icon} size={15} color={action.done ? brand : theme.textSecondary} />
              <Text style={[styles.secondaryText, { color: action.done ? brand : theme.textSecondary }]} numberOfLines={1}>
                {action.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Estado vazio                                                       */
/* ------------------------------------------------------------------ */

export function ListEmpty({ title, text, icon = "checkmark-done" }: { title: string; text: string; icon?: IconName }) {
  const { theme, brand } = useListBrand();
  return (
    <HomeReveal index={2}>
      <View style={[styles.empty, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        <View style={[styles.iconSquare, { backgroundColor: `${brand}1F` }]}>
          <Ionicons name={icon} size={18} color={brand} />
        </View>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.emptyText, { color: theme.textMuted }]}>{text}</Text>
      </View>
    </HomeReveal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  centerText: { fontSize: 14, fontWeight: "700", textAlign: "center" },
  scroll: { paddingTop: 14, paddingBottom: 48, gap: 16 },

  hero: { borderRadius: 22, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 18, overflow: "hidden" },
  heroEyebrow: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  heroNumber: { color: "#FFFFFF", fontSize: 42, lineHeight: 48, fontWeight: "800", letterSpacing: -1, marginTop: 6 },
  heroUnit: { fontSize: 17, fontWeight: "700", letterSpacing: 0 },
  heroSubtitle: { color: "rgba(255,255,255,0.85)", fontSize: 14, fontWeight: "600", marginTop: 2 },
  heroStats: { flexDirection: "row", gap: 8, marginTop: 14 },
  heroStat: { flex: 1, minWidth: 0, borderRadius: 14, backgroundColor: INNER_BLOCK, paddingHorizontal: 10, paddingVertical: 9 },
  heroStatValue: { color: "#FFFFFF", fontSize: 19, fontWeight: "800" },
  heroStatMuted: { color: "rgba(255,255,255,0.45)" },
  heroStatLabel: { color: "rgba(255,255,255,0.72)", fontSize: 11, fontWeight: "600", marginTop: 2 },

  pills: { gap: 8, paddingRight: 4 },
  pill: { flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 999, borderWidth: 1, paddingLeft: 14, paddingRight: 10, height: 38 },
  pillText: { fontSize: 13, fontWeight: "700" },
  pillCount: { minWidth: 22, height: 20, borderRadius: 999, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  pillCountText: { fontSize: 11, fontWeight: "800" },

  search: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, height: 44 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: "600" },

  section: { gap: 10 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  sectionTitle: { fontSize: 12, fontWeight: "800", letterSpacing: 0.8, flexShrink: 1 },
  sectionCount: { fontSize: 12, fontWeight: "800" },
  sectionList: { gap: 10 },

  card: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 12 },
  cardDimmed: { opacity: 0.6 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardText: { flex: 1, minWidth: 0 },
  cardName: { fontSize: 15, fontWeight: "800" },
  cardSubtitle: { fontSize: 12, fontWeight: "600", marginTop: 3 },
  highlight: { minWidth: 64, maxWidth: 96, borderRadius: 14, backgroundColor: INNER_BLOCK, paddingHorizontal: 10, paddingVertical: 7, alignItems: "center" },
  highlightValue: { fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },
  highlightLabel: { color: "rgba(255,255,255,0.6)", fontSize: 10, fontWeight: "700", marginTop: 1 },
  cardDetail: { fontSize: 13, lineHeight: 18, fontWeight: "500" },

  actionsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  primaryBtn: { flex: 1, minWidth: 0, height: 42, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 12 },
  primaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800", flexShrink: 1 },
  openBtn: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, backgroundColor: INNER_BLOCK, alignItems: "center", justifyContent: "center" },
  secondaryBtn: { flex: 1, minWidth: 0, height: 38, borderRadius: 999, borderWidth: 1, backgroundColor: INNER_BLOCK, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 10 },
  secondaryText: { fontSize: 13, fontWeight: "700", flexShrink: 1 },
  btnDisabled: { opacity: 0.45 },

  empty: { borderRadius: 20, borderWidth: 1, alignItems: "center", paddingVertical: 28, paddingHorizontal: 20, gap: 8 },
  iconSquare: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyTitle: { fontSize: 17, fontWeight: "800" },
  emptyText: { fontSize: 13, lineHeight: 19, textAlign: "center" },
});

/** Normaliza texto de busca (sem acento, minúsculo) no mesmo formato de `searchText`. */
export function normalizeQuery(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
