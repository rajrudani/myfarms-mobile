import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  StatusBar,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { agroShopsApi } from '../src/api/agroShops';
import { AgroShopPayment } from '../src/types';
import { extractErrorMessage } from '../src/api/client';
import { useAuth } from '../src/hooks/useAuth';
import { permissions } from '../src/utils/permissions';
import { useTranslation } from '../src/i18n/I18nContext';
import { useToast } from '../src/context/ToastContext';
import {
  BentoCard,
  StatusBadge,
  SearchableSelect,
  ModernDatePicker,
  ModernInput,
  ConfirmModal,
  KeyboardModalOverlay,
} from '../src/components/ui';
import { colors, radius, spacing } from '../src/theme/tokens';
import { PWA_PAYMENT_METHOD_OPTIONS } from '../src/constants/expenseOptions';

export default function AgroPaymentViewScreen() {
  const { shop_id, payment_ulid, payment_id, shop_name } = useLocalSearchParams<{
    shop_id?: string;
    payment_ulid?: string;
    payment_id?: string;
    shop_name?: string;
  }>();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0);

  const [payment, setPayment] = useState<AgroShopPayment | null>(null);
  const [loading, setLoading] = useState(true);

  // Edit modal state (aligned with PWA ViewAgroShopPayment.php)
  const [editVisible, setEditVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [payDate, setPayDate] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payNotes, setPayNotes] = useState('');

  // Delete confirm
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!shop_id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const paymentsList = await agroShopsApi.getPayments(shop_id);
      const found = paymentsList.find(
        (p) =>
          (payment_ulid && p.ulid === payment_ulid) ||
          (payment_id && p.id?.toString() === payment_id.toString())
      );
      setPayment(found || null);
    } catch (err) {
      Alert.alert(t('Error'), extractErrorMessage(err, t('Failed to load payment details.')));
    } finally {
      setLoading(false);
    }
  }, [shop_id, payment_ulid, payment_id, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenEdit = () => {
    if (!payment) return;
    setPayDate(payment.date ? payment.date.split('T')[0] : new Date().toISOString().split('T')[0]);
    setPayAmount(payment.amount?.toString() || '');
    setPayMethod(payment.payment_method || 'cash');
    setPayNotes(payment.notes || '');
    setEditVisible(true);
  };

  const handleSaveEdit = async () => {
    if (!payment) return;
    const amt = parseFloat(payAmount);
    if (isNaN(amt) || amt <= 0) {
      Alert.alert(t('Validation Error'), t('Please enter a valid positive amount.'));
      return;
    }
    setSaving(true);
    try {
      const updated = await agroShopsApi.updatePayment(payment.ulid || payment.id, {
        date: payDate,
        amount: amt,
        payment_method: payMethod || 'cash',
        notes: payNotes.trim() || undefined,
      });
      setPayment(updated);
      setEditVisible(false);
      showToast(t('Payment updated.'), { type: 'success' });
    } catch (err) {
      Alert.alert(t('Error'), extractErrorMessage(err, t('Failed to update payment.')));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!payment) return;
    setDeleting(true);
    try {
      await agroShopsApi.deletePayment(payment.ulid || payment.id);
      setDeleteVisible(false);
      showToast(t('Payment deleted successfully!'), { type: 'success' });
      router.back();
    } catch (err) {
      Alert.alert(t('Error'), extractErrorMessage(err, t('Failed to delete payment.')));
    } finally {
      setDeleting(false);
    }
  };

  const methodLabel =
    PWA_PAYMENT_METHOD_OPTIONS.find((m) => m.value === payment?.payment_method)?.fallback ||
    (payment?.payment_method ? payment.payment_method.toUpperCase() : 'Cash');

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>{t('Loading payment details...')}</Text>
      </View>
    );
  }

  if (!payment) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={[styles.header, { paddingTop: Math.max(topInset, 12) + 6 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={colors.slate700} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('Payment Details')}</Text>
        </View>
        <View style={styles.centered}>
          <Text style={styles.loadingText}>{t('Payment not found.')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <View style={[styles.header, { paddingTop: Math.max(topInset, 12) + 6 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={20} color={colors.slate700} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{t('Payment Details')}</Text>
          {shop_name ? <Text style={styles.headerSub}>{shop_name}</Text> : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <BentoCard variant="elevated" style={styles.card}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.kicker}>{t('AMOUNT PAID')}</Text>
              <Text style={styles.totalAmount}>
                ₹{Number(payment.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </Text>
            </View>
            <StatusBadge label={t(methodLabel)} variant="success" />
          </View>

          <View style={styles.divider} />

          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('Date')}</Text>
            <Text style={styles.metaValue}>{payment.date ? payment.date.split('T')[0] : '-'}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('Payment Method')}</Text>
            <Text style={styles.metaValue}>{t(methodLabel)}</Text>
          </View>
        </BentoCard>

        {payment.notes ? (
          <BentoCard variant="elevated" style={styles.card}>
            <Text style={styles.sectionTitle}>{t('Notes')}</Text>
            <Text style={styles.notesText}>{payment.notes}</Text>
          </BentoCard>
        ) : null}

        {(permissions.canManageCommercials(user) || permissions.canAccessDangerZone(user)) && (
          <View style={styles.actionsRow}>
            {permissions.canManageCommercials(user) && (
              <TouchableOpacity style={styles.editBtn} onPress={handleOpenEdit} activeOpacity={0.8}>
                <Ionicons name="create-outline" size={18} color={colors.primary} />
                <Text style={styles.editBtnText}>{t('Edit Payment')}</Text>
              </TouchableOpacity>
            )}
            {permissions.canAccessDangerZone(user) && (
              <TouchableOpacity style={styles.deleteBtn} onPress={() => setDeleteVisible(true)} activeOpacity={0.8}>
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
                <Text style={styles.deleteBtnText}>{t('Delete Payment')}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* Edit Payment Modal */}
      <Modal visible={editVisible} animationType="slide" transparent onRequestClose={() => setEditVisible(false)}>
        <KeyboardModalOverlay style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('Edit Payment')}</Text>
              <TouchableOpacity onPress={() => setEditVisible(false)}>
                <Ionicons name="close" size={22} color={colors.slate600} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <ModernDatePicker
                    label={t('Date')}
                    required
                    value={payDate}
                    onChange={setPayDate}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ModernInput
                    label={t('Amount')}
                    required
                    prefix="₹"
                    keyboardType="decimal-pad"
                    value={payAmount}
                    onChangeText={setPayAmount}
                    placeholder="0.00"
                  />
                </View>
              </View>

              <SearchableSelect
                label={t('Payment Method')}
                required
                placeholder={t('Select')}
                items={PWA_PAYMENT_METHOD_OPTIONS.map((m) => ({
                  value: m.value,
                  label: t(m.fallback),
                  icon: 'card-outline',
                }))}
                value={payMethod}
                onSelect={(val) => setPayMethod((val as string) || 'cash')}
                containerStyle={{ marginTop: spacing.sm }}
              />

              <ModernInput
                label={t('Notes')}
                value={payNotes}
                onChangeText={setPayNotes}
                multiline
                numberOfLines={3}
                containerStyle={{ marginTop: spacing.sm }}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditVisible(false)}>
                  <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveBtn} onPress={handleSaveEdit} disabled={saving}>
                  {saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.saveBtnText}>{t('Save')}</Text>}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardModalOverlay>
      </Modal>

      <ConfirmModal
        visible={deleteVisible}
        onClose={() => !deleting && setDeleteVisible(false)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={t('Delete Payment')}
        message={t('This payment will be removed from the current shop ledger.')}
        confirmLabel={t('Delete')}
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
  totalAmount: { fontSize: 24, fontWeight: '800', color: colors.successText, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.slate100, marginVertical: spacing.md },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  metaLabel: { fontSize: 13, color: colors.slate500, fontWeight: '600' },
  metaValue: { fontSize: 13, color: colors.slate900, fontWeight: '700' },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: colors.slate800, marginBottom: spacing.sm },
  notesText: { fontSize: 13, color: colors.slate600, lineHeight: 19 },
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
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.slate900 },
  modalActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg, paddingBottom: 20 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: radius.md,
    backgroundColor: colors.slate100,
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700', color: colors.slate700 },
  saveBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 14, fontWeight: '700', color: colors.white },
});
