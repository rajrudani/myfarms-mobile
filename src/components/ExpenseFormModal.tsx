import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
  Platform,
} from 'react-native';
import { ModalSheet, ModernDatePicker, ModernInput, SearchableSelect } from './ui';
import { PWA_EXPENSE_CATEGORIES, PWA_PAYMENT_METHOD_OPTIONS } from '../constants/expenseOptions';
import { CropCycle, Farm, FarmExpense } from '../types';
import { useTranslation } from '../i18n/I18nContext';
import { colors, radius, spacing } from '../theme/tokens';

export interface ExpenseFormSubmitPayload {
  farm_id: number | string;
  crop_cycle_id?: number | string | null;
  expense_category: string;
  date: string;
  amount: number;
  payment_status: 'completed' | 'pending';
  payment_method: string | null;
  notes?: string;
}

export interface ExpenseFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: ExpenseFormSubmitPayload) => Promise<void>;
  farms?: Farm[];
  cropCycles: CropCycle[];
  lockedFarmId?: number | string | null;
  lockedCycleId?: number | string | null;
  initialExpense?: FarmExpense | null;
  title?: string;
  submitLabel?: string;
}

const EMPTY_FARMS: Farm[] = [];

export const ExpenseFormModal: React.FC<ExpenseFormModalProps> = ({
  visible,
  onClose,
  onSubmit,
  farms = EMPTY_FARMS,
  cropCycles,
  lockedFarmId,
  lockedCycleId,
  initialExpense,
  title,
  submitLabel,
}) => {
  const { t } = useTranslation();

  const [farmId, setFarmId] = useState<string>('');
  const [cycleId, setCycleId] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [amount, setAmount] = useState<string>('');
  const [isPaid, setIsPaid] = useState<boolean>(true);
  const [paymentMethod, setPaymentMethod] = useState<string>('cash');
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const wasVisibleRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      wasVisibleRef.current = false;
      return;
    }
    if (wasVisibleRef.current) return;
    wasVisibleRef.current = true;

    setErrorMsg('');
    if (initialExpense) {
      setFarmId(
        lockedFarmId?.toString() ||
          initialExpense.farm_id?.toString() ||
          initialExpense.farm?.id?.toString() ||
          ''
      );
      setCycleId(
        lockedCycleId?.toString() ||
          initialExpense.crop_cycle_id?.toString() ||
          initialExpense.crop_cycle?.id?.toString() ||
          ''
      );
      setCategory(initialExpense.expense_category || initialExpense.expense_name || '');
      setDate(
        initialExpense.date
          ? initialExpense.date.split('T')[0]
          : new Date().toISOString().split('T')[0]
      );
      setAmount(initialExpense.amount !== undefined && initialExpense.amount !== null ? String(initialExpense.amount) : '');
      const statusLower = (initialExpense.payment_status || 'completed').toLowerCase();
      const paid = statusLower === 'completed' || statusLower === 'paid';
      setIsPaid(paid);
      const pmLower = (initialExpense.payment_method || 'cash').toLowerCase().replace(/\s+/g, '_');
      setPaymentMethod(paid ? pmLower : 'cash');
      setNotes(initialExpense.notes || '');
    } else {
      const defaultFarm =
        lockedFarmId?.toString() ||
        (farms.length > 0 ? (farms[0].id || farms[0].ulid || '').toString() : '');
      setFarmId(defaultFarm);
      setCycleId(lockedCycleId?.toString() || '');
      setCategory('');
      setDate(new Date().toISOString().split('T')[0]);
      setAmount('');
      setIsPaid(true);
      setPaymentMethod('cash');
      setNotes('');
    }
  }, [visible, initialExpense, lockedFarmId, lockedCycleId, farms]);

  const activeFarms = useMemo(
    () => farms.filter((f) => f.is_active !== false),
    [farms]
  );

  const filteredCycles = useMemo(() => {
    const effectiveFarmId = lockedFarmId?.toString() || farmId;
    if (!effectiveFarmId) return [];
    const matchedFarm = farms.find(
      (f) => f.id?.toString() === effectiveFarmId || f.ulid?.toString() === effectiveFarmId
    );
    return cropCycles.filter(
      (c) =>
        c.farm_id?.toString() === effectiveFarmId ||
        (matchedFarm?.id != null && c.farm_id?.toString() === matchedFarm.id.toString())
    );
  }, [lockedFarmId, farmId, farms, cropCycles]);

  const categoryItems = useMemo(() => {
    const list: string[] = [...PWA_EXPENSE_CATEGORIES];
    if (category && !list.includes(category)) {
      list.unshift(category);
    }
    return list.map((cat) => ({
      value: cat,
      label: t(cat),
      icon: 'pricetag-outline' as const,
    }));
  }, [category, t]);

  const paymentMethodItems = useMemo(
    () =>
      PWA_PAYMENT_METHOD_OPTIONS.map((m) => ({
        value: m.value,
        label: t(m.labelKey) || t(m.fallback),
        icon: 'card-outline' as const,
      })),
    [t]
  );

  const handlePressSave = async () => {
    const effectiveFarmId = lockedFarmId?.toString() || farmId;
    if (!effectiveFarmId) {
      setErrorMsg(t('Please select a farm.'));
      return;
    }
    if (!category.trim()) {
      setErrorMsg(t('Expense category is required.'));
      return;
    }
    if (!date.trim()) {
      setErrorMsg(t('Date is required.'));
      return;
    }
    const parsedAmt = parseFloat(amount.replace(/,/g, '').trim());
    if (isNaN(parsedAmt) || parsedAmt <= 0) {
      setErrorMsg(t('Please enter a valid positive amount.'));
      return;
    }

    setErrorMsg('');
    setSaving(true);
    try {
      const effectiveCycleId = lockedCycleId?.toString() || cycleId || null;
      await onSubmit({
        farm_id: effectiveFarmId,
        crop_cycle_id: effectiveCycleId,
        expense_category: category.trim(),
        date: date.trim(),
        amount: parsedAmt,
        payment_status: isPaid ? 'completed' : 'pending',
        payment_method: isPaid ? paymentMethod || 'cash' : null,
        notes: notes.trim() || undefined,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || t('Failed to save expense.'));
    } finally {
      setSaving(false);
    }
  };

  const modalTitle =
    title || (initialExpense ? t('Edit Farm Expense') : t('Add Expense'));
  const saveBtnText =
    submitLabel || (initialExpense ? t('Save Changes') : t('Save'));

  return (
    <ModalSheet visible={visible} onClose={onClose} title={modalTitle} maxHeight="88%">
      {errorMsg ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : null}

      {!lockedFarmId && (
        <SearchableSelect
          label={t('Associate Farm')}
          required
          placeholder={t('Select Farm')}
          searchPlaceholder={t('Search active farms...')}
          items={activeFarms.map((f) => ({
            value: (f.id || f.ulid || '').toString(),
            label: f.name,
            sublabel: `${f.area} ${f.area_unit}`,
            icon: 'business-outline',
          }))}
          value={farmId || null}
          onSelect={(val) => {
            setFarmId(val || '');
            setCycleId('');
          }}
          emptyMessage={t('No active farms found')}
        />
      )}

      <SearchableSelect
        label={t('Expense Category')}
        required
        placeholder={t('Select')}
        searchPlaceholder={t('Search categories...')}
        items={categoryItems}
        value={category || null}
        onSelect={(val) => setCategory(val || '')}
        emptyMessage={t('No categories found')}
      />

      {/* Row 1: Date (first) & Amount (second) in same row */}
      <View style={styles.row2}>
        <View style={styles.colHalf}>
          <ModernDatePicker
            label={t('Date')}
            required
            value={date}
            onChange={setDate}
            containerStyle={{ marginBottom: 0 }}
          />
        </View>
        <View style={styles.colHalf}>
          <ModernInput
            label={t('Amount')}
            required
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            prefix={<Text style={styles.currencyPrefix}>₹</Text>}
            containerStyle={{ marginBottom: 0 }}
          />
        </View>
      </View>

      {/* Row 2: Paid Toggle & Payment Method Dropdown in same row */}
      <View style={styles.paidRow}>
        <View style={styles.paidToggleCol}>
          <Text style={styles.paidLabel}>{t('Paid')}</Text>
          <Switch
            value={isPaid}
            onValueChange={(val) => {
              setIsPaid(val);
              if (val && !paymentMethod) {
                setPaymentMethod('cash');
              }
            }}
            trackColor={{ false: colors.slate300, true: '#86efac' }}
            thumbColor={
              Platform.OS === 'android'
                ? isPaid
                  ? colors.primary
                  : colors.slate100
                : isPaid
                ? colors.primary
                : undefined
            }
          />
        </View>

        {isPaid ? (
          <View style={styles.paymentMethodCol}>
            <SearchableSelect
              label={t('Payment Method')}
              placeholder={t('Select')}
              searchPlaceholder={t('Search payment methods...')}
              items={paymentMethodItems}
              value={paymentMethod || null}
              onSelect={(val) => setPaymentMethod(val || 'cash')}
              containerStyle={{ marginBottom: 0 }}
            />
          </View>
        ) : (
          <View style={styles.unpaidBadgeCol}>
            <Text style={styles.unpaidHintText}>{t('Expense is pending / unpaid')}</Text>
          </View>
        )}
      </View>

      <ModernInput
        label={t('Notes')}
        value={notes}
        onChangeText={setNotes}
        placeholder={t('Vendor name, bill number, remarks...')}
        multiline
        numberOfLines={3}
        containerStyle={{ marginTop: spacing.sm, marginBottom: spacing.sm }}
      />

      {!lockedCycleId && (
        <View style={styles.cycleBox}>
          <SearchableSelect
            label={t('Cycle (Optional)')}
            allowClear
            clearLabel={t('None / General Farm Expense')}
            placeholder={t('Select')}
            searchPlaceholder={t('Search crop cycles...')}
            items={filteredCycles.map((c) => ({
              value: (c.id || c.ulid || '').toString(),
              label: `${c.crop_name || c.crop_type || t('Crop')} (${c.season_name || t('Active')})`,
              icon: 'leaf-outline',
            }))}
            value={cycleId || null}
            onSelect={(val) => setCycleId(val || '')}
            emptyMessage={
              (lockedFarmId || farmId)
                ? t('No active crop cycles found for this farm')
                : t('Select a farm first')
            }
            containerStyle={{ marginBottom: 4 }}
          />
          <Text style={styles.cycleHelper}>
            {t('Use this only when the expense should be linked to a specific crop cycle.')}
          </Text>
        </View>
      )}

      <View style={styles.modalActions}>
        <TouchableOpacity
          style={[styles.modalBtn, styles.cancelBtn]}
          onPress={onClose}
          disabled={saving}
          activeOpacity={0.7}
        >
          <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.modalBtn, styles.saveBtn]}
          onPress={handlePressSave}
          disabled={saving}
          activeOpacity={0.7}
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.saveBtnText}>{saveBtnText}</Text>
          )}
        </TouchableOpacity>
      </View>
    </ModalSheet>
  );
};

const styles = StyleSheet.create({
  errorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '600',
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: spacing.sm,
    alignItems: 'flex-start',
  },
  colHalf: {
    flex: 1,
  },
  currencyPrefix: {
    color: '#059669',
    fontWeight: '700',
    marginRight: 4,
    fontSize: 15,
  },
  paidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
    marginBottom: spacing.xs,
  },
  paidToggleCol: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    minWidth: 72,
  },
  paidLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.slate700,
    marginBottom: 4,
  },
  paymentMethodCol: {
    flex: 1,
  },
  unpaidBadgeCol: {
    flex: 1,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  unpaidHintText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#b45309',
  },
  cycleBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#94a3b8',
    borderRadius: radius.md,
    padding: 12,
    marginTop: 4,
    marginBottom: spacing.sm,
  },
  cycleHelper: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.slate500,
    marginTop: 2,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: spacing.md,
    paddingBottom: 8,
  },
  modalBtn: {
    flex: 1,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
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
