import { Ionicons } from "@expo/vector-icons";
import { type ReactNode, useMemo, useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { HomeReveal } from "@/components/home-motion";
import { UserAvatar } from "@/components/user-avatar";
import { useAppTheme } from "@/hooks/use-app-theme";
import type { Conversation } from "@/services/chat-store";

import { formatListTime } from "./chat-format";

type Props = {
  conversations: Conversation[];
  brand: string;
  bottomPadding: number;
  refreshing: boolean;
  onRefresh: () => void;
  onSelect: (conv: Conversation) => void;
  /** Conteúdo acima da busca (ex.: atalho de Feedbacks do personal). */
  headerAccessory?: ReactNode;
};

function previewOf(conv: Conversation) {
  const m = conv.lastMessage;
  if (!m) return "Nenhuma mensagem ainda";
  const prefix = m.senderId === conv.trainerId ? "Você: " : "";
  if (m.mediaType === "image") return `${prefix}Foto`;
  if (m.mediaType === "video") return `${prefix}Vídeo`;
  if (m.mediaType === "audio") return `${prefix}Mensagem de voz`;
  return `${prefix}${m.text}`;
}

export function ConversationList({
  conversations,
  brand,
  bottomPadding,
  refreshing,
  onRefresh,
  onSelect,
  headerAccessory,
}: Props) {
  const { theme } = useAppTheme();
  const [query, setQuery] = useState("");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const unreadTotal = useMemo(
    () => conversations.filter((c) => c.unreadForTrainer > 0).length,
    [conversations],
  );

  const data = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Não lidas no topo; depois a mais recente primeiro
    const sorted = [...conversations].sort(
      (a, b) =>
        Number(b.unreadForTrainer > 0) - Number(a.unreadForTrainer > 0) ||
        (b.updatedAt || "").localeCompare(a.updatedAt || ""),
    );
    return sorted.filter(
      (c) =>
        (!q || c.studentName.toLowerCase().includes(q)) &&
        (!onlyUnread || c.unreadForTrainer > 0),
    );
  }, [conversations, query, onlyUnread]);

  return (
    <FlatList
      data={data}
      keyExtractor={(c) => c.id}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: bottomPadding }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={brand}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          {headerAccessory}
          <View
            style={[
              styles.search,
              { backgroundColor: theme.card, borderColor: theme.cardBorder },
            ]}
          >
            <Ionicons name="search" size={16} color={theme.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar aluno"
              placeholderTextColor={theme.placeholder}
              style={[styles.searchInput, { color: theme.text }]}
              accessibilityLabel="Buscar aluno"
              autoCorrect={false}
            />
            {query ? (
              <TouchableOpacity
                onPress={() => setQuery("")}
                hitSlop={8}
                accessibilityLabel="Limpar busca"
              >
                <Ionicons
                  name="close-circle"
                  size={16}
                  color={theme.textMuted}
                />
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={styles.segment}>
            {(
              [
                { key: false, label: "Todas" },
                {
                  key: true,
                  label: unreadTotal
                    ? `Não lidas · ${unreadTotal}`
                    : "Não lidas",
                },
              ] as const
            ).map((opt) => {
              const active = onlyUnread === opt.key;
              return (
                <TouchableOpacity
                  key={opt.label}
                  onPress={() => setOnlyUnread(opt.key)}
                  activeOpacity={0.75}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.segmentPill,
                    {
                      backgroundColor: active ? brand : theme.card,
                      borderColor: active ? brand : theme.cardBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? "#fff" : theme.textSecondary },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <View
            style={[
              styles.emptyIcon,
              { backgroundColor: theme.card, borderColor: theme.cardBorder },
            ]}
          >
            <Ionicons name="chatbubbles-outline" size={26} color={brand} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>
            {query
              ? "Nenhum aluno encontrado"
              : onlyUnread
                ? "Tudo lido"
                : "Nenhuma conversa ainda"}
          </Text>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            {query
              ? "Confira o nome digitado."
              : onlyUnread
                ? "Nenhuma conversa aguardando resposta."
                : "Quando um aluno enviar uma mensagem, a conversa aparece aqui."}
          </Text>
        </View>
      }
      renderItem={({ item, index }) => {
        const unread = item.unreadForTrainer;
        return (
          <HomeReveal index={Math.min(index, 6)}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => onSelect(item)}
              style={[
                styles.row,
                { backgroundColor: theme.card, borderColor: theme.cardBorder },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Conversa com ${item.studentName}${unread ? `, ${unread} não lidas` : ""}`}
            >
              <UserAvatar
                uri={item.studentAvatar}
                name={item.studentName}
                size={48}
              />
              <View style={styles.rowText}>
                <View style={styles.rowTop}>
                  <Text
                    style={[styles.name, { color: theme.text }]}
                    numberOfLines={1}
                  >
                    {item.studentName}
                  </Text>
                  <Text
                    style={[
                      styles.time,
                      { color: unread ? brand : theme.textMuted },
                    ]}
                  >
                    {formatListTime(
                      item.lastMessage?.createdAt || item.updatedAt,
                    )}
                  </Text>
                </View>
                <View style={styles.rowTop}>
                  <Text
                    style={[
                      styles.preview,
                      { color: unread ? theme.text : theme.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {previewOf(item)}
                  </Text>
                  {unread > 0 ? (
                    <View style={[styles.badge, { backgroundColor: brand }]}>
                      <Text style={styles.badgeText}>
                        {unread > 99 ? "99+" : unread}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </TouchableOpacity>
          </HomeReveal>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    height: 44,
  },
  header: { gap: 10, marginBottom: 2 },
  segment: { flexDirection: "row", gap: 8 },
  segmentPill: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
  },
  segmentText: { fontSize: 13, fontWeight: "700" },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 20,
    padding: 12,
  },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flex: 1, fontSize: 16, fontWeight: "800" },
  time: { fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  preview: { flex: 1, fontSize: 13 },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  empty: {
    alignItems: "center",
    paddingTop: 64,
    paddingHorizontal: 32,
    gap: 10,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  emptyText: { fontSize: 13, lineHeight: 19, textAlign: "center" },
});
