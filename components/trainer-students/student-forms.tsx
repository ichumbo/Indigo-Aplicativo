import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  KeyboardTypeOptions,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useResponsiveLayout } from "@/constants/responsive";
import { calculateAge } from "@/services/student-profile-store";
import { createThemedStyleSheet, getActiveBrandColor } from "@/services/theme-store";

// Extraído de app/(tabs)/profile.tsx: cadastro de aluno pelo personal.
export function formatCpfInput(val: string): string {
  const digits = val.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export type NewStudentDraft = {
  fullName: string;
  birthDate: string;
  gender: "male" | "female" | "not_informed";
  mainGoal: string;
  whatsapp: string;
  email: string;
  cpf: string;
  password: string;
  administrativeNotes: string;
};

export const EMPTY_NEW_STUDENT_DRAFT: NewStudentDraft = {
  fullName: "",
  birthDate: "",
  gender: "male",
  mainGoal: "",
  whatsapp: "",
  email: "",
  cpf: "",
  password: "123456",
  administrativeNotes: "",
};


const QUICK_GOAL_PRESETS = [
  { id: "hipertrofia", label: "Hipertrofia", icon: "barbell-outline" as const },
  { id: "emagrecimento", label: "Emagrecimento", icon: "flame-outline" as const },
  { id: "condicionamento", label: "Condicionamento", icon: "flash-outline" as const },
  { id: "forca", label: "Ganho de Força", icon: "trophy-outline" as const },
  { id: "saude", label: "Saúde & Postura", icon: "heart-outline" as const },
  { id: "corrida", label: "Corrida / Resistência", icon: "walk-outline" as const },
  { id: "reabilitacao", label: "Reabilitação", icon: "medkit-outline" as const },
];

const GENDER_OPTIONS: {
  value: "male" | "female" | "not_informed";
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: "male", label: "Masculino", icon: "male-outline" },
  { value: "female", label: "Feminino", icon: "female-outline" },
  { value: "not_informed", label: "Não informar", icon: "person-outline" },
];

export function NewStudentModal({
  visible,
  draft,
  saving,
  error,
  onClose,
  onChangeField,
  onSave,
}: {
  visible: boolean;
  draft: NewStudentDraft;
  saving: boolean;
  error: string;
  onClose: () => void;
  onChangeField: (field: keyof NewStudentDraft, value: string) => void;
  onSave: () => void;
}) {
  const layout = useResponsiveLayout();
  const calculatedAge = useMemo(() => calculateAge(draft.birthDate), [draft.birthDate]);

  const handleSelectGoal = (goalLabel: string) => {
    if (!draft.mainGoal.trim()) {
      onChangeField("mainGoal", goalLabel);
      return;
    }
    const current = draft.mainGoal.trim();
    if (current.toLowerCase() === goalLabel.toLowerCase()) {
      onChangeField("mainGoal", "");
      return;
    }
    if (current.toLowerCase().includes(goalLabel.toLowerCase())) {
      const updated = current
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.toLowerCase() !== goalLabel.toLowerCase())
        .join(", ");
      onChangeField("mainGoal", updated);
      return;
    }
    onChangeField("mainGoal", `${current}, ${goalLabel}`);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "#0A0A0A" }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
        >
          <View style={styles.editModal}>
            <View style={[styles.editHeader, { paddingTop: layout.safeHeaderTop }]}>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => {
                  Keyboard.dismiss();
                  onClose();
                }}
                disabled={saving}
              >
                <Ionicons name="close" size={22} color="#fff" />
              </TouchableOpacity>
              <View style={{ alignItems: "center" }}>
                <Text style={styles.editTitle}>Novo aluno</Text>
                <Text style={styles.editHeaderSubtitle}>Cadastro inicial rápido</Text>
              </View>
              <TouchableOpacity
                style={[styles.saveButton, saving && styles.disabled]}
                onPress={() => {
                  Keyboard.dismiss();
                  onSave();
                }}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.saveButtonText}>Salvar</Text>
                )}
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={[styles.editContent, { paddingBottom: 240 }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              {/* Header Hero Card */}
              <View style={styles.newStudentHeroCard}>
                <View style={styles.newStudentHeroIconWrap}>
                  <Ionicons name="person-add" size={22} color={getActiveBrandColor()} />
                </View>
                <View style={styles.newStudentHeroTextBlock}>
                  <Text style={styles.newStudentHeroTitle}>Cadastro Inicial</Text>
                  <Text style={styles.newStudentHeroSubtitle}>
                    Preencha os dados essenciais para iniciar o acompanhamento e prescrever treinos.
                  </Text>
                </View>
              </View>

              {error ? (
                <View style={styles.formErrorBanner}>
                  <Ionicons name="alert-circle" size={18} color="#FF4444" />
                  <Text style={styles.formErrorText}>{error}</Text>
                </View>
              ) : null}

              {/* SEÇÃO 1: DADOS PESSOAIS */}
              <View style={styles.formSection}>
                <View style={styles.formSectionHeader}>
                  <View style={styles.formSectionIconWrap}>
                    <Ionicons name="person-outline" size={16} color={getActiveBrandColor()} />
                  </View>
                  <Text style={styles.formSectionTitle}>Dados Pessoais</Text>
                </View>

                <FormField
                  label="Nome completo"
                  value={draft.fullName}
                  placeholder="Nome do aluno"
                  autoCapitalize="words"
                  icon="person-outline"
                  required
                  onClear={() => onChangeField("fullName", "")}
                  onChangeText={(value) => onChangeField("fullName", value)}
                />

                {/* Gênero */}
                <View style={styles.formField}>
                  <Text style={styles.formLabel}>Gênero</Text>
                  <View style={styles.genderSelector}>
                    {GENDER_OPTIONS.map((option) => {
                      const selected = (draft.gender || "male") === option.value;
                      return (
                        <TouchableOpacity
                          key={option.value}
                          style={[
                            styles.genderOption,
                            selected && styles.genderOptionActive,
                          ]}
                          onPress={() => onChangeField("gender", option.value)}
                        >
                          <Ionicons
                            name={option.icon}
                            size={16}
                            color={selected ? "#FF4444" : "#777"}
                          />
                          <Text
                            style={[
                              styles.genderOptionText,
                              selected && styles.genderOptionTextActive,
                            ]}
                          >
                            {option.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <FormField
                  label="Data de nascimento"
                  value={draft.birthDate}
                  placeholder="00/00/0000"
                  keyboardType="numeric"
                  maxLength={10}
                  icon="calendar-outline"
                  required
                  badge={
                    calculatedAge !== null && calculatedAge > 0 && calculatedAge <= 120 ? (
                      <View style={styles.calculatedAgeBadge}>
                        <Ionicons name="gift-outline" size={12} color={getActiveBrandColor()} />
                        <Text style={styles.calculatedAgeText}>
                          {calculatedAge} anos
                        </Text>
                      </View>
                    ) : null
                  }
                  helperText="Formato: 00/00/0000 (Cálculo automático de idade)"
                  onClear={() => onChangeField("birthDate", "")}
                  onChangeText={(value) => onChangeField("birthDate", value)}
                />
              </View>

              {/* SEÇÃO 2: OBJETIVO & FOCO */}
              <View style={styles.formSection}>
                <View style={styles.formSectionHeader}>
                  <View style={styles.formSectionIconWrap}>
                    <Ionicons name="trophy-outline" size={16} color={getActiveBrandColor()} />
                  </View>
                  <Text style={styles.formSectionTitle}>Objetivo & Foco</Text>
                </View>

                <Text style={styles.quickGoalsLabel}>Sugestões rápidas:</Text>
                <View style={styles.quickGoalsContainer}>
                  {QUICK_GOAL_PRESETS.map((goal) => {
                    const isSelected = draft.mainGoal
                      .toLowerCase()
                      .includes(goal.label.toLowerCase());
                    return (
                      <TouchableOpacity
                        key={goal.id}
                        style={[
                          styles.quickGoalChip,
                          isSelected && styles.quickGoalChipActive,
                        ]}
                        onPress={() => handleSelectGoal(goal.label)}
                      >
                        <Ionicons
                          name={goal.icon}
                          size={13}
                          color={isSelected ? "#FF4444" : "#888"}
                        />
                        <Text
                          style={[
                            styles.quickGoalChipText,
                            isSelected && styles.quickGoalChipTextActive,
                          ]}
                        >
                          {goal.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <FormField
                  label="Objetivo principal"
                  value={draft.mainGoal}
                  placeholder="Hipertrofia, emagrecimento, performance..."
                  icon="flag-outline"
                  onClear={() => onChangeField("mainGoal", "")}
                  onChangeText={(value) => onChangeField("mainGoal", value)}
                />
              </View>

              {/* SEÇÃO 3: CONTATO & ACESSO */}
              <View style={styles.formSection}>
                <View style={styles.formSectionHeader}>
                  <View style={styles.formSectionIconWrap}>
                    <Ionicons name="chatbubbles-outline" size={16} color={getActiveBrandColor()} />
                  </View>
                  <Text style={styles.formSectionTitle}>Contato & Acesso do Aluno</Text>
                </View>

                <FormField
                  label="WhatsApp"
                  value={draft.whatsapp}
                  placeholder="(11) 99999-9999"
                  keyboardType="phone-pad"
                  maxLength={15}
                  icon="logo-whatsapp"
                  iconColor="#25D366"
                  helperText="Utilizado para envio de treinos e credenciais de acesso"
                  onClear={() => onChangeField("whatsapp", "")}
                  onChangeText={(value) => onChangeField("whatsapp", value)}
                />

                <FormField
                  label="E-mail de acesso"
                  value={draft.email}
                  placeholder="aluno@email.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  icon="mail-outline"
                  required
                  helperText="Utilizado como login de entrada do aluno no aplicativo"
                  onClear={() => onChangeField("email", "")}
                  onChangeText={(value) => onChangeField("email", value)}
                />

                <FormField
                  label="CPF (opcional)"
                  value={draft.cpf}
                  placeholder="000.000.000-00"
                  keyboardType="numeric"
                  maxLength={14}
                  icon="card-outline"
                  helperText="Permite ao aluno entrar também utilizando o CPF"
                  onClear={() => onChangeField("cpf", "")}
                  onChangeText={(value) => onChangeField("cpf", value)}
                />

                <FormField
                  label="Senha inicial de acesso"
                  value={draft.password}
                  placeholder="123456"
                  icon="lock-closed-outline"
                  required
                  helperText="Senha temporária: 123456 (o aluno utilizará no primeiro login)"
                  onClear={() => onChangeField("password", "")}
                  onChangeText={(value) => onChangeField("password", value)}
                />
              </View>

              {/* SEÇÃO 4: OBSERVAÇÕES INICIAIS */}
              <View style={styles.formSection}>
                <View style={styles.formSectionHeader}>
                  <View style={styles.formSectionIconWrap}>
                    <Ionicons name="document-text-outline" size={16} color={getActiveBrandColor()} />
                  </View>
                  <Text style={styles.formSectionTitle}>Observações & Contexto</Text>
                </View>

                <FormField
                  label="Observações iniciais"
                  value={draft.administrativeNotes}
                  placeholder="Plano contratado, histórico de lesões, restrições médicas ou disponibilidade de horários..."
                  multiline
                  icon="document-text-outline"
                  onChangeText={(value) =>
                    onChangeField("administrativeNotes", value)
                  }
                />
              </View>

              {/* Bottom Primary Submit Button */}
              <TouchableOpacity
                style={[styles.newStudentPrimaryBtn, saving && styles.disabled]}
                onPress={() => {
                  Keyboard.dismiss();
                  onSave();
                }}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={20} color="#fff" />
                    <Text style={styles.newStudentPrimaryBtnText}>Salvar Aluno</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}


function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  autoCapitalize,
  multiline,
  icon,
  iconColor = getActiveBrandColor(),
  required,
  badge,
  helperText,
  errorText,
  onClear,
  maxLength,
  rightElement,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  multiline?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  required?: boolean;
  badge?: React.ReactNode;
  helperText?: string;
  errorText?: string;
  onClear?: () => void;
  maxLength?: number;
  rightElement?: React.ReactNode;
}) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={styles.formField}>
      <View style={styles.formLabelRow}>
        <View style={styles.formLabelLeft}>
          <Text style={styles.formLabel}>{label}</Text>
          {required ? <Text style={styles.formRequiredDot}>*</Text> : null}
        </View>
        {badge ? <View>{badge}</View> : null}
      </View>
      <View
        style={[
          styles.formInputContainer,
          isFocused && styles.formInputContainerFocused,
          Boolean(errorText) && styles.formInputContainerError,
          multiline && styles.formInputContainerMultiline,
        ]}
      >
        {icon ? (
          <View
            style={[
              styles.formInputIconWrap,
              multiline && styles.formInputIconWrapMultiline,
            ]}
          >
            <Ionicons
              name={icon}
              size={18}
              color={isFocused ? getActiveBrandColor() : iconColor || "#777"}
            />
          </View>
        ) : null}
        <TextInput
          style={[
            styles.formInput,
            icon ? styles.formInputWithIcon : undefined,
            multiline && styles.formInputMultiline,
          ]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#555"
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          multiline={multiline}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          maxLength={maxLength}
        />
        {rightElement ? (
          <View style={styles.formInputRightElement}>{rightElement}</View>
        ) : onClear && Boolean(value) && !multiline ? (
          <TouchableOpacity
            style={styles.formInputClearButton}
            onPress={onClear}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close-circle" size={16} color="#666" />
          </TouchableOpacity>
        ) : null}
      </View>
      {errorText ? (
        <Text style={styles.formFieldErrorText}>{errorText}</Text>
      ) : helperText ? (
        <Text style={styles.formFieldHelperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}


export function StudentCreatedCredentialsModal({
  visible,
  credentials,
  trainerName,
  onClose,
}: {
  visible: boolean;
  credentials: {
    name: string;
    email: string;
    password: string;
    whatsapp?: string;
    studentId: string;
  } | null;
  trainerName: string;
  onClose: () => void;
}) {
  if (!credentials) return null;

  const handleShareWhatsApp = async () => {
    const text = `Olá, *${credentials.name}*! 👋\n\nSeu Personal Trainer *${trainerName}* liberou seu acesso ao app *DragonCorp*! 💪\n\n📲 *Dados de acesso:*\n📧 *E-mail:* ${credentials.email}\n🔑 *Senha provisória:* ${credentials.password}\n\nBaixe o DragonCorp, faça login e venha conferir seus treinos e avaliações!`;
    if (credentials.whatsapp) {
      const clean = credentials.whatsapp.replace(/\D/g, "");
      const full = clean.length <= 11 ? `55${clean}` : clean;
      const url = `whatsapp://send?phone=${full}&text=${encodeURIComponent(text)}`;
      const supported = await Linking.canOpenURL(url).catch(() => false);
      if (supported) {
        await Linking.openURL(url);
        return;
      }
    }
    await Share.share({ message: text, title: "Acesso DragonCorp Aluno" });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.credentialsModalOverlay}>
        <View style={styles.credentialsModalCard}>
          <TouchableOpacity
            style={styles.credentialsCloseBtn}
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            activeOpacity={0.7}
          >
            <Ionicons name="close" size={16} color="#A1A1AA" />
          </TouchableOpacity>

          <View style={styles.credentialsIconWrap}>
            <Ionicons name="checkmark-sharp" size={24} color="#10B981" />
          </View>
          <Text style={styles.credentialsTitle}>Aluno Cadastrado com Sucesso!</Text>
          <Text style={styles.credentialsSubtitle}>
            A conta de <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>{credentials.name}</Text> foi criada. Compartilhe os dados de acesso:
          </Text>

          <View style={styles.credentialsBox}>
            <View style={styles.credentialItem}>
              <View style={styles.credentialHeaderRow}>
                <Ionicons name="mail-outline" size={13} color="#71717A" />
                <Text style={styles.credentialLabel}>E-mail de Acesso</Text>
              </View>
              <Text style={styles.credentialValue} numberOfLines={1} ellipsizeMode="middle">
                {credentials.email}
              </Text>
            </View>

            <View style={styles.credentialDivider} />

            <View style={styles.credentialItem}>
              <View style={styles.credentialHeaderRow}>
                <Ionicons name="key-outline" size={13} color="#71717A" />
                <Text style={styles.credentialLabel}>Senha Provisória</Text>
              </View>
              <View style={styles.credentialPasswordPill}>
                <Text style={styles.credentialPasswordText}>{credentials.password}</Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={styles.whatsAppShareBtn}
            onPress={handleShareWhatsApp}
            activeOpacity={0.85}
          >
            <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
            <Text style={styles.whatsAppShareBtnText}>Enviar Dados via WhatsApp</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.finishBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.finishBtnText}>Concluir e Ver Perfil</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}


const styles = createThemedStyleSheet(StyleSheet.create({
  editModal: {
    flex: 1,
    backgroundColor: "#0f0f0fff",
  },
  editHeader: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#242424",
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#202020",
    borderWidth: 1,
    borderColor: "#2a2a2a",
    alignItems: "center",
    justifyContent: "center",
  },
  editTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
  },
  editHeaderSubtitle: {
    color: "#888",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 2,
  },
  saveButton: {
    backgroundColor: "#D90000",
    borderRadius: 10,
    minHeight: 38,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  disabled: {
    opacity: 0.45,
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
  },
  editContent: {
    padding: 20,
    paddingBottom: 60,
  },
  newStudentHeroCard: {
    backgroundColor: "#161616",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#262626",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 18,
  },
  newStudentHeroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(217, 0, 0, 0.14)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(217, 0, 0, 0.3)",
  },
  newStudentHeroTextBlock: {
    flex: 1,
    minWidth: 0,
  },
  newStudentHeroTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 0.2,
  },
  newStudentHeroSubtitle: {
    color: "#999",
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
    marginTop: 4,
  },
  formErrorBanner: {
    backgroundColor: "rgba(255, 68, 68, 0.12)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 68, 68, 0.3)",
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  formErrorText: {
    flex: 1,
    color: "#FF6666",
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 17,
  },
  formSection: {
    backgroundColor: "#131313",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#222",
    padding: 16,
    marginBottom: 16,
  },
  formSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  formSectionIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "rgba(217, 0, 0, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  formSectionTitle: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  formField: {
    marginBottom: 14,
  },
  formLabel: {
    color: "#bbb",
    fontSize: 12,
    fontWeight: "800",
  },
  genderSelector: {
    flexDirection: "row",
    gap: 8,
  },
  genderOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: "#1A1A1A",
    borderWidth: 1.5,
    borderColor: "#2B2B2B",
  },
  genderOptionActive: {
    borderColor: "#D90000",
    backgroundColor: "rgba(217, 0, 0, 0.15)",
  },
  genderOptionText: {
    color: "#888",
    fontSize: 12,
    fontWeight: "700",
  },
  genderOptionTextActive: {
    color: "#fff",
    fontWeight: "900",
  },
  calculatedAgeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(217, 0, 0, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(217, 0, 0, 0.3)",
  },
  calculatedAgeText: {
    color: "#FF4444",
    fontSize: 11,
    fontWeight: "800",
  },
  quickGoalsLabel: {
    color: "#888",
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 8,
  },
  quickGoalsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    marginBottom: 14,
  },
  quickGoalChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: "#1C1C1C",
    borderWidth: 1,
    borderColor: "#303030",
  },
  quickGoalChipActive: {
    backgroundColor: "rgba(217, 0, 0, 0.2)",
    borderColor: "#D90000",
  },
  quickGoalChipText: {
    color: "#999",
    fontSize: 12,
    fontWeight: "700",
  },
  quickGoalChipTextActive: {
    color: "#fff",
    fontWeight: "900",
  },
  newStudentPrimaryBtn: {
    backgroundColor: "#D90000",
    borderRadius: 14,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
  },
  newStudentPrimaryBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: 0.3,
  },
  formLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  formLabelLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  formRequiredDot: {
    color: "#D90000",
    fontSize: 12,
    fontWeight: "900",
  },
  formInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#1A1A1A",
    borderWidth: 1.5,
    borderColor: "#2B2B2B",
    paddingHorizontal: 12,
  },
  formInputContainerFocused: {
    borderColor: "#D90000",
    backgroundColor: "#1E1616",
  },
  formInputContainerError: {
    borderColor: "#FF4444",
  },
  formInputContainerMultiline: {
    minHeight: 90,
    alignItems: "flex-start",
    paddingTop: 10,
  },
  formInputIconWrap: {
    marginRight: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  formInputIconWrapMultiline: {
    marginTop: 2,
  },
  formInput: {
    flex: 1,
    minHeight: 46,
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
    paddingVertical: 8,
  },
  formInputWithIcon: {
    paddingLeft: 0,
  },
  formInputMultiline: {
    minHeight: 70,
    textAlignVertical: "top",
  },
  formInputRightElement: {
    paddingLeft: 6,
  },
  formInputClearButton: {
    padding: 6,
  },
  formFieldErrorText: {
    color: "#FF5555",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 4,
    marginLeft: 2,
  },
  formFieldHelperText: {
    color: "#777",
    fontSize: 11,
    fontWeight: "600",
    marginTop: 4,
    marginLeft: 2,
  },
  credentialsModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  credentialsModalCard: {
    width: "100%",
    maxWidth: 390,
    backgroundColor: "#131316",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#27272A",
    paddingTop: 26,
    paddingBottom: 22,
    paddingHorizontal: 22,
    alignItems: "center",
    position: "relative",
  },
  credentialsCloseBtn: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#1C1C20",
    alignItems: "center",
    justifyContent: "center",
  },
  credentialsIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(16, 185, 129, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.25)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  credentialsTitle: {
    fontSize: 17.5,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
    letterSpacing: -0.2,
    marginBottom: 6,
  },
  credentialsSubtitle: {
    fontSize: 13,
    color: "#9CA3AF",
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 18,
    paddingHorizontal: 6,
  },
  credentialsBox: {
    width: "100%",
    backgroundColor: "#18181C",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#27272A",
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 18,
    gap: 10,
  },
  credentialItem: {
    gap: 4,
  },
  credentialHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  credentialLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#71717A",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  credentialValue: {
    fontSize: 13.5,
    color: "#F4F4F5",
    fontWeight: "600",
  },
  credentialDivider: {
    height: 1,
    backgroundColor: "#27272A",
    marginVertical: 2,
  },
  credentialPasswordPill: {
    alignSelf: "flex-start",
    backgroundColor: "#202025",
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#2E2E35",
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 2,
  },
  credentialPasswordText: {
    fontSize: 14,
    color: "#10B981",
    fontWeight: "700",
    letterSpacing: 1,
  },
  whatsAppShareBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#22C55E",
    borderRadius: 12,
    paddingVertical: 13,
    marginBottom: 9,
    gap: 7,
  },
  whatsAppShareBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  finishBtn: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1E1E22",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#2D2D33",
    paddingVertical: 12,
  },
  finishBtnText: {
    color: "#D4D4D8",
    fontSize: 13,
    fontWeight: "600",
  },
}));
