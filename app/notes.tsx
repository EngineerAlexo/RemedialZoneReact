import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { StaggeredListItem } from '../src/components/motion/StaggeredListItem';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { UserSessionState } from '../src/services/userSessionState';
import { AppColors, AppRadius, AppSpacing } from '../src/theme/appTheme';

interface SubjectNoteInfo {
  name: string;
  displayName: string;
  color: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  chapterCount: number;
  stream: 'natural' | 'social' | 'both';
}

const ALL_SUBJECTS: SubjectNoteInfo[] = [
  {
    name: 'Biology',
    displayName: 'General Biology',
    color: AppColors.accentRose,
    icon: 'biotech',
    chapterCount: 10,
    stream: 'natural',
  },
  {
    name: 'Chemistry',
    displayName: 'General Chemistry',
    color: AppColors.accentPurple,
    icon: 'science',
    chapterCount: 8,
    stream: 'natural',
  },
  {
    name: 'Mathematics',
    displayName: 'Remedial Mathematics (Natural)',
    color: AppColors.primarySeed,
    icon: 'calculate',
    chapterCount: 11,
    stream: 'natural',
  },
  {
    name: 'Physics',
    displayName: 'General Physics',
    color: AppColors.accentAmber,
    icon: 'bolt',
    chapterCount: 15,
    stream: 'natural',
  },
  {
    name: 'History',
    displayName: 'History of Ethiopia & The Horn',
    color: '#D97706',
    icon: 'history-edu',
    chapterCount: 9,
    stream: 'social',
  },
  {
    name: 'Geography',
    displayName: 'Geography of Ethiopia & The Horn',
    color: AppColors.accentEmerald,
    icon: 'map',
    chapterCount: 5,
    stream: 'social',
  },
  {
    name: 'Mathematics',
    displayName: 'Remedial Mathematics (Social)',
    color: '#2563EB',
    icon: 'insert-chart-outlined',
    chapterCount: 11,
    stream: 'social',
  },
  {
    name: 'English',
    displayName: 'Communicative English',
    color: AppColors.accentTeal,
    icon: 'translate',
    chapterCount: 6,
    stream: 'both',
  },
];

export default function NotesRoute() {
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
    () => ALL_SUBJECTS.filter((s) => s.stream === 'both' || s.stream === userStream),
    [userStream],
  );

  const openChapter = (subject: SubjectNoteInfo, chapterNum: number) => {
    const fileName = `${subject.name}Chapter${chapterNum}.html`;
    const title = `${subject.displayName} - Chapter ${chapterNum}`;
    router.push(`/chapter?file=${fileName}&title=${encodeURIComponent(title)}` as never);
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
        <View style={{ flex: 1 }}>
          <Text style={styles.appBarTitle}>
            {isSocial ? 'Social Chapter Notes' : 'Natural Chapter Notes'}
          </Text>
          <Text style={styles.appBarSub}>
            {isSocial ? 'Social Stream Revision Notes' : 'Natural Stream Revision Notes'}
          </Text>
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
              ? `Social Stream Subjects (${filteredSubjects.length})`
              : `Natural Stream Subjects (${filteredSubjects.length})`}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.listContent}>
        {filteredSubjects.map((subject, index) => {
          const key = `${subject.stream}-${subject.displayName}`;
          const isOpen = expanded[key] ?? false;

          return (
            <StaggeredListItem key={key} index={index}>
              <View
                style={[
                  styles.subjectCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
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
                      {subject.displayName}
                    </Text>
                    <Text style={[styles.subjectSub, { color: colors.textSecondary }]}>
                      {subject.chapterCount} Chapter Notes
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
                          <BouncingWidget onTap={() => openChapter(subject, chapterNum)}>
                            <View
                              style={[
                                styles.chapterRow,
                                {
                                  backgroundColor: isDark
                                    ? `${subject.color}26`
                                    : `${subject.color}12`,
                                  borderColor: `${subject.color}40`,
                                },
                              ]}
                            >
                              <View
                                style={[
                                  styles.chapterIconCircle,
                                  { backgroundColor: `${subject.color}33` },
                                ]}
                              >
                                <MaterialIcons name="description" size={16} color={subject.color} />
                              </View>
                              <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={[styles.chapterTitle, { color: colors.textPrimary }]}>
                                  Chapter {chapterNum} Notes
                                </Text>
                                <Text style={[styles.chapterSub, { color: colors.textSecondary }]}>
                                  {subject.displayName} • Chapter {chapterNum}
                                </Text>
                              </View>
                              <MaterialIcons
                                name="arrow-forward-ios"
                                size={14}
                                color={isDark ? 'rgba(255,255,255,0.38)' : '#9CA3AF'}
                              />
                            </View>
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
    borderWidth: 1,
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
  chapterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: AppRadius.sm,
    borderWidth: 1,
    minHeight: 54,
  },
  chapterIconCircle: { padding: 6, borderRadius: 16 },
  chapterTitle: { fontSize: 13, fontWeight: '600' },
  chapterSub: { fontSize: 11, marginTop: 1 },
});
