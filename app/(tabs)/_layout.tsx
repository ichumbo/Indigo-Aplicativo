import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs, useLocalSearchParams, useNavigation, usePathname, useRouter, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppRole,
  canAccessRoute,
  getDefaultPathForRole,
  getHomeRouteForRole,
  getRolePermissions,
  logDeniedRoute,
} from '@/services/auth-store';
import { useResponsiveLayout } from '@/constants/responsive';
import { getUnreadFeedbackCount, getUnreadNotificationCount } from '@/services/feedback-store';
import { getUnreadChatCountForUser } from '@/services/chat-store';
import { useCurrentSession } from '@/hooks/use-current-session';
import { useTrainerBranding } from '@/hooks/use-trainer-branding';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useStudentReminders } from '@/hooks/use-student-reminders';
import { OnboardingHost } from '@/components/onboarding/onboarding-host';
import { notifyOnboarding } from '@/components/onboarding/onboarding-store';
import { TourTarget } from '@/components/onboarding/tour-target';

// 🎨 Dimensões da TabBar
const TAB_SIZES = {
  tabHeight: 64,
  tabRadius: 18,
  iconSize: 22,
};

type TabItem = {
  name: string;
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
  badge?: number;
};

export default function TabsContainer() {
  const [feedbackBadge, setFeedbackBadge] = useState(0);
  const [messageBadge, setMessageBadge] = useState(0);
  const insets = useSafeAreaInsets();
  const layout = useResponsiveLayout();
  const router = useRouter();
  const params = useLocalSearchParams<{ studentId?: string }>();
  const { session, loadingSession } = useCurrentSession();
  const { primaryColor } = useTrainerBranding();
  const { theme: appTheme, isDark } = useAppTheme();
  const pathname = usePathname();
  const sessionUserId = session?.user.id;
  const role = session?.user.role;
  // O layout das abas continua montado embaixo das telas do Stack raiz
  // (/student-diet, /account-profile...). Só aplicar a guarda quando as abas
  // são a rota ativa; senão um pathname externo fora da lista de papéis desmonta
  // o <Tabs> via <Redirect>, perdendo o histórico e o "voltar" cai na Home.
  const segments = useSegments();
  const insideTabs = segments[0] === '(tabs)';
  const routeAllowed = session ? !insideTabs || canAccessRoute(session, pathname) : false;
  useStudentReminders(sessionUserId, role);

  useEffect(() => {
    if (!sessionUserId || !role) return;

    let mounted = true;

    const loadBadge = async () => {
      try {
        if (role === "TRAINER") {
          const [fbCount, chatCount] = await Promise.all([
            getUnreadFeedbackCount(sessionUserId),
            getUnreadChatCountForUser(sessionUserId, "TRAINER"),
          ]);
          if (!mounted) return;
          if (!mounted) return;
          setFeedbackBadge((current) => (current === fbCount ? current : fbCount));
          // Aba Mensagens do personal: conversas não lidas + feedbacks pendentes
          const total = fbCount + chatCount;
          setMessageBadge((current) => (current === total ? current : total));
        } else {
          const [notifCount, chatCount] = await Promise.all([
            getUnreadNotificationCount(sessionUserId),
            getUnreadChatCountForUser(sessionUserId, "STUDENT"),
          ]);
          if (!mounted) return;
          const total = notifCount + chatCount;
          setMessageBadge((current) => (current === total ? current : total));
        }
      } catch {
        if (!mounted) return;
        if (role === "TRAINER") setFeedbackBadge(0);
        setMessageBadge(0);
      }
    };

    void loadBadge();

    return () => {
      mounted = false;
    };
  }, [pathname, role, sessionUserId]);

  useEffect(() => {
    if (session && !routeAllowed) {
      void logDeniedRoute(pathname, session);
    }
  }, [pathname, routeAllowed, session]);

  if (loadingSession) {
    return (
      <View style={[styles.centerState, { backgroundColor: appTheme.background }]}>
        <ActivityIndicator color={appTheme.primary} />
        <Text style={[styles.centerText, { color: appTheme.textMuted }]}>Carregando sessão...</Text>
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/login" />;
  }

  if (!routeAllowed) {
    return <Redirect href={getHomeRouteForRole(session.user.role) as never} />;
  }

  const currentRole = session.user.role;
  const tabBarWidth = Math.min(
    Math.max(0, layout.width - layout.tabBarHorizontalMargin * 2),
    layout.contentMaxWidth
  );
  const trainerOnlyHref = currentRole === "TRAINER" ? undefined : null;
  const studentOnlyHref = currentRole === "STUDENT" ? undefined : null;

  return (
    <View style={[styles.tabsShell, { backgroundColor: appTheme.background }]}>
      <Tabs
        {...({
          backBehavior: "history",
          initialRouteName: currentRole === "STUDENT" ? "student" : "index",
        } as any)}
        tabBar={(props) => (
          <AppTabBar
            {...(props as any)}
            role={currentRole}
            bottom={layout.tabBarBottom}
            feedbackBadge={feedbackBadge}
            messageBadge={messageBadge}
            isCompact={layout.isCompact}
            barWidth={tabBarWidth}
            tabBarHeight={layout.tabBarHeight}
          />
        )}
        screenOptions={{
          headerShown: false,
          sceneStyle: {
            backgroundColor: appTheme.background,
          },
          tabBarActiveTintColor: appTheme.primary,
          tabBarInactiveTintColor: appTheme.tabBarInactive,
          tabBarHideOnKeyboard: true,
          tabBarAllowFontScaling: false,
        }}
      >
        {/* Home */}
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            href: trainerOnlyHref,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'home' : 'home-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        <Tabs.Screen
          name="student"
          options={{
            title: 'Home',
            href: studentOnlyHref,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'home' : 'home-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        {/* Training */}
        <Tabs.Screen
          name="training"
          options={{
            title: 'Treinos',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'fitness' : 'fitness-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        {/* Timer */}
        <Tabs.Screen
          name="timer"
          options={{
            title: 'Timer',
            href: null,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'stopwatch' : 'stopwatch-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        {/* Alunos (personal) */}
        <Tabs.Screen
          name="students"
          options={{
            title: "Alunos",
            href: trainerOnlyHref,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? "people" : "people-outline"} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        {/* Admin (tela legada de demonstração, fora da barra) */}
        <Tabs.Screen
          name="admin"
          options={{
            title: 'Alunos',
            href: null,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'people' : 'people-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        {/* Avaliacoes */}
        <Tabs.Screen
          name="assessments"
          options={{
            title: 'Avaliações',
            tabBarLabel: 'Aval.',
            href: null,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'clipboard' : 'clipboard-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        {/* Feedbacks */}
        <Tabs.Screen
          name="feedbacks"
          options={{
            title: 'Feedbacks',
            tabBarLabel: 'Feedback',
            // Fora da barra: acessível pela aba Mensagens do personal
            href: null,
            tabBarBadge: feedbackBadge > 0 ? feedbackBadge : undefined,
            tabBarBadgeStyle: {
              backgroundColor: appTheme.primary,
              color: '#fff',
              fontWeight: '800',
            },
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        <Tabs.Screen
          name="evolution"
          options={{
            title: 'Evolução',
            tabBarLabel: 'Evolução',
            href: studentOnlyHref,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'analytics' : 'analytics-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        <Tabs.Screen
          name="messages"
          options={{
            title: 'Mensagens',
            tabBarLabel: 'Mensagens',
            tabBarBadge: messageBadge > 0 ? messageBadge : undefined,
            tabBarBadgeStyle: {
              backgroundColor: appTheme.primary,
              color: '#fff',
              fontWeight: '800',
            },
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />

        {/* Profile */}
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Perfil',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons name={focused ? 'person' : 'person-outline'} size={TAB_SIZES.iconSize} color={typeof color === "string" ? color : undefined} />
            ),
          }}
        />
      </Tabs>
      <OnboardingHost
        userId={session.user.id}
        role={session.user.role}
        permissions={getRolePermissions(session.user.role)}
        accessToken={session.accessToken}
        screen={insideTabs ? String((segments as string[])[1] ?? 'index') : 'outside'}
        accent={appTheme.primary}
      />
    </View>
  );
}

type CustomTabBarProps = {
  state: any;
  descriptors?: any;
  navigation?: any;
  emitter?: {
    emit: (event: { type: string; target: string; canPreventDefault?: boolean }) => {
      defaultPrevented?: boolean;
    };
  };
  navigateToTab?: (routeKey: string) => void;
  insets?: any;
  role: AppRole;
  bottom: number;
  feedbackBadge: number;
  messageBadge: number;
  isCompact: boolean;
  barWidth: number;
  tabBarHeight: number;
};

function AppTabBar({
  state,
  navigation,
  emitter,
  navigateToTab: navigateToTabProp,
  role,
  bottom,
  feedbackBadge,
  messageBadge,
  isCompact,
  barWidth,
  tabBarHeight,
}: CustomTabBarProps) {
  const router = useRouter();
  const hookNavigation = useNavigation<any>();
  const nav = navigation || hookNavigation;
  const { theme: appTheme, isDark } = useAppTheme();
  const activeColor = appTheme.primary;
  const items = getTabItems(role, feedbackBadge, messageBadge);
  const activeRouteName = state?.routes?.[state?.index]?.name;

  return (
    <View collapsable={false} style={styles.customTabBarLayer}>
      <View
        collapsable={false}
        style={[
          styles.customTabBar,
          isCompact && styles.customTabBarCompact,
          {
            bottom,
            left: "50%",
            width: barWidth,
            height: tabBarHeight,
            transform: [{ translateX: -barWidth / 2 }],
            backgroundColor: appTheme.tabBarBackground,
            borderColor: appTheme.tabBarBorder,
          },
        ]}
      >
        {items.map((item) => {
          const route = state?.routes?.find((currentRoute: any) => currentRoute.name === item.name);
          const focused = activeRouteName === item.name;
          const color = focused ? activeColor : appTheme.tabBarInactive;

          if (!route) return null;

          const navigateToTab = () => {
            notifyOnboarding(`nav:${item.name}`);
            const emitFn =
              typeof emitter?.emit === "function"
                ? emitter.emit.bind(emitter)
                : typeof nav?.emit === "function"
                ? nav.emit.bind(nav)
                : undefined;

            const event = emitFn
              ? emitFn({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                })
              : { defaultPrevented: false };

            if (role === "TRAINER" && item.name === "profile" && !event?.defaultPrevented) {
              router.replace("/profile" as never);
              return;
            }

            if (!focused && !event?.defaultPrevented) {
              if (typeof navigateToTabProp === "function") {
                navigateToTabProp(route.key);
              } else if (typeof nav?.navigate === "function") {
                nav.navigate(route.name, route.params);
              } else {
                router.navigate(`/(tabs)/${route.name}` as never);
              }
            }
          };

          return (
            <TourTarget key={item.name} id={`tab.${item.name}`} style={styles.tourTabTarget}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              accessibilityLabel={item.label}
              hitSlop={8}
              onPress={navigateToTab}
              style={[styles.customTabItem, isCompact && styles.customTabItemCompact]}
            >
              <View style={[styles.customTabIconWrap, isCompact && styles.customTabIconWrapCompact]}>
                <Ionicons name={focused ? item.activeIcon : item.inactiveIcon} size={isCompact ? 20 : TAB_SIZES.iconSize} color={color} />
                {item.badge && item.badge > 0 ? (
                  <View style={[styles.customTabBadge, { backgroundColor: activeColor }]}>
                    <Text style={styles.customTabBadgeText}>{item.badge > 9 ? "9+" : item.badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.customTabLabel, isCompact && styles.customTabLabelCompact, { color }]} numberOfLines={1} adjustsFontSizeToFit>
                {item.label}
              </Text>
            </Pressable>
            </TourTarget>
          );
        })}
      </View>
    </View>
  );
}

function getTabItems(role: AppRole, feedbackBadge: number, messageBadge: number): TabItem[] {
  if (role === "STUDENT") {
    return [
      { name: "student", label: "Início", activeIcon: "home", inactiveIcon: "home-outline" },
      { name: "training", label: "Treinos", activeIcon: "fitness", inactiveIcon: "fitness-outline" },
      { name: "evolution", label: "Evolução", activeIcon: "analytics", inactiveIcon: "analytics-outline" },
      { name: "messages", label: "Mensagens", activeIcon: "chatbubbles", inactiveIcon: "chatbubbles-outline", badge: messageBadge },
      { name: "profile", label: "Perfil", activeIcon: "person", inactiveIcon: "person-outline" },
    ];
  }

  return [
    { name: "index", label: "Início", activeIcon: "home", inactiveIcon: "home-outline" },
    { name: "students", label: "Alunos", activeIcon: "people", inactiveIcon: "people-outline" },
    { name: "training", label: "Treinos", activeIcon: "fitness", inactiveIcon: "fitness-outline" },
    { name: "messages", label: "Mensagens", activeIcon: "chatbubbles", inactiveIcon: "chatbubbles-outline", badge: messageBadge },
    { name: "profile", label: "Perfil", activeIcon: "person", inactiveIcon: "person-outline" },
  ];
}

const styles = StyleSheet.create({
  tabsShell: {
    flex: 1,
  },
  customTabBarLayer: {
    ...StyleSheet.absoluteFill,
    pointerEvents: 'box-none',
    zIndex: 10000,
  },
  customTabBar: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: TAB_SIZES.tabRadius,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 6,
    pointerEvents: 'auto',
    zIndex: 999,
  },
  customTabBarCompact: {
    paddingHorizontal: 4,
    borderRadius: 16,
  },
  tourTabTarget: {
    flex: 1,
    minWidth: 0,
  },
  customTabItem: {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
  },
  customTabItemCompact: {
    height: 50,
  },
  customTabIconWrap: {
    width: 30,
    height: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customTabIconWrapCompact: {
    width: 28,
  },
  customTabLabel: {
    maxWidth: '100%',
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 13,
    letterSpacing: 0,
    includeFontPadding: false,
    marginTop: 1,
  },
  customTabLabelCompact: {
    fontSize: 9,
    lineHeight: 12,
  },
  customTabBadge: {
    position: 'absolute',
    top: -5,
    right: -7,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  customTabBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '900',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  centerText: {
    fontSize: 14,
    marginTop: 10,
  },
});
