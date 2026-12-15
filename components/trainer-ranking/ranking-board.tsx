import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { memo, type ReactNode } from "react";
import {
  ActivityIndicator,
  FlatList,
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
import type { ThemeColors } from "@/services/theme-store";

export type RankingItem = {
  id: string;
  name: string;
  avatar?: string;
  /** Valor usado na barra (relativo ao 1º). */
  value: number;
  /** Texto grande da métrica (ex.: "62", "+18%"). */
  display: string;
  unit: string;
  subtitle?: string;
};

export type RankingOption<T extends string> = { id: T; label: string };

type Props<P extends string, S extends string> = {
  title: string;
  metricLabel: string;
  items: RankingItem[];
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onOpen: (item: RankingItem) => void;
  query: string;
  onQueryChange: (value: string) => void;
  periods?: RankingOption<P>[];
  period?: P;
  onPeriodChange?: (value: P) => void;
  sorts?: RankingOption<S>[];
  sort?: S;
  onSortChange?: (value: S) => void;
  emptyTitle: string;
  emptyText: string;
  headerActions?: ScreenHeaderAction[];
  /** Nota curta abaixo dos filtros (ex.: origem dos dados). */
  footnote?: ReactNode;
};

/** Base visual dos rankings do personal: pódio top 3 + lista com barra relativa ao líder. */
export function RankingBoard<P extends string, S extends string>({
  title,
  metricLabel,
  items,
  loading,
  refreshing,
  onRefresh,
  onOpen,
  query,
  onQueryChange,
  periods,
  period,
  onPeriodChange,
  sorts,
  sort,
  onSortChange,
  emptyTitle,
  emptyText,
  headerActions,
  footnote,
}: Props<P, S>) {
  const layout = useResponsiveLayout();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const color = primaryColor || theme.primary;
  const leaderValue = Math.max(1, items[0]?.value ?? 1);
  const podium = items.slice(0, 3);
  const rest = items.slice(3);

  const header = (
    <View>
      <HomeReveal index={0}>
        <View style={[styles.search, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <Ionicons name="search-outline" size={18} color={color} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            value={query}
            onChangeText={onQueryChange}
            placeholder="Buscar aluno"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {query ? (
            <TouchableOpacity activeOpacity={0.75} onPress={() => onQueryChange("")} accessibilityLabel="Limpar busca">
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
        {periods && period && onPeriodChange ? (
          <PillRail options={periods} active={period} onChange={onPeriodChange} color={color} theme={theme} />
        ) : null}
        {sorts && sort && onSortChange ? (
          <PillRail options={sorts} active={sort} onChange={onSortChange} color={color} theme={theme} />
        ) : null}
        {footnote ? <Text style={[styles.footnote, { color: theme.textMuted }]}>{footnote}</Text> : null}
      </HomeReveal>

      {podium.length ? (
        <HomeReveal index={1}>
          <Podium items={podium} color={color} theme={theme} metricLabel={metricLabel} onOpen={onOpen} />
        </HomeReveal>
      ) : null}

      {rest.length ? <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Classificação</Text> : null}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
      <StandardScreenHeader title={title} onBack={() => router.back()} actions={headerActions} />
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color} />
          <Text style={[styles.centerText, { color: theme.textSecondary }]}>Carregando ranking...</Text>
        </View>
      ) : (
        <FlatList
          data={rest}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          contentContainerStyle={[
            styles.listContent,
            { paddingHorizontal: layout.horizontalPadding, paddingBottom: layout.tabBarContentPadding, maxWidth: layout.contentMaxWidth },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={color} />}
          ItemSeparatorComponent={Separator}
          renderItem={({ item, index }) => (
            <RankingRow item={item} position={index + 4} leaderValue={leaderValue} color={color} theme={theme} onOpen={onOpen} />
          )}
          ListEmptyComponent={
            podium.length ? undefined : (
              <View style={[styles.empty, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                <View style={[styles.iconSquare, { backgroundColor: `${color}1F` }]}>
                  <Ionicons name="trophy-outline" size={17} color={color} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>{emptyTitle}</Text>
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>{emptyText}</Text>
                {query ? (
                  <TouchableOpacity activeOpacity={0.75} style={[styles.emptyButton, { backgroundColor: color }]} onPress={() => onQueryChange("")}>
                    <Text style={styles.emptyButtonText}>Limpar busca</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )
          }
        />
      )}
    </View>
  );
}

function Separator() {
  return <View style={{ height: 8 }} />;
}

function PillRail<T extends string>({
  options,
  active,
  onChange,
  color,
  theme,
}: {
  options: RankingOption<T>[];
  active: T;
  onChange: (value: T) => void;
  color: string;
  theme: ThemeColors;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.railWrap} contentContainerStyle={styles.rail}>
      {options.map((option) => {
        const isActive = option.id === active;
        return (
          <TouchableOpacity
            key={option.id}
            activeOpacity={0.75}
            onPress={() => onChange(option.id)}
            style={[styles.pill, { borderColor: theme.cardBorder }, isActive && { backgroundColor: color, borderColor: color }]}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[styles.pillText, { color: isActive ? "#FFFFFF" : theme.textSecondary }]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

function Podium({
  items,
  color,
  theme,
  metricLabel,
  onOpen,
}: {
  items: RankingItem[];
  color: string;
  theme: ThemeColors;
  metricLabel: string;
  onOpen: (item: RankingItem) => void;
}) {
  // Ordem visual: 2º, 1º, 3º.
  const slots = [
    { item: items[1], position: 2, base: 54 },
    { item: items[0], position: 1, base: 78 },
    { item: items[2], position: 3, base: 40 },
  ];

  return (
    <View style={[styles.podiumCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
      <Text style={[styles.podiumLabel, { color: theme.textMuted }]}>{metricLabel}</Text>
      <View style={styles.podiumRow}>
        {slots.map(({ item, position, base }) => {
          if (!item) return <View key={position} style={styles.podiumSlot} />;
          const first = position === 1;
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.75}
              style={styles.podiumSlot}
              onPress={() => onOpen(item)}
              accessibilityRole="button"
              accessibilityLabel={`${position}º lugar, ${item.name}, ${item.display} ${item.unit}`}
            >
              <View style={[styles.podiumAvatarRing, { borderColor: first ? color : theme.cardBorder }]}>
                <UserAvatar uri={item.avatar} name={item.name} size={first ? 60 : 46} />
              </View>
              <Text style={[styles.podiumName, { color: theme.text }]} numberOfLines={1}>
                {item.name.split(" ")[0]}
              </Text>
              <Text style={[styles.podiumValue, { color: first ? color : theme.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {item.display}
              </Text>
              <Text style={[styles.podiumUnit, { color: theme.textMuted }]} numberOfLines={1}>
                {item.unit}
              </Text>
              <View style={[styles.podiumBase, { height: base, backgroundColor: first ? `${color}1F` : "#0E0E0E" }]}>
                <Text style={[styles.podiumPosition, { color: first ? color : theme.textSecondary }]}>{position}º</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const RankingRow = memo(function RankingRow({
  item,
  position,
  leaderValue,
  color,
  theme,
  onOpen,
}: {
  item: RankingItem;
  position: number;
  leaderValue: number;
  color: string;
  theme: ThemeColors;
  onOpen: (item: RankingItem) => void;
}) {
  const ratio = Math.max(0.03, Math.min(1, item.value / leaderValue));
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={() => onOpen(item)}
      style={[styles.row, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
      accessibilityRole="button"
      accessibilityLabel={`${position}º, ${item.name}, ${item.display} ${item.unit}`}
    >
      <Text style={[styles.rowPosition, { color: theme.textMuted }]}>{position}</Text>
      <UserAvatar uri={item.avatar} name={item.name} size={40} />
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <View style={styles.rowCopy}>
            <Text style={[styles.rowName, { color: theme.text }]} numberOfLines={1}>
              {item.name}
            </Text>
            {item.subtitle ? (
              <Text style={[styles.rowSubtitle, { color: theme.textSecondary }]} numberOfLines={1}>
                {item.subtitle}
              </Text>
            ) : null}
          </View>
          <View style={styles.rowMetric}>
            <Text style={[styles.rowValue, { color: theme.text }]} numberOfLines={1}>
              {item.display}
            </Text>
            <Text style={[styles.rowUnit, { color: theme.textMuted }]} numberOfLines={1}>
              {item.unit}
            </Text>
          </View>
        </View>
        <View style={[styles.track, { backgroundColor: "#0E0E0E" }]}>
          <View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: color }]} />
        </View>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  centerText: { fontSize: 14 },
  listContent: { paddingTop: 14, width: "100%", alignSelf: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, minHeight: 48 },
  searchInput: { flex: 1, fontSize: 14.5, paddingVertical: 10 },
  railWrap: { marginTop: 10, marginHorizontal: -4 },
  rail: { gap: 8, paddingHorizontal: 4 },
  pill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, height: 34, justifyContent: "center" },
  pillText: { fontSize: 13, fontWeight: "700" },
  footnote: { fontSize: 12, marginTop: 10, lineHeight: 16 },
  podiumCard: { borderRadius: 22, borderWidth: 1, paddingTop: 16, paddingBottom: 12, paddingHorizontal: 12, marginTop: 14, overflow: "hidden" },
  podiumLabel: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", textAlign: "center" },
  podiumRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 14 },
  podiumSlot: { flex: 1, minWidth: 0, alignItems: "center" },
  podiumAvatarRing: { borderWidth: 2, borderRadius: 999, padding: 2 },
  podiumName: { fontSize: 13, fontWeight: "800", marginTop: 8, maxWidth: "100%" },
  podiumValue: { fontSize: 24, fontWeight: "800", letterSpacing: -0.8, marginTop: 2, maxWidth: "100%" },
  podiumUnit: { fontSize: 11, fontWeight: "600", marginBottom: 8, maxWidth: "100%" },
  podiumBase: { width: "100%", borderRadius: 14, alignItems: "center", paddingTop: 8 },
  podiumPosition: { fontSize: 15, fontWeight: "800" },
  sectionLabel: { fontSize: 12, fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase", marginTop: 18, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 12 },
  rowPosition: { width: 22, fontSize: 14, fontWeight: "800", textAlign: "center" },
  rowBody: { flex: 1, minWidth: 0 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowCopy: { flex: 1, minWidth: 0 },
  rowName: { fontSize: 14.5, fontWeight: "800" },
  rowSubtitle: { fontSize: 12, marginTop: 1 },
  rowMetric: { alignItems: "flex-end", maxWidth: 92 },
  rowValue: { fontSize: 20, fontWeight: "800", letterSpacing: -0.6 },
  rowUnit: { fontSize: 10.5, fontWeight: "600" },
  track: { height: 6, borderRadius: 999, overflow: "hidden", marginTop: 8 },
  fill: { height: "100%", borderRadius: 999 },
  empty: { borderRadius: 20, borderWidth: 1, padding: 20, alignItems: "center", gap: 8, marginTop: 14 },
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 16, fontWeight: "800", textAlign: "center", marginTop: 4 },
  emptyText: { fontSize: 13, textAlign: "center", lineHeight: 18 },
  emptyButton: { borderRadius: 999, paddingHorizontal: 18, height: 42, justifyContent: "center", marginTop: 8 },
  emptyButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
