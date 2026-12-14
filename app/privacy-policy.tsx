import { Ionicons } from "@expo/vector-icons";
import React, { useRef } from "react";
import { useResponsiveLayout } from "@/constants/responsive";
import {
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StandardScreenHeader } from "@/components/StandardScreenHeader";
import { HomeReveal } from "@/components/home-motion";
import { IconTile, type AppTheme } from "@/components/internal/ui";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useTrainerBranding } from "@/hooks/use-trainer-branding";

const SECTIONS = [
  "Compromisso",
  "Dados coletados",
  "Compartilhamento",
  "Segurança",
  "Seus direitos",
  "Exclusão de conta",
  "Contato (DPO)",
];

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function PolicySection({
  n,
  title,
  icon,
  accent,
  theme,
  onLayout,
  children,
}: {
  n: number;
  title: string;
  icon: IconName;
  accent: string;
  theme: AppTheme;
  onLayout: (y: number) => void;
  children: React.ReactNode;
}) {
  return (
    <View
      onLayout={(e) => onLayout(e.nativeEvent.layout.y)}
      style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
    >
      <View style={styles.sectionHead}>
        <IconTile name={icon} color={accent} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.sectionEyebrow, { color: accent }]}>SEÇÃO {n}</Text>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

export default function PrivacyPolicyScreen() {
  const { theme, isDark } = useAppTheme();
  const { primaryColor } = useTrainerBranding();
  const accent = primaryColor || theme.primary;
  const layout = useResponsiveLayout();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<number[]>([]);

  const jumpTo = (idx: number) => {
    const y = offsets.current[idx];
    if (typeof y === "number") scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      <StandardScreenHeader title="Política de Privacidade" subtitle="Última atualização: Agosto de 2026" />

      <ScrollView
        ref={scrollRef}
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: layout.horizontalPadding }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.readColumn}>
        <HomeReveal index={0}>
          <View style={[styles.hero, { backgroundColor: accent }]}>
            <Text style={styles.heroEyebrow}>DOCUMENTO LEGAL · LGPD</Text>
            <Text style={styles.heroTitle}>Como cuidamos dos seus dados</Text>
            <View style={styles.heroMetaRow}>
              <View style={styles.heroBlock}>
                <Text style={styles.heroCap}>ATUALIZADA EM</Text>
                <Text style={styles.heroVal}>Agosto de 2026</Text>
              </View>
              <View style={styles.heroBlock}>
                <Text style={styles.heroCap}>SEÇÕES</Text>
                <Text style={styles.heroVal}>{SECTIONS.length}</Text>
              </View>
            </View>
          </View>
        </HomeReveal>

        <HomeReveal index={1}>
          <View style={[styles.complianceBadge, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <IconTile name="shield-checkmark" color={accent} />
            <Text style={[styles.complianceBadgeText, { color: theme.textSecondary }]}>
              {Platform.OS === "ios"
                ? "Conformidade com a LGPD (Lei nº 13.709/2018) e Diretrizes Apple App Store"
                : "Conformidade com a LGPD (Lei nº 13.709/2018) e Diretrizes Google Play Store"}
            </Text>
          </View>

          <View style={[styles.indexCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <Text style={[styles.indexTitle, { color: theme.textMuted }]}>NESTA PÁGINA</Text>
            {SECTIONS.map((label, idx) => (
              <TouchableOpacity
                key={label}
                style={[styles.indexRow, idx > 0 && { borderTopWidth: 1, borderTopColor: theme.cardBorder }]}
                onPress={() => jumpTo(idx)}
                activeOpacity={0.75}
                accessibilityRole="link"
                accessibilityLabel={`Ir para seção ${idx + 1}: ${label}`}
              >
                <Text style={[styles.indexNum, { color: accent }]}>{String(idx + 1).padStart(2, "0")}</Text>
                <Text style={[styles.indexLabel, { color: theme.text }]}>{label}</Text>
                <Ionicons name="chevron-forward" size={15} color={theme.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        </HomeReveal>

        <PolicySection n={1} title="Compromisso com a Privacidade" icon="heart-outline" accent={accent} theme={theme} onLayout={(y) => (offsets.current[0] = y)}>
          <Text style={[styles.paragraph, { color: theme.textSecondary }]}>
            A plataforma <Text style={[styles.boldText, { color: theme.text }]}>DragonCorp</Text> tem o compromisso inegociável
            de proteger a sua privacidade e os seus dados pessoais. Esta política descreve de forma
            transparente como coletamos, tratamos, armazenamos e protegemos as informações de
            Personal Trainers e Alunos.
          </Text>
        </PolicySection>

        {/* DADOS COLETADOS */}
        <PolicySection n={2} title="Dados Coletados" icon="document-text-outline" accent={accent} theme={theme} onLayout={(y) => (offsets.current[1] = y)}>
          <Text style={[styles.paragraph, { color: theme.textSecondary }]}>
            Para garantir a entrega de treinos personalizados, acompanhamento físico e segurança dos
            exercícios, coletamos apenas os dados estritamente necessários:
          </Text>

          <View style={styles.bulletItem}>
            <Ionicons name="person-outline" size={16} color={accent} style={styles.bulletIcon} />
            <Text style={[styles.bulletText, { color: theme.textSecondary }]}>
              <Text style={[styles.boldText, { color: theme.text }]}>Dados Cadastrais:</Text> Nome completo, e-mail, telefone,
              data de nascimento, foto de perfil e credenciais de acesso.
            </Text>
          </View>

          <View style={styles.bulletItem}>
            <Ionicons name="fitness-outline" size={16} color={accent} style={styles.bulletIcon} />
            <Text style={[styles.bulletText, { color: theme.textSecondary }]}>
              <Text style={[styles.boldText, { color: theme.text }]}>Dados de Saúde e Avaliação:</Text> Peso corporal, altura,
              dobras cutâneas, perímetros, fotos de postura corporal (com consentimento explícito),
              histórico de lesões e respostas de anamnese.
            </Text>
          </View>

          <View style={styles.bulletItem}>
            <Ionicons name="barbell-outline" size={16} color={accent} style={styles.bulletIcon} />
            <Text style={[styles.bulletText, { color: theme.textSecondary }]}>
              <Text style={[styles.boldText, { color: theme.text }]}>Dados de Treino:</Text> Cargas utilizadas, séries,
              repetições executadas, relatos de cansaço ou dor (Escala RPE) e frequência semanal.
            </Text>
          </View>

          <View style={styles.bulletItem}>
            <Ionicons name="water-outline" size={16} color={accent} style={styles.bulletIcon} />
            <Text style={[styles.bulletText, { color: theme.textSecondary }]}>
              <Text style={[styles.boldText, { color: theme.text }]}>Dados de Hidratação:</Text> Registros de consumo diário de
              água para metas metabólicas recomendadas.
            </Text>
          </View>
        </PolicySection>

        {/* COMPARTILHAMENTO */}
        <PolicySection n={3} title="Finalidade e Compartilhamento" icon="share-social-outline" accent={accent} theme={theme} onLayout={(y) => (offsets.current[2] = y)}>
          <Text style={[styles.paragraph, { color: theme.textSecondary }]}>
            Os dados do aluno são compartilhados <Text style={[styles.boldText, { color: theme.text }]}>exclusivamente</Text> com
            o seu Personal Trainer responsável para fins de prescrição de treino e segurança física.
          </Text>
          <Text style={[styles.paragraph, { color: theme.textSecondary }]}>
            O DragonCorp <Text style={[styles.highlightText, { color: accent }]}>nunca vende, aluga ou cede</Text> seus dados
            ou histórico para terceiros, anunciantes ou seguradoras.
          </Text>
        </PolicySection>

        {/* SEGURANÇA */}
        <PolicySection n={4} title="Segurança e Armazenamento" icon="lock-closed-outline" accent={accent} theme={theme} onLayout={(y) => (offsets.current[3] = y)}>
          <Text style={[styles.paragraph, { color: theme.textSecondary }]}>
            Todos os dados em trânsito são criptografados através de protocolos TLS/SSL de alta
            segurança. Fotos de avaliação física possuem controle de consentimento individual e
            armazenamento criptografado.
          </Text>
        </PolicySection>

        {/* DIREITOS LGPD */}
        <PolicySection n={5} title="Seus Direitos (LGPD)" icon="person-circle-outline" accent={accent} theme={theme} onLayout={(y) => (offsets.current[4] = y)}>
          <Text style={[styles.paragraph, { color: theme.textSecondary }]}>
            Você possui pleno controle sobre seus dados e pode a qualquer momento:
          </Text>
          <Text style={[styles.bulletListText, { color: theme.textSecondary }]}>• Acessar seus dados e histórico completo;</Text>
          <Text style={[styles.bulletListText, { color: theme.textSecondary }]}>• Corrigir dados incompletos ou desatualizados;</Text>
          <Text style={[styles.bulletListText, { color: theme.textSecondary }]}>• Solicitar a exclusão definitiva da sua conta e dados;</Text>
          <Text style={[styles.bulletListText, { color: theme.textSecondary }]}>• Revogar consentimento para fotos de avaliação postural.</Text>
        </PolicySection>

        {/* EXCLUSÃO DE CONTA */}
        <PolicySection n={6} title="Exclusão de Conta e Retenção" icon="trash-outline" accent={accent} theme={theme} onLayout={(y) => (offsets.current[5] = y)}>
          <Text style={[styles.paragraph, { color: theme.textSecondary }]}>
            {Platform.OS === "ios"
              ? "Em conformidade com as diretrizes da Apple App Store, você pode solicitar a exclusão permanente da sua conta a qualquer momento diretamente no menu do aplicativo. Após a confirmação, todos os seus dados cadastrais e registros privados serão removidos definitivamente."
              : "Em conformidade com as exigências do Google Play, você pode solicitar a exclusão permanente da sua conta a qualquer momento diretamente no menu do aplicativo. Após a confirmação, todos os seus dados cadastrais e registros privados serão removidos definitivamente."}
          </Text>
        </PolicySection>

        {/* CONTATO DPO */}
        <PolicySection n={7} title="Canal do Encarregado de Dados (DPO)" icon="mail-outline" accent={accent} theme={theme} onLayout={(y) => (offsets.current[6] = y)}>
          <Text style={[styles.paragraph, { color: theme.textSecondary }]}>
            Para dúvidas ou exercício dos seus direitos de privacidade, entre em contato com nosso
            Encarregado de Proteção de Dados:
          </Text>
          <View style={[styles.contactBox, { backgroundColor: theme.cardSecondary }]}>
            <Ionicons name="mail-outline" size={16} color={accent} />
            <Text style={[styles.contactText, { color: theme.text }]}>privacidade@dragoncorp.app</Text>
          </View>
        </PolicySection>

        <View style={styles.footerNote}>
          <Text style={[styles.footerNoteText, { color: theme.textMuted }]}>
            DragonCorp • Versão 1.0.0 • Todos os direitos reservados.
          </Text>
        </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollView: { flex: 1 },
  scrollContent: { paddingTop: 12, paddingBottom: 48 },
  readColumn: { width: "100%", maxWidth: 680, alignSelf: "center" },
  hero: { borderRadius: 22, padding: 20, marginBottom: 14 },
  heroEyebrow: { color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  heroTitle: { color: "#fff", fontSize: 26, fontWeight: "800", letterSpacing: -0.6, lineHeight: 31, marginTop: 8 },
  heroMetaRow: { flexDirection: "row", gap: 8, marginTop: 18 },
  heroBlock: { flex: 1, backgroundColor: "#0E0E0E", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  heroCap: { color: "rgba(255,255,255,0.6)", fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
  heroVal: { color: "#fff", fontSize: 15, fontWeight: "800", marginTop: 3 },
  complianceBadge: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 18, padding: 14, marginBottom: 14, gap: 12 },
  complianceBadgeText: { flex: 1, fontSize: 13, lineHeight: 19, fontWeight: "600" },
  indexCard: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4, marginBottom: 14 },
  indexTitle: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, marginBottom: 4 },
  indexRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46 },
  indexNum: { fontSize: 13, fontWeight: "800", width: 22, fontVariant: ["tabular-nums"] },
  indexLabel: { flex: 1, fontSize: 15, fontWeight: "600" },
  sectionCard: { borderWidth: 1, borderRadius: 20, padding: 18, marginBottom: 14 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  sectionEyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  sectionTitle: { fontSize: 17, fontWeight: "800", letterSpacing: -0.2, marginTop: 2 },
  paragraph: { fontSize: 15, lineHeight: 24, marginBottom: 12 },
  boldText: { fontWeight: "700" },
  highlightText: { fontWeight: "800" },
  bulletItem: { flexDirection: "row", alignItems: "flex-start", marginTop: 10, gap: 10 },
  bulletIcon: { marginTop: 4 },
  bulletText: { flex: 1, fontSize: 15, lineHeight: 23 },
  bulletListText: { fontSize: 15, lineHeight: 26, paddingLeft: 4 },
  contactBox: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, height: 46, borderRadius: 12, gap: 10, marginTop: 4, alignSelf: "flex-start" },
  contactText: { fontSize: 14, fontWeight: "700" },
  footerNote: { alignItems: "center", paddingVertical: 20 },
  footerNoteText: { fontSize: 12 },
});
