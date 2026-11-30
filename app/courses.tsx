import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { StaggeredListItem } from '../src/components/motion/StaggeredListItem';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { CancelToken, CoursePdfService, createCancelToken } from '../src/services/coursePdfService';
import { UserSessionState } from '../src/services/userSessionState';
import { AppColors, AppRadius, AppSpacing } from '../src/theme/appTheme';
import { showConfirm } from '../src/utils/appAlert';

interface CourseItem {
  title: string;
  description: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  downloadUrl: string;
  fileName: string;
  stream: 'natural' | 'social' | 'both';
  accentColor: string;
}

// 1:1 parity with lib/views/courses_page.dart (including both Natural & Social Math -> Maths.pdf)
const COURSES: CourseItem[] = [
  {
    title: 'Remedial Mathematics (Natural)',
    description: 'Comprehensive natural science remedial mathematics module',
    icon: 'calculate',
    downloadUrl:
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/Maths.pdf',
    fileName: 'Maths.pdf',
    stream: 'natural',
    accentColor: AppColors.primarySeed,
  },
  {
    title: 'General Biology',
    description: 'Remedial biology curriculum, diagrams & core concepts',
    icon: 'biotech',
    downloadUrl:
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/Biology.pdf',
    fileName: 'Biology.pdf',
    stream: 'natural',
    accentColor: AppColors.accentRose,
  },
  {
    title: 'General Chemistry',
    description: 'Remedial chemistry textbook, formulas & reaction modules',
    icon: 'science',
    downloadUrl:
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/Chemistry.pdf',
    fileName: 'Chemistry.pdf',
    stream: 'natural',
    accentColor: AppColors.accentPurple,
  },
  {
    title: 'General Physics',
    description: 'Remedial physics comprehensive guide & mechanics',
    icon: 'bolt',
    downloadUrl:
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/Physics.pdf',
    fileName: 'Physics.pdf',
    stream: 'natural',
    accentColor: AppColors.accentAmber,
  },
  {
    title: 'Remedial Mathematics (Social)',
    description: 'Social science remedial mathematics module & statistics',
    icon: 'insert-chart-outlined',
    downloadUrl:
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/Maths.pdf',
    fileName: 'Maths.pdf',
    stream: 'social',
    accentColor: '#2563EB',
  },
  {
    title: 'Geography of Ethiopia & The Horn',
    description: 'Physical, human & regional geography textbook',
    icon: 'map',
    downloadUrl:
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/Geography.pdf',
    fileName: 'Geography.pdf',
    stream: 'social',
    accentColor: AppColors.accentEmerald,
  },
  {
    title: 'History of Ethiopia & The Horn',
    description: 'Ethiopian history, heritage & development modules',
    icon: 'history-edu',
    downloadUrl:
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/History.pdf',
    fileName: 'History.pdf',
    stream: 'social',
    accentColor: '#D97706',
  },
  {
    title: 'Communicative English',
    description: 'Remedial English language skills, reading & grammar',
    icon: 'translate',
    downloadUrl:
      'https://github.com/EngineerAlexo/Remedial-Course-Materials/releases/download/v1.0/English.pdf',
    fileName: 'English.pdf',
    stream: 'both',
    accentColor: AppColors.accentTeal,
  },
];

export default function CoursesRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();

  const [userStream, setUserStream] = useState('natural');
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadStatus, setDownloadStatus] = useState<Record<string, boolean>>({});
  const [fileSizes, setFileSizes] = useState<Record<string, string>>({});
  const [updateAvailable, setUpdateAvailable] = useState<Record<string, boolean>>({});
  const checkingUpdateRef = useRef<Record<string, boolean>>({});

  // Download modal state
  const [downloadingCourse, setDownloadingCourse] = useState<CourseItem | null>(null);
  const [isUpdatingDownload, setIsUpdatingDownload] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [receivedBytes, setReceivedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [downloadStatusText, setDownloadStatusText] = useState('Connecting to repository...');
  const activeCancelTokenRef = useRef<CancelToken | null>(null);

  // Options bottom sheet & snackbar
  const [optionsCourse, setOptionsCourse] = useState<CourseItem | null>(null);
  const [snack, setSnack] = useState<{
    message: string;
    color: string;
    retryCourse?: CourseItem;
    retryUpdate?: boolean;
  } | null>(null);

  const showToast = (
    message: string,
    color: string = AppColors.primarySeed,
    retryCourse?: CourseItem,
    retryUpdate?: boolean,
  ) => {
    setSnack({ message, color, retryCourse, retryUpdate });
    setTimeout(() => setSnack(null), retryCourse ? 6000 : 3000);
  };

  const checkOnlineUpdateInBackground = useCallback(async (course: CourseItem) => {
    if (checkingUpdateRef.current[course.fileName]) return;
    checkingUpdateRef.current[course.fileName] = true;
    try {
      const hasUpdate = await CoursePdfService.checkForOnlineUpdate(
        course.downloadUrl,
        course.fileName,
      );
      if (hasUpdate) {
        setUpdateAvailable((prev) => ({ ...prev, [course.fileName]: true }));
      }
    } finally {
      checkingUpdateRef.current[course.fileName] = false;
    }
  }, []);

  const refreshAllCacheStatuses = useCallback(async () => {
    for (const course of COURSES) {
      const isDownloaded = await CoursePdfService.isPdfDownloaded(course.fileName);
      const size = isDownloaded
        ? await CoursePdfService.getFormattedFileSize(course.fileName)
        : null;

      setDownloadStatus((prev) => ({ ...prev, [course.fileName]: isDownloaded }));
      setFileSizes((prev) => {
        const next = { ...prev };
        if (size) {
          next[course.fileName] = size;
        } else {
          delete next[course.fileName];
        }
        return next;
      });

      if (isDownloaded) {
        void checkOnlineUpdateInBackground(course);
      }
    }
  }, [checkOnlineUpdateInBackground]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const stream = await UserSessionState.getUserStream();
      if (active) setUserStream(stream);
      await refreshAllCacheStatuses();
    })();
    return () => {
      active = false;
    };
  }, [refreshAllCacheStatuses]);

  const launchInternalViewer = async (course: CourseItem) => {
    const localPath = await CoursePdfService.getLocalFilePath(course.fileName);
    if (!localPath) {
      showToast('File not found in storage. Please tap Download.', AppColors.accentRose);
      return;
    }
    router.push(
      `/pdf-viewer?file=${encodeURIComponent(localPath)}&title=${encodeURIComponent(course.title)}` as never,
    );
  };

  const downloadCourseWithDialog = async (course: CourseItem, isUpdate = false) => {
    const cancelToken = createCancelToken();
    activeCancelTokenRef.current = cancelToken;

    setDownloadingCourse(course);
    setIsUpdatingDownload(isUpdate);
    setDownloadProgress(0);
    setReceivedBytes(0);
    setTotalBytes(0);
    setDownloadStatusText('Connecting to repository...');

    try {
      const savedPath = await CoursePdfService.downloadPdf({
        url: course.downloadUrl,
        fileName: course.fileName,
        cancelToken,
        onProgress: (prog, recv, total) => {
          setDownloadProgress(prog);
          setReceivedBytes(recv);
          setTotalBytes(total);
          setDownloadStatusText('Downloading textbook into private storage...');
        },
      });

      setDownloadingCourse(null);
      const formattedSize = await CoursePdfService.getFormattedFileSize(course.fileName);
      setDownloadStatus((prev) => ({ ...prev, [course.fileName]: true }));
      setUpdateAvailable((prev) => ({ ...prev, [course.fileName]: false }));
      if (formattedSize) {
        setFileSizes((prev) => ({ ...prev, [course.fileName]: formattedSize }));
      }

      showToast(`${course.title} is now downloaded and ready offline!`, AppColors.accentEmerald);
      router.push(
        `/pdf-viewer?file=${encodeURIComponent(savedPath)}&title=${encodeURIComponent(course.title)}` as never,
      );
    } catch (err) {
      setDownloadingCourse(null);
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (rawMsg.toLowerCase().includes('cancelled')) return;

      let errorMsg = rawMsg.replace(/^Exception:\s*/i, '');
      if (
        Platform.OS === 'web' &&
        (errorMsg.includes('Failed to fetch') || errorMsg.includes('CORS'))
      ) {
        errorMsg =
          'Browser CORS policy blocked GitHub Releases PDF download on web. Use the Android build for direct downloads.';
      }
      showToast(errorMsg, AppColors.accentRose, course, isUpdate);
    }
  };

  const openCourse = async (course: CourseItem) => {
    const isDownloaded = downloadStatus[course.fileName] ?? false;
    if (!isDownloaded) {
      await downloadCourseWithDialog(course);
      return;
    }

    if (updateAvailable[course.fileName]) {
      const shouldUpdate = await showConfirm(
        'Update Available',
        `A newer version of "${course.title}" was updated online on GitHub.\n\nWould you like to download the updated version now or open your existing cached offline copy?`,
        { confirmText: 'Update Now', cancelText: 'Open Offline' },
      );
      if (shouldUpdate) {
        await downloadCourseWithDialog(course, true);
        return;
      }
    }

    await launchInternalViewer(course);
  };

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return COURSES.filter((c) => {
      if (c.stream !== 'both' && c.stream !== userStream) return false;
      if (q.length > 0) {
        return c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q);
      }
      return true;
    });
  }, [searchQuery, userStream]);

  const isSocial = userStream === 'social';
  const appBarBg = isDark ? AppColors.darkSurface : isSocial ? '#2563EB' : AppColors.primarySeed;
  const streamAccent = isSocial ? '#2563EB' : AppColors.primarySeed;

  const percentStr =
    downloadProgress >= 0 ? `${Math.round(downloadProgress * 100)}%` : 'Downloading...';
  const byteInfo =
    totalBytes > 0
      ? `${(receivedBytes / (1024 * 1024)).toFixed(1)} MB / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB`
      : receivedBytes > 0
        ? `${(receivedBytes / (1024 * 1024)).toFixed(1)} MB downloaded`
        : '';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      {/* AppBar */}
      <View style={[styles.appBar, { backgroundColor: appBarBg }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityLabel="Back"
          style={styles.appBarBack}
        >
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.appBarTitle}>
            {isSocial ? 'Social Science Courses' : 'Natural Science Courses'}
          </Text>
          <Text style={styles.appBarSub}>Official Textbooks & Modules</Text>
        </View>
      </View>

      {/* Search & Filter Header */}
      <View style={styles.headerBlock}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <MaterialIcons name="search" size={20} color={colors.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search textbooks & modules..."
            placeholderTextColor={colors.textSecondary}
            style={[styles.searchInput, { color: colors.textPrimary }]}
          />
          {searchQuery.length > 0 ? (
            <Pressable
              onPress={() => setSearchQuery('')}
              accessibilityLabel="Clear search"
              style={styles.clearBtn}
            >
              <MaterialIcons name="clear" size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filterMetaRow}>
          <View
            style={[
              styles.streamBadge,
              {
                backgroundColor: isDark ? `${streamAccent}40` : `${streamAccent}1F`,
              },
            ]}
          >
            <MaterialIcons
              name={isSocial ? 'menu-book' : 'biotech'}
              size={13}
              color={streamAccent}
            />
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
                ? `Social Stream Modules (${filteredCourses.length})`
                : `Natural Stream Modules (${filteredCourses.length})`}
            </Text>
          </View>

          <Pressable
            onPress={() => void refreshAllCacheStatuses()}
            style={styles.refreshBtn}
            accessibilityLabel="Refresh cache status"
          >
            <MaterialIcons name="refresh" size={15} color={colors.primary} />
            <Text style={[styles.refreshText, { color: colors.primary }]}>Refresh</Text>
          </Pressable>
        </View>

        {/* Storage Notice */}
        <View
          style={[
            styles.noticeBox,
            {
              backgroundColor: isDark ? 'rgba(56, 189, 248, 0.15)' : 'rgba(30, 86, 160, 0.08)',
              borderColor: isDark ? 'rgba(56, 189, 248, 0.25)' : 'rgba(30, 86, 160, 0.25)',
            },
          ]}
        >
          <MaterialIcons
            name="offline-pin"
            size={18}
            color={isDark ? '#38BDF8' : AppColors.primarySeed}
          />
          <Text style={[styles.noticeText, { color: colors.textSecondary }]}>
            {Platform.OS === 'web'
              ? 'Textbooks cache in your browser IndexedDB for offline reading (note: browser storage is not OS-private, and GitHub Releases downloads may be blocked by CORS).'
              : 'Textbooks download once into private app storage for fast, permanent offline reading without external viewers.'}
          </Text>
        </View>
      </View>

      {/* Course List */}
      {filteredCourses.length === 0 ? (
        <View style={styles.emptyCenter}>
          <MaterialIcons name="search-off" size={54} color={colors.textSecondary} />
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No courses found</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.listContent}>
          {filteredCourses.map((course, index) => {
            const isDownloaded = downloadStatus[course.fileName] ?? false;
            const fileSize = fileSizes[course.fileName];
            const hasUpdate = updateAvailable[course.fileName] ?? false;

            const badgeColor =
              course.stream === 'natural'
                ? AppColors.primarySeed
                : course.stream === 'social'
                  ? AppColors.accentRose
                  : AppColors.accentTeal;
            const badgeText =
              course.stream === 'natural'
                ? 'NATURAL'
                : course.stream === 'social'
                  ? 'SOCIAL'
                  : 'COMMON';

            return (
              <StaggeredListItem key={`${course.stream}-${course.title}`} index={index}>
                <View style={{ marginBottom: AppSpacing.sm }}>
                  <BouncingWidget onTap={() => void openCourse(course)}>
                    <View
                      style={[
                        styles.courseCard,
                        {
                          backgroundColor: colors.surface,
                          borderColor: hasUpdate ? AppColors.accentAmber : colors.border,
                          borderWidth: hasUpdate ? 1.5 : 1,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.courseIconBox,
                          { backgroundColor: `${course.accentColor}22` },
                        ]}
                      >
                        <MaterialIcons name={course.icon} size={26} color={course.accentColor} />
                      </View>

                      <View style={{ flex: 1, marginLeft: AppSpacing.md }}>
                        <View style={styles.courseTitleRow}>
                          <Text style={[styles.courseTitle, { color: colors.textPrimary }]}>
                            {course.title}
                          </Text>
                          <View style={[styles.tagPill, { backgroundColor: `${badgeColor}26` }]}>
                            <Text style={[styles.tagPillText, { color: badgeColor }]}>
                              {badgeText}
                            </Text>
                          </View>
                        </View>

                        <Text style={[styles.courseDesc, { color: colors.textSecondary }]}>
                          {course.description}
                        </Text>

                        <View style={styles.statusRow}>
                          {isDownloaded ? (
                            <>
                              <MaterialIcons
                                name="check-circle"
                                size={13}
                                color={AppColors.accentEmerald}
                              />
                              <Text style={styles.offlineReadyText}>
                                {fileSize ? `Offline Ready (${fileSize})` : 'Offline Ready'}
                              </Text>
                              {hasUpdate ? (
                                <View style={styles.updatePill}>
                                  <MaterialIcons
                                    name="update"
                                    size={10}
                                    color={AppColors.accentAmber}
                                  />
                                  <Text style={styles.updatePillText}>Update available</Text>
                                </View>
                              ) : null}
                            </>
                          ) : (
                            <>
                              <MaterialIcons
                                name="cloud-download"
                                size={13}
                                color={colors.textSecondary}
                              />
                              <Text
                                style={[styles.tapDownloadText, { color: colors.textSecondary }]}
                              >
                                Tap to download (1-time)
                              </Text>
                            </>
                          )}
                        </View>
                      </View>

                      <View style={styles.cardActions}>
                        {!isDownloaded ? (
                          <Pressable
                            onPress={() => void downloadCourseWithDialog(course)}
                            style={[styles.actionBtn, { backgroundColor: course.accentColor }]}
                          >
                            <MaterialIcons name="download" size={16} color="#FFFFFF" />
                            <Text style={styles.actionBtnText}>Download</Text>
                          </Pressable>
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Pressable
                              onPress={() => void openCourse(course)}
                              style={[
                                styles.actionBtn,
                                { backgroundColor: AppColors.accentEmerald },
                              ]}
                            >
                              <MaterialIcons name="menu-book" size={15} color="#FFFFFF" />
                              <Text style={styles.actionBtnText}>Read</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => setOptionsCourse(course)}
                              accessibilityLabel={`Options for ${course.title}`}
                              style={styles.moreBtn}
                            >
                              <MaterialIcons
                                name="more-vert"
                                size={20}
                                color={colors.textSecondary}
                              />
                            </Pressable>
                          </View>
                        )}
                      </View>
                    </View>
                  </BouncingWidget>
                </View>
              </StaggeredListItem>
            );
          })}
        </ScrollView>
      )}

      {/* Download Progress Modal */}
      <Modal visible={downloadingCourse !== null} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.progressDialog,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
          >
            {downloadingCourse ? (
              <>
                <View style={styles.progressHeader}>
                  <View
                    style={[
                      styles.progressIcon,
                      { backgroundColor: `${downloadingCourse.accentColor}26` },
                    ]}
                  >
                    <MaterialIcons
                      name={downloadingCourse.icon}
                      size={24}
                      color={downloadingCourse.accentColor}
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.progressTitle, { color: colors.textPrimary }]}>
                      {isUpdatingDownload ? 'Updating Module' : 'Downloading Module'}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.progressCourseName, { color: colors.textSecondary }]}
                    >
                      {downloadingCourse.title}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.progressStatus, { color: colors.textSecondary }]}>
                  {downloadStatusText}
                </Text>

                <View
                  style={[
                    styles.progressTrack,
                    { backgroundColor: isDark ? '#334155' : '#E2E8F0' },
                  ]}
                >
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: downloadingCourse.accentColor,
                        width:
                          downloadProgress >= 0
                            ? `${Math.min(100, Math.max(4, Math.round(downloadProgress * 100)))}%`
                            : '45%',
                      },
                    ]}
                  />
                </View>

                <View style={styles.progressMetaRow}>
                  <Text style={[styles.progressPercent, { color: downloadingCourse.accentColor }]}>
                    {percentStr}
                  </Text>
                  <Text style={[styles.progressBytes, { color: colors.textSecondary }]}>
                    {byteInfo}
                  </Text>
                </View>

                <View
                  style={[styles.privateNote, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}
                >
                  <MaterialIcons name="shield" size={14} color={AppColors.primarySeed} />
                  <Text style={[styles.privateNoteText, { color: colors.textSecondary }]}>
                    Saving directly inside app private storage (offline ready)
                  </Text>
                </View>

                <View style={styles.progressActions}>
                  <Pressable
                    onPress={() => {
                      activeCancelTokenRef.current?.cancel();
                      setDownloadingCourse(null);
                    }}
                    style={styles.cancelBtn}
                  >
                    <Text style={{ color: colors.primary, fontWeight: '600' }}>Cancel</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Options Bottom Sheet Modal */}
      <Modal
        visible={optionsCourse !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setOptionsCourse(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setOptionsCourse(null)}>
          <Pressable
            style={[
              styles.sheetPanel,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
            onPress={() => {}}
          >
            {optionsCourse ? (
              <>
                <View style={styles.sheetHandle} />
                <View style={styles.sheetHeaderRow}>
                  <View
                    style={[
                      styles.sheetIcon,
                      { backgroundColor: `${optionsCourse.accentColor}26` },
                    ]}
                  >
                    <MaterialIcons
                      name={optionsCourse.icon}
                      size={20}
                      color={optionsCourse.accentColor}
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.sheetCourseTitle, { color: colors.textPrimary }]}>
                      {optionsCourse.title}
                    </Text>
                    <Text style={[styles.sheetCourseSub, { color: colors.textSecondary }]}>
                      {downloadStatus[optionsCourse.fileName]
                        ? `Stored in Private Storage (${fileSizes[optionsCourse.fileName] ?? 'Offline'})`
                        : 'Not yet downloaded'}
                    </Text>
                  </View>
                </View>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                {downloadStatus[optionsCourse.fileName] ? (
                  <>
                    <SheetActionRow
                      icon="menu-book"
                      iconColor={AppColors.primarySeed}
                      title="Read Document"
                      subtitle="Open inside the built-in PDF reader"
                      colors={colors}
                      onPress={() => {
                        const target = optionsCourse;
                        setOptionsCourse(null);
                        void launchInternalViewer(target);
                      }}
                    />
                    <SheetActionRow
                      icon="sync"
                      iconColor={AppColors.accentAmber}
                      title="Check for Online Updates"
                      subtitle="Compare with latest release on GitHub"
                      colors={colors}
                      onPress={() => {
                        const target = optionsCourse;
                        setOptionsCourse(null);
                        showToast('Checking for updates online...', AppColors.primarySeed);
                        void (async () => {
                          const hasUpdate = await CoursePdfService.checkForOnlineUpdate(
                            target.downloadUrl,
                            target.fileName,
                          );
                          if (hasUpdate) {
                            setUpdateAvailable((prev) => ({ ...prev, [target.fileName]: true }));
                            const shouldUpdate = await showConfirm(
                              'Update Available',
                              `A newer version of "${target.title}" was updated online on GitHub.\n\nUpdate now?`,
                              { confirmText: 'Update Now', cancelText: 'Open Offline' },
                            );
                            if (shouldUpdate) {
                              await downloadCourseWithDialog(target, true);
                            }
                          } else {
                            showToast(
                              'You have the latest version of this textbook!',
                              AppColors.accentEmerald,
                            );
                          }
                        })();
                      }}
                    />
                    <SheetActionRow
                      icon="refresh"
                      iconColor={AppColors.accentTeal}
                      title="Re-download PDF"
                      subtitle="Refresh and overwrite cached file in private storage"
                      colors={colors}
                      onPress={() => {
                        const target = optionsCourse;
                        setOptionsCourse(null);
                        void downloadCourseWithDialog(target, true);
                      }}
                    />
                    <SheetActionRow
                      icon="delete-outline"
                      iconColor={AppColors.accentRose}
                      title="Delete from Device"
                      subtitle="Free up internal storage space"
                      colors={colors}
                      onPress={() => {
                        const target = optionsCourse;
                        setOptionsCourse(null);
                        void (async () => {
                          const deleted = await CoursePdfService.deleteCachedPdf(target.fileName);
                          if (deleted) {
                            setDownloadStatus((prev) => ({ ...prev, [target.fileName]: false }));
                            setFileSizes((prev) => {
                              const next = { ...prev };
                              delete next[target.fileName];
                              return next;
                            });
                            setUpdateAvailable((prev) => ({
                              ...prev,
                              [target.fileName]: false,
                            }));
                            showToast(
                              `Deleted ${target.title} from device storage.`,
                              AppColors.primarySeed,
                            );
                          }
                        })();
                      }}
                    />
                  </>
                ) : (
                  <SheetActionRow
                    icon="download"
                    iconColor={AppColors.primarySeed}
                    title="Download for Offline Use"
                    subtitle="Save to app private internal storage"
                    colors={colors}
                    onPress={() => {
                      const target = optionsCourse;
                      setOptionsCourse(null);
                      void downloadCourseWithDialog(target);
                    }}
                  />
                )}
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* SnackBar */}
      {snack ? (
        <View style={[styles.snackBar, { backgroundColor: snack.color }]}>
          <Text style={styles.snackText}>{snack.message}</Text>
          {snack.retryCourse ? (
            <Pressable
              onPress={() => {
                const c = snack.retryCourse!;
                const u = snack.retryUpdate ?? false;
                setSnack(null);
                void downloadCourseWithDialog(c, u);
              }}
              style={styles.snackRetryBtn}
            >
              <Text style={styles.snackRetryText}>Retry</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function SheetActionRow(props: {
  icon: keyof typeof MaterialIcons.glyphMap;
  iconColor: string;
  title: string;
  subtitle: string;
  colors: { textPrimary: string; textSecondary: string };
  onPress: () => void;
}) {
  return (
    <Pressable onPress={props.onPress} style={styles.sheetActionRow}>
      <MaterialIcons name={props.icon} size={22} color={props.iconColor} />
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Text style={[styles.sheetActionTitle, { color: props.colors.textPrimary }]}>
          {props.title}
        </Text>
        <Text style={[styles.sheetActionSub, { color: props.colors.textSecondary }]}>
          {props.subtitle}
        </Text>
      </View>
    </Pressable>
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
  appBarBack: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  appBarTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: 'bold' },
  appBarSub: { color: 'rgba(255,255,255,0.75)', fontSize: 11 },
  headerBlock: { padding: AppSpacing.md, gap: 8 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: AppRadius.md,
    paddingHorizontal: AppSpacing.md,
    minHeight: 48,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14, paddingVertical: 8 },
  clearBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  filterMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 8,
    gap: 4,
  },
  refreshText: { fontSize: 12, fontWeight: '600' },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  noticeText: { flex: 1, fontSize: 11, fontWeight: '500' },
  listContent: { paddingHorizontal: AppSpacing.md, paddingBottom: AppSpacing.lg },
  emptyCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { fontSize: 16, marginTop: 12 },
  courseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: AppSpacing.md,
    borderRadius: AppRadius.md,
  },
  courseIconBox: {
    width: 50,
    height: 50,
    borderRadius: AppRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  courseTitle: { flex: 1, fontSize: 15, fontWeight: 'bold' },
  tagPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  tagPillText: { fontSize: 9, fontWeight: 'bold' },
  courseDesc: { fontSize: 12, marginTop: 4 },
  statusRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 6, gap: 4 },
  offlineReadyText: { fontSize: 11, fontWeight: '600', color: AppColors.accentEmerald },
  updatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 158, 0, 0.18)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    gap: 2,
    marginLeft: 4,
  },
  updatePillText: { fontSize: 9, fontWeight: 'bold', color: AppColors.accentAmber },
  tapDownloadText: { fontSize: 11 },
  cardActions: { marginLeft: AppSpacing.sm },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    minHeight: 48,
    borderRadius: 8,
    gap: 4,
  },
  actionBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: 'bold' },
  moreBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: AppSpacing.lg,
  },
  progressDialog: { width: '100%', maxWidth: 420, borderRadius: 18, padding: AppSpacing.lg },
  progressHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  progressIcon: { padding: 8, borderRadius: 10 },
  progressTitle: { fontSize: 16, fontWeight: 'bold' },
  progressCourseName: { fontSize: 12, marginTop: 2 },
  progressStatus: { fontSize: 12, marginBottom: 12 },
  progressTrack: { height: 10, borderRadius: 8, overflow: 'hidden' },
  progressFill: { height: 10, borderRadius: 8 },
  progressMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 12,
  },
  progressPercent: { fontSize: 13, fontWeight: 'bold' },
  progressBytes: { fontSize: 11 },
  privateNote: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 6,
  },
  privateNoteText: { flex: 1, fontSize: 10 },
  progressActions: { alignItems: 'flex-end', marginTop: 12 },
  cancelBtn: { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheetPanel: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: AppSpacing.md },
  sheetHandle: {
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 16,
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148,163,184,0.5)',
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.lg,
    marginBottom: 8,
  },
  sheetIcon: { padding: 8, borderRadius: 8 },
  sheetCourseTitle: { fontSize: 15, fontWeight: 'bold' },
  sheetCourseSub: { fontSize: 11, marginTop: 2 },
  divider: { height: 1, width: '100%' },
  sheetActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.lg,
    minHeight: 56,
    paddingVertical: 8,
  },
  sheetActionTitle: { fontSize: 14, fontWeight: '600' },
  sheetActionSub: { fontSize: 11, marginTop: 2 },
  snackBar: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  snackText: { flex: 1, color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  snackRetryBtn: { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' },
  snackRetryText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
});
