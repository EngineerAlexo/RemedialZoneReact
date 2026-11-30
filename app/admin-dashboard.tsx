import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AgentInvitersModal,
  isUserMatchingAgent,
} from '../src/components/admin/AgentInvitersModal';
import { ChallengesManagerModal } from '../src/components/admin/ChallengesManagerModal';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { ShimmerBox, ShimmerListCard } from '../src/components/motion/ShimmerLoading';
import { StaggeredListItem } from '../src/components/motion/StaggeredListItem';
import { UserModel } from '../src/models/userModel';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { SessionKeys } from '../src/routing/routeGuard';
import { AdminService } from '../src/services/adminService';
import { ChallengeService } from '../src/services/challengeService';
import { AppColors, AppRadius, AppSpacing } from '../src/theme/appTheme';
import { showAlert, showConfirm } from '../src/utils/appAlert';

type FilterMode = 'All' | 'Approved' | 'Pending';

const adminService = new AdminService();
const challengeService = new ChallengeService();

export default function AdminDashboardRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();

  const [allUsers, setAllUsers] = useState<UserModel[]>([]);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<FilterMode>('All');
  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isBulkRunning, setIsBulkRunning] = useState(false);

  // Modals
  const [agentsModalVisible, setAgentsModalVisible] = useState(false);
  const [challengesModalVisible, setChallengesModalVisible] = useState(false);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifSending, setNotifSending] = useState(false);

  const [editingUser, setEditingUser] = useState<UserModel | null>(null);
  const [editRole, setEditRole] = useState<'user' | 'admin'>('user');
  const [editApproved, setEditApproved] = useState(false);

  const [snack, setSnack] = useState<{ message: string; color: string } | null>(null);

  const showToast = (message: string, color: string) => {
    setSnack({ message, color });
    setTimeout(() => setSnack(null), 3500);
  };

  const loadUsersAsync = useCallback(async () => {
    setIsLoading(true);
    try {
      const users = await adminService.getAllUsersAsync();
      setAllUsers(users);
      const validSet = new Set(users.map((u) => u.userId));
      setSelectedUids((prev) => prev.filter((uid) => validSet.has(uid)));
    } catch (ex) {
      showAlert('Error', ex instanceof Error ? ex.message : String(ex));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const adminUid = (await AsyncStorage.getItem(SessionKeys.adminUserIdKey)) ?? '';
        if (adminUid.length === 0) {
          if (active) {
            showAlert('Access Denied', 'Admin session not found.', () => router.replace('/login'));
          }
          return;
        }
        const me = await adminService.getUserByIdAsync(adminUid);
        if (!me || me.role.toLowerCase() !== 'admin') {
          if (active) {
            showAlert(
              'Access Denied',
              "Only users with role 'admin' can access this dashboard.",
              () => router.replace('/login'),
            );
          }
          return;
        }
        if (active) {
          await loadUsersAsync();
        }
      } catch {
        if (active) {
          showAlert('Access Denied', 'Unable to validate admin access.', () =>
            router.replace('/login'),
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [loadUsersAsync, router]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allUsers.filter((u) => {
      const matchesQuery =
        q.length === 0 ||
        u.email.toLowerCase().includes(q) ||
        (u.invitationBy ?? '').toLowerCase().includes(q);
      const matchesFilter =
        selectedFilter === 'All' ||
        (selectedFilter === 'Approved' && u.isApproved) ||
        (selectedFilter === 'Pending' && !u.isApproved);
      const matchesAgent =
        selectedAgentFilter === null || isUserMatchingAgent(u, selectedAgentFilter);
      return matchesQuery && matchesFilter && matchesAgent;
    });
  }, [allUsers, searchQuery, selectedAgentFilter, selectedFilter]);

  const selectedSet = useMemo(() => new Set(selectedUids), [selectedUids]);

  const toggleUserSelected = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const allVisibleSelected =
    filteredUsers.length > 0 && filteredUsers.every((u) => selectedSet.has(u.userId));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(filteredUsers.map((u) => u.userId));
      setSelectedUids((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const next = new Set(selectedUids);
      for (const u of filteredUsers) next.add(u.userId);
      setSelectedUids(Array.from(next));
    }
  };

  const onApproveClicked = async (user: UserModel) => {
    try {
      await adminService.approveUserAsync(user.userId);
      await loadUsersAsync();
    } catch (ex) {
      showAlert('Error', ex instanceof Error ? ex.message : String(ex));
    }
  };

  const onRejectClicked = async (user: UserModel) => {
    const ok = await showConfirm('Reject User', 'Set this user back to pending approval?', {
      confirmText: 'Reject',
    });
    if (!ok) return;
    try {
      await adminService.rejectUserAsync(user.userId);
      await loadUsersAsync();
    } catch (ex) {
      showAlert('Error', ex instanceof Error ? ex.message : String(ex));
    }
  };

  const onDeleteClicked = async (user: UserModel) => {
    const ok = await showConfirm(
      'Delete User',
      'This will permanently delete this user record. Continue?',
      { confirmText: 'Delete', destructive: true },
    );
    if (!ok) return;
    try {
      await adminService.deleteUserAsync(user.userId);
      await loadUsersAsync();
    } catch (ex) {
      showAlert('Error', ex instanceof Error ? ex.message : String(ex));
    }
  };

  const onBulkApproveClicked = async () => {
    if (selectedUids.length === 0) return;
    const ok = await showConfirm(
      'Bulk Approve',
      `Approve all ${selectedUids.length} selected users?`,
      { confirmText: 'Approve All' },
    );
    if (!ok) return;
    setIsBulkRunning(true);
    try {
      const res = await adminService.bulkApproveUsers(selectedUids);
      showToast(
        res.isAllSuccessful
          ? `${res.successCount} users approved successfully!`
          : `${res.successCount} approved, ${res.failureCount} failed.`,
        res.isAllSuccessful ? AppColors.accentEmerald : AppColors.accentAmber,
      );
      setSelectedUids([]);
      await loadUsersAsync();
    } finally {
      setIsBulkRunning(false);
    }
  };

  const onBulkRejectClicked = async () => {
    if (selectedUids.length === 0) return;
    const ok = await showConfirm(
      'Bulk Reject',
      `Set all ${selectedUids.length} selected users back to pending?`,
      { confirmText: 'Reject All' },
    );
    if (!ok) return;
    setIsBulkRunning(true);
    try {
      const res = await adminService.bulkRejectUsers(selectedUids);
      showToast(
        res.isAllSuccessful
          ? `${res.successCount} users set to pending!`
          : `${res.successCount} updated, ${res.failureCount} failed.`,
        AppColors.accentAmber,
      );
      setSelectedUids([]);
      await loadUsersAsync();
    } finally {
      setIsBulkRunning(false);
    }
  };

  const onBulkDeleteClicked = async () => {
    if (selectedUids.length === 0) return;
    const ok = await showConfirm(
      'Bulk Delete',
      `Delete ${selectedUids.length} selected users permanently?\n\nThis cannot be undone.`,
      { confirmText: 'Delete All', destructive: true },
    );
    if (!ok) return;
    setIsBulkRunning(true);
    try {
      const res = await adminService.bulkDeleteUsers(selectedUids);
      showToast(
        res.isAllSuccessful
          ? `${res.successCount} users deleted permanently.`
          : `${res.successCount} deleted, ${res.failureCount} failed.`,
        res.isAllSuccessful ? AppColors.accentRose : AppColors.accentAmber,
      );
      setSelectedUids([]);
      await loadUsersAsync();
    } finally {
      setIsBulkRunning(false);
    }
  };

  const onSendNotification = async () => {
    const t = notifTitle.trim();
    const b = notifBody.trim();
    if (t.length === 0 || b.length === 0) {
      showAlert('Validation', 'Please fill both Title and Message.');
      return;
    }
    setNotifSending(true);
    try {
      const ok = await challengeService.sendNotificationBroadcastAsync(t, b);
      setNotifModalVisible(false);
      setNotifTitle('');
      setNotifBody('');
      showToast(
        ok ? 'Push notification broadcast queued successfully!' : 'Failed to queue notification.',
        ok ? AppColors.accentEmerald : AppColors.accentRose,
      );
    } finally {
      setNotifSending(false);
    }
  };

  const onSaveUserEdit = async () => {
    if (!editingUser) return;
    const target = editingUser;
    setEditingUser(null);
    try {
      await adminService.updateUserAsync(target.userId, editRole, editApproved);
      await loadUsersAsync();
    } catch (ex) {
      showAlert('Error', ex instanceof Error ? ex.message : String(ex));
    }
  };

  const onSignOutAdmin = async () => {
    await AsyncStorage.removeItem(SessionKeys.adminUserIdKey);
    router.replace('/login');
  };

  const totalCount = allUsers.length;
  const pendingCount = allUsers.filter((u) => !u.isApproved).length;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      {/* AppBar */}
      <View
        style={[
          styles.appBar,
          { backgroundColor: isDark ? AppColors.darkSurface : AppColors.primarySeed },
        ]}
      >
        <Pressable
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/login');
            }
          }}
          accessibilityLabel="Back"
          style={styles.iconBtn}
        >
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>
        <Text numberOfLines={1} style={styles.appBarTitle}>
          Admin Dashboard
        </Text>
        <Pressable
          onPress={() => setAgentsModalVisible(true)}
          accessibilityLabel="Check Agent Inviters"
          style={styles.iconBtn}
        >
          <MaterialIcons name="campaign" size={22} color="#FFFFFF" />
        </Pressable>
        <Pressable
          onPress={() => setNotifModalVisible(true)}
          accessibilityLabel="Send Push Notification"
          style={styles.iconBtn}
        >
          <MaterialIcons name="notifications-active" size={22} color="#FFFFFF" />
        </Pressable>
        <Pressable
          onPress={() => setChallengesModalVisible(true)}
          accessibilityLabel="Manage Challenges"
          style={styles.iconBtn}
        >
          <MaterialIcons name="emoji-events" size={22} color="#FFFFFF" />
        </Pressable>
        <Pressable
          onPress={() => void loadUsersAsync()}
          accessibilityLabel="Refresh Users"
          style={styles.iconBtn}
        >
          <MaterialIcons name="refresh" size={22} color="#FFFFFF" />
        </Pressable>
        <Pressable
          onPress={() => void onSignOutAdmin()}
          accessibilityLabel="Sign Out Admin"
          style={styles.iconBtn}
        >
          <MaterialIcons name="logout" size={22} color="#FFFFFF" />
        </Pressable>
      </View>

      {isLoading ? (
        <View style={{ padding: AppSpacing.md, gap: AppSpacing.md }}>
          <View style={{ flexDirection: 'row', gap: AppSpacing.md }}>
            <View style={{ flex: 1 }}>
              <ShimmerBox width="100%" height={90} />
            </View>
            <View style={{ flex: 1 }}>
              <ShimmerBox width="100%" height={90} />
            </View>
          </View>
          <ShimmerListCard />
          <ShimmerListCard />
          <ShimmerListCard />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Metrics */}
          <View style={styles.metricsRow}>
            <View
              style={[
                styles.metricCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.metricIconBox,
                  {
                    backgroundColor: isDark ? 'rgba(96, 165, 250, 0.2)' : 'rgba(30, 86, 160, 0.12)',
                  },
                ]}
              >
                <MaterialIcons
                  name="groups"
                  size={22}
                  color={isDark ? AppColors.darkAccentBlue : AppColors.primarySeed}
                />
              </View>
              <View style={{ marginLeft: AppSpacing.md }}>
                <Text style={[styles.metricValue, { color: colors.textPrimary }]}>
                  {totalCount}
                </Text>
                <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>
                  Total Users
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.metricCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={[styles.metricIconBox, { backgroundColor: 'rgba(255, 158, 0, 0.16)' }]}>
                <MaterialIcons name="pending-actions" size={22} color={AppColors.accentAmber} />
              </View>
              <View style={{ marginLeft: AppSpacing.md }}>
                <Text style={[styles.metricValue, { color: colors.textPrimary }]}>
                  {pendingCount}
                </Text>
                <Text style={[styles.metricLabel, { color: colors.textSecondary }]}>
                  Pending Approval
                </Text>
              </View>
            </View>
          </View>

          {/* Agent Inviters Bar */}
          <Pressable
            onPress={() => setAgentsModalVisible(true)}
            style={[
              styles.agentBar,
              {
                backgroundColor: colors.surface,
                borderColor: selectedAgentFilter ? '#6366F1' : colors.border,
                borderWidth: selectedAgentFilter ? 1.5 : 1,
              },
            ]}
          >
            <View style={styles.agentBarIcon}>
              <MaterialIcons name="campaign" size={20} color="#6366F1" />
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.agentBarTitle, { color: colors.textPrimary }]}>
                Agent Inviters
              </Text>
              <Text
                style={{
                  fontSize: 11,
                  color: selectedAgentFilter ? '#6366F1' : colors.textSecondary,
                  fontWeight: selectedAgentFilter ? '600' : 'normal',
                }}
              >
                {selectedAgentFilter
                  ? `Filtered: ${selectedAgentFilter} (Tap to change)`
                  : 'Check NAAFII partner stats'}
              </Text>
            </View>
            {selectedAgentFilter ? (
              <Pressable
                onPress={() => setSelectedAgentFilter(null)}
                accessibilityLabel="Clear Agent Filter"
                style={styles.clearAgentBtn}
              >
                <MaterialIcons name="close" size={18} color={colors.textPrimary} />
              </Pressable>
            ) : (
              <View style={styles.checkAgentsPill}>
                <Text style={styles.checkAgentsText}>Check Agents</Text>
              </View>
            )}
          </Pressable>

          {/* Search & Status Filter */}
          <View style={styles.searchFilterRow}>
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
                placeholder="Search by student email or invitation..."
                placeholderTextColor={colors.textSecondary}
                style={[styles.searchInput, { color: colors.textPrimary }]}
              />
              {searchQuery.length > 0 ? (
                <Pressable onPress={() => setSearchQuery('')} style={styles.clearSearchBtn}>
                  <MaterialIcons name="clear" size={16} color={colors.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.filterPills}>
              {(['All', 'Approved', 'Pending'] as FilterMode[]).map((mode) => {
                const active = selectedFilter === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => setSelectedFilter(mode)}
                    style={[
                      styles.filterPill,
                      {
                        backgroundColor: active ? AppColors.primarySeed : colors.surface,
                        borderColor: active ? AppColors.primarySeed : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: active ? '#FFFFFF' : colors.textPrimary,
                      }}
                    >
                      {mode}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Select All Bar */}
          {filteredUsers.length > 0 ? (
            <View style={styles.selectAllRow}>
              <Pressable onPress={toggleSelectAllVisible} style={styles.selectAllCheck}>
                <MaterialIcons
                  name={allVisibleSelected ? 'check-box' : 'check-box-outline-blank'}
                  size={22}
                  color={allVisibleSelected ? colors.primary : colors.textSecondary}
                />
                <Text style={[styles.selectAllText, { color: colors.textPrimary }]}>
                  Select all visible ({filteredUsers.length})
                </Text>
              </Pressable>
              {selectedUids.length > 0 ? (
                <Pressable onPress={() => setSelectedUids([])} style={styles.clearSelBtn}>
                  <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>
                    Clear Selection
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* User List */}
          {filteredUsers.length === 0 ? (
            <View style={styles.emptyCenter}>
              <Text style={{ color: colors.textSecondary }}>
                No student users match your query.
              </Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.listContent}>
              {filteredUsers.map((user, index) => {
                const isSelected = selectedSet.has(user.userId);
                const isSocial = user.stream === 'social';
                const streamColor = isSocial ? '#2563EB' : AppColors.primarySeed;
                return (
                  <StaggeredListItem key={user.userId} index={index}>
                    <View
                      style={[
                        styles.userCard,
                        {
                          backgroundColor: isSelected
                            ? isDark
                              ? 'rgba(30, 58, 138, 0.3)'
                              : '#EFF6FF'
                            : colors.surface,
                          borderColor: isSelected
                            ? isDark
                              ? AppColors.darkAccentBlue
                              : AppColors.primarySeed
                            : colors.border,
                          borderWidth: isSelected ? 1.6 : 1,
                        },
                      ]}
                    >
                      <View style={styles.userTopRow}>
                        <Pressable
                          onPress={() => toggleUserSelected(user.userId)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: isSelected }}
                          style={styles.checkboxBtn}
                        >
                          <MaterialIcons
                            name={isSelected ? 'check-box' : 'check-box-outline-blank'}
                            size={22}
                            color={isSelected ? colors.primary : colors.textSecondary}
                          />
                        </Pressable>

                        <View
                          style={[
                            styles.avatarCircle,
                            {
                              backgroundColor: user.isApproved
                                ? 'rgba(16, 185, 129, 0.16)'
                                : 'rgba(255, 158, 0, 0.16)',
                            },
                          ]}
                        >
                          <MaterialIcons
                            name={user.isApproved ? 'verified-user' : 'hourglass-top'}
                            size={20}
                            color={
                              user.isApproved ? AppColors.accentEmerald : AppColors.accentAmber
                            }
                          />
                        </View>

                        <View style={{ flex: 1, marginLeft: AppSpacing.sm }}>
                          <Text style={[styles.userEmail, { color: colors.textPrimary }]}>
                            {user.email}
                          </Text>
                          <View style={styles.userMetaRow}>
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: '600',
                                color: user.isApproved
                                  ? AppColors.accentEmerald
                                  : AppColors.accentAmber,
                              }}
                            >
                              Role: {user.role} • {user.isApproved ? 'Approved' : 'Pending'}
                            </Text>
                            <View
                              style={[styles.streamPill, { backgroundColor: `${streamColor}22` }]}
                            >
                              <Text
                                style={{ fontSize: 10, fontWeight: 'bold', color: streamColor }}
                              >
                                {isSocial ? '📚 Social' : '🌿 Natural'}
                              </Text>
                            </View>
                          </View>

                          {user.invitationBy && user.invitationBy.trim().length > 0 ? (
                            <View style={styles.inviteTag}>
                              <MaterialIcons name="campaign" size={13} color="#6366F1" />
                              <Text numberOfLines={1} style={styles.inviteTagText}>
                                Invited by: {user.invitationBy}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <View style={styles.userActionsRow}>
                        {!user.isApproved ? (
                          <AdminActionBtn
                            label="Approve"
                            icon="check-circle-outline"
                            color={AppColors.accentEmerald}
                            onTap={() => void onApproveClicked(user)}
                          />
                        ) : (
                          <AdminActionBtn
                            label="Reject"
                            icon="cancel"
                            color={AppColors.accentAmber}
                            onTap={() => void onRejectClicked(user)}
                          />
                        )}
                        <AdminActionBtn
                          label="Edit"
                          icon="edit"
                          color={isDark ? AppColors.darkAccentBlue : AppColors.primarySeed}
                          onTap={() => {
                            setEditingUser(user);
                            setEditRole(user.role.toLowerCase() === 'admin' ? 'admin' : 'user');
                            setEditApproved(user.isApproved);
                          }}
                        />
                        <AdminActionBtn
                          label="Delete"
                          icon="delete-outline"
                          color={AppColors.accentRose}
                          onTap={() => void onDeleteClicked(user)}
                        />
                      </View>
                    </View>
                  </StaggeredListItem>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}

      {/* Bulk Bottom Bar */}
      {selectedUids.length > 0 ? (
        <View
          style={[
            styles.bulkBar,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          <Text style={[styles.bulkCount, { color: colors.textPrimary }]}>
            {selectedUids.length} selected
          </Text>
          <AdminActionBtn
            label="Approve"
            icon="check-circle-outline"
            color={AppColors.accentEmerald}
            onTap={isBulkRunning ? () => {} : () => void onBulkApproveClicked()}
          />
          <AdminActionBtn
            label="Reject"
            icon="cancel"
            color={AppColors.accentAmber}
            onTap={isBulkRunning ? () => {} : () => void onBulkRejectClicked()}
          />
          <AdminActionBtn
            label="Delete"
            icon="delete-outline"
            color={AppColors.accentRose}
            onTap={isBulkRunning ? () => {} : () => void onBulkDeleteClicked()}
          />
        </View>
      ) : null}

      {/* Agent Inviters Modal */}
      <AgentInvitersModal
        visible={agentsModalVisible}
        users={allUsers}
        selectedAgentFilter={selectedAgentFilter}
        onSelectFilter={setSelectedAgentFilter}
        onClose={() => setAgentsModalVisible(false)}
      />

      {/* Challenges Manager Modal */}
      <ChallengesManagerModal
        visible={challengesModalVisible}
        onClose={() => setChallengesModalVisible(false)}
      />

      {/* Send Push Notification Modal */}
      <Modal
        visible={notifModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifModalVisible(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View
            style={[
              styles.dialogCard,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
          >
            <View style={styles.dialogHeader}>
              <MaterialIcons name="notifications-active" size={22} color={AppColors.primarySeed} />
              <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>
                Broadcast Push Notification
              </Text>
            </View>
            <Text
              style={{ fontSize: 12, color: colors.textSecondary, marginBottom: AppSpacing.md }}
            >
              This notification will be dispatched to all registered student devices via Firebase
              Cloud Functions.
            </Text>

            <TextInput
              value={notifTitle}
              onChangeText={setNotifTitle}
              placeholder="Notification Title"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
            />
            <TextInput
              value={notifBody}
              onChangeText={setNotifBody}
              multiline
              placeholder="Notification Message / Body"
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                  minHeight: 84,
                  marginTop: AppSpacing.sm,
                },
              ]}
            />

            <View style={styles.dialogActions}>
              <Pressable onPress={() => setNotifModalVisible(false)} style={styles.dialogCancel}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={notifSending ? undefined : () => void onSendNotification()}
                style={[styles.dialogPrimary, { backgroundColor: AppColors.primarySeed }]}
              >
                {notifSending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>Send to All Users</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        visible={editingUser !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingUser(null)}
      >
        <View style={styles.dialogBackdrop}>
          <View
            style={[
              styles.dialogCard,
              { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' },
            ]}
          >
            <Text style={[styles.dialogTitle, { color: colors.textPrimary }]}>Edit User</Text>
            <Text style={{ fontSize: 13, color: colors.textSecondary, marginBottom: 12 }}>
              {editingUser?.email}
            </Text>

            <Text style={[styles.editLabel, { color: colors.textPrimary }]}>Select role</Text>
            <View style={styles.editPickRow}>
              {(['user', 'admin'] as const).map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setEditRole(r)}
                  style={[
                    styles.editPickBtn,
                    {
                      backgroundColor:
                        editRole === r ? AppColors.primarySeed : colors.surfaceVariant,
                      borderColor: editRole === r ? AppColors.primarySeed : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontWeight: 'bold',
                      color: editRole === r ? '#FFFFFF' : colors.textPrimary,
                    }}
                  >
                    {r}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.editLabel, { color: colors.textPrimary, marginTop: 14 }]}>
              Approval
            </Text>
            <View style={styles.editPickRow}>
              {[
                { val: false, label: 'Pending' },
                { val: true, label: 'Approved' },
              ].map((opt) => (
                <Pressable
                  key={opt.label}
                  onPress={() => setEditApproved(opt.val)}
                  style={[
                    styles.editPickBtn,
                    {
                      backgroundColor:
                        editApproved === opt.val ? AppColors.accentEmerald : colors.surfaceVariant,
                      borderColor:
                        editApproved === opt.val ? AppColors.accentEmerald : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontWeight: 'bold',
                      color: editApproved === opt.val ? '#FFFFFF' : colors.textPrimary,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.dialogActions}>
              <Pressable onPress={() => setEditingUser(null)} style={styles.dialogCancel}>
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void onSaveUserEdit()}
                style={[styles.dialogPrimary, { backgroundColor: AppColors.primarySeed }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>Save Changes</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {snack ? (
        <View style={[styles.snackBar, { backgroundColor: snack.color }]}>
          <Text style={styles.snackText}>{snack.message}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function AdminActionBtn(props: {
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  color: string;
  onTap: () => void;
}) {
  return (
    <BouncingWidget onTap={props.onTap}>
      <View style={[styles.actionBtn, { backgroundColor: `${props.color}1C` }]}>
        <MaterialIcons name={props.icon} size={14} color={props.color} />
        <Text style={[styles.actionBtnText, { color: props.color }]}>{props.label}</Text>
      </View>
    </BouncingWidget>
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
  appBarTitle: { flex: 1, color: '#FFFFFF', fontSize: 17, fontWeight: 'bold' },
  metricsRow: {
    flexDirection: 'row',
    padding: AppSpacing.md,
    gap: AppSpacing.md,
  },
  metricCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: AppSpacing.md,
    borderRadius: AppRadius.lg,
    borderWidth: 1,
  },
  metricIconBox: {
    width: 44,
    height: 44,
    borderRadius: AppRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: { fontSize: 20, fontWeight: 'bold' },
  metricLabel: { fontSize: 11 },
  agentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: AppSpacing.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: AppRadius.md,
    minHeight: 56,
  },
  agentBarIcon: { padding: 7, borderRadius: 8, backgroundColor: 'rgba(99, 102, 241, 0.15)' },
  agentBarTitle: { fontWeight: 'bold', fontSize: 13 },
  clearAgentBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  checkAgentsPill: {
    backgroundColor: '#6366F1',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  checkAgentsText: { color: '#FFFFFF', fontSize: 11, fontWeight: 'bold' },
  searchFilterRow: {
    paddingHorizontal: AppSpacing.md,
    paddingTop: AppSpacing.sm,
    gap: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: AppRadius.md,
    paddingHorizontal: AppSpacing.md,
    minHeight: 48,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 13, paddingVertical: 8 },
  clearSearchBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  filterPills: { flexDirection: 'row', gap: 8 },
  filterPill: {
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: AppRadius.md,
    borderWidth: 1,
    justifyContent: 'center',
  },
  selectAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: AppSpacing.md,
    marginTop: 4,
  },
  selectAllCheck: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 6 },
  selectAllText: { fontSize: 13, fontWeight: '600' },
  clearSelBtn: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  emptyCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  listContent: { paddingHorizontal: AppSpacing.md, paddingBottom: 80, gap: AppSpacing.sm },
  userCard: { padding: AppSpacing.md, borderRadius: AppRadius.lg },
  userTopRow: { flexDirection: 'row', alignItems: 'center' },
  checkboxBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userEmail: { fontWeight: 'bold', fontSize: 14 },
  userMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  streamPill: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 4 },
  inviteTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(99, 102, 241, 0.14)',
    borderColor: 'rgba(99, 102, 241, 0.35)',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    marginTop: 4,
    gap: 4,
  },
  inviteTagText: { fontSize: 11, fontWeight: 'bold', color: '#6366F1' },
  userActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: AppSpacing.sm,
    gap: AppSpacing.sm,
    flexWrap: 'wrap',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    minHeight: 48,
    borderRadius: AppRadius.sm,
    gap: 4,
  },
  actionBtnText: { fontSize: 11, fontWeight: 'bold' },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.md,
    paddingVertical: 8,
    borderTopWidth: 1,
    gap: 6,
  },
  bulkCount: { flex: 1, fontSize: 13, fontWeight: 'bold' },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: AppSpacing.md,
  },
  dialogCard: { width: '100%', maxWidth: 460, borderRadius: AppRadius.lg, padding: AppSpacing.lg },
  dialogHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  dialogTitle: { fontSize: 17, fontWeight: 'bold' },
  modalInput: {
    borderWidth: 1,
    borderRadius: AppRadius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: AppSpacing.md,
    gap: 8,
  },
  dialogCancel: { minHeight: 48, paddingHorizontal: 14, justifyContent: 'center' },
  dialogPrimary: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: AppRadius.sm,
    justifyContent: 'center',
  },
  editLabel: { fontSize: 13, fontWeight: 'bold', marginBottom: 6 },
  editPickRow: { flexDirection: 'row', gap: 8 },
  editPickBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: AppRadius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
