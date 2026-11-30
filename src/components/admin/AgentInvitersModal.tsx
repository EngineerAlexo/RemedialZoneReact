import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { UserModel } from '../../models/userModel';
import { useAppTheme } from '../../providers/ThemeProvider';
import { AppColors } from '../../theme/appTheme';

export function isUserMatchingAgent(user: UserModel, agentKey: string): boolean {
  const invite = (user.invitationBy ?? '').trim().toLowerCase();
  const cleanAgent = agentKey.trim().toLowerCase();

  if (cleanAgent === 'none' || cleanAgent === 'direct') {
    return invite.length === 0;
  }
  if (cleanAgent === 'other') {
    const knownAgents = ['naafii'];
    return invite.length > 0 && !knownAgents.includes(invite);
  }
  return invite === cleanAgent;
}

export function AgentInvitersModal(props: {
  visible: boolean;
  users: UserModel[];
  selectedAgentFilter: string | null;
  onSelectFilter: (agentKey: string | null) => void;
  onClose: () => void;
}) {
  const { isDark, colors } = useAppTheme();
  const total = props.users.length;
  const naafiiCount = props.users.filter((u) => isUserMatchingAgent(u, 'NAAFII')).length;
  const otherCount = props.users.filter((u) => isUserMatchingAgent(u, 'other')).length;
  const directCount = props.users.filter((u) => isUserMatchingAgent(u, 'none')).length;

  const pct = (count: number) => (total > 0 ? ((count / total) * 100).toFixed(1) : '0');

  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <Pressable style={styles.backdrop} onPress={props.onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF' }]}
          onPress={() => {}}
        >
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={styles.headerIcon}>
              <MaterialIcons name="campaign" size={24} color="#6366F1" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                Agent Inviters & Referrals
              </Text>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                Identify where students came from ({total} registered)
              </Text>
            </View>
            {props.selectedAgentFilter ? (
              <Pressable
                onPress={() => {
                  props.onSelectFilter(null);
                  props.onClose();
                }}
                style={styles.resetBtn}
              >
                <MaterialIcons name="clear-all" size={16} color={colors.primary} />
                <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>
                  Reset
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <ScrollView style={{ marginTop: 12 }}>
            <AgentRow
              icon="verified"
              color="#10B981"
              title="NAAFII"
              subtitle={`${pct(naafiiCount)}% of all students`}
              count={naafiiCount}
              selected={props.selectedAgentFilter === 'NAAFII'}
              isDark={isDark}
              colors={colors}
              onPress={() => {
                props.onSelectFilter('NAAFII');
                props.onClose();
              }}
            />

            {otherCount > 0 ? (
              <AgentRow
                icon="code"
                color="#14B8A6"
                title="Other Custom Codes"
                subtitle="Custom referral codes"
                count={otherCount}
                selected={props.selectedAgentFilter === 'other'}
                isDark={isDark}
                colors={colors}
                onPress={() => {
                  props.onSelectFilter('other');
                  props.onClose();
                }}
              />
            ) : null}

            <AgentRow
              icon="person-outline"
              color="#64748B"
              title="Direct (No Invitation)"
              subtitle="Organic downloads without inviter"
              count={directCount}
              selected={props.selectedAgentFilter === 'none'}
              isDark={isDark}
              colors={colors}
              onPress={() => {
                props.onSelectFilter('none');
                props.onClose();
              }}
            />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function AgentRow(props: {
  icon: keyof typeof MaterialIcons.glyphMap;
  color: string;
  title: string;
  subtitle: string;
  count: number;
  selected: boolean;
  isDark: boolean;
  colors: { textPrimary: string; textSecondary: string; border: string };
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={props.onPress}
      style={[
        styles.agentRow,
        {
          backgroundColor: props.selected
            ? `${props.color}26`
            : props.isDark
              ? 'rgba(255,255,255,0.05)'
              : '#F8FAFC',
          borderColor: props.selected ? props.color : props.colors.border,
          borderWidth: props.selected ? 1.5 : 1,
        },
      ]}
    >
      <View style={[styles.agentIcon, { backgroundColor: `${props.color}26` }]}>
        <MaterialIcons name={props.icon} size={20} color={props.color} />
      </View>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={[styles.agentTitle, { color: props.colors.textPrimary }]}>{props.title}</Text>
        <Text style={[styles.agentSub, { color: props.colors.textSecondary }]}>
          {props.subtitle}
        </Text>
      </View>
      <View style={[styles.countPill, { backgroundColor: props.color }]}>
        <Text style={styles.countPillText}>{props.count} users</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(148,163,184,0.4)',
    marginBottom: 16,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  headerIcon: {
    padding: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
  },
  title: { fontSize: 16, fontWeight: 'bold' },
  sub: { fontSize: 12, marginTop: 2 },
  resetBtn: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 4 },
  divider: { height: 1, width: '100%' },
  agentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 60,
    borderRadius: 14,
    marginBottom: 8,
  },
  agentIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  agentTitle: { fontSize: 14, fontWeight: 'bold' },
  agentSub: { fontSize: 11, marginTop: 2 },
  countPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  countPillText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 12 },
});
