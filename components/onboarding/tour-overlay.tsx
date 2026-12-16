import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  findNodeHandle,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import {
  measureTourTarget,
  onTourCompleted,
  onTourTargetsChanged,
  scrollTourTargetIntoView,
  onboarding,
  useOnboarding,
  useOnboardingBlocked,
  type TargetRect,
  type TourTargetNode,
} from "./onboarding-store";

const PAD = 6;
const CARD_MAX = 360;
const GAP = 12;
const SCRIM = "rgba(4,4,6,0.74)";
const TARGET_WAIT_MS = 1500;
const STEP_MOVE_MS = 280;

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => alive && setReduce(value))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

function haptic(kind: "step" | "done") {
  if (Platform.OS === "web") return;
  const run = kind === "done"
    ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    : Haptics.selectionAsync();
  run.catch(() => undefined);
}

/**
 * Camada do tutorial: escurece a tela, recorta o alvo real (spotlight com contorno
 * vermelho) e mostra o balão. O recorte deixa o toque passar para o alvo real.
 */
export function TourOverlay({ accent }: { accent: string }) {
  const snap = useOnboarding();
  const blocked = useOnboardingBlocked();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [measured, setMeasured] = useState<{ key: string | null; rect: TargetRect | null; resolved: boolean }>({
    key: null,
    rect: null,
    resolved: false,
  });
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const [cardH, setCardH] = useState(200);
  const [done, setDone] = useState<string | null>(null);
  const layerRef = useRef<TourTargetNode>(null);
  const cardRef = useRef<TourTargetNode>(null);
  const [fade] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(8));

  const step = snap.activeStep;
  const tour = snap.activeTour;
  const stepIndex = snap.active?.stepIndex ?? 0;
  const stepKey = tour && step ? `${tour.id}:${step.id}` : null;
  const current = measured.key === stepKey ? measured : null;
  // Enquanto o alvo do passo novo é localizado, o balão fica na posição anterior
  // (mesmo tour) e depois desliza até o novo alvo — sem sumir entre passos.
  const previous = !current && tour && measured.key?.startsWith(`${tour.id}:`) && measured.resolved ? measured : null;
  const rect = step?.target ? current?.rect ?? previous?.rect ?? null : null;
  const resolved = step ? (!step.target || Boolean(current?.resolved) || Boolean(previous)) : false;

  const geo = computeGeometry(rect, origin, width, height, cardH);
  const [anim] = useState(() => ({
    top: new Animated.Value(0),
    left: new Animated.Value(0),
    hx: new Animated.Value(0),
    hy: new Animated.Value(0),
    hw: new Animated.Value(0),
    hh: new Animated.Value(0),
  }));
  const placedFor = useRef<string | null>(null);
  const fadedFor = useRef<string | null>(null);

  // Mede o alvo: espera ele montar (até 1,5 s) e acompanha mudanças de layout.
  useEffect(() => {
    if (!step || !step.target || !stepKey) return;
    let alive = true;
    let started = Date.now();
    let scrolled = false;
    const isTab = step.target.startsWith("tab.");
    const measure = async () => {
      layerRef.current?.measureInWindow((x: number, y: number) => alive && setOrigin({ x: x || 0, y: y || 0 }));
      const next = await measureTourTarget(step.target!);
      if (!alive) return;
      // Alvo fora (ou escondido atrás da barra de abas): rola uma vez até ele e espera assentar.
      const bottomLimit = isTab ? height : height - 96;
      const fully =
        next &&
        next.y >= 0 &&
        next.y + Math.min(next.height, height * 0.6) <= bottomLimit &&
        next.x >= 0 &&
        next.x + Math.min(next.width, width * 0.8) <= width;
      if (next && !fully && !scrolled) {
        scrolled = scrollTourTargetIntoView(step.target!, snap.screen, height, !reduceMotion, width);
        if (scrolled) {
          started = Date.now();
          return;
        }
      }
      const visible = next && next.y + next.height > 0 && next.y < height && next.x < width;
      if (visible) {
        setMeasured((prev) =>
          prev.key === stepKey &&
          prev.rect &&
          Math.abs(prev.rect.x - next.x) < 1 &&
          Math.abs(prev.rect.y - next.y) < 1 &&
          prev.rect.width === next.width &&
          prev.rect.height === next.height
            ? prev
            : { key: stepKey, rect: next, resolved: true }
        );
      } else if (Date.now() - started > TARGET_WAIT_MS) {
        setMeasured((prev) => (prev.key === stepKey && prev.resolved && !prev.rect ? prev : { key: stepKey, rect: null, resolved: true }));
      }
    };
    void measure();
    const timer = setInterval(measure, 250);
    const off = onTourTargetsChanged(() => void measure());
    return () => {
      alive = false;
      clearInterval(timer);
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey, step, width, height]);

  // Posição do balão e do recorte: salta na 1ª exibição do tour; nas trocas de passo
  // desliza em ~280 ms (0 ms com "reduzir movimento").
  const tourId = tour?.id ?? null;
  const visibleNow = Boolean(tourId && resolved && !blocked);
  useEffect(() => {
    if (!visibleNow) {
      placedFor.current = null;
      return;
    }
    const targets: [Animated.Value, number][] = [
      [anim.top, geo.cardTop],
      [anim.left, geo.cardLeft],
      [anim.hx, geo.hole?.x ?? 0],
      [anim.hy, geo.hole?.y ?? 0],
      [anim.hw, geo.hole?.w ?? 0],
      [anim.hh, geo.hole?.h ?? 0],
    ];
    if (placedFor.current !== tourId || reduceMotion) {
      targets.forEach(([v, to]) => v.setValue(to));
      placedFor.current = tourId;
      return;
    }
    Animated.parallel(
      targets.map(([v, to]) =>
        Animated.timing(v, { toValue: to, duration: STEP_MOVE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false })
      )
    ).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleNow, tourId, geo.cardTop, geo.cardLeft, geo.hole?.x, geo.hole?.y, geo.hole?.w, geo.hole?.h, reduceMotion]);

  // Entrada suave só quando o tour aparece; nas trocas de passo o balão continua na tela.
  // Háptico e leitor de tela a cada passo.
  useEffect(() => {
    if (!stepKey || !resolved || !step || blocked || !tour) {
      fadedFor.current = null;
      return;
    }
    if (fadedFor.current !== tour.id) {
      fadedFor.current = tour.id;
      const duration = reduceMotion ? 0 : 260;
      fade.setValue(reduceMotion ? 1 : 0);
      lift.setValue(reduceMotion ? 0 : 8);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }),
        Animated.timing(lift, { toValue: 0, duration, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }),
      ]).start();
    }
    haptic("step");
    AccessibilityInfo.announceForAccessibility(`${step.title}. ${step.body}`);
    if (Platform.OS === "web") {
      // web: foco no balão para leitor de tela/teclado
      (cardRef.current as unknown as { focus?: () => void } | null)?.focus?.();
    } else {
      const node = cardRef.current ? findNodeHandle(cardRef.current) : null;
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey, resolved, blocked]);

  // Feedback de conclusão.
  useEffect(
    () =>
      onTourCompleted(() => {
        haptic("done");
        AccessibilityInfo.announceForAccessibility("Tutorial concluído");
        setDone("Tutorial concluído");
      }),
    []
  );
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), 1800);
    return () => clearTimeout(t);
  }, [done]);

  if (!tour || !step || !resolved || blocked) {
    return done ? <DoneToast label={done} accent={accent} /> : null;
  }

  const total = tour.steps.length;
  const isLast = stepIndex >= total - 1;
  const waitsAction = step.advanceOn === "action";
  const hole = geo.hole;
  const cardWidth = geo.cardWidth;

  return (
    <View ref={layerRef} style={styles.layer} collapsable={false}>
      {hole ? (
        <>
          <Animated.View style={[styles.scrim, { top: 0, left: 0, right: 0, height: anim.hy }]} />
          <Animated.View style={[styles.scrim, { top: Animated.add(anim.hy, anim.hh), left: 0, right: 0, bottom: 0 }]} />
          <Animated.View style={[styles.scrim, { top: anim.hy, left: 0, width: anim.hx, height: anim.hh }]} />
          <Animated.View style={[styles.scrim, { top: anim.hy, left: Animated.add(anim.hx, anim.hw), right: 0, height: anim.hh }]} />
          <Animated.View
            testID="tour-ring"
            style={[styles.ring, { top: anim.hy, left: anim.hx, width: anim.hw, height: anim.hh, borderColor: accent }]}
          />
        </>
      ) : (
        <View style={[styles.scrim, StyleSheet.absoluteFill]} />
      )}

      <Animated.View
        ref={cardRef}
        testID="tour-card"
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (Math.abs(h - cardH) > 2) setCardH(h);
        }}
        accessible={false}
        accessibilityViewIsModal
        accessibilityLiveRegion="polite"
        style={[
          styles.card,
          {
            width: cardWidth,
            left: anim.left,
            top: anim.top,
            opacity: fade,
            transform: [{ translateY: lift }],
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <Text style={[styles.eyebrow, { color: accent }]} accessibilityLabel={`Passo ${stepIndex + 1} de ${total}`}>
            {String(stepIndex + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
          </Text>
          <Pressable
            onPress={() => onboarding.pause()}
            accessibilityRole="button"
            accessibilityLabel="Pausar tutorial"
            accessibilityHint="Você pode continuar depois pela central de tutoriais no Perfil"
            hitSlop={10}
            style={styles.iconBtn}
          >
            <Ionicons name="pause" size={14} color="rgba(255,255,255,0.7)" />
          </Pressable>
        </View>

        <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {tour.steps.map((s, i) => (
            <View key={s.id} style={[styles.progressDot, { backgroundColor: i <= stepIndex ? accent : "rgba(255,255,255,0.14)" }]} />
          ))}
        </View>

        <StepText key={stepKey} reduceMotion={reduceMotion}>
          <Text style={styles.title} accessibilityRole="header">
            {step.title}
          </Text>
          <Text style={styles.body}>{step.body}</Text>
        </StepText>
        {waitsAction && step.actionHint ? (
          <View style={styles.hintRow}>
            <Ionicons name="hand-left-outline" size={14} color={accent} />
            <Text style={styles.hint}>{step.actionHint}</Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Pressable onPress={() => onboarding.skip()} accessibilityRole="button" accessibilityLabel="Pular tutorial" hitSlop={8}>
            <Text style={styles.skip}>Pular</Text>
          </Pressable>
          <View style={styles.actionsRight}>
            {stepIndex > 0 ? (
              <Pressable
                onPress={() => onboarding.prev()}
                accessibilityRole="button"
                accessibilityLabel="Passo anterior"
                style={styles.secondaryBtn}
              >
                <Ionicons name="chevron-back" size={16} color="#FFFFFF" />
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => onboarding.next()}
              accessibilityRole="button"
              accessibilityLabel={isLast ? "Concluir tutorial" : waitsAction ? "Avançar sem fazer a ação" : "Próximo passo"}
              style={[styles.primaryBtn, waitsAction ? styles.primaryGhost : { backgroundColor: accent }]}
            >
              <Text style={styles.primaryText}>{isLast ? "Concluir" : waitsAction ? "Avançar" : "Próximo"}</Text>
            </Pressable>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

/** Recorte e posição do balão (lado com espaço; nunca sai da janela). */
function computeGeometry(
  rect: TargetRect | null,
  origin: { x: number; y: number },
  width: number,
  height: number,
  cardH: number
) {
  const cardWidth = Math.min(CARD_MAX, width - 32);
  const hole = rect
    ? (() => {
        const x = Math.max(2, rect.x - origin.x - PAD);
        const y = Math.max(2, rect.y - origin.y - PAD);
        const right = Math.min(width - 2, rect.x - origin.x + rect.width + PAD);
        const bottom = Math.min(height - 2, rect.y - origin.y + rect.height + PAD);
        return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
      })()
    : null;
  let cardTop = Math.max(12, (height - cardH) / 2);
  if (hole) {
    const spaceBelow = height - (hole.y + hole.h) - GAP - 12;
    const spaceAbove = hole.y - GAP - 12;
    const maxTop = Math.max(12, height - cardH - 12);
    if (spaceBelow >= cardH || (spaceBelow >= spaceAbove && spaceAbove < cardH)) {
      cardTop = Math.min(hole.y + hole.h + GAP, maxTop);
    } else {
      cardTop = Math.max(12, hole.y - GAP - cardH);
    }
  }
  const cardLeft = hole
    ? Math.min(Math.max(16, hole.x + hole.w / 2 - cardWidth / 2), width - cardWidth - 16)
    : (width - cardWidth) / 2;
  return { hole, cardWidth, cardTop, cardLeft };
}

/** Texto do passo: realce curto na troca (sem movimento com "reduzir movimento"). */
function StepText({ children, reduceMotion }: { children: React.ReactNode; reduceMotion: boolean }) {
  const [opacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0.35));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== "web" }).start();
  }, [opacity, reduceMotion]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

function DoneToast({ label, accent }: { label: string; accent: string }) {
  return (
    <View style={styles.toastWrap}>
      <View style={styles.toast} accessibilityLiveRegion="polite">
        <Ionicons name="checkmark-circle" size={18} color={accent} />
        <Text style={styles.toastText}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { position: "absolute", backgroundColor: SCRIM },
  layer: { ...StyleSheet.absoluteFill, pointerEvents: "box-none" },
  ring: { position: "absolute", borderWidth: 1.5, borderRadius: 14, pointerEvents: "none" },
  card: {
    position: "absolute",
    backgroundColor: "#0E0E10",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    padding: 18,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  eyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 1.4 },
  iconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  progress: { flexDirection: "row", gap: 4, marginTop: 10, marginBottom: 14 },
  progressDot: { flex: 1, height: 3, borderRadius: 2 },
  title: { color: "#FFFFFF", fontSize: 18, fontWeight: "800", letterSpacing: -0.2 },
  body: { color: "rgba(255,255,255,0.72)", fontSize: 14, lineHeight: 20, marginTop: 6 },
  hintRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  hint: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18 },
  actionsRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  skip: { color: "rgba(255,255,255,0.55)", fontSize: 13, fontWeight: "700", paddingVertical: 8 },
  secondaryBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  primaryBtn: { height: 40, paddingHorizontal: 18, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  primaryGhost: { borderWidth: 1, borderColor: "rgba(255,255,255,0.22)" },
  primaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  toastWrap: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "flex-start", paddingTop: 64, pointerEvents: "none" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#0E0E10",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  toastText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
});
