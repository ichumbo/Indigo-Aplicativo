import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";

type Props = {
  visible: boolean;
  color: string;
  label: string;
  query: string;
  onChangeLabel: (value: string) => void;
  onChangeQuery: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
};

/** Modal "Criar filtro personalizado" (antes dentro do Perfil do personal). */
export function CustomFilterModal({ visible, color, label, query, onChangeLabel, onChangeQuery, onClose, onSave }: Props) {
  const { theme } = useAppTheme();
  const inputStyle = [styles.input, { backgroundColor: theme.background, borderColor: theme.cardBorder, color: theme.text }];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.text }]}>Criar filtro personalizado</Text>
            <TouchableOpacity onPress={onClose} hitSlop={8} accessibilityLabel="Fechar">
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.hint, { color: theme.textSecondary }]}>
            Defina um nome e critério (ex.: objetivo, categoria, turma) para filtrar rapidamente seus alunos.
          </Text>

          <Text style={[styles.label, { color: theme.textSecondary }]}>Nome do filtro</Text>
          <TextInput
            style={inputStyle}
            placeholder="Ex: Hipertrofia, Atletas, VIP..."
            placeholderTextColor={theme.placeholder}
            value={label}
            onChangeText={onChangeLabel}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>Palavra-chave ou critério de busca</Text>
          <TextInput
            style={inputStyle}
            placeholder="Ex: hipertrofia, corrida, reab (opcional)"
            placeholderTextColor={theme.placeholder}
            value={query}
            onChangeText={onChangeQuery}
          />

          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: theme.background, borderColor: theme.cardBorder, borderWidth: 1 }]}
              onPress={onClose}
              activeOpacity={0.75}
            >
              <Text style={[styles.btnText, { color: theme.text }]}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, { backgroundColor: color }]} onPress={onSave} activeOpacity={0.75}>
              <Text style={[styles.btnText, { color: "#fff" }]}>Salvar filtro</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", padding: 20 },
  sheet: { borderRadius: 22, borderWidth: 1, padding: 18 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  title: { fontSize: 17, fontWeight: "800" },
  hint: { fontSize: 13, lineHeight: 18, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: "700", marginBottom: 6 },
  input: { borderRadius: 14, borderWidth: 1, padding: 12, fontSize: 14, marginBottom: 14 },
  actions: { flexDirection: "row", gap: 10, marginTop: 6 },
  btn: { flex: 1, padding: 13, borderRadius: 999, alignItems: "center" },
  btnText: { fontWeight: "800" },
});
