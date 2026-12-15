import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

import { ActionButton, INNER_BLOCK } from "@/components/finance/finance-ui";
import { copyText } from "@/components/finance/use-finance";
import { useListBrand } from "@/components/trainer-lists/trainer-list-ui";
import { FinanceCharge, buildChargeMessage, formatBRL, formatDateBR, normalizeWhatsappPhone, whatsappUrl } from "@/services/finance-logic";

/**
 * Prévia editável da cobrança. Só abre o WhatsApp com o texto pronto;
 * o envio é sempre feito pelo personal (nada é mandado automaticamente).
 */
export function ChargeComposer({
  charge,
  phone,
  template,
  pixKey,
  onClose,
}: {
  charge: FinanceCharge | null;
  phone?: string;
  template: string;
  pixKey: string;
  onClose: () => void;
}) {
  const { theme } = useListBrand();
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!charge) return;
    setFeedback("");
    setText(
      buildChargeMessage(template, {
        nome: charge.studentName,
        valor: formatBRL(charge.amountCents),
        vencimento: formatDateBR(charge.dueDate),
        pix: pixKey,
      }),
    );
  }, [charge, template, pixKey]);

  const hasPhone = Boolean(normalizeWhatsappPhone(phone));

  const openWhatsapp = async () => {
    const url = whatsappUrl(phone, text);
    try {
      await Linking.openURL(url);
      onClose();
    } catch {
      setFeedback("Não foi possível abrir o WhatsApp neste aparelho.");
    }
  };

  const copyPix = async () => {
    if (!pixKey) return setFeedback("Cadastre sua chave Pix nos ajustes do financeiro.");
    const r = await copyText(pixKey);
    setFeedback(r === "copied" ? "Chave Pix copiada." : r === "shared" ? "" : "Não foi possível copiar.");
  };

  return (
    <Modal visible={Boolean(charge)} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} accessibilityLabel="Fechar" />
        <View style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
                  Cobrar {charge?.studentName}
                </Text>
                <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={2}>
                  {charge ? `${formatBRL(charge.amountCents)} · vence ${formatDateBR(charge.dueDate)}` : ""}
                  {hasPhone ? "" : " · sem WhatsApp cadastrado"}
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} activeOpacity={0.75} hitSlop={10} accessibilityLabel="Fechar">
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.label, { color: theme.textSecondary }]}>Mensagem (edite antes de enviar)</Text>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              style={[styles.input, { color: theme.text, borderColor: theme.cardBorder }]}
              accessibilityLabel="Mensagem de cobrança"
            />
            {feedback ? <Text style={[styles.feedback, { color: theme.textSecondary }]}>{feedback}</Text> : null}

            <View style={styles.actions}>
              <ActionButton label="Copiar Pix" icon="copy-outline" onPress={copyPix} variant="ghost" />
              <ActionButton label="Abrir WhatsApp" icon="logo-whatsapp" onPress={openWhatsapp} variant="solid" disabled={!text.trim()} />
            </View>
            <Text style={[styles.note, { color: theme.textMuted }]}>
              {hasPhone ? "O WhatsApp abre com o texto pronto. Você confere e envia." : "O WhatsApp abre para você escolher o contato."}
            </Text>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, maxHeight: "88%" },
  content: { padding: 18, paddingBottom: 28 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 14 },
  headerText: { flex: 1, minWidth: 0 },
  title: { fontSize: 18, fontWeight: "800" },
  sub: { fontSize: 13, fontWeight: "500", marginTop: 3 },
  label: { fontSize: 12.5, fontWeight: "700", marginBottom: 6 },
  input: { backgroundColor: INNER_BLOCK, borderWidth: 1, borderRadius: 14, padding: 14, minHeight: 130, fontSize: 14.5, lineHeight: 20, textAlignVertical: "top" },
  feedback: { fontSize: 12.5, fontWeight: "600", marginTop: 8 },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  note: { fontSize: 12, fontWeight: "500", marginTop: 10, textAlign: "center" },
});
