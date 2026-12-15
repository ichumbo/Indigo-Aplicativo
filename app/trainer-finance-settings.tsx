import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton, ChoicePills, Field, FinanceSection, ToggleRow } from "@/components/finance/finance-ui";
import { useFinance } from "@/components/finance/use-finance";
import { TrainerListScreen, useListBrand } from "@/components/trainer-lists/trainer-list-ui";
import {
  DEFAULT_FINANCE_SETTINGS,
  DEFAULT_MESSAGE_TEMPLATE,
  METHOD_LABEL,
  PaymentMethod,
  buildChargeMessage,
} from "@/services/finance-logic";
import { getPaymentProvider } from "@/services/finance-provider";
import { ensureFinanceReminderPermission, financeRemindersSupported } from "@/services/finance-reminders";
import { saveFinanceSettings } from "@/services/finance-store";

const HOURS = [7, 9, 12, 18];

export default function TrainerFinanceSettingsScreen() {
  const { theme } = useListBrand();
  const { trainerId, state, loading, error, reload } = useFinance();
  const [pixKey, setPixKey] = useState("");
  const [template, setTemplate] = useState(DEFAULT_MESSAGE_TEMPLATE);
  const [method, setMethod] = useState<PaymentMethod>("pix");
  const [reminders, setReminders] = useState(DEFAULT_FINANCE_SETTINGS.reminders);
  const [feedback, setFeedback] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!state || hydrated) return;
    setPixKey(state.settings.pixKey);
    setTemplate(state.settings.messageTemplate);
    setMethod(state.settings.defaultMethod);
    setReminders(state.settings.reminders);
    setHydrated(true);
  }, [state, hydrated]);

  const save = async () => {
    let next = reminders;
    if (reminders.enabled && financeRemindersSupported && !(await ensureFinanceReminderPermission())) {
      next = { ...reminders, enabled: false };
      setReminders(next);
      setFeedback("Permissão de notificação negada. Lembretes desligados.");
    }
    await saveFinanceSettings(trainerId, {
      pixKey: pixKey.trim(),
      messageTemplate: template.trim() || DEFAULT_MESSAGE_TEMPLATE,
      defaultMethod: method,
      reminders: next,
    });
    if (next === reminders) router.back();
  };

  const preview = buildChargeMessage(template, { nome: "Ana Souza", valor: "R$ 250,00", vencimento: "10/01/2027", pix: pixKey.trim() });

  return (
    <TrainerListScreen
      title="Ajustes do financeiro"
      subtitle="Pix, mensagem e lembretes"
      loading={loading}
      loadingLabel="Carregando..."
      error={error}
      refreshing={false}
      onRefresh={reload}
    >
      <FinanceSection title="Chave Pix" subtitle="Vai junto na mensagem de cobrança." index={0}>
        <Field label="Sua chave" value={pixKey} onChangeText={setPixKey} placeholder="CPF, e-mail, telefone ou aleatória" autoCapitalize="none" autoCorrect={false} />
      </FinanceSection>

      <FinanceSection title="Mensagem padrão" subtitle="Use {nome}, {valor}, {vencimento} e {pix}." index={1}>
        <Field label="Texto" value={template} onChangeText={setTemplate} multiline />
        <View style={[styles.preview, { borderColor: theme.cardBorder }]}>
          <Text style={[styles.previewLabel, { color: theme.textMuted }]}>Prévia</Text>
          <Text style={[styles.previewText, { color: theme.textSecondary }]}>{preview}</Text>
        </View>
      </FinanceSection>

      <FinanceSection title="Marcar pago com 1 toque" subtitle="Forma usada por padrão. Dá para trocar no cartão depois." index={2}>
        <ChoicePills
          options={(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((id) => ({ id, label: METHOD_LABEL[id] }))}
          value={method}
          onChange={setMethod}
        />
      </FinanceSection>

      <FinanceSection
        title="Lembretes para você"
        subtitle={financeRemindersSupported ? "Notificação no aparelho. Nada é enviado ao aluno." : "Disponível no app do celular."}
        index={3}
      >
        <ToggleRow label="Ativar lembretes" value={reminders.enabled} onChange={(v) => setReminders({ ...reminders, enabled: v })} />
        <ToggleRow label="No dia do vencimento" value={reminders.dueToday} onChange={(v) => setReminders({ ...reminders, dueToday: v })} />
        <ToggleRow label="Quem está em atraso" detail="Um resumo por dia." value={reminders.overdue} onChange={(v) => setReminders({ ...reminders, overdue: v })} />
        <ChoicePills
          options={HOURS.map((h) => ({ id: String(h), label: `${String(h).padStart(2, "0")}:00` }))}
          value={String(reminders.hour)}
          onChange={(h) => setReminders({ ...reminders, hour: Number(h), minute: 0 })}
        />
      </FinanceSection>

      <FinanceSection title="Cobrança automática" subtitle={`Modo atual: ${getPaymentProvider().label}. Pix/cartão automático chega em breve.`} index={4}>
        <View />
      </FinanceSection>

      {feedback ? <Text style={[styles.feedback, { color: theme.textSecondary }]}>{feedback}</Text> : null}
      <View style={styles.save}>
        <ActionButton label="Salvar ajustes" icon="checkmark" onPress={save} variant="solid" />
      </View>
    </TrainerListScreen>
  );
}

const styles = StyleSheet.create({
  preview: { borderWidth: 1, borderRadius: 14, padding: 12, borderStyle: "dashed" },
  previewLabel: { fontSize: 11, fontWeight: "800", letterSpacing: 0.6, marginBottom: 4 },
  previewText: { fontSize: 13.5, lineHeight: 19 },
  feedback: { fontSize: 13, fontWeight: "600", marginTop: 12, textAlign: "center" },
  save: { flexDirection: "row", marginTop: 16, marginBottom: 40 },
});
