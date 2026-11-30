import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChallengeModel, ChallengeSubmissionModel } from '../models/challengeModel';
import { useAppTheme } from '../providers/ThemeProvider';
import { SessionKeys } from '../routing/routeGuard';
import { ChallengeService } from '../services/challengeService';
import { AppColors, AppRadius, AppSpacing } from '../theme/appTheme';
import { showConfirm } from '../utils/appAlert';
import { BouncingWidget } from './motion/BouncingWidget';
import { ShimmerBox, ShimmerListCard } from './motion/ShimmerLoading';

const challengeService = new ChallengeService();

export function ChallengeDetailView({ challengeId }: { challengeId: string }) {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();

  const [challenge, setChallenge] = useState<ChallengeModel | null>(null);
  const [existingSubmission, setExistingSubmission] = useState<ChallengeSubmissionModel | null>(
    null,
  );
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentUserUid, setCurrentUserUid] = useState<string | null>(null);
  const [snack, setSnack] = useState<{ message: string; color: string } | null>(null);

  const showToast = (message: string, color: string) => {
    setSnack({ message, color });
    setTimeout(() => setSnack(null), 3500);
  };

  const loadChallengeAndSubmission = useCallback(async () => {
    setIsLoading(true);
    setIsOffline(false);
    setErrorMessage(null);

    try {
      const net = await NetInfo.fetch();
      if (net.isConnected === false) {
        setIsOffline(true);
        setIsLoading(false);
        return;
      }

      // 1:1 legacy defect preserved (challenge_detail_page.dart:58):
      // reads CurrentUser (email) instead of CurrentUserUid
      const userIdentifier =
        (await AsyncStorage.getItem(SessionKeys.currentUserKey)) ?? 'anonymous';
      setCurrentUserUid(userIdentifier);

      const loaded = await challengeService.getChallengeByIdAsync(challengeId);
      if (!loaded) {
        setErrorMessage('Challenge not found or has been removed.');
        setIsLoading(false);
        return;
      }

      const submission = await challengeService.getSubmissionAsync(challengeId, userIdentifier);
      setChallenge(loaded);
      setExistingSubmission(submission);
      setIsLoading(false);
    } catch (ex) {
      setErrorMessage(ex instanceof Error ? ex.message : String(ex));
      setIsLoading(false);
    }
  }, [challengeId]);

  useEffect(() => {
    void (async () => {
      await loadChallengeAndSubmission();
    })();
  }, [loadChallengeAndSubmission]);

  const onSubmitAnswers = async () => {
    if (!challenge || !currentUserUid) return;

    const answeredCount = Object.keys(selectedAnswers).length;
    const unansweredCount = challenge.questions.length - answeredCount;
    const confirmed = await showConfirm(
      'Submit Challenge',
      unansweredCount > 0
        ? `You have ${unansweredCount} unanswered questions. Once submitted, you cannot change your answers. Submit now?`
        : 'Are you sure you want to submit your answers? This cannot be undone.',
      { confirmText: 'Submit Now', cancelText: 'Review' },
    );

    if (!confirmed) return;

    setIsSubmitting(true);
    try {
      let calculatedScore = 0;
      const answerList: number[] = [];

      for (let i = 0; i < challenge.questions.length; i += 1) {
        const chosen = selectedAnswers[i] ?? -1;
        answerList.push(chosen);
        if (chosen === challenge.questions[i].correctOptionIndex) {
          calculatedScore += 1;
        }
      }

      const storedEmail = await AsyncStorage.getItem(SessionKeys.currentUserKey);
      const userEmail = storedEmail ?? currentUserUid ?? 'anonymous';

      const submission = new ChallengeSubmissionModel({
        challengeId,
        uid: currentUserUid,
        userEmail,
        answers: answerList,
        score: calculatedScore,
        totalQuestions: challenge.questions.length,
        submittedAt: new Date(),
      });

      const ok = await challengeService.submitChallengeAnswersAsync(submission);
      if (ok) {
        setExistingSubmission(submission);
        showToast('Challenge submitted successfully!', AppColors.accentEmerald);
      } else {
        showToast('Failed to submit. Please check your connection.', AppColors.accentRose);
      }
    } catch (ex) {
      showToast(`Error: ${ex instanceof Error ? ex.message : String(ex)}`, AppColors.accentRose);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      <View
        style={[
          styles.appBar,
          { backgroundColor: isDark ? AppColors.darkSurface : AppColors.primarySeed },
        ]}
      >
        <Pressable onPress={() => router.back()} accessibilityLabel="Back" style={styles.backBtn}>
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>
        <Text numberOfLines={1} style={styles.appBarTitle}>
          {challenge?.title ?? 'Challenge Details'}
        </Text>
      </View>

      {isLoading ? (
        <View style={{ padding: AppSpacing.md, gap: AppSpacing.md }}>
          <ShimmerBox width="100%" height={120} />
          <ShimmerListCard />
          <ShimmerListCard />
          <ShimmerListCard />
        </View>
      ) : isOffline ? (
        <View style={styles.center}>
          <MaterialIcons name="wifi-off" size={48} color={AppColors.accentRose} />
          <Text style={[styles.offlineText, { color: colors.textPrimary }]}>
            Internet connection required.
          </Text>
          <Pressable
            onPress={() => void loadChallengeAndSubmission()}
            style={[styles.primaryBtn, { backgroundColor: AppColors.primarySeed }]}
          >
            <Text style={styles.primaryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : errorMessage || !challenge ? (
        <View style={styles.center}>
          <Text style={{ color: colors.textPrimary }}>
            {errorMessage ?? 'Challenge unavailable.'}
          </Text>
        </View>
      ) : existingSubmission ? (
        <ScrollView contentContainerStyle={styles.scoreScroll}>
          <View
            style={[
              styles.scoreCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.trophyCircle}>
              <MaterialIcons name="emoji-events" size={38} color={AppColors.accentEmerald} />
            </View>
            <Text style={[styles.completedTitle, { color: colors.textPrimary }]}>
              Challenge Completed!
            </Text>
            <Text style={[styles.completedSub, { color: colors.textSecondary }]}>
              Your score has been registered on the server.
            </Text>

            <View
              style={[
                styles.scoreBox,
                {
                  backgroundColor: isDark
                    ? AppColors.darkSurfaceVariant
                    : AppColors.lightSurfaceVariant,
                },
              ]}
            >
              <Text
                style={[
                  styles.scoreBig,
                  { color: isDark ? AppColors.darkAccentBlue : AppColors.primarySeed },
                ]}
              >
                {existingSubmission.score} / {existingSubmission.totalQuestions}
              </Text>
              <Text style={styles.scorePct}>
                {Math.trunc(
                  (existingSubmission.score /
                    (existingSubmission.totalQuestions > 0
                      ? existingSubmission.totalQuestions
                      : 1)) *
                    100,
                )}
                % Correct
              </Text>
            </View>

            <Text style={styles.resubmitNote}>
              Resubmission is blocked for competitive fairness.
            </Text>

            <Pressable
              onPress={() => router.back()}
              style={[styles.primaryBtn, { backgroundColor: AppColors.primarySeed }]}
            >
              <MaterialIcons name="arrow-back" size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Back to Challenges</Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.formScroll}>
          <View style={styles.formInner}>
            <LinearGradient colors={[...AppColors.primaryGradient]} style={styles.bannerCard}>
              <Text style={styles.bannerTitle}>{challenge.title}</Text>
              {challenge.description.length > 0 ? (
                <Text style={styles.bannerDesc}>{challenge.description}</Text>
              ) : null}
              <View style={styles.countPill}>
                <MaterialIcons name="help-outline" size={14} color="#FFFFFF" />
                <Text style={styles.countPillText}>
                  {challenge.questions.length} Questions • Single Attempt
                </Text>
              </View>
            </LinearGradient>

            {challenge.questions.map((question, qIndex) => {
              const chosenOpt = selectedAnswers[qIndex];
              return (
                <View
                  key={question.id || String(qIndex)}
                  style={[
                    styles.questionCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.questionHeader}>
                    <View
                      style={[
                        styles.qNumBadge,
                        {
                          backgroundColor: isDark
                            ? 'rgba(96, 165, 250, 0.15)'
                            : 'rgba(30, 86, 160, 0.15)',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.qNumText,
                          { color: isDark ? AppColors.darkAccentBlue : AppColors.primarySeed },
                        ]}
                      >
                        Q{qIndex + 1}
                      </Text>
                    </View>
                    <Text style={[styles.qText, { color: colors.textPrimary }]}>
                      {question.text}
                    </Text>
                  </View>

                  <View style={{ marginTop: AppSpacing.md, gap: AppSpacing.xs }}>
                    {question.options.map((optText, optIndex) => {
                      const isChosen = chosenOpt === optIndex;
                      return (
                        <Pressable
                          key={optIndex}
                          onPress={() =>
                            setSelectedAnswers((prev) => ({ ...prev, [qIndex]: optIndex }))
                          }
                          style={[
                            styles.optionRow,
                            {
                              backgroundColor: isChosen
                                ? isDark
                                  ? 'rgba(30, 58, 138, 0.4)'
                                  : '#EFF6FF'
                                : isDark
                                  ? 'rgba(51, 65, 85, 0.4)'
                                  : AppColors.lightSurfaceVariant,
                              borderColor: isChosen
                                ? isDark
                                  ? AppColors.darkAccentBlue
                                  : AppColors.primarySeed
                                : colors.border,
                              borderWidth: isChosen ? 1.6 : 1,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.radioCircle,
                              {
                                backgroundColor: isChosen
                                  ? isDark
                                    ? AppColors.darkAccentBlue
                                    : AppColors.primarySeed
                                  : 'transparent',
                                borderColor: isChosen
                                  ? isDark
                                    ? AppColors.darkAccentBlue
                                    : AppColors.primarySeed
                                  : colors.textSecondary,
                              },
                            ]}
                          >
                            {isChosen ? (
                              <MaterialIcons name="check" size={12} color="#FFFFFF" />
                            ) : null}
                          </View>
                          <Text
                            style={[
                              styles.optionText,
                              {
                                fontWeight: isChosen ? 'bold' : 'normal',
                                color: isChosen
                                  ? isDark
                                    ? '#93C5FD'
                                    : AppColors.primarySeed
                                  : colors.textPrimary,
                              },
                            ]}
                          >
                            {optText}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}

            <BouncingWidget onTap={isSubmitting ? null : () => void onSubmitAnswers()}>
              <LinearGradient colors={[...AppColors.primaryGradient]} style={styles.submitBtn}>
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <View style={styles.submitRow}>
                    <MaterialIcons name="send" size={18} color="#FFFFFF" />
                    <Text style={styles.submitText}>Submit Challenge Answers</Text>
                  </View>
                )}
              </LinearGradient>
            </BouncingWidget>
          </View>
        </ScrollView>
      )}

      {snack ? (
        <View style={[styles.snackBar, { backgroundColor: snack.color }]}>
          <Text style={styles.snackText}>{snack.message}</Text>
        </View>
      ) : null}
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
  backBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  appBarTitle: { flex: 1, color: '#FFFFFF', fontSize: 17, fontWeight: 'bold', marginRight: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  offlineText: { fontSize: 15, fontWeight: '600' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    minHeight: 48,
    borderRadius: AppRadius.md,
    gap: 8,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 },
  scoreScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: AppSpacing.lg,
  },
  scoreCard: {
    width: '100%',
    maxWidth: 500,
    padding: AppSpacing.lg,
    borderRadius: AppRadius.xl,
    borderWidth: 1,
    alignItems: 'center',
  },
  trophyCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: AppSpacing.md,
  },
  completedTitle: { fontSize: 20, fontWeight: 'bold' },
  completedSub: { fontSize: 12, marginTop: 4, textAlign: 'center' },
  scoreBox: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: AppRadius.md,
    alignItems: 'center',
    marginVertical: AppSpacing.md,
  },
  scoreBig: { fontSize: 28, fontWeight: '900' },
  scorePct: { fontSize: 13, fontWeight: 'bold', color: AppColors.accentEmerald, marginTop: 2 },
  resubmitNote: {
    fontSize: 11,
    color: AppColors.accentAmber,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: AppSpacing.md,
  },
  formScroll: { padding: AppSpacing.md, paddingBottom: AppSpacing.xl, alignItems: 'center' },
  formInner: { width: '100%', maxWidth: 680 },
  bannerCard: {
    padding: AppSpacing.lg,
    borderRadius: AppRadius.lg,
    marginBottom: AppSpacing.lg,
  },
  bannerTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: 'bold' },
  bannerDesc: { color: 'rgba(255,255,255,0.92)', fontSize: 13, lineHeight: 19, marginTop: 8 },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: AppRadius.sm,
    marginTop: AppSpacing.md,
    gap: 6,
  },
  countPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  questionCard: {
    padding: AppSpacing.md,
    borderRadius: AppRadius.lg,
    borderWidth: 1,
    marginBottom: AppSpacing.md,
  },
  questionHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: AppSpacing.sm },
  qNumBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: AppRadius.sm },
  qNumText: { fontSize: 12, fontWeight: 'bold' },
  qText: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 48,
    borderRadius: AppRadius.md,
    gap: AppSpacing.sm,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { flex: 1, fontSize: 13 },
  submitBtn: {
    height: 52,
    borderRadius: AppRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: AppSpacing.sm,
  },
  submitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: 'bold' },
  snackBar: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  snackText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});
