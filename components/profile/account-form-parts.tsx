import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TextInput, TextInputProps, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

type IconName = keyof typeof Ionicons.glyphMap;

/** Grupo estilo iOS: título pequeno acima e card com linhas separadas. */
export function AccountGroup({ title, footer, children }: { title: string; footer?: string; children: React.ReactNode }) {
  const { theme } = useAppTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={s.group}>
      <Text style={[s.groupTitle, { color: theme.textSecondary }]}>{title.toUpperCase()}</Text>
      <View style={[s.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
        {items.map((child, i) => (
          <View key={i} style={i > 0 ? [s.divided, { borderTopColor: theme.cardBorder }] : undefined}>
            {child}
          </View>
        ))}
      </View>
      {footer ? <Text style={[s.groupFooter, { color: theme.textMuted }]}>{footer}</Text> : null}
    </View>
  );
}

/** Campo: ícone em quadrado, rótulo cinza pequeno e input abaixo. */
export function AccountField({
  color,
  icon,
  label,
  focused,
  locked,
  trailing,
  ...input
}: TextInputProps & {
  color: string;
  icon: IconName;
  label: string;
  focused?: boolean;
  locked?: boolean;
  trailing?: React.ReactNode;
}) {
  const { theme } = useAppTheme();
  const tint = focused ? color : locked ? theme.textMuted : color;
  return (
    <View style={s.field}>
      <View style={[s.iconSquare, { backgroundColor: `${tint}1F` }]}>
        <Ionicons name={icon} size={16} color={tint} />
      </View>
      <View style={s.fieldBody}>
        <Text style={[s.fieldLabel, { color: focused ? color : theme.textSecondary }]} numberOfLines={1}>
          {label}
        </Text>
        <TextInput
          {...input}
          editable={locked ? false : input.editable}
          placeholderTextColor={theme.textMuted}
          style={[s.input, { color: locked ? theme.textSecondary : theme.text }]}
        />
      </View>
      {locked ? <Ionicons name="lock-closed-outline" size={14} color={theme.textMuted} /> : trailing}
    </View>
  );
}

export function AccountInfoRow({ color, icon, label, value, valueColor }: { color: string; icon: IconName; label: string; value: string; valueColor?: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={s.field}>
      <View style={[s.iconSquare, { backgroundColor: `${color}1F` }]}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <Text style={[s.rowLabel, { color: theme.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[s.rowValue, { color: valueColor ?? theme.text }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export function AccountNavRow({ color, icon, title, subtitle, onPress }: { color: string; icon: IconName; title: string; subtitle?: string; onPress: () => void }) {
  const { theme } = useAppTheme();
  return (
    <TouchableOpacity style={s.field} onPress={onPress} activeOpacity={0.75} accessibilityRole="button">
      <View style={[s.iconSquare, { backgroundColor: `${color}1F` }]}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <View style={s.fieldBody}>
        <Text style={[s.navTitle, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[s.navSub, { color: theme.textSecondary }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  group: { marginTop: 22 },
  groupTitle: { fontSize: 12, fontWeight: "700", letterSpacing: 0.8, marginBottom: 8, marginLeft: 4 },
  groupFooter: { fontSize: 12, lineHeight: 16, marginTop: 8, marginHorizontal: 4 },
  card: { borderWidth: 1, borderRadius: 20, overflow: "hidden" },
  divided: { borderTopWidth: StyleSheet.hairlineWidth },
  field: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, minHeight: 64, paddingVertical: 10 },
  iconSquare: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  fieldBody: { flex: 1, minWidth: 0 },
  fieldLabel: { fontSize: 12, fontWeight: "600" },
  input: { fontSize: 16, fontWeight: "600", paddingVertical: 2, marginTop: 1, outlineStyle: "none" } as object,
  rowLabel: { fontSize: 14, fontWeight: "600", flexShrink: 1 },
  rowValue: { flex: 1, textAlign: "right", fontSize: 14, fontWeight: "800" },
  navTitle: { fontSize: 15, fontWeight: "700" },
  navSub: { fontSize: 12, marginTop: 1 },
});
