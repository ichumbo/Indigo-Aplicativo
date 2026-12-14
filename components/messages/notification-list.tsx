import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import type { AppNotification } from "@/services/feedback-store";

import { formatListTime } from "./chat-format";

type Props = {
  notifications: AppNotification[];
  brand: string;
  onRead: (notif: AppNotification) => void;
  onOpenDetail: (notif: AppNotification) => void;
  onReply?: () => void;
};

const DAY = 24 * 60 * 60 * 1000;

function groupOf(iso: string) {
  const t = new Date(iso).getTime();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (t >= start.getTime()) return "Hoje";
  if (t >= start.getTime() - 6 * DAY) return "Esta semana";
  return "Anteriores";
}

const ORDER = ["Hoje", "Esta semana", "Anteriores"] as const;

function iconFor(type: string): keyof typeof Ionicons.glyphMap {
  if (type === "feedback-response") return "chatbubble-ellipses-outline";
  if (type === "feedback-received") return "chatbubbles-outline";
  if (type === "workout") return "barbell-outline";
  return "megaphone-outline";
}

export function NotificationList({ notifications, brand, onRead, onOpenDetail, onReply }: Props) {
  const { theme } = useAppTheme();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const sections = useMemo(() => {
    const sorted = [...notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const map = new Map<string, AppNotification[]>();
    for (const n of sorted) {
      const g = groupOf(n.createdAt);
      const arr = map.get(g);
      if (arr) arr.push(n);
      else map.set(g, [n]);
    }
    return ORDER.filter((g) => map.has(g)).map((g) => ({ title: g, items: map.get(g)! }));
  }, [notifications]);

  if (notifications.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={[styles.emptyIcon, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <Ionicons name="notifications-outline" size={24} color={brand} />
        </View>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>Nenhum aviso por aqui</Text>
        <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
          Comunicados do seu personal e respostas aos seus feedbacks aparecem aqui.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textMuted }]}>{section.title}</Text>
          <View style={[styles.group, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            {section.items.map((n, i) => {
              const expanded = expandedId === n.id;
              const accent = n.highlightPain ? "#EF4444" : brand;
              return (
                <TouchableOpacity
                  key={n.id}
                  activeOpacity={0.75}
                  onPress={() => {
                    if (n.feedbackId) {
                      onOpenDetail(n);
                      return;
                    }
                    if (!n.read) onRead(n);
                    setExpandedId(expanded ? null : n.id);
                  }}
                  style={[
                    styles.row,
                    i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.cardBorder },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  accessibilityLabel={`${n.read ? "" : "Não lido. "}${n.title}`}
                >
                  <View style={styles.dotCol}>
                    {!n.read ? <View style={[styles.dot, { backgroundColor: brand }]} /> : null}
                  </View>
                  <Ionicons name={iconFor(n.type)} size={17} color={n.read ? theme.textMuted : accent} style={styles.icon} />
                  <View style={styles.body}>
                    <View style={styles.top}>
                      <Text
                        style={[styles.title, { color: theme.text, fontWeight: n.read ? "600" : "800" }]}
                        numberOfLines={expanded ? undefined : 1}
                      >
                        {n.title}
                      </Text>
                      <Text style={[styles.time, { color: theme.textMuted }]}>{formatListTime(n.createdAt)}</Text>
                    </View>
                    <Text
                      style={[styles.message, { color: theme.textSecondary }]}
                      numberOfLines={expanded ? undefined : 1}
                    >
                      {n.message}
                    </Text>
                    {expanded && onReply ? (
                      <TouchableOpacity onPress={onReply} activeOpacity={0.75} hitSlop={8} style={styles.reply}>
                        <Text style={[styles.replyText, { color: brand }]}>Responder no chat</Text>
                        <Ionicons name="arrow-forward" size={13} color={brand} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  {n.feedbackId ? <Ionicons name="chevron-forward" size={15} color={theme.textMuted} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 18 },
  section: { gap: 8 },
  sectionTitle: { fontSize: 12, fontWeight: "700", letterSpacing: 0.3, paddingHorizontal: 4 },
  group: { borderWidth: 1, borderRadius: 18, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 12, paddingRight: 14, gap: 10 },
  dotCol: { width: 14, alignItems: "flex-end", paddingTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  icon: { marginTop: 1 },
  body: { flex: 1, minWidth: 0, gap: 3 },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontSize: 14 },
  time: { fontSize: 11.5, fontVariant: ["tabular-nums"] },
  message: { fontSize: 13, lineHeight: 18 },
  reply: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6, alignSelf: "flex-start" },
  replyText: { fontSize: 13, fontWeight: "700" },
  empty: { alignItems: "center", paddingTop: 56, paddingHorizontal: 32, gap: 10 },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, borderWidth: 1, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyTitle: { fontSize: 16, fontWeight: "800" },
  emptyText: { fontSize: 13, lineHeight: 19, textAlign: "center" },
});
