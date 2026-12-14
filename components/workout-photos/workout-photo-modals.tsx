import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "@/hooks/use-app-theme";
import { WORKOUT_PHOTO_CAPTION_MAX, type WorkoutPhoto } from "@/services/workout-photos-store";

export function formatPhotoDate(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "");
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return { date, time };
}

/** Escolha da origem: câmera ou galeria. */
export function PhotoSourceSheet({
  visible,
  color,
  onClose,
  onPick,
}: {
  visible: boolean;
  color: string;
  onClose: () => void;
  onPick: (source: "camera" | "gallery") => void;
}) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fechar">
        <Pressable
          style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder, paddingBottom: insets.bottom + 16 }]}
        >
          <Text style={[styles.sheetTitle, { color: theme.text }]}>Registrar treino com foto</Text>
          <Text style={[styles.sheetSub, { color: theme.textSecondary }]}>A foto também marca o check-in de hoje.</Text>
          {(
            [
              { key: "camera", icon: "camera-outline", label: "Tirar foto agora" },
              { key: "gallery", icon: "images-outline", label: "Escolher da galeria" },
            ] as const
          ).map((o) => (
            <TouchableOpacity
              key={o.key}
              activeOpacity={0.75}
              onPress={() => onPick(o.key)}
              style={[styles.sheetOption, { borderColor: theme.cardBorder }]}
              accessibilityRole="button"
            >
              <View style={[styles.sheetIcon, { backgroundColor: `${color}1F` }]}>
                <Ionicons name={o.icon} size={19} color={color} />
              </View>
              <Text style={[styles.sheetOptionText, { color: theme.text }]}>{o.label}</Text>
              <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
            </TouchableOpacity>
          ))}
          <TouchableOpacity onPress={onClose} activeOpacity={0.75} style={styles.sheetCancel}>
            <Text style={[styles.sheetCancelText, { color: theme.textSecondary }]}>Cancelar</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Prévia + legenda opcional antes de salvar. */
export function PhotoConfirmModal({
  uri,
  color,
  onCancel,
  onSave,
}: {
  uri: string | null;
  color: string;
  onCancel: () => void;
  onSave: (caption: string) => Promise<void>;
}) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [caption, setCaption] = useState("");
  const [saving, setSaving] = useState(false);

  const close = () => {
    setCaption("");
    onCancel();
  };
  const save = async () => {
    setSaving(true);
    try {
      await onSave(caption);
      setCaption("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={!!uri} animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        style={[styles.full, { backgroundColor: theme.background, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.confirmNav}>
          <TouchableOpacity onPress={close} hitSlop={12} accessibilityLabel="Cancelar">
            <Ionicons name="close" size={26} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.confirmTitle, { color: theme.text }]}>Novo registro</Text>
          <View style={{ width: 26 }} />
        </View>

        {uri ? <Image source={{ uri }} style={[styles.preview, { borderColor: theme.cardBorder }]} contentFit="cover" /> : null}

        <View style={[styles.captionBox, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <TextInput
            value={caption}
            onChangeText={setCaption}
            maxLength={WORKOUT_PHOTO_CAPTION_MAX}
            placeholder="Legenda (opcional): ex. Treino A, pernas"
            placeholderTextColor={theme.placeholder}
            style={[styles.captionInput, { color: theme.text }]}
            accessibilityLabel="Legenda da foto"
          />
          <Text style={[styles.counter, { color: theme.textMuted }]}>
            {caption.length}/{WORKOUT_PHOTO_CAPTION_MAX}
          </Text>
        </View>

        <TouchableOpacity
          onPress={save}
          disabled={saving}
          activeOpacity={0.75}
          style={[styles.saveBtn, { backgroundColor: color }, saving && { opacity: 0.6 }]}
          accessibilityRole="button"
        >
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="checkmark" size={20} color="#FFFFFF" />}
          <Text style={styles.saveText}>Salvar registro</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Visualizador em tela cheia com exclusão confirmada. */
export function PhotoViewer({
  photo,
  color,
  onClose,
  onDelete,
}: {
  photo: WorkoutPhoto | null;
  color: string;
  onClose: () => void;
  onDelete: (photo: WorkoutPhoto) => Promise<void>;
}) {
  const insets = useSafeAreaInsets();
  const [confirming, setConfirming] = useState(false);
  const close = () => {
    setConfirming(false);
    onClose();
  };
  const meta = photo ? formatPhotoDate(photo.takenAt) : null;
  const fullDate = photo
    ? new Date(photo.takenAt).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })
    : "";

  return (
    <Modal visible={!!photo} animationType="fade" onRequestClose={close}>
      <View style={[styles.viewer, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.confirmNav}>
          <TouchableOpacity onPress={close} hitSlop={12} accessibilityLabel="Fechar">
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={{ alignItems: "center" }}>
            <Text style={styles.viewerDate}>{fullDate.charAt(0).toUpperCase() + fullDate.slice(1)}</Text>
            <Text style={styles.viewerTime}>{meta?.time}</Text>
          </View>
          <TouchableOpacity onPress={() => setConfirming(true)} hitSlop={12} accessibilityLabel="Excluir foto">
            <Ionicons name="trash-outline" size={23} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {photo ? <Image source={{ uri: photo.uri }} style={styles.viewerImage} contentFit="contain" /> : null}

        {photo?.caption ? <Text style={styles.viewerCaption}>{photo.caption}</Text> : null}

        {confirming && photo ? (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>Excluir esta foto? O check-in do dia continua registrado.</Text>
            <View style={styles.confirmRow}>
              <TouchableOpacity onPress={() => setConfirming(false)} activeOpacity={0.75} style={[styles.confirmBtn, styles.confirmGhost]}>
                <Text style={styles.confirmBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  await onDelete(photo);
                  setConfirming(false);
                }}
                activeOpacity={0.75}
                style={[styles.confirmBtn, { backgroundColor: color }]}
              >
                <Text style={styles.confirmBtnText}>Excluir</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 18, gap: 10 },
  sheetTitle: { fontSize: 18, fontWeight: "800" },
  sheetSub: { fontSize: 13, marginBottom: 6 },
  sheetOption: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 18, padding: 12 },
  sheetIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  sheetOptionText: { flex: 1, fontSize: 15, fontWeight: "700" },
  sheetCancel: { alignItems: "center", paddingVertical: 12 },
  sheetCancelText: { fontSize: 15, fontWeight: "700" },
  full: { flex: 1, paddingHorizontal: 16, gap: 14 },
  confirmNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  confirmTitle: { fontSize: 17, fontWeight: "800" },
  preview: { flex: 1, borderRadius: 22, borderWidth: 1 },
  captionBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, height: 50, gap: 8 },
  captionInput: { flex: 1, fontSize: 15 },
  counter: { fontSize: 11.5, fontVariant: ["tabular-nums"] },
  saveBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 52, borderRadius: 999 },
  saveText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  viewer: { flex: 1, backgroundColor: "#000", paddingHorizontal: 16, gap: 14 },
  viewerDate: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  viewerTime: { color: "rgba(255,255,255,0.6)", fontSize: 12.5, fontVariant: ["tabular-nums"], marginTop: 2 },
  viewerImage: { flex: 1 },
  viewerCaption: { color: "#FFFFFF", fontSize: 15, lineHeight: 21, paddingHorizontal: 4 },
  confirmBox: { backgroundColor: "#161616", borderColor: "#262626", borderWidth: 1, borderRadius: 18, padding: 14, gap: 12 },
  confirmText: { color: "#FFFFFF", fontSize: 14, lineHeight: 20 },
  confirmRow: { flexDirection: "row", gap: 10 },
  confirmBtn: { flex: 1, height: 44, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  confirmGhost: { backgroundColor: "#262626" },
  confirmBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
});
