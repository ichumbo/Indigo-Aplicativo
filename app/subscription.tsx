import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useCurrentSession } from "@/hooks/use-current-session";
import { useResponsiveLayout } from "@/constants/responsive";
import { space } from "@/constants/design";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import {
  cancelSubscription,
  getStoreProducts,
  getSubscriptionForUser,
  purchaseSubscriptionFlow,
  restorePurchases,
  syncUserSubscriptionOnLaunch,
  StoreProductInfo,
  SubscriptionRecord,
} from "@/services/subscription-service";
import {
  OFFICIAL_STORE_PRODUCTS,
  isSubscriptionStatusActive,
  resolveStoreProductId,
} from "@/services/subscription-store-config";

export default function SubscriptionScreen() {
  const router = useRouter();
  const { session } = useCurrentSession();
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const brandColor = primaryColor || "#D90000";
  const layout = useResponsiveLayout();
  const isNarrowScreen = layout.width < 360;

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [products, setProducts] = useState<StoreProductInfo[]>([]);

  const userId = session?.user?.id || "trainer-demo-id";
  const isStudent = session?.user?.role === "STUDENT" || (session?.user as any)?.role === "student";

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sub, prods] = await Promise.all([
        syncUserSubscriptionOnLaunch(userId),
        getStoreProducts(),
      ]);
      setSubscription(sub);
      setProducts(prods);
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void loadData();
    });
    return () => listener.remove();
  }, [loadData]);

  const handlePurchase = async (productId: string, planName: string) => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const provider = Platform.OS === "ios" ? "apple" : "google";
      const resolvedSku = resolveStoreProductId(productId, provider);
      const isAnnual =
        planName.toLowerCase().includes("anual") ||
        planName.toLowerCase().includes("annual") ||
        productId.toLowerCase().includes("anual") ||
        productId.toLowerCase().includes("annual");

      const selectedProduct =
        products.find((p) => p.productId === productId) ||
        products.find((p) => p.productId === resolvedSku) ||
        products.find((p) => (isAnnual ? p.billingPeriod === "annual" : p.billingPeriod === "monthly"));

      const result = await purchaseSubscriptionFlow({
        userId,
        productId: resolvedSku,
        offerToken: selectedProduct?.offerToken,
      });

      if (result.status === "CANCELLED") {
        // Usuário cancelou: não altera nada
        return;
      }

      if (result.status === "PENDING") {
        Alert.alert(
          "Pagamento em processamento",
          result.message || "Seu pagamento está sendo processado. O acesso será liberado após a confirmação."
        );
        return;
      }

      if (result.success && result.status === "PURCHASED") {
        if (result.subscription) {
          setSubscription(result.subscription);
        }
        Alert.alert(
          "Assinatura ativada com sucesso.",
          `Parabéns! Sua assinatura ${planName} está ativa. Agora você pode cadastrar alunos ilimitados e aproveitar todo o poder do app!`
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Não foi possível concluir sua assinatura. Tente novamente.";
      Alert.alert("Não foi possível concluir sua assinatura", msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRestore = async () => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      const res = await restorePurchases(userId);
      if (res.restored && res.subscription) {
        setSubscription(res.subscription);
      }
      Alert.alert("Restauração de Compras", res.message);
    } catch {
      Alert.alert("Erro", "Não foi possível restaurar as compras.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleManage = () => {
    Alert.alert(
      "Gerenciar Assinatura",
      Platform.OS === "ios"
        ? "Para gerenciar sua forma de pagamento ou plano, você será redirecionado para a App Store."
        : "Para gerenciar sua forma de pagamento ou plano, você será redirecionado para a Google Play.",
      [
        { text: "Fechar", style: "cancel" },
        {
          text: "Abrir Loja",
          onPress: () => {
            const url =
              Platform.OS === "ios"
                ? "https://apps.apple.com/account/subscriptions"
                : "https://play.google.com/store/account/subscriptions";
            Linking.openURL(url).catch(() => undefined);
          },
        },
      ]
    );
  };

  const handleCancel = () => {
    if (Platform.OS === "ios") {
      handleManage();
      return;
    }
    Alert.alert(
      "Cancelar Renovação",
      "Deseja cancelar a renovação automática da sua assinatura?\n\nSeus alunos, treinos e dados continuam 100% salvos e você terá acesso até o fim do período atual.",
      [
        { text: "Manter Plano", style: "cancel" },
        {
          text: "Confirmar Cancelamento",
          style: "destructive",
          onPress: async () => {
            setActionLoading(true);
            try {
              const updated = await cancelSubscription(userId);
              setSubscription(updated);
              Alert.alert(
                "Renovação Cancelada",
                "Seu plano permanecerá ativo até a data de expiração sem cobranças futuras."
              );
            } catch {
              Alert.alert("Erro", "Não foi possível cancelar.");
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
  };

  const formatExpiresDate = (dateStr: string | null) => {
    if (!dateStr) return "Sem vencimento (Plano Gratuito)";
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const isPro = subscription?.plan === "PRO";
  const isActive = subscription ? isSubscriptionStatusActive(subscription.status) : false;

  const annualProduct = products.find((p) => p.billingPeriod === "annual") || {
    productId: OFFICIAL_STORE_PRODUCTS.annual.id,
    title: OFFICIAL_STORE_PRODUCTS.annual.title,
    price: OFFICIAL_STORE_PRODUCTS.annual.referencePrice,
    currency: OFFICIAL_STORE_PRODUCTS.annual.currency,
    localizedPrice: OFFICIAL_STORE_PRODUCTS.annual.localizedPrice,
    billingPeriod: "annual" as const,
  };

  const monthlyProduct = products.find((p) => p.billingPeriod === "monthly") || {
    productId: OFFICIAL_STORE_PRODUCTS.monthly.id,
    title: OFFICIAL_STORE_PRODUCTS.monthly.title,
    price: OFFICIAL_STORE_PRODUCTS.monthly.referencePrice,
    currency: OFFICIAL_STORE_PRODUCTS.monthly.currency,
    localizedPrice: OFFICIAL_STORE_PRODUCTS.monthly.localizedPrice,
    billingPeriod: "monthly" as const,
  };

  const annualMonthlyEquivalent =
    annualProduct.price > 0
      ? (annualProduct.price / 12).toLocaleString("pt-BR", {
          style: "currency",
          currency: annualProduct.currency || "BRL",
        })
      : "R$ 16,65";

  const cleanAnnualTitle = useMemo(() => {
    if (!annualProduct.title) return "Plano Pro Anual";
    return annualProduct.title.replace(/\s*\([^)]*\)/g, "").trim() || "Plano Pro Anual";
  }, [annualProduct.title]);

  const cleanMonthlyTitle = useMemo(() => {
    if (!monthlyProduct.title) return "Plano Pro Mensal";
    return monthlyProduct.title.replace(/\s*\([^)]*\)/g, "").trim() || "Plano Pro Mensal";
  }, [monthlyProduct.title]);

  const monthlyFormattedPrice = useMemo(() => {
    if (typeof monthlyProduct.price === "number" && monthlyProduct.price > 0) {
      return monthlyProduct.price.toLocaleString("pt-BR", {
        style: "currency",
        currency: monthlyProduct.currency || "BRL",
      });
    }
    const clean = (monthlyProduct.localizedPrice || "").replace(/\/mês|\/mes/gi, "").trim();
    return clean || "R$ 19,90";
  }, [monthlyProduct.price, monthlyProduct.currency, monthlyProduct.localizedPrice]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* CABEÇALHO PADRONIZADO */}
      <StandardScreenHeader
        title="Assinatura PRO"
        onBack={() => router.back()}
        actions={[
          {
            ...(isNarrowScreen ? { icon: "refresh" as const } : { label: "Restaurar" }),
            onPress: handleRestore,
            disabled: actionLoading,
            accessibilityLabel: "Restaurar Compras",
          },
        ]}
      />

      {isStudent ? (
        <View style={[styles.centerContainer, { paddingHorizontal: 24 }]}>
          <View
            style={[
              styles.currentStatusCard,
              {
                backgroundColor: theme.cardSecondary,
                borderColor: theme.cardBorder,
                padding: 24,
                alignItems: "center",
                flexDirection: "column",
              },
            ]}
          >
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: "rgba(217, 0, 0, 0.15)",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 16,
              }}
            >
              <Ionicons name="school" size={32} color="#D90000" />
            </View>
            <Text
              style={{
                fontSize: 18,
                fontWeight: "800",
                color: theme.text,
                marginBottom: 8,
                textAlign: "center",
              }}
            >
              Acesso de Aluno DragonCorp
            </Text>
            <Text
              style={{
                fontSize: 14,
                color: theme.textSecondary,
                lineHeight: 22,
                textAlign: "center",
                marginBottom: 24,
              }}
            >
              Os planos e assinaturas DragonCorp são destinados exclusivamente aos Personal Trainers.
              {"\n\n"}
              O seu acesso completo aos treinos, prescrições, avaliações físicas e evolução é concedido automaticamente pela consultoria do seu treinador. Alunos não realizam contratação de assinaturas.
            </Text>
            <TouchableOpacity
              style={[
                styles.primaryActionButton,
                { backgroundColor: theme.primary, width: "100%" },
              ]}
              onPress={() => router.back()}
              activeOpacity={0.8}
            >
              <Text style={styles.primaryActionButtonText}>Voltar para o Início</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#D90000" />
        </View>
      ) : products.length === 0 ? (
        <View style={styles.centerContainer}>
          <Text style={{ color: "#FFFFFF", textAlign: "center", marginBottom: 16 }}>
            Não foi possível carregar os planos da loja. Verifique sua conexão e tente novamente.
          </Text>
          <TouchableOpacity onPress={loadData} accessibilityRole="button">
            <Text style={{ color: brandColor }}>Tentar novamente</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleRestore} disabled={actionLoading} accessibilityRole="button">
            <Text style={{ color: "#FFFFFF", marginTop: 20 }}>Restaurar Compras</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* HERO SECTION DE ALTO IMPACTO */}
          <View style={styles.heroSection}>
            <View style={styles.heroBadge}>
              <Ionicons name="sparkles" size={13} color="#D90000" style={{ marginRight: 6 }} />
              <Text style={styles.heroBadgeText}>DRAGONCORP PRO ACCESS</Text>
            </View>

            <Text style={styles.heroTitle}>Escale sua Consultoria sem Limites</Text>
            <Text style={styles.heroSubtitle}>
              Desbloqueie ferramentas profissionais de alta performance, inteligência artificial integrada e liberte seu potencial.
            </Text>
          </View>

          {/* GRID DE RECURSOS EM DESTAQUE (2x2 OBSIDIAN CARDS) */}
          <View style={styles.featuresGrid}>
            <View style={styles.featureCard}>
              <View style={styles.featureIconWrap}>
                <Ionicons name="people" size={18} color="#D90000" />
              </View>
              <Text style={styles.featureCardTitle}>Alunos Ilimitados</Text>
              <Text style={styles.featureCardDesc}>Cadastre e prescreva sem nenhuma trava de quantidade</Text>
            </View>

            <View style={styles.featureCard}>
              <View style={styles.featureIconWrap}>
                <Ionicons name="flash" size={18} color="#D90000" />
              </View>
              <Text style={styles.featureCardTitle}>Assistente IA 24/7</Text>
              <Text style={styles.featureCardDesc}>Criação ágil de treinos e análises automáticas</Text>
            </View>

            <View style={styles.featureCard}>
              <View style={styles.featureIconWrap}>
                <Ionicons name="analytics" size={18} color="#D90000" />
              </View>
              <Text style={styles.featureCardTitle}>Avaliações Físicas</Text>
              <Text style={styles.featureCardDesc}>Bioimpedância, dobras, postural e gráficos 1RM</Text>
            </View>

            <View style={styles.featureCard}>
              <View style={styles.featureIconWrap}>
                <Ionicons name="color-palette" size={18} color="#D90000" />
              </View>
              <Text style={styles.featureCardTitle}>Marca Própria</Text>
              <Text style={styles.featureCardDesc}>Seu logo e identidade visual personalizada para o aluno</Text>
            </View>
          </View>

          {/* STATUS DO PLANO ATUAL */}
          <View style={styles.currentStatusCard}>
            <View style={styles.currentStatusLeft}>
              <Text style={styles.currentStatusLabel}>STATUS ATUAL</Text>
              <Text style={styles.currentStatusTitle}>
                {isPro ? "Plano PRO Ativo" : "Plano Gratuito (1 Aluno)"}
              </Text>
              <Text style={styles.currentStatusSub}>
                {isPro
                  ? `Vence em: ${formatExpiresDate(subscription?.expiresAt || null)}`
                  : "Limite de 1 aluno ativo atingido"}
              </Text>
            </View>

            <View
              style={[
                styles.statusTag,
                isPro ? styles.statusTagPro : styles.statusTagFree,
              ]}
            >
              <Text
                style={[
                  styles.statusTagText,
                  isPro ? styles.statusTagTextPro : styles.statusTagTextFree,
                ]}
              >
                {isPro ? "PRO" : "FREE"}
              </Text>
            </View>
          </View>

          {/* SELETOR DE PLANOS */}
          <Text style={styles.sectionHeaderTitle}>Escolha seu plano de assinatura</Text>

          {/* ================================================================
              PLANO ANUAL (MELHOR ESCOLHA - DESTAQUE PRINCIPAL)
          ================================================================ */}
          <View style={styles.annualCardContainer}>
            <View style={[styles.bestChoicePill, { backgroundColor: brandColor }]}>
              <Ionicons name="flame" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
              <Text style={styles.bestChoicePillText}>MELHOR ESCOLHA • 2 MESES GRÁTIS</Text>
            </View>

            <View style={[styles.annualCard, { borderColor: brandColor }]}>
              <View style={[styles.cardHeaderRow, isNarrowScreen && styles.cardHeaderRowStacked]}>
                <View style={[styles.planHeaderLeft, isNarrowScreen && styles.planHeaderLeftStacked]}>
                  <Text
                    style={styles.planHeadline}
                    numberOfLines={2}
                  >
                    {cleanAnnualTitle}
                  </Text>
                  <Text style={[styles.planSubTag, { color: brandColor }]}>
                    Economize com cobrança anual
                  </Text>
                </View>

                <View style={[styles.pricingStack, isNarrowScreen && styles.pricingStackStacked]}>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceBig}>{annualMonthlyEquivalent}</Text>
                    <Text style={styles.pricePerMonth}>/mês</Text>
                  </View>
                </View>
              </View>

              <View style={styles.planBilledRow}>
                <Ionicons name="checkmark-circle" size={15} color={brandColor} />
                <Text style={styles.planBilledText}>
                  {annualProduct.localizedPrice} cobrados anualmente (12 meses de acesso)
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.primaryActionButton, { backgroundColor: brandColor }]}
                onPress={() => handlePurchase(annualProduct.productId, "Anual")}
                disabled={actionLoading}
                activeOpacity={0.8}
              >
                {actionLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="flash" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                    <Text style={styles.primaryActionButtonText}>Assinar Plano Anual</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* ================================================================
              PLANO MENSAL
          ================================================================ */}
          <View style={styles.monthlyCard}>
            <View style={[styles.cardHeaderRow, isNarrowScreen && styles.cardHeaderRowStacked]}>
              <View style={[styles.planHeaderLeft, isNarrowScreen && styles.planHeaderLeftStacked]}>
                <Text
                  style={styles.planHeadline}
                  numberOfLines={2}
                >
                  {cleanMonthlyTitle}
                </Text>
                <Text style={styles.planSubTagMuted}>Flexibilidade total</Text>
              </View>

              <View style={[styles.pricingStack, isNarrowScreen && styles.pricingStackStacked]}>
                <View style={styles.priceRow}>
                  <Text style={styles.priceBig}>{monthlyFormattedPrice}</Text>
                  <Text style={styles.pricePerMonth}>/mês</Text>
                </View>
              </View>
            </View>

            <View style={styles.planBilledRow}>
              <Ionicons name="shield-checkmark" size={15} color="#777777" />
              <Text style={styles.planBilledTextMuted}>
                Cobrança mensal com cancelamento a qualquer momento
              </Text>
            </View>

            <TouchableOpacity
              style={styles.secondaryActionButton}
              onPress={() => handlePurchase(monthlyProduct.productId, "Mensal")}
              disabled={actionLoading}
              activeOpacity={0.8}
            >
              <Text style={styles.secondaryActionButtonText}>Assinar Plano Mensal</Text>
            </TouchableOpacity>
          </View>

          {/* BOTÕES DE GERENCIAMENTO (SE JÁ FOR PRO) */}
          {isPro && (
            <View style={styles.manageSection}>
              <TouchableOpacity
                style={styles.manageButton}
                onPress={handleManage}
                activeOpacity={0.8}
              >
                <Ionicons name="settings-outline" size={16} color="#AAAAAA" style={{ marginRight: 8 }} />
                <Text style={styles.manageButtonText}>Gerenciar Assinatura na Loja</Text>
              </TouchableOpacity>

              {isActive && (
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={handleCancel}
                  activeOpacity={0.8}
                >
                  <Text style={styles.cancelButtonText}>Cancelar Renovação Automática</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* RODAPÉ DE CONFIANÇA & DIRETRIZES */}
          <View style={styles.trustFooter}>
            <View style={styles.trustRow}>
              <Ionicons name="lock-closed" size={13} color="#777777" style={{ marginRight: 6 }} />
              <Text style={styles.trustText}>
                {Platform.OS === "ios"
                  ? "Pagamento 100% seguro via App Store"
                  : "Pagamento 100% seguro via Google Play"}
              </Text>
            </View>
            <Text style={styles.disclaimerText}>
              {Platform.OS === "ios"
                ? "A assinatura renova automaticamente, a menos que seja cancelada até 24 horas antes do final do ciclo nos Ajustes da sua conta Apple. Seus dados e treinos permanecem seguros e preservados."
                : "A assinatura renova automaticamente, a menos que seja cancelada até 24 horas antes do final do ciclo no Google Play. Seus dados e treinos permanecem seguros e preservados."}
            </Text>

            <View style={styles.legalLinksRow}>
              <TouchableOpacity onPress={() => router.push("/terms-of-use")}>
                <Text style={styles.legalLinkText}>Termos de Uso</Text>
              </TouchableOpacity>
              <Text style={styles.legalDot}>•</Text>
              <TouchableOpacity onPress={() => router.push("/privacy-policy")}>
                <Text style={styles.legalLinkText}>Privacidade</Text>
              </TouchableOpacity>
              <Text style={styles.legalDot}>•</Text>
              {Platform.OS === "ios" && (
                <>
                  <TouchableOpacity onPress={() => Linking.openURL("https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")}>
                    <Text style={styles.legalLinkText}>EULA (Apple)</Text>
                  </TouchableOpacity>
                  <Text style={styles.legalDot}>•</Text>
                </>
              )}
              <TouchableOpacity onPress={handleRestore}>
                <Text style={styles.legalLinkText}>Restaurar Compras</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0A0A0A",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#1A1A1A",
    backgroundColor: "#0A0A0A",
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  restoreHeaderButton: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  restoreHeaderButtonText: {
    fontSize: 12,
    fontWeight: "700",
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0A0A0A",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
    maxWidth: 680,
    alignSelf: "center",
    width: "100%",
  },

  // HERO SECTION
  heroSection: {
    alignItems: "center",
    paddingVertical: 12,
    marginBottom: 16,
  },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#141414",
    borderWidth: 1,
    borderColor: "rgba(217, 0, 0, 0.4)",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 12,
  },
  heroBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "900",
    textAlign: "center",
    letterSpacing: -0.4,
    marginBottom: 8,
    paddingHorizontal: 8,
  },
  heroSubtitle: {
    color: "#888888",
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    paddingHorizontal: 12,
  },

  // FEATURES GRID 2x2
  featuresGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 20,
  },
  featureCard: {
    width: "48.2%",
    backgroundColor: "#141414",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#202020",
    padding: 12,
  },
  featureIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#1C1C1C",
    borderWidth: 1,
    borderColor: "#2A2A2A",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  featureCardTitle: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 3,
  },
  featureCardDesc: {
    color: "#777777",
    fontSize: 11,
    lineHeight: 15,
  },

  // CURRENT STATUS CARD
  currentStatusCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#121212",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#202020",
    padding: 14,
    marginBottom: 24,
  },
  currentStatusLeft: {
    flex: 1,
  },
  currentStatusLabel: {
    color: "#666666",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 3,
  },
  currentStatusTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 2,
  },
  currentStatusSub: {
    color: "#888888",
    fontSize: 12,
  },
  statusTag: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusTagPro: {
    backgroundColor: "#142618",
    borderWidth: 1,
    borderColor: "#1E5429",
  },
  statusTagFree: {
    backgroundColor: "#1E1E1E",
    borderWidth: 1,
    borderColor: "#2C2C2C",
  },
  statusTagText: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.6,
  },
  statusTagTextPro: {
    color: "#00E676",
  },
  statusTagTextFree: {
    color: "#AAAAAA",
  },

  // SECTION HEADER
  sectionHeaderTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 14,
    letterSpacing: 0.1,
  },

  // PLANO ANUAL
  annualCardContainer: {
    position: "relative",
    paddingTop: 12,
    marginBottom: 16,
  },
  bestChoicePill: {
    position: "absolute",
    top: 0,
    left: 18,
    backgroundColor: "#D90000",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    zIndex: 10,
  },
  bestChoicePillText: {
    color: "#FFFFFF",
    fontSize: 10.5,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  annualCard: {
    backgroundColor: "#141414",
    borderRadius: 18,
    borderWidth: 1.6,
    borderColor: "#D90000",
    padding: 18,
    paddingTop: 20,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  cardHeaderRowStacked: {
    flexDirection: "column",
    gap: space.sm,
  },
  planHeaderLeftStacked: {
    flex: 0,
    paddingRight: 0,
  },
  pricingStackStacked: {
    alignItems: "flex-start",
  },
  planHeaderLeft: {
    flex: 1,
    paddingRight: 4,
  },
  planHeadline: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.3,
    lineHeight: 22,
  },
  planSubTag: {
    color: "#D90000",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  planSubTagMuted: {
    color: "#888888",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  pricingStack: {
    alignItems: "flex-end",
    flexShrink: 0,
    paddingTop: 1,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  priceBig: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  pricePerMonth: {
    color: "#888888",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 2,
  },
  planBilledRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1C1C1E",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 16,
    gap: 8,
  },
  planBilledText: {
    flex: 1,
    color: "#CCCCCC",
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16,
  },
  planBilledTextMuted: {
    flex: 1,
    color: "#888888",
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16,
  },
  primaryActionButton: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#D90000",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryActionButtonText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "800",
    letterSpacing: 0.2,
  },

  // PLANO MENSAL
  monthlyCard: {
    backgroundColor: "#121212",
    borderRadius: 18,
    borderWidth: 1.2,
    borderColor: "#242424",
    padding: 18,
    marginBottom: 20,
  },
  secondaryActionButton: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#1A1A1A",
    borderWidth: 1,
    borderColor: "#2E2E2E",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  secondaryActionButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },

  // GERENCIAR / CANCELAR
  manageSection: {
    marginTop: 10,
    marginBottom: 16,
    gap: 8,
  },
  manageButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    backgroundColor: "#141414",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#242424",
  },
  manageButtonText: {
    color: "#AAAAAA",
    fontSize: 13,
    fontWeight: "700",
  },
  cancelButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
  },
  cancelButtonText: {
    color: "#FF5252",
    fontSize: 12.5,
    fontWeight: "600",
  },

  // RODAPÉ
  trustFooter: {
    alignItems: "center",
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#1A1A1A",
  },
  trustRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  trustText: {
    color: "#888888",
    fontSize: 12,
    fontWeight: "600",
  },
  disclaimerText: {
    color: "#555555",
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    marginBottom: 14,
    paddingHorizontal: 8,
  },
  legalLinksRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  legalLinkText: {
    color: "#777777",
    fontSize: 12,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
  legalDot: {
    color: "#444444",
  },
});
