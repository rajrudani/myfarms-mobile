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
  TextInput,
  Image,
  StatusBar,
  Platform,
  Linking,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { agroShopsApi } from '../src/api/agroShops';
import { AgroShopPurchase, AgroInputProduct } from '../src/types';
import { extractErrorMessage } from '../src/api/client';
import { useAuth } from '../src/hooks/useAuth';
import { permissions } from '../src/utils/permissions';
import { useTranslation } from '../src/i18n/I18nContext';
import { useToast } from '../src/context/ToastContext';
import { AttachmentPicker } from '../src/components/AttachmentPicker';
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
import { PWA_QUANTITY_UNIT_OPTIONS } from '../src/constants/expenseOptions';

export default function AgroPurchaseViewScreen() {
  const { shop_id, purchase_ulid, purchase_id, shop_name } = useLocalSearchParams<{
    shop_id?: string;
    purchase_ulid?: string;
    purchase_id?: string;
    shop_name?: string;
  }>();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 0);

  const [purchase, setPurchase] = useState<AgroShopPurchase | null>(null);
  const [inputProducts, setInputProducts] = useState<AgroInputProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Edit modal state (aligned with PWA AgroShopPurchaseForm)
  const [editVisible, setEditVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [purchaseDate, setPurchaseDate] = useState('');
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [billPhotoPath, setBillPhotoPath] = useState<string | null>(null);
  const [billPhotoUrl, setBillPhotoUrl] = useState<string | null>(null);
  const [items, setItems] = useState<{
    agro_input_product_id: string;
    quantity: string;
    unit: string;
    unit_price: string;
  }[]>([]);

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
      const [purchasesList, productsList] = await Promise.all([
        agroShopsApi.getPurchases(shop_id),
        agroShopsApi.getInputProducts(),
      ]);
      setInputProducts(productsList);
      const found = purchasesList.find(
        (p) =>
          (purchase_ulid && p.ulid === purchase_ulid) ||
          (purchase_id && p.id?.toString() === purchase_id.toString())
      );
      setPurchase(found || null);
    } catch (err) {
      Alert.alert(t('Error'), extractErrorMessage(err, t('Failed to load purchase details.')));
    } finally {
      setLoading(false);
    }
  }, [shop_id, purchase_ulid, purchase_id, t]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenEdit = () => {
    if (!purchase) return;
    setPurchaseDate(purchase.date ? purchase.date.split('T')[0] : new Date().toISOString().split('T')[0]);
    setPurchaseNotes(purchase.notes || '');
    setBillPhotoPath(purchase.bill_photo_path || null);
    setBillPhotoUrl(purchase.bill_photo_url || null);
    setItems(
      (purchase.items || []).length > 0
        ? purchase.items.map((it) => ({
            agro_input_product_id: it.agro_input_product_id.toString(),
            quantity: it.quantity.toString(),
            unit: it.unit || 'kg',
            unit_price: it.unit_price.toString(),
          }))
        : [{ agro_input_product_id: '', quantity: '', unit: 'kg', unit_price: '' }]
    );
    setEditVisible(true);
  };

  const handleSaveEdit = async () => {
    if (!purchase) return;
    const validItems = items.filter(
      (it) => it.agro_input_product_id && parseFloat(it.quantity) > 0 && parseFloat(it.unit_price) >= 0
    );
    if (validItems.length === 0) {
      Alert.alert(t('Validation Error'), t('Please add at least one valid product item.'));
      return;
    }
    setSaving(true);
    try {
      const updated = await agroShopsApi.updatePurchase(purchase.ulid || purchase.id, {
        date: purchaseDate,
        notes: purchaseNotes.trim() || undefined,
        bill_photo_path: billPhotoPath,
        items: validItems.map((it) => ({
          agro_input_product_id: it.agro_input_product_id,
          quantity: parseFloat(it.quantity),
          unit: it.unit || 'kg',
          unit_price: parseFloat(it.unit_price) || 0,
        })),
      });
      setPurchase(updated);
      setEditVisible(false);
      showToast(t('Purchase updated successfully!'), { type: 'success' });
    } catch (err) {
      Alert.alert(t('Error'), extractErrorMessage(err, t('Failed to update purchase.')));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!purchase) return;
    setDeleting(true);
    try {
      await agroShopsApi.deletePurchase(purchase.ulid || purchase.id);
      setDeleteVisible(false);
      showToast(t('Purchase deleted successfully!'), { type: 'success' });
      router.back();
    } catch (err) {
      Alert.alert(t('Error'), extractErrorMessage(err, t('Failed to delete purchase.')));
    } finally {
      setDeleting(false);
    }
  };

  const statusVariant =
    purchase?.status === 'completed'
      ? 'success'
      : purchase?.status === 'partial'
      ? 'warning'
      : 'danger';

  const statusLabel =
    purchase?.status === 'completed'
      ? t('Paid')
      : purchase?.status === 'partial'
      ? t('Partial')
      : t('Pending');

  const computedTotal = items.reduce(
    (sum, it) => sum + (parseFloat(it.quantity) || 0) * (parseFloat(it.unit_price) || 0),
    0
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>{t('Loading purchase details...')}</Text>
      </View>
    );
  }

  if (!purchase) {
    return (
      <SafeAreaView style={styles.container} edges={['left', 'right']}>
        <View style={[styles.header, { paddingTop: Math.max(topInset, 12) + 6 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color={colors.slate700} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('Purchase Details')}</Text>
        </View>
        <View style={styles.centered}>
          <Text style={styles.loadingText}>{t('Purchase not found.')}</Text>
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
          <Text style={styles.headerTitle}>{t('Purchase Details')}</Text>
          {shop_name ? <Text style={styles.headerSub}>{shop_name}</Text> : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Summary Card */}
        <BentoCard variant="elevated" style={styles.card}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.kicker}>{t('TOTAL PURCHASE')}</Text>
              <Text style={styles.totalAmount}>
                ₹{Number(purchase.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </Text>
            </View>
            <StatusBadge label={statusLabel} variant={statusVariant} />
          </View>

          <View style={styles.divider} />

          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('Date')}</Text>
            <Text style={styles.metaValue}>{purchase.date ? purchase.date.split('T')[0] : '-'}</Text>
          </View>
          {permissions.canViewFinancials(user) && (
            <>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>{t('Paid Amount')}</Text>
                <Text style={[styles.metaValue, { color: colors.successText }]}>
                  ₹{Number(purchase.paid_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>{t('Balance Due')}</Text>
                <Text style={[styles.metaValue, { color: Number(purchase.balance) > 0 ? colors.danger : colors.slate700 }]}>
                  ₹{Number(purchase.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </Text>
              </View>
            </>
          )}
        </BentoCard>

        {/* Items Breakdown */}
        <BentoCard variant="elevated" style={styles.card}>
          <Text style={styles.sectionTitle}>{t('Items Breakdown')}</Text>
          {(purchase.items || []).map((item, idx) => (
            <View
              key={item.id || idx}
              style={[styles.itemRow, idx > 0 && styles.itemRowBorder]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.product_name || `Product #${item.agro_input_product_id}`}</Text>
                <Text style={styles.itemSub}>
                  {item.quantity} {item.unit}
                  {permissions.canViewFinancials(user) ? ` × ₹${item.unit_price}` : ''}
                </Text>
              </View>
              {permissions.canViewFinancials(user) && (
                <Text style={styles.itemAmount}>₹{Number(item.amount || 0).toFixed(2)}</Text>
              )}
            </View>
          ))}
        </BentoCard>

        {/* Notes */}
        {purchase.notes ? (
          <BentoCard variant="elevated" style={styles.card}>
            <Text style={styles.sectionTitle}>{t('Notes')}</Text>
            <Text style={styles.notesText}>{purchase.notes}</Text>
          </BentoCard>
        ) : null}

        {/* Bill Photo */}
        {purchase.bill_photo_url ? (
          <BentoCard variant="elevated" style={styles.card}>
            <View style={[styles.rowBetween, { marginBottom: spacing.sm }]}>
              <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>{t('Bill Photo')}</Text>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: radius.pill,
                  backgroundColor: colors.primarySurface,
                  borderWidth: 1,
                  borderColor: colors.primaryBorder,
                }}
                onPress={() => {
                  if (purchase.bill_photo_url) {
                    Linking.openURL(purchase.bill_photo_url).catch(() => {
                      Alert.alert(t('Error'), t('Unable to open bill document.'));
                    });
                  }
                }}
                activeOpacity={0.75}
              >
                <Ionicons name="download-outline" size={14} color={colors.primary} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                  {t('Download')}
                </Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={() => setPreviewUrl(purchase.bill_photo_url || null)} activeOpacity={0.85}>
              <Image source={{ uri: purchase.bill_photo_url }} style={styles.billImage} resizeMode="cover" />
            </TouchableOpacity>
          </BentoCard>
        ) : null}

        {/* View-page Actions */}
        {(permissions.canManageCommercials(user) || permissions.canAccessDangerZone(user)) && (
          <View style={styles.actionsRow}>
            {permissions.canManageCommercials(user) && (
              <TouchableOpacity style={styles.editBtn} onPress={handleOpenEdit} activeOpacity={0.8}>
                <Ionicons name="create-outline" size={18} color={colors.primary} />
                <Text style={styles.editBtnText}>{t('Edit Purchase')}</Text>
              </TouchableOpacity>
            )}
            {permissions.canAccessDangerZone(user) && (
              <TouchableOpacity style={styles.deleteBtn} onPress={() => setDeleteVisible(true)} activeOpacity={0.8}>
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
                <Text style={styles.deleteBtnText}>{t('Delete Purchase')}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* Edit Purchase Modal */}
      <Modal visible={editVisible} animationType="slide" transparent onRequestClose={() => setEditVisible(false)}>
        <KeyboardModalOverlay style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('Edit Purchase')}</Text>
              <TouchableOpacity onPress={() => setEditVisible(false)}>
                <Ionicons name="close" size={22} color={colors.slate600} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <ModernDatePicker
                label={t('Date')}
                required
                value={purchaseDate}
                onChange={setPurchaseDate}
                containerStyle={{ marginBottom: spacing.md }}
              />

              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>{t('Items')}</Text>
                <TouchableOpacity
                  style={styles.addLineBtn}
                  onPress={() =>
                    setItems([...items, { agro_input_product_id: '', quantity: '', unit: 'kg', unit_price: '' }])
                  }
                >
                  <Ionicons name="add" size={15} color={colors.primary} />
                  <Text style={styles.addLineText}>{t('Add Item')}</Text>
                </TouchableOpacity>
              </View>

              {items.map((pItem, idx) => {
                const lineAmt = (parseFloat(pItem.quantity) || 0) * (parseFloat(pItem.unit_price) || 0);
                return (
                  <View key={idx} style={styles.editItemCard}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.itemIndex}>#{idx + 1}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        {lineAmt > 0 && <Text style={styles.lineTotal}>₹{lineAmt.toFixed(2)}</Text>}
                        {items.length > 1 && (
                          <TouchableOpacity onPress={() => setItems(items.filter((_, i) => i !== idx))}>
                            <Ionicons name="trash-outline" size={16} color={colors.danger} />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>

                    <SearchableSelect
                      label={t('Product')}
                      required
                      placeholder={t('Select Product')}
                      searchPlaceholder={t('Search agro inputs...')}
                      items={inputProducts.map((p) => ({
                        value: p.id.toString(),
                        label: p.name,
                        sublabel: p.category || undefined,
                        icon: 'flask-outline',
                      }))}
                      value={pItem.agro_input_product_id || null}
                      onSelect={(val) => {
                        const next = [...items];
                        next[idx].agro_input_product_id = val as string;
                        setItems(next);
                      }}
                      emptyMessage={t('No input products found')}
                    />

                    <View style={{ flexDirection: 'row', gap: 8, marginTop: spacing.xs }}>
                      <View style={{ flex: 1 }}>
                        <ModernInput
                          label={t('Qty')}
                          required
                          keyboardType="decimal-pad"
                          value={pItem.quantity}
                          onChangeText={(txt) => {
                            const next = [...items];
                            next[idx].quantity = txt;
                            setItems(next);
                          }}
                          placeholder="0"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <SearchableSelect
                          label={t('Unit')}
                          required
                          placeholder={t('Select')}
                          items={PWA_QUANTITY_UNIT_OPTIONS.map((u) => ({
                            value: u.value,
                            label: u.label,
                          }))}
                          value={pItem.unit || null}
                          onSelect={(val) => {
                            const next = [...items];
                            next[idx].unit = (val as string) || 'kg';
                            setItems(next);
                          }}
                        />
                      </View>
                    </View>

                    <ModernInput
                      label={t('Unit Price')}
                      required
                      prefix="₹"
                      keyboardType="decimal-pad"
                      value={pItem.unit_price}
                      onChangeText={(txt) => {
                        const next = [...items];
                        next[idx].unit_price = txt;
                        setItems(next);
                      }}
                      placeholder="0.00"
                      containerStyle={{ marginTop: spacing.xs }}
                    />
                  </View>
                );
              })}

              <View style={styles.totalPreviewBox}>
                <Text style={styles.totalPreviewLabel}>{t('Total Amount')}</Text>
                <Text style={styles.totalPreviewVal}>₹{computedTotal.toFixed(2)}</Text>
              </View>

              <AttachmentPicker
                label={t('Bill Photo')}
                category="agro-shop-bills"
                currentPath={billPhotoPath}
                currentUrl={billPhotoUrl}
                onAttachmentChange={(p, u) => {
                  setBillPhotoPath(p);
                  setBillPhotoUrl(u);
                }}
              />

              <ModernInput
                label={t('Notes')}
                value={purchaseNotes}
                onChangeText={setPurchaseNotes}
                multiline
                numberOfLines={2}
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

      {/* Bill Image Fullscreen Preview */}
      <Modal visible={Boolean(previewUrl)} transparent animationType="fade" onRequestClose={() => setPreviewUrl(null)}>
        <TouchableOpacity style={styles.previewOverlay} activeOpacity={1} onPress={() => setPreviewUrl(null)}>
          {previewUrl ? <Image source={{ uri: previewUrl }} style={styles.previewImage} resizeMode="contain" /> : null}
        </TouchableOpacity>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmModal
        visible={deleteVisible}
        onClose={() => !deleting && setDeleteVisible(false)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={t('Delete Purchase')}
        message={t('Are you sure you want to delete this purchase? This action cannot be undone.')}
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
  totalAmount: { fontSize: 24, fontWeight: '800', color: colors.slate900, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.slate100, marginVertical: spacing.md },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  metaLabel: { fontSize: 13, color: colors.slate500, fontWeight: '600' },
  metaValue: { fontSize: 13, color: colors.slate900, fontWeight: '700' },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: colors.slate800, marginBottom: spacing.sm },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  itemRowBorder: { borderTopWidth: 1, borderTopColor: colors.slate100 },
  itemName: { fontSize: 14, fontWeight: '700', color: colors.slate800 },
  itemSub: { fontSize: 12, color: colors.slate500, marginTop: 2 },
  itemAmount: { fontSize: 14, fontWeight: '800', color: colors.slate900 },
  notesText: { fontSize: 13, color: colors.slate600, lineHeight: 19 },
  billImage: { width: '100%', height: 220, borderRadius: radius.md },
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
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.slate900 },
  addLineBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 8 },
  addLineText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  editItemCard: {
    backgroundColor: colors.slate50,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  itemIndex: { fontSize: 12, fontWeight: '800', color: colors.slate600 },
  lineTotal: { fontSize: 13, fontWeight: '800', color: colors.primary },
  totalPreviewBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.primarySurface,
    padding: spacing.md,
    borderRadius: radius.md,
    marginVertical: spacing.sm,
  },
  totalPreviewLabel: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  totalPreviewVal: { fontSize: 18, fontWeight: '800', color: colors.primaryDark },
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
  previewOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center' },
  previewImage: { width: '92%', height: '80%' },
});
