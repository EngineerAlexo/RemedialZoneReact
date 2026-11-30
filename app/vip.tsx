import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { StaggeredListItem } from '../src/components/motion/StaggeredListItem';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { UserSessionState } from '../src/services/userSessionState';
import { AppColors, AppRadius, AppSpacing } from '../src/theme/appTheme';

interface VipSubject {
  prefix: string;
  title: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  color: string;
  chapterCount: number;
  stream: 'natural' | 'social' | 'both';
}

const VIP_SUBJECTS: VipSubject[] = [
  {
    prefix: 'Biology',
    title: 'General Biology Quizzes',
    icon: 'biotech',
    color: AppColors.accentRose,
    chapterCount: 10,
    stream: 'natural',
  },
  {
    prefix: 'Chemistry',
    title: 'General Chemistry Quizzes',
    icon: 'science',
    color: AppColors.accentPurple,
    chapterCount: 8,
    stream: 'natural',
  },
  {
    prefix: 'Mathematics',
    title: 'Remedial Mathematics (Natural) Quizzes',
    icon: 'calculate',
    color: AppColors.primarySeed,
    chapterCount: 11,
    stream: 'natural',
  },
  {
    prefix: 'Physics',
    title: 'General Physics Quizzes',
    icon: 'bolt',
    color: AppColors.accentAmber,
    chapterCount: 15,
    stream: 'natural',
  },
  {
    prefix: 'Geography',
    title: 'Geography of Ethiopia Quizzes',
    icon: 'map',
    color: AppColors.accentEmerald,
    chapterCount: 8,
    stream: 'social',
  },
  {
    prefix: 'History',
    title: 'History of Ethiopia Quizzes',
    icon: 'history-edu',
    color: '#D97706',
    chapterCount: 9,
    stream: 'social',
  },
  {
    prefix: 'Mathematics',
    title: 'Remedial Mathematics (Social) Quizzes',
    icon: 'insert-chart-outlined',
    color: '#2563EB',
    chapterCount: 11,
    stream: 'social',
  },
  {
    prefix: 'English',
    title: 'Communicative English Quizzes',
    icon: 'translate',
    color: AppColors.accentTeal,
    chapterCount: 6,
    stream: 'both',
  },
];

export default function VipRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();
  const [userStream, setUserStream] = useState('natural');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    void (async () => {
      const stream = await UserSessionState.getUserStream();
      if (active) setUserStream(stream);
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredSubjects = useMemo(
    () => VIP_SUBJECTS.filter((s) => s.stream === 'both' || s.stream === userStream),
    [userStream],
  );

  const openQuiz = (subject: VipSubject, chapterNum: number) => {
    const fileName = `${subject.prefix}QuizChapter${chapterNum}.html`;
    const title = `${subject.title} - Chapter ${chapterNum}`;
    router.push(`/quiz?file=${fileName}&title=${encodeURIComponent(title)}` as never);
  };

  const isSocial = userStream === 'social';
  const appBarBg = isDark ? AppColors.darkSurface : isSocial ? '#2563EB' : AppColors.primarySeed;
  const streamAccent = isSocial ? '#2563EB' : AppColors.primarySeed;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      <View style={[styles.appBar, { backgroundColor: appBarBg }]}>
        <Pressable onPress={() => router.back()} accessibilityLabel="Back" style={styles.backBtn}>
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <View>
            <Text style={styles.appBarTitle}>
              {isSocial ? 'Social VIP Quizzes' : 'Natural VIP Quizzes'}
            </Text>
            <Text style={styles.appBarSub}>
              {isSocial ? 'Social Stream Practice Sets' : 'Natural Stream Practice Sets'}
            </Text>
          </View>
          <LinearGradient colors={[...AppColors.vipGradient]} style={styles.headerProBadge}>
            <Text style={styles.proText}>PRO</Text>
          </LinearGradient>
        </View>
      </View>

      <View style={styles.badgeWrap}>
        <View
          style={[
            styles.streamBadge,
            { backgroundColor: isDark ? `${streamAccent}40` : `${streamAccent}1F` },
          ]}
        >
          <MaterialIcons name={isSocial ? 'menu-book' : 'biotech'} size={13} color={streamAccent} />
          <Text
            style={[
              styles.streamBadgeText,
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
            {isSocial
              ? `Social Stream Quizzes (${filteredSubjects.length})`
              : `Natural Stream Quizzes (${filteredSubjects.length})`}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.listContent}>
        {filteredSubjects.map((subject, index) => {
          const key = `${subject.stream}-${subject.title}`;
          const isOpen = expanded[key] ?? false;

          return (
            <StaggeredListItem key={key} index={index}>
              <View
                style={[
                  styles.subjectCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: isDark ? 'rgba(255, 158, 0, 0.3)' : 'rgba(255, 158, 0, 0.25)',
                  },
                ]}
              >
                <Pressable
                  onPress={() => setExpanded((prev) => ({ ...prev, [key]: !isOpen }))}
                  style={styles.subjectHeader}
                >
                  <View style={[styles.subjectIcon, { backgroundColor: `${subject.color}22` }]}>
                    <MaterialIcons name={subject.icon} size={24} color={subject.color} />
                  </View>
                  <View style={{ flex: 1, marginLeft: 14 }}>
                    <Text style={[styles.subjectTitle, { color: colors.textPrimary }]}>
                      {subject.title}
                    </Text>
                    <Text style={[styles.subjectSub, { color: colors.textSecondary }]}>
                      {subject.chapterCount} Chapter Practice Quizzes
                    </Text>
                  </View>
                  <MaterialIcons
                    name={isOpen ? 'expand-less' : 'expand-more'}
                    size={24}
                    color={colors.textSecondary}
                  />
                </Pressable>

                {isOpen ? (
                  <View style={styles.chaptersWrap}>
                    {Array.from({ length: subject.chapterCount }, (_, idx) => {
                      const chapterNum = idx + 1;
                      return (
                        <View key={chapterNum} style={{ marginBottom: 8 }}>
                          <BouncingWidget onTap={() => openQuiz(subject, chapterNum)}>
                            <LinearGradient
                              colors={[
                                isDark ? `${subject.color}2E` : `${subject.color}14`,
                                isDark ? `${subject.color}14` : `${subject.color}08`,
                              ]}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 0 }}
                              style={[styles.quizRow, { borderColor: `${subject.color}4D` }]}
                            >
                              <View
                                style={[
                                  styles.quizIconCircle,
                                  { backgroundColor: `${subject.color}33` },
                                ]}
                              >
                                <MaterialIcons
                                  name="workspace-premium"
                                  size={16}
                                  color={subject.color}
                                />
                              </View>
                              <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={[styles.quizTitle, { color: colors.textPrimary }]}>
                                  Chapter {chapterNum} Practice Quiz
                                </Text>
                                <Text style={[styles.quizSub, { color: colors.textSecondary }]}>
                                  {subject.title} • Chapter {chapterNum}
                                </Text>
                              </View>
                              <LinearGradient
                                colors={[...AppColors.vipGradient]}
                                style={styles.rowProBadge}
                              >
                                <Text style={styles.rowProText}>PRO</Text>
                              </LinearGradient>
                              <MaterialIcons
                                name="arrow-forward-ios"
                                size={14}
                                color={isDark ? 'rgba(255,255,255,0.38)' : '#9CA3AF'}
                                style={{ marginLeft: 8 }}
                              />
                            </LinearGradient>
                          </BouncingWidget>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            </StaggeredListItem>
          );
        })}
      </ScrollView>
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
  appBarTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: 'bold' },
  appBarSub: { color: 'rgba(255,255,255,0.75)', fontSize: 11 },
  headerProBadge: {
    marginLeft: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  proText: { color: '#FFFFFF', fontSize: 10, fontWeight: 'bold' },
  badgeWrap: {
    paddingHorizontal: AppSpacing.md,
    paddingVertical: AppSpacing.sm,
    flexDirection: 'row',
  },
  streamBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  streamBadgeText: { fontSize: 11, fontWeight: 'bold' },
  listContent: { paddingHorizontal: AppSpacing.md, paddingBottom: AppSpacing.lg },
  subjectCard: {
    borderRadius: AppRadius.md,
    borderWidth: 1.2,
    marginBottom: AppSpacing.md,
    overflow: 'hidden',
  },
  subjectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.md,
    paddingVertical: 14,
    minHeight: 68,
  },
  subjectIcon: {
    width: 44,
    height: 44,
    borderRadius: AppRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectTitle: { fontSize: 15, fontWeight: 'bold' },
  subjectSub: { fontSize: 12, marginTop: 2 },
  chaptersWrap: { paddingHorizontal: AppSpacing.md, paddingBottom: AppSpacing.md },
  quizRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: AppRadius.sm,
    borderWidth: 1,
    minHeight: 54,
  },
  quizIconCircle: { padding: 6, borderRadius: 16 },
  quizTitle: { fontSize: 13, fontWeight: '600' },
  quizSub: { fontSize: 11, marginTop: 1 },
  rowProBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  rowProText: { color: '#FFFFFF', fontSize: 9, fontWeight: 'bold' },
});
