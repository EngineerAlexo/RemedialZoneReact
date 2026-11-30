import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { StaggeredListItem } from '../src/components/motion/StaggeredListItem';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { ChallengeService, NotificationItem } from '../src/services/challengeService';
import { openExternalUrl } from '../src/services/externalLinks';
import { sessionMonitor } from '../src/services/userSessionMonitorService';
import { UserSessionState } from '../src/services/userSessionState';
import { AppColors, AppFonts, AppRadius, AppSpacing } from '../src/theme/appTheme';
import { showAlert } from '../src/utils/appAlert';
import { parseNotificationBody } from '../src/utils/notificationLinks';

const LAST_READ_NOTIFICATION_KEY = 'last_read_notification_timestamp';
const challengeService = new ChallengeService();

export default function HomeRoute() {
  const { isDark, colors, toggleTheme } = useAppTheme();
  const router = useRouter();

  const [activeBottomIndex, setActiveBottomIndex] = useState(0);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [currentStream, setCurrentStream] = useState('natural');
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [helpVisible, setHelpVisible] = useState(false);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const mountedRef = useRef(true);

  const loadUserStream = useCallback(async () => {
    const stream = await UserSessionState.getUserStream();
    if (mountedRef.current) {
      setCurrentStream(stream);
    }
  }, []);

  const checkUnreadNotifications = useCallback(async () => {
    try {
      const notifs = await challengeService.getRecentNotificationsAsync();
      if (!mountedRef.current) return;

      if (notifs.length === 0) {
        setUnreadNotificationCount(0);
        return;
      }

      const lastReadTimestamp = await AsyncStorage.getItem(LAST_READ_NOTIFICATION_KEY);
      let unread = 0;

      if (!lastReadTimestamp || lastReadTimestamp.length === 0) {
        unread = notifs.length;
      } else {
        const lastReadMs = Date.parse(lastReadTimestamp);
        if (!Number.isNaN(lastReadMs)) {
          for (const n of notifs) {
            const createdMs = Date.parse(n.createdAt);
            if (!Number.isNaN(createdMs) && createdMs > lastReadMs) {
              unread += 1;
            }
          }
        } else {
          unread = notifs.length;
        }
      }

      if (mountedRef.current) {
        setUnreadNotificationCount(unread);
      }
    } catch {
      // Ignore polling failures
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    void (async () => {
      await loadUserStream();
      await checkUnreadNotifications();
      const uid = await UserSessionState.getCurrentUserUid();
      if (uid.length > 0) {
        sessionMonitor.startMonitoring(uid);
      }
    })();

    const notifTimer = setInterval(() => {
      void checkUnreadNotifications();
    }, 15000);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        sessionMonitor.requestImmediateRecheck();
        void checkUnreadNotifications();
        void loadUserStream();
      }
    });

    return () => {
      mountedRef.current = false;
      clearInterval(notifTimer);
      appStateSub.remove();
    };
  }, [checkUnreadNotifications, loadUserStream]);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (notificationsVisible) {
        setNotificationsVisible(false);
        return true;
      }
      if (helpVisible) {
        setHelpVisible(false);
        return true;
      }
      if (drawerVisible) {
        setDrawerVisible(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [drawerVisible, helpVisible, notificationsVisible]);

  const onBottomNavTapped = (index: number) => {
    // 1:1 legacy defect preserved: activeBottomIndex remains on pushed tab after pop
    setActiveBottomIndex(index);
    switch (index) {
      case 0:
        break;
      case 1:
        router.push('/courses');
        break;
      case 2:
        router.push('/notes');
        break;
      case 3:
        router.push('/vip');
        break;
    }
  };

  const openSupportContact = async (uriString: string) => {
    try {
      await openExternalUrl(uriString);
    } catch {
      // Ignore launch errors
    }
  };

  const onHelpClicked = () => {
    setDrawerVisible(false);
    setHelpVisible(true);
  };

  const onAboutClicked = () => {
    setDrawerVisible(false);
    showAlert(
      'About Remedial Zone',
      'Remedial Zone is an all-in-one educational platform engineered for Ethiopian remedial students.\n\n' +
        'Features include:\n' +
        '• Natural & Social Science curriculum courses\n' +
        '• Chapter-by-chapter revision notes\n' +
        '• VIP interactive practice tests\n' +
        '• Real-time competitive online challenges\n\n' +
        'Version 1.0.0',
    );
  };

  const onAdminClicked = () => {
    setDrawerVisible(false);
    router.push('/admin-login');
  };

  const onLogoutClicked = async () => {
    setDrawerVisible(false);
    sessionMonitor.stopMonitoring();
    await UserSessionState.clearUserSession({ clearRememberCredentials: false });
    router.replace('/login');
  };

  const showNotificationsSheet = async () => {
    await AsyncStorage.setItem(LAST_READ_NOTIFICATION_KEY, new Date().toISOString());
    setUnreadNotificationCount(0);
    setNotificationsVisible(true);
    setNotificationsLoading(true);
    try {
      const items = await challengeService.getRecentNotificationsAsync();
      if (mountedRef.current) {
        setNotifications(items);
      }
    } finally {
      if (mountedRef.current) {
        setNotificationsLoading(false);
      }
    }
  };

  const isSocial = currentStream === 'social';
  const streamColor = isSocial ? '#2563EB' : AppColors.primarySeed;
  const activeNavColor = isDark ? AppColors.darkAccentBlue : AppColors.primarySeed;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      {/* HEADER */}
      <LinearGradient
        colors={[...AppColors.headerGradient]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <Pressable
          onPress={() => setDrawerVisible(true)}
          accessibilityLabel="Open navigation menu"
          style={styles.headerMenuBtn}
        >
          <MaterialIcons name="menu" size={26} color="#FFFFFF" />
        </Pressable>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Remedial Zone</Text>
          <Text style={styles.headerSubtitle}>Your Learning Hub</Text>
        </View>

        <View style={styles.headerActions}>
          <View>
            <Pressable
              onPress={() => void showNotificationsSheet()}
              accessibilityLabel="Notifications"
              style={styles.headerActionBtn}
            >
              <MaterialIcons name="notifications" size={20} color="#FFFFFF" />
            </Pressable>
            {unreadNotificationCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {unreadNotificationCount > 9 ? '9+' : String(unreadNotificationCount)}
                </Text>
              </View>
            ) : null}
          </View>

          <Pressable
            onPress={() => router.push('/challenges')}
            accessibilityLabel="Online Challenges"
            style={styles.headerActionBtn}
          >
            <MaterialIcons name="emoji-events" size={20} color="#FFFFFF" />
          </Pressable>

          <Pressable
            onPress={() => void toggleTheme()}
            accessibilityLabel="Toggle Theme"
            style={styles.headerActionBtn}
          >
            <MaterialIcons name={isDark ? 'light-mode' : 'dark-mode'} size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </LinearGradient>

      {/* MAIN CONTENT */}
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.innerWrap}>
          <Text style={[styles.sectionPrompt, { color: colors.textSecondary }]}>
            Choose a section to get started
          </Text>

          {/* Stream Banner */}
          <LinearGradient
            colors={
              isSocial
                ? [
                    isDark ? 'rgba(37, 99, 235, 0.25)' : 'rgba(37, 99, 235, 0.10)',
                    isDark ? 'rgba(217, 119, 6, 0.20)' : 'rgba(217, 119, 6, 0.08)',
                  ]
                : [
                    isDark ? 'rgba(30, 86, 160, 0.25)' : 'rgba(30, 86, 160, 0.10)',
                    isDark ? 'rgba(20, 184, 166, 0.20)' : 'rgba(20, 184, 166, 0.08)',
                  ]
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[
              styles.streamBanner,
              {
                borderColor: isSocial
                  ? isDark
                    ? 'rgba(37, 99, 235, 0.4)'
                    : 'rgba(37, 99, 235, 0.25)'
                  : isDark
                    ? 'rgba(30, 86, 160, 0.4)'
                    : 'rgba(30, 86, 160, 0.25)',
              },
            ]}
          >
            <View
              style={[
                styles.streamCircle,
                {
                  backgroundColor: isSocial ? 'rgba(37, 99, 235, 0.2)' : 'rgba(30, 86, 160, 0.2)',
                },
              ]}
            >
              <MaterialIcons
                name={isSocial ? 'menu-book' : 'biotech'}
                size={20}
                color={streamColor}
              />
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.streamBannerTitle, { color: colors.textPrimary }]}>
                {isSocial ? 'Social Science Stream' : 'Natural Science Stream'}
              </Text>
              <Text style={[styles.streamBannerSub, { color: colors.textSecondary }]}>
                {isSocial
                  ? 'Maths • Geography • History • English'
                  : 'Maths • Biology • Chemistry • Physics • English'}
              </Text>
            </View>
            <View
              style={[
                styles.streamPill,
                {
                  backgroundColor: isSocial
                    ? isDark
                      ? 'rgba(37, 99, 235, 0.3)'
                      : 'rgba(37, 99, 235, 0.15)'
                    : isDark
                      ? 'rgba(30, 86, 160, 0.3)'
                      : 'rgba(30, 86, 160, 0.15)',
                },
              ]}
            >
              <Text
                style={[
                  styles.streamPillText,
                  {
                    color: isSocial
                      ? isDark
                        ? '#93C5FD'
                        : '#1D4ED8'
                      : isDark
                        ? '#6EE7B7'
                        : AppColors.primarySeed,
                  },
                ]}
              >
                {isSocial ? 'Social' : 'Natural'}
              </Text>
            </View>
          </LinearGradient>

          {/* Navigation Cards */}
          <StaggeredListItem index={0}>
            <HomeNavCard
              icon="menu-book"
              title={isSocial ? 'Social Remedial Courses' : 'Natural Remedial Courses'}
              subtitle={
                isSocial
                  ? 'Official curriculum textbooks (Maths, Geog, Hist, Eng)'
                  : 'Official curriculum textbooks (Bio, Chem, Phys, Maths, Eng)'
              }
              accentColor={streamColor}
              isDark={isDark}
              colors={colors}
              onTap={() => router.push('/courses')}
            />
          </StaggeredListItem>

          <StaggeredListItem index={1}>
            <HomeNavCard
              icon="send"
              title="Join Our Official Telegram Channel"
              subtitle="Get latest academic updates, study materials & tutorials on @remedialszone"
              accentColor="#0088CC"
              isDark={isDark}
              colors={colors}
              onTap={() => void openSupportContact('https://t.me/remedialszone')}
            />
          </StaggeredListItem>

          <StaggeredListItem index={2}>
            <HomeNavCard
              icon="note-alt"
              title={isSocial ? 'Social Chapter Notes' : 'Natural Chapter Notes'}
              subtitle={
                isSocial
                  ? 'Complete revision notes for all Social modules'
                  : 'Complete revision notes for all Natural modules'
              }
              accentColor={AppColors.accentEmerald}
              isDark={isDark}
              colors={colors}
              onTap={() => router.push('/notes')}
            />
          </StaggeredListItem>

          <StaggeredListItem index={3}>
            <HomeNavCard
              icon="workspace-premium"
              title={isSocial ? 'Social VIP Quizzes' : 'Natural VIP Quizzes'}
              subtitle={
                isSocial
                  ? 'Exclusive practice quizzes for Social modules'
                  : 'Exclusive practice quizzes for Natural modules'
              }
              accentColor={AppColors.accentAmber}
              isDark={isDark}
              colors={colors}
              isVip
              onTap={() => router.push('/vip')}
            />
          </StaggeredListItem>

          <StaggeredListItem index={4}>
            <HomeNavCard
              icon="emoji-events"
              title="Online Challenges"
              subtitle="Live competitive academic contests & rankings"
              accentColor={AppColors.accentPurple}
              isDark={isDark}
              colors={colors}
              onTap={() => router.push('/challenges')}
            />
          </StaggeredListItem>
        </View>
      </ScrollView>

      {/* ANIMATED BOTTOM NAVIGATION */}
      <View
        style={[
          styles.bottomNav,
          {
            backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF',
            borderTopColor: colors.border,
          },
        ]}
      >
        {(
          [
            { index: 0, icon: 'home', label: 'Home' },
            { index: 1, icon: 'menu-book', label: 'Courses' },
            { index: 2, icon: 'note-alt', label: 'Notes' },
            { index: 3, icon: 'workspace-premium', label: 'VIP' },
          ] as const
        ).map((tab) => {
          const isActive = activeBottomIndex === tab.index;
          return (
            <BouncingWidget
              key={tab.label}
              onTap={() => onBottomNavTapped(tab.index)}
              accessibilityLabel={tab.label}
              style={styles.bottomTabOuter}
            >
              <View
                style={[
                  styles.bottomTabInner,
                  isActive
                    ? {
                        backgroundColor: isDark
                          ? 'rgba(96, 165, 250, 0.22)'
                          : 'rgba(30, 86, 160, 0.12)',
                      }
                    : null,
                ]}
              >
                <MaterialIcons
                  name={tab.icon}
                  size={22}
                  color={isActive ? activeNavColor : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.bottomTabLabel,
                    {
                      color: isActive ? activeNavColor : colors.textSecondary,
                      fontWeight: isActive ? 'bold' : '500',
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </View>
            </BouncingWidget>
          );
        })}
      </View>

      {/* SIDE DRAWER MODAL */}
      <Modal
        visible={drawerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDrawerVisible(false)}
      >
        <View style={styles.drawerBackdrop}>
          <View
            style={[
              styles.drawerPanel,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
          >
            <LinearGradient colors={[...AppColors.headerGradient]} style={styles.drawerHeader}>
              <Image source={require('../assets/app_icon.png')} style={styles.drawerAvatar} />
              <View style={{ flex: 1, marginLeft: AppSpacing.md }}>
                <Text style={styles.drawerTitle}>Remedial Zone</Text>
                <Text style={styles.drawerStream}>
                  {isSocial ? '📚 Social Science Stream' : '🌿 Natural Science Stream'}
                </Text>
              </View>
            </LinearGradient>

            <View style={{ paddingTop: AppSpacing.sm, flex: 1 }}>
              <DrawerRow
                icon="help-outline"
                iconColor={AppColors.accentTeal}
                title="Help And Support"
                colors={colors}
                onPress={onHelpClicked}
              />
              <DrawerRow
                icon="send"
                iconColor="#0088CC"
                title="Official Telegram Channel"
                subtitle="@remedialszone"
                colors={colors}
                onPress={() => {
                  setDrawerVisible(false);
                  void openSupportContact('https://t.me/remedialszone');
                }}
              />
              <DrawerRow
                icon="info-outline"
                iconColor={AppColors.accentIndigo}
                title="About Us"
                colors={colors}
                onPress={onAboutClicked}
              />
              <DrawerRow
                icon="admin-panel-settings"
                iconColor={AppColors.accentRose}
                title="Admin Portal"
                colors={colors}
                onPress={onAdminClicked}
              />

              <View style={{ flex: 1 }} />
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <DrawerRow
                icon="logout"
                iconColor={AppColors.error}
                title="Logout"
                titleColor={AppColors.error}
                colors={colors}
                onPress={() => void onLogoutClicked()}
              />
              <View style={{ height: AppSpacing.sm }} />
            </View>
          </View>
          <Pressable style={{ flex: 1 }} onPress={() => setDrawerVisible(false)} />
        </View>
      </Modal>

      {/* HELP & SUPPORT MODAL */}
      <Modal
        visible={helpVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setHelpVisible(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View
            style={[
              styles.dialogCard,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
          >
            <View style={styles.dialogHeader}>
              <View style={styles.helpIconBadge}>
                <MaterialIcons name="support-agent" size={24} color={AppColors.accentTeal} />
              </View>
              <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>
                Help And Support
              </Text>
            </View>

            <Text style={[styles.helpIntro, { color: colors.textSecondary }]}>
              For assistance, reach us directly via phone or email:
            </Text>

            <Text style={[styles.helpGroupLabel, { color: colors.textPrimary }]}>
              📞 Phone Support
            </Text>
            <ContactItem
              icon="phone"
              title="phone 1: +251979005248"
              color="#10B981"
              textColor={colors.textPrimary}
              onPress={() => void openSupportContact('tel:+251979005248')}
            />
            <ContactItem
              icon="phone"
              title="phone 2: +251930097476"
              color="#10B981"
              textColor={colors.textPrimary}
              onPress={() => void openSupportContact('tel:+251930097476')}
            />

            <Text style={[styles.helpGroupLabel, { color: colors.textPrimary, marginTop: 8 }]}>
              📧 Email Support
            </Text>
            <ContactItem
              icon="email"
              title="engineerhaile1@gmail.com"
              color="#EF4444"
              textColor={colors.textPrimary}
              onPress={() => void openSupportContact('mailto:engineerhaile1@gmail.com')}
            />
            <ContactItem
              icon="email"
              title="kingorespect@gmail.com"
              color="#EF4444"
              textColor={colors.textPrimary}
              onPress={() => void openSupportContact('mailto:kingorespect@gmail.com')}
            />

            <Text style={[styles.helpGroupLabel, { color: colors.textPrimary, marginTop: 8 }]}>
              📢 Telegram Channel
            </Text>
            <ContactItem
              icon="send"
              title="@remedialszone (Official Channel)"
              color="#0088CC"
              textColor={colors.textPrimary}
              onPress={() => void openSupportContact('https://t.me/remedialszone')}
            />

            <View style={styles.dialogFooter}>
              <Pressable onPress={() => setHelpVisible(false)} style={styles.dialogCloseBtn}>
                <Text style={{ color: colors.primary, fontWeight: '600' }}>Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* NOTIFICATIONS BOTTOM SHEET */}
      <Modal
        visible={notificationsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNotificationsVisible(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setNotificationsVisible(false)}>
          <Pressable
            style={[
              styles.sheetPanel,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
            onPress={() => {}}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.notifBadgeIcon}>
                <MaterialIcons
                  name="notifications-active"
                  size={20}
                  color={AppColors.primarySeed}
                />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>
                  Notifications & Announcements
                </Text>
                <Text style={[styles.sheetSub, { color: colors.textSecondary }]}>
                  Recent updates from Admin
                </Text>
              </View>
              <Pressable
                onPress={() => setNotificationsVisible(false)}
                accessibilityLabel="Close notifications"
                style={styles.sheetCloseIcon}
              >
                <MaterialIcons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {notificationsLoading ? (
              <View style={styles.notifCenter}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            ) : notifications.length === 0 ? (
              <View style={styles.notifCenter}>
                <MaterialIcons name="notifications-off" size={48} color={colors.textSecondary} />
                <Text style={[styles.emptyNotifText, { color: colors.textSecondary }]}>
                  No announcements yet
                </Text>
              </View>
            ) : (
              <ScrollView contentContainerStyle={{ padding: AppSpacing.md, gap: AppSpacing.sm }}>
                {notifications.map((n, idx) => {
                  const parsed = parseNotificationBody(n.body);
                  const dateLabel =
                    n.createdAt.length >= 10 ? n.createdAt.slice(0, 10) : n.createdAt;
                  return (
                    <View
                      key={`${n.title}-${idx}`}
                      style={[
                        styles.notifCard,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <View style={styles.notifCardTop}>
                        <Text style={[styles.notifTitle, { color: colors.textPrimary }]}>
                          {n.title || 'Notice'}
                        </Text>
                        {dateLabel ? (
                          <Text style={[styles.notifDate, { color: colors.textSecondary }]}>
                            {dateLabel}
                          </Text>
                        ) : null}
                      </View>

                      <Text style={[styles.notifBody, { color: colors.textPrimary }]}>
                        {parsed.segments.map((seg, segIdx) =>
                          seg.isUrl && seg.launchUrl ? (
                            <Text
                              key={segIdx}
                              onPress={() => void openSupportContact(seg.launchUrl!)}
                              style={[styles.notifLink, { color: isDark ? '#38BDF8' : '#0284C7' }]}
                            >
                              {seg.text}
                            </Text>
                          ) : (
                            <Text key={segIdx}>{seg.text}</Text>
                          ),
                        )}
                      </Text>

                      {parsed.firstUrl ? (
                        <Pressable
                          onPress={() =>
                            void openSupportContact(
                              parsed.segments.find((s) => s.isUrl)?.launchUrl ??
                                `https://${parsed.firstUrl}`,
                            )
                          }
                          style={[
                            styles.openLinkBtn,
                            {
                              backgroundColor: isDark
                                ? 'rgba(56, 189, 248, 0.12)'
                                : 'rgba(30, 86, 160, 0.12)',
                              borderColor: isDark
                                ? 'rgba(56, 189, 248, 0.35)'
                                : 'rgba(30, 86, 160, 0.35)',
                            },
                          ]}
                        >
                          <MaterialIcons
                            name="open-in-new"
                            size={14}
                            color={isDark ? '#38BDF8' : AppColors.primarySeed}
                          />
                          <Text
                            style={[
                              styles.openLinkText,
                              { color: isDark ? '#38BDF8' : AppColors.primarySeed },
                            ]}
                          >
                            Open Link
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function HomeNavCard(props: {
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
  subtitle: string;
  accentColor: string;
  isDark: boolean;
  colors: { card: string; border: string; textPrimary: string; textSecondary: string };
  isVip?: boolean;
  onTap: () => void;
}) {
  return (
    <View style={{ marginBottom: AppSpacing.md }}>
      <BouncingWidget onTap={props.onTap}>
        <View
          style={[
            styles.navCard,
            {
              backgroundColor: props.colors.card,
              borderColor: props.isVip
                ? props.isDark
                  ? 'rgba(255, 158, 0, 0.4)'
                  : 'rgba(255, 158, 0, 0.3)'
                : props.colors.border,
              borderWidth: props.isVip ? 1.5 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.navCardIconBox,
              {
                backgroundColor: props.isDark ? `${props.accentColor}33` : `${props.accentColor}1F`,
              },
            ]}
          >
            <MaterialIcons name={props.icon} size={26} color={props.accentColor} />
          </View>
          <View style={{ flex: 1, marginLeft: AppSpacing.md }}>
            <View style={styles.navCardTitleRow}>
              <Text style={[styles.navCardTitle, { color: props.colors.textPrimary }]}>
                {props.title}
              </Text>
              {props.isVip ? (
                <LinearGradient colors={[...AppColors.vipGradient]} style={styles.proBadge}>
                  <Text style={styles.proBadgeText}>PRO</Text>
                </LinearGradient>
              ) : null}
            </View>
            <Text style={[styles.navCardSub, { color: props.colors.textSecondary }]}>
              {props.subtitle}
            </Text>
          </View>
          <MaterialIcons
            name="chevron-right"
            size={22}
            color={props.isDark ? 'rgba(255,255,255,0.54)' : AppColors.lightTextSecondary}
          />
        </View>
      </BouncingWidget>
    </View>
  );
}

function DrawerRow(props: {
  icon: keyof typeof MaterialIcons.glyphMap;
  iconColor: string;
  title: string;
  subtitle?: string;
  titleColor?: string;
  colors: { textPrimary: string; textSecondary: string };
  onPress: () => void;
}) {
  return (
    <Pressable onPress={props.onPress} style={styles.drawerItem}>
      <MaterialIcons name={props.icon} size={22} color={props.iconColor} />
      <View style={{ flex: 1, marginLeft: 16 }}>
        <Text
          style={[styles.drawerItemTitle, { color: props.titleColor ?? props.colors.textPrimary }]}
        >
          {props.title}
        </Text>
        {props.subtitle ? (
          <Text style={[styles.drawerItemSub, { color: props.colors.textSecondary }]}>
            {props.subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function ContactItem(props: {
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
  color: string;
  textColor: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={props.onPress}
      style={[
        styles.contactItem,
        { backgroundColor: `${props.color}14`, borderColor: `${props.color}33` },
      ]}
    >
      <MaterialIcons name={props.icon} size={18} color={props.color} />
      <Text style={[styles.contactItemText, { color: props.textColor }]}>{props.title}</Text>
      <MaterialIcons name="arrow-forward-ios" size={12} color="#9CA3AF" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: AppSpacing.md,
    paddingVertical: AppSpacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerMenuBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { alignItems: 'center', flex: 1 },
  headerTitle: {
    fontFamily: AppFonts.bold,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '500',
    marginTop: 2,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerActionBtn: {
    width: 48,
    height: 48,
    borderRadius: AppRadius.md,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: 'bold' },
  scrollContent: {
    paddingHorizontal: AppSpacing.lg,
    paddingVertical: AppSpacing.lg,
    alignItems: 'center',
  },
  innerWrap: { width: '100%', maxWidth: 680 },
  sectionPrompt: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: AppSpacing.md,
  },
  streamBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.md,
    paddingVertical: 12,
    borderRadius: AppRadius.md,
    borderWidth: 1,
    marginBottom: AppSpacing.md,
  },
  streamCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streamBannerTitle: { fontSize: 13, fontWeight: 'bold' },
  streamBannerSub: { fontSize: 11, marginTop: 2 },
  streamPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
  streamPillText: { fontSize: 10, fontWeight: 'bold' },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: AppSpacing.md,
    borderRadius: AppRadius.lg,
  },
  navCardIconBox: {
    width: 52,
    height: 52,
    borderRadius: AppRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navCardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  navCardTitle: { flex: 1, fontSize: 15, fontWeight: 'bold' },
  navCardSub: { fontSize: 12, marginTop: 4 },
  proBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  proBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: 'bold' },
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: AppSpacing.xs,
    paddingHorizontal: 8,
    borderTopWidth: 1,
  },
  bottomTabOuter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bottomTabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    minHeight: 48,
  },
  bottomTabLabel: { fontSize: 11, marginTop: 3 },
  drawerBackdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  drawerPanel: { width: 290, maxWidth: '82%', height: '100%' },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.lg,
    paddingVertical: AppSpacing.xl,
  },
  drawerAvatar: { width: 50, height: 50, borderRadius: 25 },
  drawerTitle: { fontSize: 16, fontWeight: 'bold', color: '#FFFFFF' },
  drawerStream: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.lg,
    minHeight: 52,
  },
  drawerItemTitle: { fontSize: 14, fontWeight: '600' },
  drawerItemSub: { fontSize: 11, marginTop: 1 },
  divider: { height: 1, width: '100%' },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: AppSpacing.lg,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: AppRadius.lg,
    padding: AppSpacing.lg,
  },
  dialogHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: AppSpacing.md },
  helpIconBadge: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(20, 184, 166, 0.15)',
    marginRight: 12,
  },
  dialogTitle: { fontSize: 18, fontWeight: 'bold' },
  helpIntro: { fontSize: 13, marginBottom: AppSpacing.md },
  helpGroupLabel: { fontSize: 13, fontWeight: 'bold', marginBottom: 8 },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  contactItemText: { flex: 1, marginLeft: 10, fontSize: 13, fontWeight: '600' },
  dialogFooter: { alignItems: 'flex-end', marginTop: 8 },
  dialogCloseBtn: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheetPanel: {
    height: '75%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  sheetHandle: {
    alignSelf: 'center',
    marginTop: 10,
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148,163,184,0.4)',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: AppSpacing.md,
  },
  notifBadgeIcon: {
    padding: 8,
    borderRadius: AppRadius.md,
    backgroundColor: 'rgba(30, 86, 160, 0.12)',
  },
  sheetTitle: { fontSize: 16, fontWeight: 'bold' },
  sheetSub: { fontSize: 12, marginTop: 2 },
  sheetCloseIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  notifCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyNotifText: { marginTop: 12, fontSize: 14 },
  notifCard: {
    padding: AppSpacing.md,
    borderRadius: AppRadius.md,
    borderWidth: 1,
  },
  notifCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  notifTitle: { flex: 1, fontWeight: 'bold', fontSize: 15 },
  notifDate: { fontSize: 11, marginLeft: 8 },
  notifBody: { fontSize: 13, lineHeight: 19, marginTop: 6 },
  notifLink: { fontWeight: 'bold', textDecorationLine: 'underline' },
  openLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 8,
    gap: 6,
  },
  openLinkText: { fontWeight: 'bold', fontSize: 12 },
});
