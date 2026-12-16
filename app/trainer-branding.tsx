import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BrandPreview } from "@/components/branding/brand-preview";
import { HomeReveal } from "@/components/home-motion";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { getBestTextColor } from "@/services/color-contrast-utils";
import { pickImageFromGallery } from "@/services/media-picker-service";
import { BRANDING_COLOR_PRESETS } from "@/services/trainer-branding-store";
import {
  DEFAULT_BRAND_HEX,
  getContrastWarning,
  normalizeBrandHex,
} from "@/services/trainer-branding-sync";

const PALETTE = [
  ...BRANDING_COLOR_PRESETS.map((p) => ({ name: p.name, hex: p.hex })),
  { name: "Grafite", hex: "#475569" },
  { name: "Vinho", hex: "#9F1239" },
];

function notify(title: string, message: string) {
  if (Platform.OS === "web") {
    // eslint-disable-next-line no-alert
    if (typeof window !== "undefined") window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export default function TrainerBrandingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme } = useAppTheme();
  const { branding, loading, updateBranding, restoreDefaultBranding } = useTrainerBranding();

  const [businessName, setBusinessName] = useState("");
  const [color, setColor] = useState(DEFAULT_BRAND_HEX);
  const [hexInput, setHexInput] = useState(DEFAULT_BRAND_HEX);
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (loading) return;
    setBusinessName(branding.businessName || "DragonCorp");
    setColor(branding.primaryColor || DEFAULT_BRAND_HEX);
    setHexInput(branding.primaryColor || DEFAULT_BRAND_HEX);
    setLogoUri(branding.customLogoUrl || null);
  }, [loading, branding.businessName, branding.primaryColor, branding.customLogoUrl]);

  const hexValid = normalizeBrandHex(hexInput) !== null;
  const warning = hexValid ? getContrastWarning(color) : "Código HEX inválido. Use o formato #RRGGBB.";
  const onColor = getBestTextColor(color);
  const logoSource = useMemo(
    () => (logoUri ? { uri: logoUri } : require("@/assets/images/logotipo-principal.png")),
    [logoUri]
  );
  const dirty =
    color !== branding.primaryColor ||
    businessName.trim() !== (branding.businessName || "DragonCorp") ||
    (logoUri || null) !== (branding.customLogoUrl || null);

  const selectColor = (hex: string) => {
    const n = normalizeBrandHex(hex);
    if (!n) return;
    setColor(n);
    setHexInput(n);
  };

  const onHexChange = (text: string) => {
    const value = text.startsWith("#") ? text : `#${text}`;
    setHexInput(value.slice(0, 7).toUpperCase());
    const n = normalizeBrandHex(value);
    if (n && value.replace("#", "").length === 6) setColor(n);
  };

  const pickLogo = async () => {
    try {
      const result = await pickImageFromGallery({ allowsEditing: true, quality: 0.9 });
      if (result && !result.canceled && result.assets?.length) setLogoUri(result.assets[0].uri);
    } catch {
      notify("Erro", "Não foi possível selecionar a logomarca.");
    }
  };

  const save = async () => {
    if (!hexValid) {
      notify("Cor inválida", "Digite um HEX no formato #RRGGBB.");
      return;
    }
    setSaving(true);
    try {
      await updateBranding({
        businessName: businessName.trim() || "DragonCorp",
        primaryColor: color,
        customLogoUrl: logoUri,
        logoPresetId: logoUri ? "" : "default",
      });
      notify("Identidade salva", "Seus alunos verão a nova cor ao abrir o app.");
    } catch {
      notify("Erro", "Não foi possível salvar a identidade.");
    } finally {
      setSaving(false);
    }
  };

  const restore = async () => {
    setSaving(true);
    try {
      const r = await restoreDefaultBranding();
      setBusinessName(r.businessName);
      selectColor(r.primaryColor);
      setLogoUri(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <StandardScreenHeader
        title="Identidade da consultoria"
        subtitle="Cor e marca que seus alunos veem"
        showBack
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/" as any))}
        brandColor={color}
      />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={color} />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
        >
          <HomeReveal index={0}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>PRÉVIA DO APP DO ALUNO</Text>
            <BrandPreview
              color={color}
              onColor={onColor}
              businessName={businessName}
              logoSource={logoSource}
              theme={theme}
            />
          </HomeReveal>

          <HomeReveal index={1}>
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>Cor principal</Text>
              <View style={styles.palette}>
                {PALETTE.map((p) => {
                  const active = p.hex === color;
                  return (
                    <Pressable
                      key={p.hex}
                      onPress={() => selectColor(p.hex)}
                      accessibilityRole="button"
                      accessibilityLabel={`Cor ${p.name}`}
                      accessibilityState={{ selected: active }}
                      style={[styles.swatchRing, { borderColor: active ? theme.text : "transparent" }]}
                    >
                      <View style={[styles.swatch, { backgroundColor: p.hex }]}>
                        {active ? <Ionicons name="checkmark" size={18} color={getBestTextColor(p.hex)} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <View style={[styles.hexRow, { borderColor: hexValid ? theme.cardBorder : "#EF4444", backgroundColor: theme.cardSecondary }]}>
                <View style={[styles.hexDot, { backgroundColor: hexValid ? color : "transparent", borderColor: theme.cardBorder }]} />
                <TextInput
                  value={hexInput}
                  onChangeText={onHexChange}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={7}
                  placeholder="#RRGGBB"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.hexInput, { color: theme.text }]}
                  accessibilityLabel="Código HEX da cor"
                />
              </View>
              {warning ? (
                <View style={[styles.warning, { backgroundColor: "#F59E0B1F" }]}>
                  <Ionicons name="alert-circle-outline" size={16} color="#F59E0B" />
                  <Text style={[styles.warningText, { color: theme.text }]}>{warning}</Text>
                </View>
              ) : null}
            </View>
          </HomeReveal>

          <HomeReveal index={2}>
            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <Text style={[styles.cardTitle, { color: theme.text }]}>Nome da consultoria</Text>
              <TextInput
                value={businessName}
                onChangeText={setBusinessName}
                maxLength={40}
                placeholder="Ex.: Studio Performance"
                placeholderTextColor={theme.textSecondary}
                style={[styles.input, { color: theme.text, borderColor: theme.cardBorder, backgroundColor: theme.cardSecondary }]}
              />
              <Text style={[styles.cardTitle, { color: theme.text, marginTop: 6 }]}>Logo</Text>
              <View style={styles.logoRow}>
                <View style={[styles.logoBox, { borderColor: theme.cardBorder, backgroundColor: theme.cardSecondary }]}>
                  <Image source={logoSource as any} style={styles.logoImg} contentFit="contain" />
                </View>
                <Pressable
                  onPress={pickLogo}
                  style={[styles.pillBtn, { backgroundColor: `${color}1F`, borderColor: `${color}55` }]}
                  accessibilityRole="button"
                >
                  <Ionicons name="image-outline" size={16} color={color} />
                  <Text style={[styles.pillBtnText, { color }]}>{logoUri ? "Trocar logo" : "Enviar logo"}</Text>
                </Pressable>
                {logoUri ? (
                  <Pressable onPress={() => setLogoUri(null)} accessibilityRole="button" accessibilityLabel="Remover logo">
                    <Text style={[styles.link, { color: theme.textSecondary }]}>Remover</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </HomeReveal>

          <HomeReveal index={3}>
            <Pressable
              onPress={save}
              disabled={saving || !hexValid}
              style={[styles.primary, { backgroundColor: color, opacity: saving || !hexValid ? 0.6 : 1 }]}
              accessibilityRole="button"
            >
              {saving ? (
                <ActivityIndicator color={onColor} />
              ) : (
                <Text style={[styles.primaryText, { color: onColor }]}>{dirty ? "Salvar" : "Salvo"}</Text>
              )}
            </Pressable>
            <Pressable
              onPress={restore}
              disabled={saving}
              style={[styles.secondary, { borderColor: theme.cardBorder }]}
              accessibilityRole="button"
            >
              <Text style={[styles.secondaryText, { color: theme.text }]}>Restaurar padrão</Text>
            </Pressable>
          </HomeReveal>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 14 },
  label: { fontSize: 11, fontWeight: "800", letterSpacing: 1, marginBottom: 8 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 15, fontWeight: "800" },
  palette: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatchRing: { borderWidth: 2, borderRadius: 999, padding: 3 },
  swatch: { width: 38, height: 38, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  hexRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
  hexDot: { width: 20, height: 20, borderRadius: 999, borderWidth: 1 },
  hexInput: { flex: 1, height: 46, fontSize: 15, fontWeight: "700", letterSpacing: 1 },
  warning: { flexDirection: "row", gap: 8, borderRadius: 14, padding: 10, alignItems: "flex-start" },
  warningText: { flex: 1, fontSize: 12, lineHeight: 17 },
  input: { height: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, fontSize: 15, fontWeight: "600" },
  logoRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  logoBox: { width: 56, height: 56, borderRadius: 18, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  logoImg: { width: 40, height: 40 },
  pillBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9 },
  pillBtnText: { fontSize: 13, fontWeight: "800" },
  link: { fontSize: 13, fontWeight: "700" },
  primary: { height: 52, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  primaryText: { fontSize: 16, fontWeight: "900" },
  secondary: { height: 48, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center", marginTop: 10 },
  secondaryText: { fontSize: 14, fontWeight: "800" },
});
