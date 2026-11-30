import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { ShimmerListCard } from '../src/components/motion/ShimmerLoading';
import { StaggeredListItem } from '../src/components/motion/StaggeredListItem';
import { ChallengeModel } from '../src/models/challengeModel';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { ChallengeService } from '../src/services/challengeService';
import { UserSessionState } from '../src/services/userSessionState';
import { AppColors, AppRadius, AppSpacing } from '../src/theme/appTheme';

type StreamFilter = 'my_stream' | 'all' | 'natural' | 'social';

const challengeService = new ChallengeService();

export default function ChallengesRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();

  const [challenges, setChallenges] = useState<ChallengeModel[]>([]);
  const [userStream, setUserStream] = useState('natural');
  const [streamFilter, setStreamFilter] = useState<StreamFilter>('my_stream');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadChallenges = useCallback(async (refresh = false) => {
    if (refresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setIsOffline(false);
    setErrorMessage(null);

    try {
      const net = await NetInfo.fetch();
      if (net.isConnected === false) {
        setIsOffline(true);
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      const stream = await UserSessionState.getUserStream();
      const data = await challengeService.getActiveChallengesAsync();
      setUserStream(stream);
      setChallenges(data);
    } catch (ex) {
      setErrorMessage(ex instanceof Error ? ex.message : String(ex));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await loadChallenges(false);
    })();
  }, [loadChallenges]);

  const filteredChallenges = useMemo(() => {
    if (streamFilter === 'my_stream') {
      return challenges.filter((c) => {
        const s = c.stream.toLowerCase().trim();
        return s === 'both' || s === 'all' || s.length === 0 || s === userStream;
      });
    }
    if (streamFilter === 'natural') {
      return challenges.filter((c) => {
        const s = c.stream.toLowerCase().trim();
        return s === 'natural' || s === 'both' || s === 'all';
      });
    }
    if (streamFilter === 'social') {
      return challenges.filter((c) => {
        const s = c.stream.toLowerCase().trim();
        return s === 'social' || s === 'both' || s === 'all';
      });
    }
    return challenges;
  }, [challenges, streamFilter, userStream]);

  const myStreamLabel =
    userStream === 'social' ? 'My Stream (📚 Social)' : 'My Stream (🌿 Natural)';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      <View
        style={[
          styles.appBar,
          { backgroundColor: isDark ? AppColors.darkSurface : AppColors.primarySeed },
        ]}
      >
        <Pressable onPress={() => router.back()} accessibilityLabel="Back" style={styles.iconBtn}>
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.appBarTitle}>Online Challenges</Text>
        <Pressable
          onPress={() => void loadChallenges(false)}
          accessibilityLabel="Refresh Challenges"
          style={styles.iconBtn}
        >
          <MaterialIcons name="refresh" size={22} color="#FFFFFF" />
        </Pressable>
      </View>

      {isLoading ? (
        <View style={{ padding: AppSpacing.md, gap: AppSpacing.md }}>
          <ShimmerListCard />
          <ShimmerListCard />
          <ShimmerListCard />
          <ShimmerListCard />
        </View>
      ) : isOffline ? (
        <View style={styles.centerPad}>
          <View style={styles.offlineCircle}>
            <MaterialIcons name="wifi-off" size={36} color={AppColors.accentRose} />
          </View>
          <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
            Internet Connection Required
          </Text>
          <Text style={[styles.stateBody, { color: colors.textSecondary }]}>
            Challenges are hosted live online to ensure competitive integrity. Please connect to the
            internet to participate.
          </Text>
          <BouncingWidget onTap={() => void loadChallenges(false)}>
            <LinearGradient colors={[...AppColors.primaryGradient]} style={styles.retryGradBtn}>
              <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
              <Text style={styles.retryGradText}>Retry Connection</Text>
            </LinearGradient>
          </BouncingWidget>
        </View>
      ) : errorMessage ? (
        <View style={styles.centerPad}>
          <MaterialIcons name="error-outline" size={48} color={AppColors.accentRose} />
          <Text style={[styles.stateBody, { color: colors.textPrimary }]}>
            Failed to load challenges: {errorMessage}
          </Text>
          <Pressable
            onPress={() => void loadChallenges(false)}
            style={[styles.simpleBtn, { backgroundColor: AppColors.primarySeed }]}
          >
            <Text style={styles.retryGradText}>Retry</Text>
          </Pressable>
        </View>
      ) : challenges.length === 0 ? (
        <View style={styles.centerPad}>
          <View
            style={[
              styles.emptyCircle,
              {
                backgroundColor: isDark ? 'rgba(96, 165, 250, 0.15)' : 'rgba(30, 86, 160, 0.15)',
              },
            ]}
          >
            <MaterialIcons
              name="emoji-events"
              size={36}
              color={isDark ? AppColors.darkAccentBlue : AppColors.primarySeed}
            />
          </View>
          <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
            No Active Challenges
          </Text>
          <Text style={[styles.stateBody, { color: colors.textSecondary }]}>
            Check back soon! Admins will post new competitive quizzes and academic challenges here.
          </Text>
        </View>
      ) : (
        <>
          {/* Stream Filter Bar */}
          <View
            style={[
              styles.filterBar,
              { backgroundColor: colors.surface, borderBottomColor: colors.border },
            ]}
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.filterRow}>
                {(
                  [
                    { id: 'my_stream', label: myStreamLabel, icon: 'auto-awesome' },
                    { id: 'all', label: 'All Challenges', icon: 'all-inclusive' },
                    { id: 'natural', label: '🌿 Natural Only' },
                    { id: 'social', label: '📚 Social Only' },
                  ] as {
                    id: StreamFilter;
                    label: string;
                    icon?: keyof typeof MaterialIcons.glyphMap;
                  }[]
                ).map((chip) => {
                  const selected = streamFilter === chip.id;
                  return (
                    <Pressable
                      key={chip.id}
                      onPress={() => setStreamFilter(chip.id)}
                      style={[
                        styles.filterChip,
                        {
                          backgroundColor: selected
                            ? AppColors.primarySeed
                            : isDark
                              ? AppColors.darkSurfaceVariant
                              : AppColors.lightSurfaceVariant,
                          borderColor: selected ? AppColors.primarySeed : colors.border,
                        },
                      ]}
                    >
                      {chip.icon ? (
                        <MaterialIcons
                          name={chip.icon}
                          size={14}
                          color={selected ? '#FFFFFF' : colors.textSecondary}
                        />
                      ) : null}
                      <Text
                        style={[
                          styles.filterChipText,
                          {
                            color: selected ? '#FFFFFF' : colors.textPrimary,
                            fontWeight: selected ? 'bold' : '500',
                          },
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </View>

          {/* List */}
          {filteredChallenges.length === 0 ? (
            <View style={styles.centerPad}>
              <MaterialIcons name="filter-alt-off" size={44} color={colors.textSecondary} />
              <Text style={[styles.emptyFilterText, { color: colors.textPrimary }]}>
                No challenges found for this stream filter.
              </Text>
              <Pressable onPress={() => setStreamFilter('all')} style={styles.viewAllBtn}>
                <Text style={{ color: colors.primary, fontWeight: 'bold' }}>
                  View All Challenges
                </Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.listContent}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={() => void loadChallenges(true)}
                />
              }
            >
              {filteredChallenges.map((challenge, index) => {
                const s = challenge.stream.toLowerCase().trim();
                const tagColor =
                  s === 'natural' ? '#10B981' : s === 'social' ? '#F59E0B' : '#6366F1';
                const tagLabel =
                  s === 'natural' ? '🌿 Natural' : s === 'social' ? '📚 Social' : '🌐 All Streams';
                const tagIcon: keyof typeof MaterialIcons.glyphMap =
                  s === 'natural' ? 'eco' : s === 'social' ? 'menu-book' : 'public';

                return (
                  <StaggeredListItem key={challenge.id} index={index}>
                    <View style={{ marginBottom: AppSpacing.md }}>
                      <BouncingWidget
                        onTap={() =>
                          router.push(
                            `/challenge-detail?id=${encodeURIComponent(challenge.id)}` as never,
                          )
                        }
                      >
                        <View
                          style={[
                            styles.challengeCard,
                            { backgroundColor: colors.surface, borderColor: colors.border },
                          ]}
                        >
                          <View style={styles.cardTopRow}>
                            <LinearGradient
                              colors={[...AppColors.primaryGradient]}
                              style={styles.cardIconBox}
                            >
                              <MaterialIcons name="emoji-events" size={22} color="#FFFFFF" />
                            </LinearGradient>
                            <View style={{ flex: 1, marginLeft: AppSpacing.md }}>
                              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                                {challenge.title}
                              </Text>
                              <Text
                                style={[
                                  styles.cardMeta,
                                  {
                                    color: isDark
                                      ? AppColors.darkAccentBlue
                                      : AppColors.primarySeed,
                                  },
                                ]}
                              >
                                {challenge.questions.length} Questions • Live Competition
                              </Text>
                            </View>
                            <MaterialIcons
                              name="chevron-right"
                              size={22}
                              color={colors.textSecondary}
                            />
                          </View>

                          {challenge.description.length > 0 ? (
                            <Text
                              numberOfLines={2}
                              style={[styles.cardDesc, { color: colors.textSecondary }]}
                            >
                              {challenge.description}
                            </Text>
                          ) : null}

                          <View style={styles.cardBottomRow}>
                            <View style={styles.tagsWrap}>
                              <View style={styles.activeTag}>
                                <MaterialIcons
                                  name="check-circle-outline"
                                  size={13}
                                  color={AppColors.accentEmerald}
                                />
                                <Text style={styles.activeTagText}>Active Now</Text>
                              </View>

                              <View
                                style={[
                                  styles.streamTag,
                                  {
                                    backgroundColor: `${tagColor}1F`,
                                    borderColor: `${tagColor}4D`,
                                  },
                                ]}
                              >
                                <MaterialIcons name={tagIcon} size={12} color={tagColor} />
                                <Text style={[styles.streamTagText, { color: tagColor }]}>
                                  {tagLabel}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.startRow}>
                              <Text style={styles.startText}>Start Challenge</Text>
                              <MaterialIcons
                                name="arrow-forward"
                                size={14}
                                color={AppColors.primarySeed}
                              />
                            </View>
                          </View>
                        </View>
                      </BouncingWidget>
                    </View>
                  </StaggeredListItem>
                );
              })}
            </ScrollView>
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.xs,
    minHeight: 56,
  },
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  appBarTitle: { flex: 1, color: '#FFFFFF', fontSize: 18, fontWeight: 'bold' },
  centerPad: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: AppSpacing.xl,
  },
  offlineCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: AppSpacing.lg,
  },
  emptyCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: AppSpacing.lg,
  },
  stateTitle: { fontSize: 17, fontWeight: 'bold', textAlign: 'center' },
  stateBody: { fontSize: 13, textAlign: 'center', marginTop: 8, marginBottom: 20 },
  retryGradBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    minHeight: 48,
    borderRadius: AppRadius.md,
    gap: 8,
  },
  simpleBtn: {
    paddingHorizontal: 20,
    minHeight: 48,
    borderRadius: AppRadius.md,
    justifyContent: 'center',
  },
  retryGradText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 },
  filterBar: {
    paddingHorizontal: AppSpacing.md,
    paddingVertical: AppSpacing.sm,
    borderBottomWidth: 1,
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    gap: 6,
  },
  filterChipText: { fontSize: 12 },
  emptyFilterText: { fontSize: 14, fontWeight: '600', marginTop: 12 },
  viewAllBtn: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  listContent: { padding: AppSpacing.md },
  challengeCard: {
    padding: AppSpacing.lg,
    borderRadius: AppRadius.lg,
    borderWidth: 1,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center' },
  cardIconBox: {
    width: 44,
    height: 44,
    borderRadius: AppRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 16, fontWeight: 'bold' },
  cardMeta: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  cardDesc: { fontSize: 13, lineHeight: 19, marginTop: AppSpacing.md },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: AppSpacing.md,
    flexWrap: 'wrap',
    gap: 8,
  },
  tagsWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  activeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: AppRadius.sm,
    gap: 4,
  },
  activeTagText: { fontSize: 11, fontWeight: 'bold', color: AppColors.accentEmerald },
  streamTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: AppRadius.sm,
    borderWidth: 1,
    gap: 4,
  },
  streamTagText: { fontSize: 10, fontWeight: 'bold' },
  startRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  startText: { fontSize: 12, fontWeight: 'bold', color: AppColors.primarySeed },
});
