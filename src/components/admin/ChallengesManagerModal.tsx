import { MaterialIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ChallengeModel,
  ChallengeQuestion,
  ChallengeSubmissionModel,
} from '../../models/challengeModel';
import { useAppTheme } from '../../providers/ThemeProvider';
import { ChallengeService } from '../../services/challengeService';
import { createDeviceUuid } from '../../services/deviceService';
import { AppColors, AppRadius, AppSpacing } from '../../theme/appTheme';
import { showAlert, showConfirm } from '../../utils/appAlert';

const challengeService = new ChallengeService();

export function parseBulkQuestions(text: string): ChallengeQuestion[] {
  const list: ChallengeQuestion[] = [];
  const blocks = text.split(/\n\s*\n/);

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 5) continue;

    const qText = lines[0].replace(/^(Q[:.]?\s*|\d+[.)]\s*)/i, '');
    const options: string[] = [];
    let correctIndex = 0;

    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i];
      if (/^(Ans|Answer)[:.]?\s*/i.test(line)) {
        const upper = line.toUpperCase();
        if (upper.includes('A') || upper.includes('1')) correctIndex = 0;
        if (upper.includes('B') || upper.includes('2')) correctIndex = 1;
        if (upper.includes('C') || upper.includes('3')) correctIndex = 2;
        if (upper.includes('D') || upper.includes('4')) correctIndex = 3;
      } else if (/^[A-D1-4][.)]\s*/i.test(line)) {
        options.push(line.replace(/^[A-D1-4][.)]\s*/i, ''));
      }
    }

    if (options.length >= 4 && qText.length > 0) {
      list.push({
        id: createDeviceUuid(),
        text: qText,
        options: options.slice(0, 4),
        correctOptionIndex: Math.min(3, Math.max(0, correctIndex)),
      });
    }
  }
  return list;
}

export function ChallengesManagerModal(props: { visible: boolean; onClose: () => void }) {
  const { isDark, colors } = useAppTheme();

  const [challenges, setChallenges] = useState<ChallengeModel[]>([]);
  const [loading, setLoading] = useState(false);

  // Sub-modals
  const [submissionsChallenge, setSubmissionsChallenge] = useState<ChallengeModel | null>(null);
  const [submissions, setSubmissions] = useState<ChallengeSubmissionModel[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);

  const [editingChallenge, setEditingChallenge] = useState<ChallengeModel | null>(null);
  const [editorVisible, setEditorVisible] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStream, setEditStream] = useState('natural');
  const [editQuestions, setEditQuestions] = useState<ChallengeQuestion[]>([]);

  const [questionEditorVisible, setQuestionEditorVisible] = useState(false);
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);
  const [qText, setQText] = useState('');
  const [qOpts, setQOpts] = useState(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState(0);

  const [bulkPasteVisible, setBulkPasteVisible] = useState(false);
  const [bulkText, setBulkText] = useState('');

  const loadChallenges = useCallback(async () => {
    setLoading(true);
    try {
      const list = await challengeService.getAllChallengesAdminAsync();
      setChallenges(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!props.visible) {
      return;
    }
    let active = true;
    void Promise.resolve().then(async () => {
      if (active) {
        await loadChallenges();
      }
    });
    return () => {
      active = false;
    };
  }, [loadChallenges, props.visible]);

  const openSubmissions = async (challenge: ChallengeModel) => {
    setSubmissionsChallenge(challenge);
    setSubmissionsLoading(true);
    try {
      const list = await challengeService.getSubmissionsForChallengeAsync(challenge.id);
      setSubmissions(list);
    } finally {
      setSubmissionsLoading(false);
    }
  };

  const openChallengeEditor = (existing: ChallengeModel | null) => {
    setEditingChallenge(existing);
    setEditTitle(existing?.title ?? '');
    setEditDesc(existing?.description ?? '');
    setEditStream(existing?.stream ?? 'natural');
    const qs = existing ? [...existing.questions] : [];
    if (qs.length === 0) {
      qs.push({
        id: 'q1',
        text: 'What is the powerhouse of the cell?',
        options: ['Nucleus', 'Mitochondria', 'Ribosome', 'Golgi apparatus'],
        correctOptionIndex: 1,
      });
    }
    setEditQuestions(qs);
    setEditorVisible(true);
  };

  const openQuestionEditor = (idx: number | null) => {
    const existing = idx !== null ? editQuestions[idx] : null;
    setEditingQuestionIdx(idx);
    setQText(existing?.text ?? '');
    setQOpts([
      existing?.options[0] ?? '',
      existing?.options[1] ?? '',
      existing?.options[2] ?? '',
      existing?.options[3] ?? '',
    ]);
    setQCorrectIdx(existing?.correctOptionIndex ?? 0);
    setQuestionEditorVisible(true);
  };

  const saveQuestion = () => {
    const cleanQ = qText.trim();
    const cleanOpts = qOpts.map((o) => o.trim());
    if (cleanQ.length === 0 || cleanOpts.some((o) => o.length === 0)) {
      showAlert('Validation', 'Please fill in the Question and all 4 Options.');
      return;
    }
    const newQ: ChallengeQuestion = {
      id: editingQuestionIdx !== null ? editQuestions[editingQuestionIdx].id : createDeviceUuid(),
      text: cleanQ,
      options: cleanOpts,
      correctOptionIndex: qCorrectIdx,
    };
    setEditQuestions((prev) => {
      if (editingQuestionIdx !== null) {
        const next = [...prev];
        next[editingQuestionIdx] = newQ;
        return next;
      }
      return [...prev, newQ];
    });
    setQuestionEditorVisible(false);
  };

  const saveChallenge = async () => {
    const cleanTitle = editTitle.trim();
    if (cleanTitle.length === 0 || editQuestions.length === 0) {
      showAlert('Validation', 'Please provide a title and at least one question.');
      return;
    }
    const model = new ChallengeModel({
      id: editingChallenge?.id ?? createDeviceUuid(),
      title: cleanTitle,
      description: editDesc.trim(),
      stream: editStream,
      questions: editQuestions,
      isActive: editingChallenge?.isActive ?? true,
      createdAt: editingChallenge?.createdAt ?? new Date(),
      createdBy: editingChallenge?.createdBy ?? 'Admin',
    });

    if (editingChallenge) {
      await challengeService.updateChallengeAsync(model);
    } else {
      await challengeService.createChallengeAsync(model);
    }
    setEditorVisible(false);
    await loadChallenges();
  };

  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <View style={styles.backdrop}>
        <View
          style={[styles.sheet, { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' }]}
        >
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Manage Challenges</Text>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                Create, edit questions & view student scores
              </Text>
            </View>
            <Pressable
              onPress={() => openChallengeEditor(null)}
              style={[styles.newBtn, { backgroundColor: AppColors.primarySeed }]}
            >
              <MaterialIcons name="add" size={16} color="#FFFFFF" />
              <Text style={styles.newBtnText}>New Challenge</Text>
            </Pressable>
            <Pressable onPress={props.onClose} accessibilityLabel="Close" style={styles.closeBtn}>
              <MaterialIcons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : challenges.length === 0 ? (
            <View style={styles.center}>
              <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>
                No challenges posted yet. Click &quot;New Challenge&quot; to create one.
              </Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={{ padding: AppSpacing.md, gap: AppSpacing.sm }}>
              {challenges.map((c) => {
                const s = c.stream.toLowerCase().trim();
                const sColor = s === 'natural' ? '#10B981' : s === 'social' ? '#F59E0B' : '#6366F1';
                const sLabel =
                  s === 'natural' ? '🌿 Natural' : s === 'social' ? '📚 Social' : '🌐 All Streams';
                return (
                  <View
                    key={c.id}
                    style={[
                      styles.chalCard,
                      { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.chalTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.chalTitle, { color: colors.textPrimary }]}>
                          {c.title}
                        </Text>
                        {c.description ? (
                          <Text
                            numberOfLines={1}
                            style={[styles.chalDesc, { color: colors.textSecondary }]}
                          >
                            {c.description}
                          </Text>
                        ) : null}
                        <View style={styles.chalMetaRow}>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '600',
                              color: c.isActive ? AppColors.accentEmerald : AppColors.accentAmber,
                            }}
                          >
                            {c.questions.length} questions • Status:{' '}
                            {c.isActive ? 'Active' : 'Hidden'}
                          </Text>
                          <View
                            style={[
                              styles.streamPill,
                              { backgroundColor: `${sColor}22`, borderColor: `${sColor}55` },
                            ]}
                          >
                            <Text style={{ fontSize: 10, fontWeight: 'bold', color: sColor }}>
                              {sLabel}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    <View style={styles.chalActions}>
                      <Pressable
                        onPress={() => void openSubmissions(c)}
                        accessibilityLabel="Student Submissions"
                        style={styles.iconAction}
                      >
                        <MaterialIcons name="leaderboard" size={20} color={colors.primary} />
                      </Pressable>
                      <Pressable
                        onPress={() => openChallengeEditor(c)}
                        accessibilityLabel="Edit Challenge"
                        style={styles.iconAction}
                      >
                        <MaterialIcons name="edit-note" size={22} color={colors.primary} />
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          void (async () => {
                            const updated = new ChallengeModel({
                              id: c.id,
                              title: c.title,
                              description: c.description,
                              stream: c.stream,
                              questions: c.questions,
                              isActive: !c.isActive,
                              createdAt: c.createdAt,
                              createdBy: c.createdBy,
                            });
                            await challengeService.updateChallengeAsync(updated);
                            await loadChallenges();
                          })();
                        }}
                        accessibilityLabel={c.isActive ? 'Hide' : 'Show'}
                        style={styles.iconAction}
                      >
                        <MaterialIcons
                          name={c.isActive ? 'visibility' : 'visibility-off'}
                          size={20}
                          color={colors.textPrimary}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          void (async () => {
                            const ok = await showConfirm(
                              'Delete Challenge',
                              `Delete "${c.title}"?`,
                              { confirmText: 'Delete', destructive: true },
                            );
                            if (ok) {
                              await challengeService.deleteChallengeAsync(c.id);
                              await loadChallenges();
                            }
                          })();
                        }}
                        accessibilityLabel="Delete Challenge"
                        style={styles.iconAction}
                      >
                        <MaterialIcons
                          name="delete-outline"
                          size={20}
                          color={AppColors.accentRose}
                        />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>

      {/* Submissions Leaderboard Modal */}
      <Modal
        visible={submissionsChallenge !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSubmissionsChallenge(null)}
      >
        <View style={styles.backdrop}>
          <View
            style={[styles.sheet, { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' }]}
          >
            <View style={styles.handle} />
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.textPrimary }]}>
                  Student Submissions
                </Text>
                <Text style={[styles.sub, { color: colors.textSecondary }]}>
                  {submissionsChallenge?.title}
                </Text>
              </View>
              <Pressable
                onPress={() => setSubmissionsChallenge(null)}
                accessibilityLabel="Close submissions"
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {submissionsLoading ? (
              <View style={styles.center}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            ) : submissions.length === 0 ? (
              <View style={styles.center}>
                <MaterialIcons name="assignment-late" size={48} color={colors.textSecondary} />
                <Text style={[styles.title, { color: colors.textPrimary, marginTop: 8 }]}>
                  No student submissions yet
                </Text>
              </View>
            ) : (
              <ScrollView contentContainerStyle={{ padding: AppSpacing.md, gap: AppSpacing.sm }}>
                {submissions.map((sub, idx) => {
                  const rank = idx + 1;
                  const total =
                    sub.totalQuestions > 0
                      ? sub.totalQuestions
                      : (submissionsChallenge?.questions.length ?? 0);
                  const pct = total > 0 ? Math.trunc((sub.score / total) * 100) : 0;
                  const displayUser = sub.userEmail.length > 0 ? sub.userEmail : sub.uid;
                  const pass = pct >= 50;
                  return (
                    <View
                      key={`${sub.uid}-${idx}`}
                      style={[
                        styles.subCard,
                        { backgroundColor: colors.surfaceVariant, borderColor: colors.border },
                      ]}
                    >
                      <View
                        style={[
                          styles.rankCircle,
                          {
                            backgroundColor:
                              rank === 1
                                ? 'rgba(255, 215, 0, 0.25)'
                                : rank === 2
                                  ? 'rgba(192, 192, 192, 0.25)'
                                  : rank === 3
                                    ? 'rgba(205, 127, 50, 0.25)'
                                    : 'rgba(148, 163, 184, 0.2)',
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontWeight: 'bold',
                            fontSize: 12,
                            color: rank === 1 ? '#D97706' : colors.textPrimary,
                          }}
                        >
                          #{rank}
                        </Text>
                      </View>
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text
                          style={{ fontWeight: 'bold', fontSize: 13, color: colors.textPrimary }}
                        >
                          {displayUser}
                        </Text>
                        {sub.submittedAt ? (
                          <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                            {sub.submittedAt.toLocaleString()}
                          </Text>
                        ) : null}
                      </View>
                      <View
                        style={[
                          styles.scorePill,
                          {
                            backgroundColor: pass
                              ? 'rgba(16, 185, 129, 0.15)'
                              : 'rgba(244, 63, 94, 0.15)',
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontWeight: '900',
                            fontSize: 14,
                            color: pass ? AppColors.accentEmerald : AppColors.accentRose,
                          }}
                        >
                          {sub.score}/{total}
                        </Text>
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '600',
                            color: pass ? AppColors.accentEmerald : AppColors.accentRose,
                          }}
                        >
                          {pct}%
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Create/Edit Challenge Modal */}
      <Modal
        visible={editorVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditorVisible(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View
            style={[
              styles.dialogCard,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
          >
            <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>
              {editingChallenge ? 'Edit Challenge & Questions' : 'New Academic Challenge'}
            </Text>

            <ScrollView style={{ maxHeight: 460 }}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Challenge Title *</Text>
              <TextInput
                value={editTitle}
                onChangeText={setEditTitle}
                placeholder="e.g. Biology Midterm Challenge"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                  },
                ]}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Instructions / Description
              </Text>
              <TextInput
                value={editDesc}
                onChangeText={setEditDesc}
                multiline
                placeholder="e.g. 5 questions on Cellular Biology"
                placeholderTextColor={colors.textSecondary}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.textPrimary,
                    minHeight: 64,
                  },
                ]}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>Target Stream *</Text>
              <View style={styles.streamPickRow}>
                {(
                  [
                    { id: 'natural', label: '🌿 Natural' },
                    { id: 'social', label: '📚 Social' },
                    { id: 'both', label: '🌐 Both' },
                  ] as const
                ).map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => setEditStream(s.id)}
                    style={[
                      styles.streamPickBtn,
                      {
                        backgroundColor:
                          editStream === s.id ? AppColors.primarySeed : colors.surfaceVariant,
                        borderColor: editStream === s.id ? AppColors.primarySeed : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: 'bold',
                        color: editStream === s.id ? '#FFFFFF' : colors.textPrimary,
                      }}
                    >
                      {s.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.qHeaderRow}>
                <Text style={{ fontWeight: 'bold', color: colors.textPrimary }}>
                  Questions ({editQuestions.length})
                </Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable
                    onPress={() => {
                      setBulkText('');
                      setBulkPasteVisible(true);
                    }}
                    style={[styles.smallBtn, { borderColor: colors.border, borderWidth: 1 }]}
                  >
                    <MaterialIcons name="content-paste" size={14} color={colors.primary} />
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
                      Bulk Paste
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => openQuestionEditor(null)}
                    style={[styles.smallBtn, { backgroundColor: AppColors.primarySeed }]}
                  >
                    <MaterialIcons name="add" size={14} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600' }}>Add</Text>
                  </Pressable>
                </View>
              </View>

              {editQuestions.map((q, idx) => (
                <View
                  key={`${q.id}-${idx}`}
                  style={[
                    styles.qItem,
                    { borderColor: colors.border, backgroundColor: colors.surfaceVariant },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text
                      style={{
                        flex: 1,
                        fontWeight: 'bold',
                        fontSize: 13,
                        color: colors.textPrimary,
                      }}
                    >
                      {idx + 1}. {q.text}
                    </Text>
                    <Pressable onPress={() => openQuestionEditor(idx)} style={styles.qIconBtn}>
                      <MaterialIcons name="edit" size={16} color={colors.primary} />
                    </Pressable>
                    {editQuestions.length > 1 ? (
                      <Pressable
                        onPress={() => setEditQuestions((prev) => prev.filter((_, i) => i !== idx))}
                        style={styles.qIconBtn}
                      >
                        <MaterialIcons name="delete" size={16} color={AppColors.accentRose} />
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={styles.optsWrap}>
                    {q.options.map((opt, optI) => {
                      const isAns = optI === q.correctOptionIndex;
                      return (
                        <View
                          key={optI}
                          style={[
                            styles.optChip,
                            {
                              backgroundColor: isAns
                                ? 'rgba(16, 185, 129, 0.15)'
                                : 'rgba(148, 163, 184, 0.12)',
                              borderColor: isAns ? AppColors.accentEmerald : 'transparent',
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: isAns ? 'bold' : 'normal',
                              color: isAns ? AppColors.accentEmerald : colors.textPrimary,
                            }}
                          >
                            {String.fromCharCode(65 + optI)}) {opt}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </ScrollView>

            <View style={styles.dialogActions}>
              <Pressable onPress={() => setEditorVisible(false)} style={styles.dialogBtn}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void saveChallenge()}
                style={[styles.dialogSaveBtn, { backgroundColor: AppColors.primarySeed }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>Save Challenge</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Single Question Modal */}
      <Modal
        visible={questionEditorVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setQuestionEditorVisible(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View
            style={[
              styles.dialogCard,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
          >
            <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>
              {editingQuestionIdx === null ? 'Add Question' : 'Edit Question'}
            </Text>

            <TextInput
              value={qText}
              onChangeText={setQText}
              multiline
              placeholder="Question text *"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  minHeight: 68,
                },
              ]}
            />

            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Tap radio circle to mark correct option:
            </Text>
            {qOpts.map((optVal, i) => (
              <View key={i} style={styles.optEditRow}>
                <Pressable
                  onPress={() => setQCorrectIdx(i)}
                  style={styles.radioBtn}
                  accessibilityLabel={`Mark option ${String.fromCharCode(65 + i)} correct`}
                >
                  <MaterialIcons
                    name={qCorrectIdx === i ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={22}
                    color={qCorrectIdx === i ? AppColors.accentEmerald : colors.textSecondary}
                  />
                </Pressable>
                <TextInput
                  value={optVal}
                  onChangeText={(txt) =>
                    setQOpts((prev) => prev.map((v, idx) => (idx === i ? txt : v)))
                  }
                  placeholder={`Option ${String.fromCharCode(65 + i)}`}
                  placeholderTextColor={colors.textSecondary}
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    },
                  ]}
                />
              </View>
            ))}

            <View style={styles.dialogActions}>
              <Pressable onPress={() => setQuestionEditorVisible(false)} style={styles.dialogBtn}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={saveQuestion}
                style={[styles.dialogSaveBtn, { backgroundColor: AppColors.primarySeed }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>Save Question</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Bulk Paste Questions Modal */}
      <Modal
        visible={bulkPasteVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setBulkPasteVisible(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View
            style={[
              styles.dialogCard,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
          >
            <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>
              Bulk Paste Questions
            </Text>
            <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 8 }}>
              {'Q: Question?\nA) Opt 1\nB) Opt 2\nC) Opt 3\nD) Opt 4\nAns: B'}
            </Text>
            <TextInput
              value={bulkText}
              onChangeText={setBulkText}
              multiline
              placeholder="Paste questions text here..."
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.input,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  minHeight: 150,
                  textAlignVertical: 'top',
                },
              ]}
            />
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setBulkPasteVisible(false)} style={styles.dialogBtn}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const parsed = parseBulkQuestions(bulkText.trim());
                  if (parsed.length === 0) {
                    showAlert(
                      'Parse Error',
                      'Could not parse any questions. Please check the format.',
                    );
                    return;
                  }
                  setEditQuestions((prev) => [...prev, ...parsed]);
                  setBulkPasteVisible(false);
                }}
                style={[styles.dialogSaveBtn, { backgroundColor: AppColors.primarySeed }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>Import Questions</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { height: '88%', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  handle: {
    alignSelf: 'center',
    marginTop: 8,
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148,163,184,0.4)',
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', padding: AppSpacing.md, gap: 8 },
  title: { fontSize: 16, fontWeight: 'bold' },
  sub: { fontSize: 11, marginTop: 2 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    minHeight: 48,
    borderRadius: AppRadius.sm,
    gap: 4,
  },
  newBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: 'bold' },
  closeBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, width: '100%' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  chalCard: { padding: AppSpacing.md, borderRadius: AppRadius.md, borderWidth: 1 },
  chalTop: { flexDirection: 'row', alignItems: 'flex-start' },
  chalTitle: { fontWeight: 'bold', fontSize: 15 },
  chalDesc: { fontSize: 12, marginTop: 2 },
  chalMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  streamPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, borderWidth: 1 },
  chalActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 6, gap: 4 },
  iconAction: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  subCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: AppSpacing.md,
    borderRadius: AppRadius.md,
    borderWidth: 1,
  },
  rankCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scorePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: AppRadius.sm,
    alignItems: 'flex-end',
  },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: AppSpacing.md,
  },
  dialogCard: { width: '100%', maxWidth: 560, borderRadius: AppRadius.lg, padding: AppSpacing.lg },
  dialogTitle: { fontSize: 17, fontWeight: 'bold', marginBottom: AppSpacing.sm },
  label: { fontSize: 12, fontWeight: '600', marginTop: AppSpacing.sm, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: AppRadius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  streamPickRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  streamPickBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: AppRadius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: AppSpacing.md,
    marginBottom: AppSpacing.xs,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    minHeight: 48,
    borderRadius: AppRadius.sm,
    gap: 4,
  },
  qItem: {
    padding: 10,
    borderRadius: AppRadius.sm,
    borderWidth: 1,
    marginBottom: 8,
  },
  qIconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  optsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  optChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, borderWidth: 1 },
  optEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  radioBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: AppSpacing.md,
    gap: 8,
  },
  dialogBtn: { minHeight: 48, paddingHorizontal: 14, justifyContent: 'center' },
  dialogSaveBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: AppRadius.sm,
    justifyContent: 'center',
  },
});
