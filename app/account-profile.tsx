import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useState, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { pickImageFromGallery, captureImageFromCamera } from "@/services/media-picker-service";

import { useCurrentSession } from "@/hooks/use-current-session";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import {
  deleteUserAccount,
  signOut,
  updateUserProfile,
  changeUserPassword,
  getAuthUserById,
} from "@/services/auth-store";
import { getSubscriptionForUser, SubscriptionRecord } from "@/services/subscription-service";
import { getStudentProfile, StudentProfile } from "@/services/student-profile-store";
import { UserAvatar } from "@/components/user-avatar";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { AccountField, AccountGroup, AccountInfoRow, AccountNavRow } from "@/components/profile/account-form-parts";

export default function AccountProfileScreen() {
  const router = useRouter();
  const { session, refreshSession } = useCurrentSession();
  const { theme, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const rawTop = insets.top > 0 ? insets.top : (Platform.OS === "ios" ? 47 : (StatusBar.currentHeight || 24));
  const safeTopPadding = rawTop + (Platform.OS === "ios" ? 8 : 10);
  const { primaryColor } = useTrainerBranding();
  const brandColor = primaryColor || "#D62828";

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Estados de alteração de senha
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Dados do acompanhamento do aluno
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [trainerName, setTrainerName] = useState<string>("Personal Trainer");

  const [focusedField, setFocusedField] = useState<string | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const translateYAnim = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
      Animated.spring(translateYAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, translateYAnim]);

  useEffect(() => {
    if (session?.user) {
      setName(session.user.name || "");
      setEmail(session.user.email || "");
      setPhone(session.user.phone || "");
      setCpf(session.user.cpf || "");
      setAvatar(session.user.avatar || null);

      if (session.user.role === "TRAINER") {
        void getSubscriptionForUser(session.user.id).then(setSubscription);
      } else if (session.user.role === "STUDENT") {
        void getStudentProfile(session.user.id, session.user.id, "student")
          .then((prof) => {
            setStudentProfile(prof);
            if (session.user.trainerId) {
              void getAuthUserById(session.user.trainerId).then((trainer) => {
                if (trainer?.name) setTrainerName(trainer.name);
              });
            }
          })
          .catch(() => {});
      }
    }
  }, [session?.user]);

  const handleSave = async () => {
    if (!session?.user) return;
    if (!name.trim()) {
      Alert.alert("Campo Obrigatório", "Informe seu nome completo.");
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile(session.user.id, {
        name: name.trim(),
        phone: phone.trim(),
        avatar: avatar || undefined,
      });
      await refreshSession();
      setSuccessMsg(true);
      setTimeout(() => setSuccessMsg(false), 3000);
      Alert.alert("Sucesso", "Perfil atualizado com sucesso!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao atualizar perfil.";
      Alert.alert("Erro", msg);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Sair da Conta", "Deseja encerrar sua sessão?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Sair",
        style: "destructive",
        onPress: async () => {
          await signOut("Logout pelo perfil de conta.");
          router.replace("/login");
        },
      },
    ]);
  };

  const handlePickAvatar = async () => {
    Alert.alert(
      "Foto de Perfil",
      "Escolha como deseja atualizar sua foto de perfil:",
      [
        {
          text: "Tirar Foto (Câmera)",
          onPress: async () => {
            const result = await captureImageFromCamera({
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.85,
            });
            if (result && !result.canceled && result.assets && result.assets[0]) {
              setAvatar(result.assets[0].uri);
            }
          },
        },
        {
          text: "Escolher da Galeria",
          onPress: async () => {
            const result = await pickImageFromGallery({
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.85,
            });
            if (result && !result.canceled && result.assets && result.assets[0]) {
              setAvatar(result.assets[0].uri);
            }
          },
        },
        avatar
          ? {
              text: "Remover Foto (Usar Iniciais)",
              style: "destructive",
              onPress: () => setAvatar(null),
            }
          : { text: "Cancelar", style: "cancel" },
        { text: "Cancelar", style: "cancel" },
      ].filter(Boolean) as never
    );
  };

  const handleChangePassword = async () => {
    if (!session?.user) return;
    if (!currentPassword.trim()) {
      Alert.alert("Campo Obrigatório", "Informe sua senha atual.");
      return;
    }
    if (!newPassword.trim()) {
      Alert.alert("Campo Obrigatório", "Informe a nova senha.");
      return;
    }
    if (newPassword.trim().length < 6) {
      Alert.alert("Senha Curta", "A nova senha deve possuir pelo menos 6 caracteres.");
      return;
    }
    if (newPassword.trim() !== confirmNewPassword.trim()) {
      Alert.alert("Senhas Não Conferem", "A confirmação da nova senha não confere.");
      return;
    }

    setChangingPassword(true);
    try {
      const res = await changeUserPassword(session.user.id, currentPassword, newPassword);
      Alert.alert("Sucesso", res.message || "Senha alterada com sucesso!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao alterar senha.";
      Alert.alert("Erro ao Alterar Senha", msg);
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeleteAccount = () => {
    if (!session?.user) return;

    Alert.alert(
      "Excluir Minha Conta Definitivamente",
      "Atenção: Todos os seus treinos, histórico de avaliações e dados pessoais serão permanentemente deletados dos nossos servidores conforme a LGPD. Esta ação é irreversível.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Excluir Definitivamente",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              const result = await deleteUserAccount(
                session.user.id,
                "Exclusão solicitada pelo titular na tela de perfil."
              );
              Alert.alert("Conta Excluída", result.message, [
                {
                  text: "OK",
                  onPress: () => router.replace("/login"),
                },
              ]);
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : "Erro ao excluir conta.";
              Alert.alert("Falha", msg);
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  const role = session?.user.role;
  const isTrainer = role === "TRAINER";

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["left", "right", "bottom"]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* CABEÇALHO PADRONIZADO */}
      <StandardScreenHeader
        title="Meu Perfil"
        onBack={() => router.back()}
        actions={[
          {
            icon: "log-out-outline",
            onPress: handleLogout,
            color: "#EF4444",
            accessibilityLabel: "Sair",
          },
        ]}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: translateYAnim }],
            }}
          >
            {/* HERO */}
            <View style={[styles.heroCard, { backgroundColor: brandColor }]}>
              <Text style={styles.heroEyebrow}>{isTrainer ? "CONTA DO PERSONAL" : "MINHA CONTA"}</Text>
              <View style={styles.heroAvatarWrap}>
                <View style={styles.heroAvatarRing}>
                  <UserAvatar uri={avatar} name={name} size={96} />
                </View>
                <TouchableOpacity
                  style={[styles.heroCameraBtn, { borderColor: brandColor }]}
                  onPress={handlePickAvatar}
                  activeOpacity={0.75}
                  accessibilityLabel="Editar foto"
                >
                  <Ionicons name="camera" size={16} color={brandColor} />
                </TouchableOpacity>
              </View>
              <Text style={styles.heroName} numberOfLines={2}>{name || "Usuário"}</Text>
              <Text style={styles.heroEmail} numberOfLines={1}>{email || "usuario@dragoncorp.app"}</Text>
              <View style={styles.heroPills}>
                <View style={styles.heroPill}>
                  <Ionicons name={isTrainer ? "barbell-outline" : "person-outline"} size={12} color="#FFFFFF" />
                  <Text style={styles.heroPillText}>{isTrainer ? "Personal trainer" : "Aluno"}</Text>
                </View>
                {isTrainer && subscription ? (
                  <View style={styles.heroPill}>
                    <Ionicons name="sparkles" size={12} color="#FFFFFF" />
                    <Text style={styles.heroPillText}>{subscription.plan === "PRO" ? "Plano Pro" : "Plano Free"}</Text>
                  </View>
                ) : null}
              </View>
              <TouchableOpacity style={styles.heroPhotoBtn} onPress={handlePickAvatar} activeOpacity={0.75}>
                <Ionicons name="image-outline" size={16} color="#FFFFFF" />
                <Text style={styles.heroPhotoBtnText}>Trocar foto</Text>
              </TouchableOpacity>
            </View>

            {successMsg ? (
              <View style={styles.successBanner}>
                <Ionicons name="checkmark-circle" size={16} color="#10B981" style={{ marginRight: 6 }} />
                <Text style={styles.successBannerText}>Perfil atualizado com sucesso!</Text>
              </View>
            ) : null}

            <AccountGroup title="Dados pessoais">
              <AccountField
                color={brandColor}
                icon="person-outline"
                label="Nome completo"
                value={name}
                onChangeText={setName}
                onFocus={() => setFocusedField("name")}
                onBlur={() => setFocusedField(null)}
                focused={focusedField === "name"}
                placeholder="Nome Completo"
              />
              {cpf ? (
                <AccountField color={brandColor} icon="card-outline" label="CPF" value={cpf} locked placeholder="CPF" />
              ) : null}
            </AccountGroup>

            <AccountGroup title="Contato" footer="O e-mail é seu login e não pode ser alterado aqui.">
              <AccountField
                color={brandColor}
                icon="call-outline"
                label="Telefone / WhatsApp"
                value={phone}
                onChangeText={setPhone}
                onFocus={() => setFocusedField("phone")}
                onBlur={() => setFocusedField(null)}
                focused={focusedField === "phone"}
                placeholder="Telefone / WhatsApp"
                keyboardType="phone-pad"
              />
              <AccountField color={brandColor} icon="mail-outline" label="E-mail" value={email} locked placeholder="E-mail principal" />
            </AccountGroup>

            {!isTrainer ? (
              <AccountGroup title="Meu acompanhamento">
                <AccountInfoRow color={brandColor} icon="barbell-outline" label="Personal" value={trainerName} />
                <AccountInfoRow
                  color={brandColor}
                  icon="pulse-outline"
                  label="Matrícula"
                  value={studentProfile?.status ? studentProfile.status.charAt(0).toUpperCase() + studentProfile.status.slice(1) : "Ativo"}
                  valueColor="#10B981"
                />
                <AccountInfoRow
                  color={brandColor}
                  icon="calendar-outline"
                  label="Início"
                  value={
                    studentProfile?.followUp?.startedAt
                      ? new Date(studentProfile.followUp.startedAt).toLocaleDateString("pt-BR")
                      : "Em andamento"
                  }
                />
              </AccountGroup>
            ) : null}

            <AccountGroup title="Senha e segurança" footer="A nova senha precisa ter no mínimo 6 caracteres.">
              {([
                ["currentPassword", "lock-closed-outline", "Senha atual", currentPassword, setCurrentPassword, showCurrentPassword, setShowCurrentPassword, "Ver senha atual"],
                ["newPassword", "key-outline", "Nova senha", newPassword, setNewPassword, showNewPassword, setShowNewPassword, "Ver nova senha"],
                ["confirmNewPassword", "shield-checkmark-outline", "Confirmar nova senha", confirmNewPassword, setConfirmNewPassword, showConfirmPassword, setShowConfirmPassword, "Ver confirmação de senha"],
              ] as const).map(([key, icon, label, value, setValue, shown, setShown, a11y]) => (
                <AccountField
                  key={key}
                  color={brandColor}
                  icon={icon}
                  label={label}
                  value={value}
                  onChangeText={setValue}
                  onFocus={() => setFocusedField(key)}
                  onBlur={() => setFocusedField(null)}
                  focused={focusedField === key}
                  placeholder="••••••"
                  secureTextEntry={!shown}
                  autoCapitalize="none"
                  trailing={
                    <TouchableOpacity onPress={() => setShown(!shown)} style={{ padding: 6 }} accessibilityLabel={a11y}>
                      <Ionicons name={shown ? "eye-off-outline" : "eye-outline"} size={18} color={theme.textMuted} />
                    </TouchableOpacity>
                  }
                />
              ))}
              <TouchableOpacity
                style={[styles.passwordAction, changingPassword && { opacity: 0.6 }]}
                onPress={handleChangePassword}
                disabled={changingPassword}
                activeOpacity={0.75}
              >
                {changingPassword ? (
                  <ActivityIndicator color={brandColor} size="small" />
                ) : (
                  <>
                    <Text style={[styles.passwordActionText, { color: brandColor }]}>Atualizar minha senha</Text>
                    <Ionicons name="arrow-forward" size={16} color={brandColor} />
                  </>
                )}
              </TouchableOpacity>
            </AccountGroup>

            <AccountGroup title="Privacidade e ajuda">
              <AccountNavRow color={brandColor} icon="shield-checkmark-outline" title="Política de Privacidade" subtitle="Conformidade LGPD e proteção de dados" onPress={() => router.push("/privacy-policy")} />
              <AccountNavRow color={brandColor} icon="document-text-outline" title="Termos de Uso" subtitle="Diretrizes e licença de uso DragonCorp" onPress={() => router.push("/terms-of-use")} />
              <AccountNavRow color={brandColor} icon="help-circle-outline" title="Ajuda e Suporte" subtitle="Dúvidas frequentes, chamados e contato" onPress={() => router.push("/support" as never)} />
              {isTrainer ? (
                <AccountNavRow color={brandColor} icon="card-outline" title="Minha Assinatura" subtitle="Gerenciar plano Pro, recibos e alunos" onPress={() => router.push("/subscription")} />
              ) : null}
            </AccountGroup>

            <AccountGroup
              title="Zona de exclusão"
              footer="Ao excluir sua conta, seus dados pessoais, histórico de treinos e avaliações serão permanentemente apagados dos servidores (LGPD / Diretriz Apple 5.1.1(v))."
            >
              <TouchableOpacity
                style={[styles.deleteRow, deleting && { opacity: 0.6 }]}
                onPress={handleDeleteAccount}
                disabled={deleting}
                activeOpacity={0.75}
              >
                {deleting ? (
                  <ActivityIndicator color="#EF4444" size="small" />
                ) : (
                  <>
                    <Ionicons name="trash-outline" size={16} color="#EF4444" />
                    <Text style={styles.deleteRowText}>Excluir minha conta definitivamente</Text>
                  </>
                )}
              </TouchableOpacity>
            </AccountGroup>
          </Animated.View>
        </ScrollView>

        <View style={[styles.saveBar, { backgroundColor: theme.background, borderTopColor: theme.cardBorder }]}>
          <TouchableOpacity
            style={[styles.saveBarButton, { backgroundColor: brandColor }, saving && { opacity: 0.6 }]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.75}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-sharp" size={18} color="#FFFFFF" />
                <Text style={styles.saveBarText}>Salvar alterações</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroCard: { borderRadius: 22, padding: 20, alignItems: "center" },
  heroEyebrow: { alignSelf: "flex-start", color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  heroAvatarWrap: { marginTop: 10, marginBottom: 14 },
  heroAvatarRing: { borderWidth: 3, borderColor: "#FFFFFF", borderRadius: 999, padding: 3 },
  heroCameraBtn: {
    position: "absolute",
    right: 0,
    bottom: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  heroName: { color: "#FFFFFF", fontSize: 24, fontWeight: "800", textAlign: "center" },
  heroEmail: { color: "rgba(255,255,255,0.75)", fontSize: 13, fontWeight: "600", marginTop: 4 },
  heroPills: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6, marginTop: 12 },
  heroPill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,255,255,0.18)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  heroPillText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  heroPhotoBtn: {
    marginTop: 16,
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 14,
    paddingVertical: 12,
  },
  heroPhotoBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  passwordAction: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16 },
  passwordActionText: { fontSize: 15, fontWeight: "800" },
  deleteRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16 },
  deleteRowText: { color: "#EF4444", fontSize: 15, fontWeight: "700" },
  saveBar: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth },
  saveBarButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 16, paddingVertical: 15 },
  saveBarText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  safeArea: {
    flex: 1,
    backgroundColor: "#000000",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#141417",
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#161616",
    borderWidth: 1,
    borderColor: "#262626",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitleBlock: {
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.2,
  },
  logoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#161616",
    borderWidth: 1,
    borderColor: "#262626",
    alignItems: "center",
    justifyContent: "center",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 36,
  },
  identityCard: {
    backgroundColor: "#101013",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#202025",
    padding: 22,
    alignItems: "center",
    marginBottom: 18,
  },
  avatarWrap: {
    position: "relative",
    marginBottom: 12,
  },
  cameraBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#D62828",
    borderWidth: 2,
    borderColor: "#101013",
    alignItems: "center",
    justifyContent: "center",
  },
  profileNameText: {
    fontSize: 18,
    fontWeight: "800",
    color: "#FFFFFF",
    marginBottom: 3,
  },
  profileEmailText: {
    fontSize: 13,
    color: "#8E8E93",
    marginBottom: 14,
  },
  badgesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#18181D",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#2B2B32",
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.3,
  },
  planPill: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  planPillFree: {
    backgroundColor: "#062013",
    borderColor: "#10B981",
  },
  planPillPro: {
    backgroundColor: "#201704",
    borderColor: "#F59E0B",
  },
  planPillText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  sectionCard: {
    backgroundColor: "#101013",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#202025",
    padding: 18,
    marginBottom: 18,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
    marginBottom: 14,
    letterSpacing: 0.2,
  },
  pillInput: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#141418",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#24242A",
    paddingHorizontal: 15,
    height: 48,
    marginBottom: 11,
  },
  pillInputFocused: {
    borderColor: "#D62828",
    backgroundColor: "#18181E",
  },
  pillInputDisabled: {
    backgroundColor: "#0D0D10",
    borderColor: "#1A1A20",
  },
  pillIconWrap: {
    width: 24,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 13.5,
    paddingVertical: 0,
  },
  infoRowBlock: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  infoRowLabel: {
    fontSize: 11,
    fontWeight: "600",
    marginBottom: 2,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  infoRowValue: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  secondaryActionButton: {
    flexDirection: "row",
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
    backgroundColor: "transparent",
  },
  secondaryActionText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  primaryCtaButton: {
    flexDirection: "row",
    height: 48,
    borderRadius: 24,
    backgroundColor: "#D62828",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  primaryCtaText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.3,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  successBannerText: {
    fontSize: 12,
    color: "#10B981",
    fontWeight: "600",
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#1A1A20",
  },
  navRowIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#18181D",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  navRowTextCol: {
    flex: 1,
  },
  navRowTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
    marginBottom: 2,
  },
  navRowSub: {
    fontSize: 11,
    color: "#71717A",
  },
  dangerCard: {
    backgroundColor: "#140707",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#381212",
    padding: 18,
    marginBottom: 10,
  },
  dangerHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  dangerTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#EF4444",
  },
  dangerText: {
    fontSize: 12,
    color: "#A1A1AA",
    lineHeight: 17,
    marginBottom: 14,
  },
  dangerButton: {
    flexDirection: "row",
    height: 44,
    borderRadius: 22,
    backgroundColor: "#1F0A0A",
    borderWidth: 1,
    borderColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
  },
  dangerButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#EF4444",
  },
});
