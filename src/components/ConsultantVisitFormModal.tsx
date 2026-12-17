import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AttachmentPicker } from './AttachmentPicker';
import { KeyboardModalOverlay, ModernDatePicker, ModernInput, SearchableSelect } from './ui';
import {
  ConsultantVisit,
  CropCycle,
  Farm,
  StaffMember,
  CreateConsultantVisitPayload,
} from '../types';
import { useTranslation } from '../i18n/I18nContext';
import { colors, radius, spacing } from '../theme/tokens';

export interface ConsultantVisitFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateConsultantVisitPayload) => Promise<void>;
  farms: Farm[];
  consultants: StaffMember[];
  cropCycles: CropCycle[];
  initialVisit?: ConsultantVisit | null;
}

export const ConsultantVisitFormModal: React.FC<ConsultantVisitFormModalProps> = ({
  visible,
  onClose,
  onSubmit,
  farms,
  consultants,
  cropCycles,
  initialVisit = null,
}) => {
  const { t } = useTranslation();

  const [farmId, setFarmId] = useState('');
  const [consultantId, setConsultantId] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [selectedCycleIds, setSelectedCycleIds] = useState<(string | number)[]>([]);
  const [attachmentFilePath, setAttachmentFilePath] = useState<string | null>(null);
  const [attachmentFileUrl, setAttachmentFileUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const wasVisibleRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      wasVisibleRef.current = false;
      return;
    }
    if (wasVisibleRef.current) return;
    wasVisibleRef.current = true;

    if (initialVisit) {
      setFarmId(initialVisit.farm_id?.toString() || '');
      setConsultantId(initialVisit.consultant_id?.toString() || '');
      setVisitDate(
        initialVisit.visit_date
          ? initialVisit.visit_date.split('T')[0]
          : new Date().toISOString().split('T')[0]
      );
      setNotes(initialVisit.notes || '');
      setIsActive(Boolean(initialVisit.is_active));
      setSelectedCycleIds(initialVisit.crop_cycles?.map((c) => c.id) || []);
      setAttachmentFilePath(initialVisit.attachment_file_path || null);
      setAttachmentFileUrl(initialVisit.attachment_file_url || null);
    } else {
      setFarmId(farms[0]?.id?.toString() || '');
      setConsultantId(consultants[0]?.id?.toString() || '');
      setVisitDate(new Date().toISOString().split('T')[0]);
      setNotes('');
      setIsActive(true);
      setSelectedCycleIds([]);
      setAttachmentFilePath(null);
      setAttachmentFileUrl(null);
    }
  }, [visible, initialVisit, farms, consultants]);

  const handleSave = async () => {
    if (!farmId || !consultantId || !visitDate) {
      Alert.alert(t('Validation Error'), t('Farm, Consultant, and Visit Date are required.'));
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        farm_id: isNaN(Number(farmId)) ? farmId : Number(farmId),
        consultant_id: isNaN(Number(consultantId)) ? consultantId : Number(consultantId),
        visit_date: visitDate,
        notes,
        is_active: isActive,
        attachment_file_path: attachmentFilePath,
        crop_cycle_ids: selectedCycleIds,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <KeyboardModalOverlay style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalKicker}>{t('FIELD INSPECTION')}</Text>
              <Text style={styles.modalTitle}>
                {initialVisit ? t('Edit Advisory Visit') : t('Record Consultant Visit')}
              </Text>
            </View>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={onClose}>
              <Ionicons name="close" size={20} color={colors.slate600} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.modalScroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <SearchableSelect
              label={t('Select Farm')}
              required
              placeholder={t('Select farm')}
              searchPlaceholder={t('Search farms...')}
              items={farms.map((f) => ({
                value: f.id?.toString() || '',
                label: f.name,
                sublabel: f.area ? `${f.area} ${f.area_unit}` : undefined,
                icon: 'business-outline',
              }))}
              value={farmId}
              onSelect={(val) => setFarmId(val as string)}
              containerStyle={{ marginBottom: spacing.md }}
            />

            <SearchableSelect
              label={t('Select Consultant / Agronomist')}
              required
              placeholder={t('Select consultant')}
              searchPlaceholder={t('Search consultants...')}
              items={consultants.map((c) => ({
                value: c.id.toString(),
                label: c.name,
                sublabel: c.email || undefined,
                icon: 'medkit-outline',
              }))}
              value={consultantId}
              onSelect={(val) => setConsultantId(val as string)}
              containerStyle={{ marginBottom: spacing.md }}
            />

            <ModernDatePicker
              label={t('Visit Date')}
              required
              value={visitDate}
              onChange={setVisitDate}
              containerStyle={{ marginBottom: spacing.md }}
            />

            <ModernInput
              label={t('Prescriptions & Recommendations')}
              placeholder={t('Write observations, pest diagnosis, dosage recommendations, schedule...')}
              multiline
              numberOfLines={4}
              value={notes}
              onChangeText={setNotes}
              containerStyle={{ marginBottom: spacing.md }}
            />

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>{t('Active Recommendation Status')}</Text>
                <Text style={styles.switchSubLabel}>
                  {t('Keep active until agronomist actions are completed')}
                </Text>
              </View>
              <Switch
                value={isActive}
                onValueChange={setIsActive}
                trackColor={{ false: colors.slate300, true: colors.primaryLight }}
                thumbColor={isActive ? colors.primary : colors.slate100}
              />
            </View>

            <SearchableSelect<string | number>
              multiple
              label={t('Link Related Crop Cycles (Optional)')}
              placeholder={t('Select crop cycles')}
              searchPlaceholder={t('Search cycles...')}
              items={cropCycles.map((cycle) => ({
                value: cycle.id || '',
                label: `${cycle.season_name ? `${cycle.season_name} • ` : ''}${cycle.crop_name || t('Crop')}`,
                sublabel: cycle.farm?.name,
                icon: 'leaf-outline',
              }))}
              selectedValues={selectedCycleIds}
              onMultiSelect={(vals) => setSelectedCycleIds(vals)}
              containerStyle={{ marginBottom: spacing.md }}
            />

            <View style={{ marginTop: spacing.md }}>
              <AttachmentPicker
                label={t('Visit Report Photo / Recommendation Slip')}
                category="consultant-visit-recommendations"
                currentPath={attachmentFilePath}
                currentUrl={attachmentFileUrl}
                onAttachmentChange={(p, u) => {
                  setAttachmentFilePath(p);
                  setAttachmentFileUrl(u);
                }}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={onClose}
                disabled={saving}
              >
                <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.saveBtn]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={18} color={colors.white} />
                    <Text style={styles.saveBtnText}>
                      {initialVisit ? t('Update Visit') : t('Save Visit')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardModalOverlay>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '90%',
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate100,
  },
  modalKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.7,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.slate900,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.slate100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    padding: spacing.lg,
    paddingBottom: 32,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.slate50,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.slate800,
  },
  switchSubLabel: {
    fontSize: 12,
    color: colors.slate500,
    marginTop: 2,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  modalBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: radius.md,
  },
  cancelBtn: {
    backgroundColor: colors.slate100,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.slate700,
  },
  saveBtn: {
    backgroundColor: colors.primary,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.white,
  },
});
