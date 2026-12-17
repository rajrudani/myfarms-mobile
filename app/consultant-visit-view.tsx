import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
  StatusBar,
  Platform,
  Linking,
  Modal,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { consultantVisitsApi } from '../src/api/consultantVisits';
import { farmsApi } from '../src/api/farms';
import { staffApi } from '../src/api/staff';
import { cropCyclesApi } from '../src/api/cropCycles';
import { ConsultantVisit, Farm, StaffMember, CropCycle, CreateConsultantVisitPayload } from '../src/types';
import { extractErrorMessage } from '../src/api/client';
import { useAuth } from '../src/hooks/useAuth';
import { permissions } from '../src/utils/permissions';
import { useTranslation } from '../src/i18n/I18nContext';
import { useToast } from '../src/context/ToastContext';
import { BentoCard, StatusBadge, ConfirmModal } from '../src/components/ui';
import { ConsultantVisitFormModal } from '../src/components/ConsultantVisitFormModal';
import { colors, radius, spacing } from '../src/theme/tokens';

export default function ConsultantVisitViewScreen() {
  const { visit_ulid, visit_id } = useLocalSearchParams<{
    visit_ulid?: string;
    visit_id?: string;
  }>();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0);

  const identifier = visit_ulid || visit_id || '';
  const [visit, setVisit] = useState<ConsultantVisit | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Inline Edit Modal state
  const [editVisible, setEditVisible] = useState(false);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [consultants, setConsultants] = useState<StaffMember[]>([]);
  const [cropCycles, setCropCycles] = useState<CropCycle[]>([]);

  const loadVisit = useCallback(async () => {
    if (!identifier) {
      setLoading(false);
      return;
    }
    try {
      const data = await consultantVisitsApi.getById(identifier);
      setVisit(data);
    } catch (err) {
      Alert.alert(t('Error'), extractErrorMessage(err, t('Failed to load visit details.')));
    } finally {
      setLoading(false);
    }
  }, [identifier, t]);

  useEffect(() => {
    loadVisit();
  }, [loadVisit]);

  useFocusEffect(
    useCallback(() => {
      if (identifier) {
        loadVisit();
      }
    }, [identifier, loadVisit])
  );

  const handleOpenEdit = async () => {
    setEditVisible(true);
    if (farms.length === 0 || consultants.length === 0) {
      try {
        const [farmsData, staffData, cyclesData] = await Promise.all([
          farmsApi.getAll(),
          staffApi.getAll(),
          cropCyclesApi.getAll({ status: 'ACTIVE' }),
        ]);
        setFarms(farmsData);
        setConsultants(
          staffData.filter((s) => s.roles.some((r) => r.value === 'Consultant'))
        );
        setCropCycles(cyclesData);
      } catch (err) {
        console.error('Error loading visit edit options:', err);
      }
    }
  };

  const handleToggleStatus = async () => {
    if (!visit) return;
    try {
      const updated = await consultantVisitsApi.toggleStatus(visit.ulid || visit.id);
      setVisit(updated);
      showToast(t('Visit status updated.'), { type: 'success' });
    } catch (err) {
      Alert.alert(t('Error'), extractErrorMessage(err, t('Failed to update status.')));
    }
  };

  const handleConfirmDelete = async () => {
    if (!visit) return;
    setDeleting(true);
    try {
      await consultantVisitsApi.delete(visit.ulid || visit.id);
      setDeleteVisible(false);
      showToast(t('Consultant visit deleted.'), { type: 'success' });
      router.back();
    } catch (err) {
      Alert.alert(t('Error'), extractErrorMessage(err, t('Failed to delete visit.')));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>{t('Loading visit details...')}</Text>
      </View>
    );
  }

  if (!visit) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={[styles.header, { paddingTop: Math.max(topInset, 12) + 6 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={colors.slate700} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('Visit Details')}</Text>
        </View>
        <View style={styles.centered}>
          <Text style={styles.loadingText}>{t('Consultant visit not found.')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const formattedDate = visit.visit_date
    ? new Date(visit.visit_date).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '-';

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <StatusBar barStyle="dark-content" />
      <View style={[styles.header, { paddingTop: Math.max(topInset, 12) + 6 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={20} color={colors.slate700} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{t('Visit Details')}</Text>
          <Text style={styles.headerSub}>{visit.farm?.name || t('Consultant Visit')}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Overview Card */}
        <BentoCard variant="elevated" style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.kicker}>{t('CONSULTANT')}</Text>
              <Text style={styles.consultantName}>{visit.consultant?.name || t('Consultant')}</Text>
            </View>
            <TouchableOpacity onPress={handleToggleStatus} activeOpacity={0.75}>
              <StatusBadge
                label={visit.is_active ? t('Active') : t('Inactive')}
                variant={visit.is_active ? 'success' : 'neutral'}
                dot={visit.is_active}
              />
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('Visit Date')}</Text>
            <Text style={styles.metaValue}>{formattedDate}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('Farm')}</Text>
            <Text style={styles.metaValue}>{visit.farm?.name || '-'}</Text>
          </View>
          {visit.crop_cycles && visit.crop_cycles.length > 0 && (
            <View style={{ marginTop: 8 }}>
              <Text style={[styles.metaLabel, { marginBottom: 6 }]}>{t('Farm Cycles')}</Text>
              <View style={styles.cyclesWrap}>
                {visit.crop_cycles.map((cycle) => (
                  <View key={cycle.id} style={styles.cyclePill}>
                    <Ionicons name="leaf-outline" size={12} color={colors.purpleText} />
                    <Text style={styles.cyclePillText}>
                      {cycle.season_name ? `${cycle.season_name} - ` : ''}
                      {cycle.crop_name}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </BentoCard>

        {/* Full Advisory & Prescription / Notes */}
        <BentoCard variant="elevated" style={styles.card}>
          <Text style={styles.sectionTitle}>{t('Notes')}</Text>
          <Text style={styles.notesText}>
            {visit.notes?.trim() ? visit.notes : t('No inspection notes recorded for this visit.')}
          </Text>
        </BentoCard>

        {/* Recommendation Image / Attachment */}
        {visit.attachment_file_url ? (
          <BentoCard variant="elevated" style={styles.card}>
            <View style={[styles.rowBetween, { marginBottom: spacing.sm }]}>
              <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>{t('Recommendation Image')}</Text>
              <TouchableOpacity
                style={styles.downloadBtn}
                onPress={() => {
                  if (visit.attachment_file_url) {
                    Linking.openURL(visit.attachment_file_url).catch(() => {
                      Alert.alert(t('Error'), t('Unable to open attachment.'));
                    });
                  }
                }}
                activeOpacity={0.75}
              >
                <Ionicons name="open-outline" size={14} color={colors.primary} />
                <Text style={styles.downloadBtnText}>{t('View Attachment')}</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={() => setPreviewUrl(visit.attachment_file_url || null)} activeOpacity={0.85}>
              <Image source={{ uri: visit.attachment_file_url }} style={styles.attachmentImage} resizeMode="cover" />
            </TouchableOpacity>
          </BentoCard>
        ) : null}

        {/* Actions */}
        {(permissions.canManageCommercials(user) || permissions.canAccessDangerZone(user)) && (
          <View style={styles.actionsRow}>
            {permissions.canManageCommercials(user) && (
              <TouchableOpacity
                style={styles.editBtn}
                onPress={handleOpenEdit}
                activeOpacity={0.8}
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
                <Text style={styles.editBtnText}>{t('Edit')}</Text>
              </TouchableOpacity>
            )}
            {permissions.canAccessDangerZone(user) && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => setDeleteVisible(true)}
                activeOpacity={0.8}
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
                <Text style={styles.deleteBtnText}>{t('Delete')}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      <ConsultantVisitFormModal
        visible={editVisible}
        onClose={() => setEditVisible(false)}
        farms={farms}
        consultants={consultants}
        cropCycles={cropCycles}
        initialVisit={visit}
        onSubmit={async (payload: CreateConsultantVisitPayload) => {
          if (!visit) return;
          try {
            const updated = await consultantVisitsApi.update(visit.ulid || visit.id, payload);
            setVisit(updated);
            setEditVisible(false);
            showToast(t('Consultant visit updated successfully.'), { type: 'success' });
          } catch (error) {
            showToast(extractErrorMessage(error, t('Failed to save consultant visit.')), { type: 'error' });
          }
        }}
      />

      <Modal visible={Boolean(previewUrl)} transparent animationType="fade" onRequestClose={() => setPreviewUrl(null)}>
        <TouchableOpacity style={styles.previewOverlay} activeOpacity={1} onPress={() => setPreviewUrl(null)}>
          {previewUrl ? <Image source={{ uri: previewUrl }} style={styles.previewImage} resizeMode="contain" /> : null}
        </TouchableOpacity>
      </Modal>

      <ConfirmModal
        visible={deleteVisible}
        onClose={() => !deleting && setDeleteVisible(false)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={t('Delete Consultant Visit')}
        message={t('Are you sure you want to delete this consultant visit? This action cannot be undone.')}
        confirmLabel={t('Delete Visit')}
        cancelLabel={t('Cancel')}
        variant="danger"
        icon="trash-outline"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.slate50 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.slate50 },
  loadingText: { marginTop: 8, fontSize: 14, color: colors.slate500, fontWeight: '600' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate200,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.slate100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: colors.slate900 },
  headerSub: { fontSize: 12, color: colors.slate500, fontWeight: '500' },
  scrollContent: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  card: { padding: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { fontSize: 11, fontWeight: '700', color: colors.slate500, letterSpacing: 0.5 },
  consultantName: { fontSize: 18, fontWeight: '800', color: colors.slate900, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.slate100, marginVertical: spacing.md },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  metaLabel: { fontSize: 13, color: colors.slate500, fontWeight: '600' },
  metaValue: { fontSize: 13, color: colors.slate900, fontWeight: '700' },
  cyclesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cyclePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.purpleSurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  cyclePillText: { fontSize: 12, fontWeight: '700', color: colors.purpleText },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: colors.slate800, marginBottom: spacing.sm },
  notesText: { fontSize: 13.5, color: colors.slate700, lineHeight: 20 },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySurface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  downloadBtnText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  attachmentImage: { width: '100%', height: 220, borderRadius: radius.md },
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: radius.md,
    backgroundColor: colors.primarySurface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  editBtnText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  deleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSurface,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  deleteBtnText: { fontSize: 14, fontWeight: '700', color: colors.danger },
  previewOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center' },
  previewImage: { width: '92%', height: '80%' },
});
