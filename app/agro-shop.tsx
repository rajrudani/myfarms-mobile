import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  Switch,
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Image,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { agroShopsApi } from '../src/api/agroShops';
import { AgroShop, AgroShopPurchase, AgroShopPayment, AgroInputProduct } from '../src/types';
import { extractErrorMessage } from '../src/api/client';
import { useAuth } from '../src/hooks/useAuth';
import { permissions } from '../src/utils/permissions';
import { AttachmentPicker } from '../src/components/AttachmentPicker';
import { colors, spacing, radius, typography, shadows } from '../src/theme/tokens';
import { BentoCard, MetricTile, StatusBadge, QuickChipGroup, SearchFilterBar, SearchableSelect, ModernDatePicker, ModernInput, EmptyState, ConfirmModal, ModalSheet, KeyboardModalOverlay } from '../src/components/ui';
import { useToast } from '../src/context/ToastContext';
import { useTranslation } from '../src/i18n/I18nContext';
import { useResponsive } from '../src/utils/responsive';
import { formatCurrency } from '../src/utils/formatters';
import { PWA_QUANTITY_UNIT_OPTIONS, PWA_PAYMENT_METHOD_OPTIONS } from '../src/constants/expenseOptions';

type ActiveTab = 'purchases' | 'payments' | 'info';

const COMMON_UNITS = [
  { label: 'KG', value: 'kg' },
  { label: 'L', value: 'L' },
  { label: 'ML', value: 'ml' },
  { label: 'G', value: 'g' },
  { label: 'TON', value: 'ton' },
  { label: 'PCS', value: 'pcs' },
  { label: 'BAG', value: 'BAG' },
  { label: 'BTL', value: 'BTL' },
  { label: 'PKT', value: 'PKT' },
];

const PAYMENT_METHODS = PWA_PAYMENT_METHOD_OPTIONS.map((m) => ({
  label: m.fallback,
  value: m.value,
}));

export default function AgroShopScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { containerMaxWidth, isTablet, isSmallPhone } = useResponsive();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 0);
  const { shop_id, shop_ulid } = useLocalSearchParams<{ shop_id?: string; shop_ulid?: string }>();

  // Confirm delete states
  const [purchaseToDelete, setPurchaseToDelete] = useState<AgroShopPurchase | null>(null);
  const [deletingPurchase, setDeletingPurchase] = useState(false);
  const [paymentToDelete, setPaymentToDelete] = useState<AgroShopPayment | null>(null);
  const [deletingPayment, setDeletingPayment] = useState(false);
  const [shops, setShops] = useState<AgroShop[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<number | string | null>(null);
  const [summary, setSummary] = useState<{ total_purchase: number; total_paid: number; balance: number }>({
    total_purchase: 0,
    total_paid: 0,
    balance: 0,
  });

  const [purchases, setPurchases] = useState<AgroShopPurchase[]>([]);
  const [payments, setPayments] = useState<AgroShopPayment[]>([]);
  const [inputProducts, setInputProducts] = useState<AgroInputProduct[]>([]);

  // Shop list filters & search
  const [shopSearchQuery, setShopSearchQuery] = useState('');
  const [shopStatusFilter, setShopStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [shopFilterModalVisible, setShopFilterModalVisible] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('info');
  const [loadingShops, setLoadingShops] = useState(true);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Modal Triggers
  const [actionChoiceVisible, setActionChoiceVisible] = useState(false);
  const [shopModalVisible, setShopModalVisible] = useState(false);
  const [editingShop, setEditingShop] = useState<AgroShop | null>(null);
  const [purchaseModalVisible, setPurchaseModalVisible] = useState(false);
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);

  // Shop Form Fields
  const [shopName, setShopName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [shopNotes, setShopNotes] = useState('');
  const [shopIsActive, setShopIsActive] = useState(true);

  // Editing State
  const [editingPurchase, setEditingPurchase] = useState<AgroShopPurchase | null>(null);
  const [editingPayment, setEditingPayment] = useState<AgroShopPayment | null>(null);

  // Purchase Form Fields
  const [purchaseDate, setPurchaseDate] = useState('');
  const [purchaseNotes, setPurchaseNotes] = useState('');
  const [purchaseItems, setPurchaseItems] = useState<{
    agro_input_product_id: string;
    quantity: string;
    unit: string;
    unit_price: string;
  }[]>([{ agro_input_product_id: '', quantity: '', unit: 'kg', unit_price: '' }]);
  const [purchaseBillPhotoPath, setPurchaseBillPhotoPath] = useState<string | null>(null);
  const [purchaseBillPhotoUrl, setPurchaseBillPhotoUrl] = useState<string | null>(null);
  const [previewModalUrl, setPreviewModalUrl] = useState<string | null>(null);

  // Payment Form Fields
  const [paymentPurchaseId, setPaymentPurchaseId] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentNotes, setPaymentNotes] = useState('');

  // Initial load
  const loadShops = async () => {
    setLoadingShops(true);
    try {
      const data = await agroShopsApi.getShops();
      setShops(data);
      if (shop_id || shop_ulid) {
        const found = data.find(
          (s) =>
            (shop_id && s.id.toString() === shop_id.toString()) ||
            (shop_ulid && s.ulid === shop_ulid)
        );
        if (found) {
          setSelectedShopId(found.id);
        }
      }

      const products = await agroShopsApi.getInputProducts();
      setInputProducts(products);
    } catch (error) {
      console.error('Error fetching shops:', error);
      Alert.alert('Error', extractErrorMessage(error, 'Failed to fetch shops.'));
    } finally {
      setLoadingShops(false);
    }
  };

  useEffect(() => {
    loadShops();
  }, []);

  // Fetch ledger summary, purchases, payments when selected shop changes
  const fetchLedgerData = useCallback(
    async (showIndicator = true) => {
      if (!selectedShopId) return;
      if (showIndicator) setLoading(true);
      try {
        const [summaryData, purchasesData, paymentsData] = await Promise.all([
          agroShopsApi.getShopSummary(selectedShopId),
          agroShopsApi.getPurchases(selectedShopId),
          agroShopsApi.getPayments(selectedShopId),
        ]);
        setSummary(summaryData);
        setPurchases(purchasesData);
        setPayments(paymentsData);
      } catch (error) {
        console.error('Error fetching shop ledger:', error);
        Alert.alert('Error', extractErrorMessage(error, 'Failed to load shop details.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedShopId]
  );

  useEffect(() => {
    fetchLedgerData(true);
  }, [selectedShopId, fetchLedgerData]);

  useFocusEffect(
    useCallback(() => {
      if (selectedShopId) {
        fetchLedgerData(false);
      }
    }, [selectedShopId, fetchLedgerData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchLedgerData(false);
  };

  // Toggle active status for shop
  const handleToggleShopStatus = async (shop: AgroShop) => {
    try {
      await agroShopsApi.toggleShopStatus(shop.id);
      loadShops();
    } catch (error) {
      console.error('Error toggling shop status:', error);
      Alert.alert('Error', extractErrorMessage(error, 'Failed to toggle status.'));
    }
  };

  // Open Add Shop
  const handleOpenAddShop = () => {
    setEditingShop(null);
    setShopName('');
    setContactName('');
    setPhone('');
    setAddress('');
    setShopNotes('');
    setShopIsActive(true);
    setShopModalVisible(true);
  };

  // Open Edit Shop
  const handleOpenEditShop = (shop: AgroShop) => {
    setEditingShop(shop);
    setShopName(shop.name || '');
    setContactName(shop.contact_name || '');
    setPhone(shop.phone || '');
    setAddress(shop.address || '');
    setShopNotes(shop.notes || '');
    setShopIsActive(shop.is_active ?? true);
    setShopModalVisible(true);
  };

  // Save Shop (Create or Update)
  const handleSaveShop = async () => {
    if (!shopName.trim()) {
      Alert.alert('Validation Error', 'Shop name is required.');
      return;
    }
    try {
      const payload = {
        name: shopName.trim(),
        contact_name: contactName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        notes: shopNotes.trim(),
        is_active: shopIsActive,
      };

      if (editingShop) {
        await agroShopsApi.updateShop(editingShop.id, payload);
        showToast('Agro Shop updated successfully.', 'success');
      } else {
        const newShop = await agroShopsApi.createShop(payload);
        showToast('Agro Shop added successfully.', 'success');
        setSelectedShopId(newShop.id);
      }
      setShopModalVisible(false);
      setEditingShop(null);
      setShopName('');
      setContactName('');
      setPhone('');
      setAddress('');
      setShopNotes('');
      setShopIsActive(true);

      loadShops();
      if (selectedShopId) {
        fetchLedgerData(false);
      }
    } catch (error) {
      console.error('Error saving shop:', error);
      showToast(extractErrorMessage(error, 'Failed to save shop.'), 'error');
    }
  };

  // Add purchase item line
  const handleAddPurchaseItemLine = () => {
    setPurchaseItems([
      ...purchaseItems,
      { agro_input_product_id: '', quantity: '', unit: 'kg', unit_price: '' },
    ]);
  };

  // Remove purchase item line
  const handleRemovePurchaseItemLine = (index: number) => {
    if (purchaseItems.length === 1) return;
    setPurchaseItems(purchaseItems.filter((_, i) => i !== index));
  };

  // Open Add Purchase
  const handleOpenAddPurchase = () => {
    setEditingPurchase(null);
    setPurchaseDate(new Date().toISOString().split('T')[0]);
    setPurchaseNotes('');
    setPurchaseBillPhotoPath(null);
    setPurchaseBillPhotoUrl(null);
    setPurchaseItems([{ agro_input_product_id: '', quantity: '', unit: 'kg', unit_price: '' }]);
    setPurchaseModalVisible(true);
  };

  // Open Add Payment
  const handleOpenAddPayment = () => {
    setEditingPayment(null);
    setPaymentPurchaseId('');
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setPaymentAmount('');
    setPaymentMethod('cash');
    setPaymentNotes('');
    setPaymentModalVisible(true);
  };

  // Open Edit Purchase
  const handleOpenEditPurchase = (purchase: AgroShopPurchase) => {
    setEditingPurchase(purchase);
    setPurchaseDate(purchase.date || '');
    setPurchaseNotes(purchase.notes || '');
    setPurchaseBillPhotoPath(purchase.bill_photo_path || null);
    setPurchaseBillPhotoUrl(purchase.bill_photo_url || null);
    if (purchase.items && purchase.items.length > 0) {
      setPurchaseItems(
        purchase.items.map((item) => ({
          agro_input_product_id: item.agro_input_product_id ? item.agro_input_product_id.toString() : '',
          quantity: item.quantity ? item.quantity.toString() : '',
          unit: item.unit || 'BAG',
          unit_price: item.unit_price ? item.unit_price.toString() : '',
        }))
      );
    } else {
      setPurchaseItems([{ agro_input_product_id: '', quantity: '', unit: 'kg', unit_price: '' }]);
    }
    setPurchaseModalVisible(true);
  };

  // Open Edit Payment
  const handleOpenEditPayment = (payment: AgroShopPayment) => {
    setEditingPayment(payment);
    setPaymentPurchaseId(payment.agro_shop_purchase_id ? payment.agro_shop_purchase_id.toString() : '');
    setPaymentDate(payment.date || '');
    setPaymentAmount(payment.amount ? payment.amount.toString() : '');
    setPaymentMethod(payment.payment_method || 'cash');
    setPaymentNotes(payment.notes || '');
    setPaymentModalVisible(true);
  };

  // Save Purchase
  const handleSavePurchase = async () => {
    if (!selectedShopId) return;
    if (!purchaseDate.trim()) {
      Alert.alert('Validation Error', 'Purchase date is required.');
      return;
    }

    const invalidItem = purchaseItems.some(
      (item) => !item.agro_input_product_id || !item.quantity || !item.unit_price
    );
    if (invalidItem) {
      Alert.alert('Validation Error', 'Please complete all fields for each item.');
      return;
    }

    const payload = {
      date: purchaseDate,
      notes: purchaseNotes,
      bill_photo_path: purchaseBillPhotoPath,
      items: purchaseItems.map((item) => ({
        agro_input_product_id: parseInt(item.agro_input_product_id),
        quantity: parseFloat(item.quantity),
        unit: item.unit,
        unit_price: parseFloat(item.unit_price),
      })),
    };

    try {
      if (editingPurchase) {
        await agroShopsApi.updatePurchase(editingPurchase.id, payload);
        showToast('Purchase updated successfully.', 'success');
      } else {
        await agroShopsApi.createPurchase(selectedShopId, payload);
        showToast('Purchase recorded successfully.', 'success');
      }
      setPurchaseModalVisible(false);
      setEditingPurchase(null);
      setPurchaseDate('');
      setPurchaseNotes('');
      setPurchaseBillPhotoPath(null);
      setPurchaseBillPhotoUrl(null);
      setPurchaseItems([{ agro_input_product_id: '', quantity: '', unit: 'kg', unit_price: '' }]);
      fetchLedgerData(false);
      loadShops();
    } catch (error) {
      console.error('Error saving purchase:', error);
      showToast(extractErrorMessage(error, 'Failed to save purchase.'), 'error');
    }
  };

  // Save Payment
  const handleSavePayment = async () => {
    if (!selectedShopId) return;
    if (!paymentDate.trim() || !paymentAmount) {
      showToast('Date and Amount are required.', 'warning');
      return;
    }

    const payload = {
      agro_shop_purchase_id: paymentPurchaseId ? parseInt(paymentPurchaseId) : null,
      date: paymentDate,
      amount: parseFloat(paymentAmount),
      payment_method: paymentMethod,
      notes: paymentNotes,
    };

    try {
      if (editingPayment) {
        await agroShopsApi.updatePayment(editingPayment.id, payload);
        showToast('Payment updated successfully.', 'success');
      } else {
        await agroShopsApi.createPayment(selectedShopId, payload);
        showToast('Payment recorded successfully.', 'success');
      }
      setPaymentModalVisible(false);
      setEditingPayment(null);
      setPaymentPurchaseId('');
      setPaymentDate('');
      setPaymentAmount('');
      setPaymentMethod('cash');
      setPaymentNotes('');
      fetchLedgerData(false);
      loadShops();
    } catch (error) {
      console.error('Error saving payment:', error);
      showToast(extractErrorMessage(error, 'Failed to save payment.'), 'error');
    }
  };

  // Delete Purchase
  const handleDeletePurchase = (purchase: AgroShopPurchase) => {
    setPurchaseToDelete(purchase);
  };

  const handleConfirmDeletePurchase = async () => {
    if (!purchaseToDelete) return;
    setDeletingPurchase(true);
    try {
      await agroShopsApi.deletePurchase(purchaseToDelete.id);
      setPurchaseToDelete(null);
      showToast('Purchase deleted successfully.', 'success');
      fetchLedgerData(false);
      loadShops();
    } catch (error) {
      console.error('Error deleting purchase:', error);
      showToast(extractErrorMessage(error, 'Failed to delete purchase.'), 'error');
    } finally {
      setDeletingPurchase(false);
    }
  };

  // Delete Payment
  const handleDeletePayment = (payment: AgroShopPayment) => {
    setPaymentToDelete(payment);
  };

  const handleConfirmDeletePayment = async () => {
    if (!paymentToDelete) return;
    setDeletingPayment(true);
    try {
      await agroShopsApi.deletePayment(paymentToDelete.id);
      setPaymentToDelete(null);
      showToast('Payment deleted successfully.', 'success');
      fetchLedgerData(false);
      loadShops();
    } catch (error) {
      console.error('Error deleting payment:', error);
      showToast(extractErrorMessage(error, 'Failed to delete payment.'), 'error');
    } finally {
      setDeletingPayment(false);
    }
  };

  const getSelectedShop = () => {
    return shops.find((s) => s.id === selectedShopId);
  };

  // Filtered Purchases
  const filteredPurchases = useMemo(() => {
    if (!searchQuery.trim()) return purchases;
    const query = searchQuery.toLowerCase();
    return purchases.filter((p) => {
      const matchNotes = p.notes && p.notes.toLowerCase().includes(query);
      const matchItems = p.items?.some((i) => i.product_name.toLowerCase().includes(query));
      const matchDate = p.date.toLowerCase().includes(query);
      return matchNotes || matchItems || matchDate;
    });
  }, [purchases, searchQuery]);

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    if (!searchQuery.trim()) return payments;
    const query = searchQuery.toLowerCase();
    return payments.filter((pay) => {
      const matchNotes = pay.notes && pay.notes.toLowerCase().includes(query);
      const matchMethod = pay.payment_method.toLowerCase().includes(query);
      const matchDate = pay.date.toLowerCase().includes(query);
      return matchNotes || matchMethod || matchDate;
    });
  }, [payments, searchQuery]);

  // Filtered Shops for Shop List View
  const filteredShops = useMemo(() => {
    return shops.filter((shop) => {
      const q = shopSearchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        shop.name.toLowerCase().includes(q) ||
        (shop.contact_name && shop.contact_name.toLowerCase().includes(q)) ||
        (shop.phone && shop.phone.toLowerCase().includes(q)) ||
        (shop.address && shop.address.toLowerCase().includes(q));

      if (!matchesSearch) return false;
      if (shopStatusFilter === 'all') return true;
      const isActive = !!shop.is_active;
      return shopStatusFilter === 'active' ? isActive : !isActive;
    });
  }, [shops, shopSearchQuery, shopStatusFilter]);

  // Render tabs
  const renderTabContent = () => {
    const selectedShop = getSelectedShop();
    if (!selectedShop) {
      return (
        <EmptyState
          icon="storefront-outline"
          title={shops.length === 0 ? t('No Agro Shops Added') : t('No Agro Shop Selected')}
          message={
            shops.length === 0
              ? t('Create your first agro input supplier/shop to manage credit ledger and itemized purchases.')
              : t('Choose a shop from the top list or add a new shop to view records.')
          }
          actionLabel={
            permissions.canManageCommercials(user)
              ? t('+ Add New Agro Shop')
              : undefined
          }
          onAction={() => {
            setShopName('');
            setContactName('');
            setPhone('');
            setAddress('');
            setShopNotes('');
            setShopIsActive(true);
            setShopModalVisible(true);
          }}
        />
      );
    }

    const renderSummaryMetrics = () => {
      if (!permissions.canViewFinancials(user)) return null;
      const summaryCards = [
        {
          key: 'purchases',
          label: t('PURCHASES'),
          sublabel: t('Total billed amount'),
          value: summary.total_purchase,
          icon: 'cart-outline' as const,
          iconColor: colors.slate700,
          iconBg: colors.slate100,
          valueColor: colors.slate900,
          accentColor: colors.slate300,
        },
        {
          key: 'paid',
          label: t('PAID'),
          sublabel: t('Total payments settled'),
          value: summary.total_paid,
          icon: 'checkmark-circle-outline' as const,
          iconColor: colors.successText,
          iconBg: colors.successSurface,
          valueColor: colors.successText,
          accentColor: colors.successBorder,
        },
        {
          key: 'balance',
          label: t('BALANCE DUE'),
          sublabel: summary.balance > 0 ? t('Pending payable amount') : t('All dues settled'),
          value: summary.balance,
          icon: 'alert-circle-outline' as const,
          iconColor: summary.balance > 0 ? colors.dangerText : colors.slate600,
          iconBg: summary.balance > 0 ? colors.dangerSurface : colors.slate100,
          valueColor: summary.balance > 0 ? colors.dangerText : colors.slate700,
          accentColor: summary.balance > 0 ? '#fecaca' : colors.slate200,
        },
      ];

      return (
        <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          {summaryCards.map((card) => (
            <BentoCard
              key={card.key}
              variant="elevated"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: spacing.md,
                paddingHorizontal: spacing.md,
                borderLeftWidth: 4,
                borderLeftColor: card.accentColor,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1, paddingRight: 8 }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.md,
                    backgroundColor: card.iconBg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={card.icon} size={20} color={card.iconColor} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: colors.slate500, letterSpacing: 0.5 }}>
                    {card.label}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.slate500, marginTop: 2 }} numberOfLines={1}>
                    {card.sublabel}
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 17, fontWeight: '800', color: card.valueColor }}>
                {formatCurrency(card.value || 0)}
              </Text>
            </BentoCard>
          ))}
        </View>
      );
    };

    if (activeTab === 'purchases') {
      return (
        <FlatList
          data={filteredPurchases}
          keyExtractor={(item) => item.ulid}
          contentContainerStyle={styles.tabListContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <View style={styles.listHeaderWrapper}>
              <SearchFilterBar
                query={searchQuery}
                onChangeQuery={setSearchQuery}
                placeholder={t('Search items, notes or date...')}
              />
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              icon="cart-outline"
              title={searchQuery ? t('No Matching Purchases') : t('No Purchases Recorded')}
              message={
                searchQuery
                  ? t('No purchases match your search keyword.')
                  : t('Record itemized shop purchases with quantities, unit prices, and bill receipts.')
              }
              actionLabel={
                permissions.canManageCommercials(user) && !searchQuery
                  ? t('+ Record First Purchase')
                  : undefined
              }
              onAction={handleOpenAddPurchase}
              secondaryActionLabel={searchQuery ? t('Clear Search') : undefined}
              onSecondaryAction={() => setSearchQuery('')}
            />
          }
          renderItem={({ item }) => {
            const dateStr = new Date(item.date).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
            const statusVariant =
              item.status === 'completed'
                ? 'success'
                : item.status === 'partial'
                ? 'warning'
                : 'neutral';

            return (
              <BentoCard
                variant="elevated"
                style={styles.purchaseCard}
                onPress={() =>
                  router.push({
                    pathname: '/agro-purchase-view',
                    params: {
                      shop_id: selectedShopId?.toString() || '',
                      purchase_ulid: item.ulid || '',
                      purchase_id: item.id?.toString() || '',
                      shop_name: selectedShop?.name || '',
                    },
                  })
                }
              >
                {/* Header */}
                <View style={styles.cardHeader}>
                  <View style={styles.dateRow}>
                    <Ionicons name="calendar-outline" size={14} color={colors.slate500} />
                    <Text style={styles.cardDate}>{dateStr}</Text>
                  </View>
                  <StatusBadge
                    label={t(item.status.charAt(0).toUpperCase() + item.status.slice(1).toLowerCase()).toUpperCase()}
                    variant={statusVariant}
                    dot={item.status === 'partial'}
                  />
                </View>

                {/* 3-Cell Metric Grid */}
                {permissions.canViewFinancials(user) && (
                  <View style={styles.cardGrid}>
                    <View style={styles.gridCell}>
                      <Text style={styles.gridCellLabel}>{t('Total Bill')}</Text>
                      <Text style={styles.gridCellValue}>₹{item.total_amount}</Text>
                    </View>
                    <View style={styles.gridDivider} />
                    <View style={styles.gridCell}>
                      <Text style={styles.gridCellLabel}>{t('Paid')}</Text>
                      <Text style={[styles.gridCellValue, { color: colors.primary }]}>
                        ₹{item.paid_amount || 0}
                      </Text>
                    </View>
                    <View style={styles.gridDivider} />
                    <View style={styles.gridCell}>
                      <Text style={styles.gridCellLabel}>{t('Due')}</Text>
                      <Text
                        style={[
                          styles.gridCellValue,
                          { color: item.balance > 0 ? colors.danger : colors.slate600 },
                        ]}
                      >
                        ₹{item.balance}
                      </Text>
                    </View>
                  </View>
                )}

                {/* Items Purchased List */}
                <View style={styles.itemsListContainer}>
                  <View style={styles.itemsSectionHeader}>
                    <Ionicons name="cube-outline" size={14} color={colors.slate600} />
                    <Text style={styles.itemsListHeader}>{t('Items Purchased')}</Text>
                  </View>
                  {item.items?.map((pItem) => (
                    <View key={pItem.id} style={styles.itemRow}>
                      <View style={{ flex: 1, paddingRight: spacing.sm }}>
                        <Text style={styles.itemNameText}>{pItem.product_name}</Text>
                        <Text style={styles.itemQtyText}>
                          {pItem.quantity} {pItem.unit}
                          {permissions.canViewFinancials(user) ? ` × ₹${pItem.unit_price}` : ''}
                        </Text>
                      </View>
                      {permissions.canViewFinancials(user) && (
                        <View style={styles.itemAmountBadge}>
                          <Text style={styles.itemAmountText}>₹{pItem.amount}</Text>
                        </View>
                      )}
                    </View>
                  ))}
                </View>

                {/* Notes */}
                {item.notes ? (
                  <View style={styles.notesBox}>
                    <Ionicons name="chatbubble-ellipses-outline" size={13} color={colors.slate500} />
                    <Text style={styles.purchaseNotes}>{item.notes}</Text>
                  </View>
                ) : null}

                <View style={styles.cardActionsRow}>
                  <View />
                  <View style={styles.actionGroup}>
                    <Ionicons name="chevron-forward" size={16} color={colors.slate400} />
                  </View>
                </View>
              </BentoCard>
            );
          }}
        />
      );
    }

    if (activeTab === 'payments') {
      return (
        <FlatList
          data={filteredPayments}
          keyExtractor={(item) => item.ulid}
          contentContainerStyle={styles.tabListContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <View style={styles.listHeaderWrapper}>
              <SearchFilterBar
                query={searchQuery}
                onChangeQuery={setSearchQuery}
                placeholder={t('Search payment method, notes...')}
              />
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              icon="card-outline"
              title={searchQuery ? t('No Matching Payments') : t('No Payments Recorded')}
              message={
                searchQuery
                  ? t('No payments match your search keyword.')
                  : t('Record payments towards shop dues via Cash, UPI, or Bank Transfer.')
              }
              actionLabel={
                permissions.canViewFinancials(user) && !searchQuery
                  ? t('+ Record First Payment')
                  : undefined
              }
              onAction={handleOpenAddPayment}
              secondaryActionLabel={searchQuery ? t('Clear Search') : undefined}
              onSecondaryAction={() => setSearchQuery('')}
            />
          }
          renderItem={({ item }) => {
            const dateStr = new Date(item.date).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
            const methodLabel =
              PWA_PAYMENT_METHOD_OPTIONS.find((m) => m.value === item.payment_method)?.fallback ||
              item.payment_method.replace('_', ' ').toUpperCase();

            return (
              <BentoCard
                variant="elevated"
                style={styles.paymentCard}
                onPress={() =>
                  router.push({
                    pathname: '/agro-payment-view',
                    params: {
                      shop_id: selectedShopId?.toString() || '',
                      payment_ulid: item.ulid || '',
                      payment_id: item.id?.toString() || '',
                      shop_name: selectedShop?.name || '',
                    },
                  })
                }
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={styles.dateRow}>
                      <Ionicons name="calendar-outline" size={14} color={colors.slate500} />
                      <Text style={styles.paymentDate}>{dateStr}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <View style={styles.methodTag}>
                        <Ionicons name="card-outline" size={12} color={colors.primary} />
                        <Text style={styles.paymentMethod}>{t(methodLabel)}</Text>
                      </View>
                      {item.agro_shop_purchase_id ? (
                        <View style={[styles.methodTag, { backgroundColor: colors.infoSurface }]}>
                          <Ionicons name="link-outline" size={12} color={colors.infoText} />
                          <Text style={[styles.paymentMethod, { color: colors.infoText }]}>
                            {t('Linked Purchase')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.amountPill}>
                      <Text style={styles.amountPillPrefix}>₹</Text>
                      <Text style={styles.paymentAmount}>
                        {Number(item.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.slate400} />
                  </View>
                </View>

                {item.notes ? (
                  <View style={[styles.notesBox, { marginTop: 10 }]}>
                    <Ionicons name="chatbubble-ellipses-outline" size={13} color={colors.slate500} />
                    <Text style={styles.paymentNotes} numberOfLines={2}>{item.notes}</Text>
                  </View>
                ) : null}
              </BentoCard>
            );
          }}
        />
      );
    }

    // Info Tab
    return (
      <ScrollView
        contentContainerStyle={styles.infoTabContainer}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        <BentoCard variant="elevated" style={styles.shopProfileCard}>
          <View style={styles.profileHeader}>
            <View style={{ flex: 1 }}>
              <View style={styles.profileKickerRow}>
                <Ionicons name="storefront-outline" size={14} color={colors.primary} />
                <Text style={styles.profileKicker}>{t('AGRO SHOP PROFILE')}</Text>
              </View>
              <Text style={styles.profileName}>{selectedShop.name}</Text>
            </View>
            <StatusBadge
              label={selectedShop.is_active ? t('ACTIVE') : t('INACTIVE')}
              variant={selectedShop.is_active ? 'success' : 'neutral'}
            />
          </View>

          <View style={styles.profileDetailsList}>
            <View style={styles.profileRow}>
              <View style={styles.profileKeyCol}>
                <Ionicons name="person-outline" size={14} color={colors.slate500} />
                <Text style={styles.profileKey}>{t('Contact')}</Text>
              </View>
              <Text style={styles.profileValue}>{selectedShop.contact_name || '-'}</Text>
            </View>

            <View style={styles.profileRow}>
              <View style={styles.profileKeyCol}>
                <Ionicons name="call-outline" size={14} color={colors.slate500} />
                <Text style={styles.profileKey}>{t('Phone')}</Text>
              </View>
              <Text style={styles.profileValue}>{selectedShop.phone || '-'}</Text>
            </View>

            <View style={styles.profileRow}>
              <View style={styles.profileKeyCol}>
                <Ionicons name="location-outline" size={14} color={colors.slate500} />
                <Text style={styles.profileKey}>{t('Address')}</Text>
              </View>
              <Text style={styles.profileValue}>{selectedShop.address || '-'}</Text>
            </View>
          </View>

          {permissions.canManageCommercials(user) && (
            <View style={styles.profileStatusToggleRow}>
              <View>
                <Text style={styles.statusToggleLabel}>{t('Active Status')}</Text>
                <Text style={styles.statusToggleSubLabel}>{t('Enable or disable this shop for entries')}</Text>
              </View>
              <Switch
                value={selectedShop.is_active}
                onValueChange={() => handleToggleShopStatus(selectedShop)}
                trackColor={{ false: colors.slate300, true: colors.primaryLight }}
                thumbColor={selectedShop.is_active ? colors.primary : colors.slate100}
              />
            </View>
          )}
        </BentoCard>
        {renderSummaryMetrics()}
      </ScrollView>
    );
  };

  const selectedShop = getSelectedShop();

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />

      <View style={[styles.mainWrapper, { maxWidth: containerMaxWidth }]}>
        {!selectedShop ? (
          // ================= VIEW 1: SHOPS LIST PAGE (Matching PWA) =================
          <>
            {/* Header */}
            <View style={[styles.header, { paddingTop: Math.max(topInset, 12) + 6 }]}>
              <View style={styles.headerTopRow}>
                <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
                  <Ionicons name="arrow-back" size={20} color={colors.slate700} />
                </TouchableOpacity>
                <View style={styles.headerTitleCol}>
                  <Text style={styles.headerTitle}>{t('Agro Shops')}</Text>
                  <Text style={styles.headerSubtitle}>{t('Manage agro shops and purchases with ease.')}</Text>
                </View>
              </View>
            </View>

            {/* Search & Status Filter Bar */}
            <View style={styles.searchSection}>
              <SearchFilterBar
                query={shopSearchQuery}
                onChangeQuery={setShopSearchQuery}
                placeholder={t('Search shops...')}
                hasFilter
                isFilterActive={shopStatusFilter !== 'all'}
                activeFilterCount={shopStatusFilter !== 'all' ? 1 : 0}
                onToggleFilter={() => setShopFilterModalVisible(true)}
              />
            </View>

            {/* Shop List */}
            {loadingShops && shops.length === 0 ? (
              <View style={styles.centered}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.loadingText}>{t('Loading agro shops...')}</Text>
              </View>
            ) : (
              <FlatList
                data={filteredShops}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={styles.shopListContainer}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                      setRefreshing(true);
                      loadShops().finally(() => setRefreshing(false));
                    }}
                    colors={[colors.primary]}
                    tintColor={colors.primary}
                  />
                }
                ListEmptyComponent={
                  <EmptyState
                    icon="storefront-outline"
                    title={shops.length === 0 ? t('No Agro Shops Added') : t('No Matching Shops')}
                    message={
                      shops.length === 0
                        ? t('Create your first agro input supplier/shop to manage credit ledger and itemized purchases.')
                        : t('No agro shops matched your search or status filter.')
                    }
                    actionLabel={
                      permissions.canManageCommercials(user) && shops.length === 0
                        ? t('+ Add New Agro Shop')
                        : undefined
                    }
                    onAction={handleOpenAddShop}
                    secondaryActionLabel={
                      shopSearchQuery || shopStatusFilter !== 'all'
                        ? t('Clear Filters')
                        : undefined
                    }
                    onSecondaryAction={() => {
                      setShopSearchQuery('');
                      setShopStatusFilter('all');
                    }}
                  />
                }
                renderItem={({ item: shop }) => {
                  return (
                    <BentoCard
                      variant="elevated"
                      style={[
                        styles.shopCard,
                        shop.is_active ? styles.shopCardActive : styles.shopCardInactive,
                      ]}
                      onPress={() => setSelectedShopId(shop.id)}
                    >
                      <View style={styles.shopCardTopRow}>
                        <View style={{ flex: 1, paddingRight: spacing.sm }}>
                          <Text style={styles.shopCardTitle}>{shop.name}</Text>
                        </View>
                        <StatusBadge
                          label={shop.is_active ? t('Active') : t('Inactive')}
                          variant={shop.is_active ? 'success' : 'neutral'}
                          dot={shop.is_active}
                        />
                      </View>

                      <View style={styles.shopCardMeta}>
                        <View style={styles.shopMetaRow}>
                          <Ionicons name="person-outline" size={13} color={colors.slate400} />
                          <Text style={styles.shopMetaKey}>{t('Owner')}</Text>
                          <Text style={styles.shopMetaValue}>{shop.contact_name || '-'}</Text>
                        </View>
                        <View style={styles.shopMetaRow}>
                          <Ionicons name="call-outline" size={13} color={colors.slate400} />
                          <Text style={styles.shopMetaKey}>{t('Phone')}</Text>
                          <Text style={styles.shopMetaValue}>{shop.phone || '-'}</Text>
                        </View>
                        <View style={styles.shopMetaRow}>
                          <Ionicons name="location-outline" size={13} color={colors.slate400} />
                          <Text style={styles.shopMetaKey}>{t('Address')}</Text>
                          <Text style={styles.shopMetaValue} numberOfLines={1}>
                            {shop.address || '-'}
                          </Text>
                        </View>
                      </View>

                      {shop.summary && permissions.canViewFinancials(user) && (
                        <View style={styles.shopCardFinanceRow}>
                          <View style={styles.shopFinanceItem}>
                            <Text style={styles.shopFinanceKey}>{t('Purchases')}</Text>
                            <Text style={styles.shopFinanceVal}>
                              {formatCurrency(shop.summary.total_purchase)}
                            </Text>
                          </View>
                          <View style={styles.shopFinanceItem}>
                            <Text style={styles.shopFinanceKey}>{t('Balance Due')}</Text>
                            <Text
                              style={[
                                styles.shopFinanceVal,
                                shop.summary.balance > 0 && { color: colors.dangerText },
                              ]}
                            >
                              {formatCurrency(shop.summary.balance)}
                            </Text>
                          </View>
                        </View>
                      )}

                      <View style={styles.shopCardLinkRow}>
                        <Ionicons name="chevron-forward" size={18} color={colors.slate400} />
                      </View>
                    </BentoCard>
                  );
                }}
              />
            )}

            {/* FAB for Shop List: Add Agro Shop */}
            {permissions.canManageCommercials(user) && (
              <TouchableOpacity
                style={styles.fab}
                onPress={handleOpenAddShop}
                activeOpacity={0.85}
              >
                <Ionicons name="add" size={28} color={colors.white} />
              </TouchableOpacity>
            )}
          </>
        ) : (
          // ================= VIEW 2: SHOP DETAILS / LEDGER (Matching PWA) =================
          <>
            {/* Shop Sticky Topbar matching PWA */}
            <View style={[styles.shopViewTopbar, { paddingTop: Math.max(topInset, 12) + 6 }]}>
              <TouchableOpacity
                style={styles.shopViewBackBtn}
                onPress={() => {
                  setSelectedShopId(null);
                  setSearchQuery('');
                }}
                activeOpacity={0.7}
              >
                <Ionicons name="arrow-back" size={20} color={colors.slate700} />
              </TouchableOpacity>

              <View style={styles.shopViewTitleCol}>
                <Text style={styles.shopViewTitle} numberOfLines={1}>
                  {selectedShop.name}
                </Text>
                {selectedShop.contact_name ? (
                  <Text style={styles.shopViewSubTitle} numberOfLines={1}>
                    {selectedShop.contact_name}
                  </Text>
                ) : null}
              </View>

              {permissions.canManageCommercials(user) && (
                <TouchableOpacity
                  style={styles.shopViewEditBtn}
                  onPress={() => handleOpenEditShop(selectedShop)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="pencil" size={18} color={colors.primary} />
                </TouchableOpacity>
              )}
            </View>

            {/* Segmented Control tab row */}
            <View style={styles.tabContainer}>
              <View style={styles.tabRow}>
                {(
                  [
                    { key: 'info', label: t('Summary'), icon: 'grid-outline', count: undefined as number | undefined },
                    { key: 'purchases', label: t('Purchases'), icon: 'cart-outline', count: purchases.length as number | undefined },
                    ...(permissions.canViewFinancials(user) ? [{ key: 'payments', label: t('Payments'), icon: 'card-outline', count: payments.length as number | undefined }] : []),
                  ]
                ).map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      style={[styles.tabBtn, active && styles.tabBtnActive]}
                      onPress={() => setActiveTab(tab.key as ActiveTab)}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name={tab.icon as any}
                        size={14}
                        color={active ? colors.white : colors.slate600}
                      />
                      <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>
                        {tab.label}
                      </Text>
                      {tab.count !== undefined && (
                        <View
                          style={[
                            styles.tabCountBadge,
                            active ? styles.tabCountBadgeActive : styles.tabCountBadgeInactive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.tabCountText,
                              active ? styles.tabCountTextActive : styles.tabCountTextInactive,
                            ]}
                          >
                            {tab.count}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Main List Area */}
            {loading ? (
              <View style={styles.centered}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.loadingText}>{t('Loading shop data...')}</Text>
              </View>
            ) : (
              <View style={{ flex: 1 }}>{renderTabContent()}</View>
            )}

            {/* Futuristic FAB */}
            {permissions.canManageCommercials(user) && (
              <TouchableOpacity
                style={styles.fab}
                onPress={() => setActionChoiceVisible(true)}
                activeOpacity={0.85}
              >
                <Ionicons name="add" size={28} color={colors.white} />
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      {/* Shop Status Filter Bottom Sheet */}
      <ModalSheet
        visible={shopFilterModalVisible}
        onClose={() => setShopFilterModalVisible(false)}
        title={t('Filter by Status')}
        kicker={t('Shop Status')}
      >
        <View style={styles.filterModalContent}>
          {[
            { label: t('All Shops'), value: 'all', sub: t('Show active and inactive suppliers') },
            { label: t('Active Only'), value: 'active', sub: t('Show operational suppliers available for billing') },
            { label: t('Inactive Only'), value: 'inactive', sub: t('Show archived or deactivated suppliers') },
          ].map((item) => {
            const isSelected = shopStatusFilter === item.value;
            return (
              <TouchableOpacity
                key={item.value}
                style={[styles.filterOptionItem, isSelected && styles.filterOptionItemActive]}
                onPress={() => {
                  setShopStatusFilter(item.value as any);
                  setShopFilterModalVisible(false);
                }}
                activeOpacity={0.7}
              >
                <View style={styles.filterOptionTextCol}>
                  <Text style={[styles.filterOptionTitle, isSelected && styles.filterOptionTitleActive]}>
                    {item.label}
                  </Text>
                  <Text style={styles.filterOptionSub}>{item.sub}</Text>
                </View>
                {isSelected && (
                  <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </ModalSheet>

      {/* Action choices dialog */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={actionChoiceVisible}
        onRequestClose={() => setActionChoiceVisible(false)}
      >
        <TouchableOpacity
          style={styles.choiceOverlay}
          activeOpacity={1}
          onPress={() => setActionChoiceVisible(false)}
        >
          <View style={styles.choiceBox}>
            <View style={styles.choiceHeader}>
              <Text style={styles.choiceTitle}>{t('Select Shop Action')}</Text>
              <TouchableOpacity onPress={() => setActionChoiceVisible(false)}>
                <Ionicons name="close" size={20} color={colors.slate400} />
              </TouchableOpacity>
            </View>

            {selectedShopId && (
              <>
                <TouchableOpacity
                  style={styles.choiceItem}
                  onPress={() => {
                    setActionChoiceVisible(false);
                    setEditingPurchase(null);
                    setPurchaseDate(new Date().toISOString().split('T')[0]);
                    setPurchaseNotes('');
                    setPurchaseBillPhotoPath(null);
                    setPurchaseBillPhotoUrl(null);
                    setPurchaseItems([{ agro_input_product_id: '', quantity: '', unit: 'kg', unit_price: '' }]);
                    setPurchaseModalVisible(true);
                  }}
                >
                  <View style={[styles.choiceIconCircle, { backgroundColor: colors.primarySurface }]}>
                    <Ionicons name="cart-outline" size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.choiceText}>{t('Record Purchase')}</Text>
                    <Text style={styles.choiceSubtext}>{t('Add itemized purchase with bill photo')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.slate400} />
                </TouchableOpacity>

                {permissions.canViewFinancials(user) && (
                  <TouchableOpacity
                    style={styles.choiceItem}
                    onPress={() => {
                      setActionChoiceVisible(false);
                      setEditingPayment(null);
                      setPaymentPurchaseId('');
                      setPaymentDate(new Date().toISOString().split('T')[0]);
                      setPaymentAmount('');
                      setPaymentMethod('cash');
                      setPaymentNotes('');
                      setPaymentModalVisible(true);
                    }}
                  >
                    <View style={[styles.choiceIconCircle, { backgroundColor: colors.successSurface }]}>
                      <Ionicons name="card-outline" size={20} color={colors.successText} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.choiceText}>{t('Record Payment')}</Text>
                      <Text style={styles.choiceSubtext}>{t('Log cash, UPI or bank payment against dues')}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.slate400} />
                  </TouchableOpacity>
                )}
              </>
            )}

            <TouchableOpacity
              style={[styles.choiceItem, { borderBottomWidth: 0 }]}
              onPress={() => {
                setActionChoiceVisible(false);
                handleOpenAddShop();
              }}
            >
              <View style={[styles.choiceIconCircle, { backgroundColor: colors.infoSurface }]}>
                <Ionicons name="storefront-outline" size={20} color={colors.infoText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.choiceText}>{t('Add New Shop')}</Text>
                <Text style={styles.choiceSubtext}>{t('Register a new input supplier / merchant')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.slate400} />
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Add / Edit Shop Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={shopModalVisible}
        onRequestClose={() => {
          setShopModalVisible(false);
          setEditingShop(null);
        }}
      >
        <KeyboardModalOverlay style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalKicker}>
                  {editingShop ? t('SUPPLIER DETAILS') : t('SUPPLIER REGISTRATION')}
                </Text>
                <Text style={styles.modalTitle}>
                  {editingShop ? t('Edit Agro Shop') : t('Add New Agro Shop')}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => {
                  setShopModalVisible(false);
                  setEditingShop(null);
                }}
              >
                <Ionicons name="close" size={20} color={colors.slate600} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalScroll}
              showsVerticalScrollIndicator={false}
            >
              <ModernInput
                label={t('Shop Name')}
                required
                placeholder={t('e.g. Kisan Agro Agency')}
                value={shopName}
                onChangeText={setShopName}
                containerStyle={{ marginTop: spacing.sm }}
              />

              <ModernInput
                label={t('Contact Person')}
                placeholder={t('e.g. Ramesh Patel')}
                value={contactName}
                onChangeText={setContactName}
                containerStyle={{ marginTop: spacing.sm }}
              />

              <ModernInput
                label={t('Phone Number')}
                placeholder={t('e.g. +91 98765 43210')}
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                containerStyle={{ marginTop: spacing.sm }}
              />

              <ModernInput
                label={t('Address')}
                placeholder={t('Market Yard, Station Road...')}
                multiline
                numberOfLines={2}
                value={address}
                onChangeText={setAddress}
                containerStyle={{ marginTop: spacing.sm }}
              />

              <View style={styles.profileStatusToggleRow}>
                <View>
                  <Text style={styles.statusToggleLabel}>{t('Active Supplier')}</Text>
                  <Text style={styles.statusToggleSubLabel}>
                    {t('Enable this shop for purchases and payments')}
                  </Text>
                </View>
                <Switch
                  value={shopIsActive}
                  onValueChange={setShopIsActive}
                  trackColor={{ false: colors.slate300, true: colors.primaryLight }}
                  thumbColor={shopIsActive ? colors.primary : colors.slate100}
                />
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.cancelBtn]}
                  onPress={() => {
                    setShopModalVisible(false);
                    setEditingShop(null);
                  }}
                >
                  <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.saveBtn]}
                  onPress={handleSaveShop}
                >
                  <Ionicons name="checkmark-circle-outline" size={18} color={colors.white} />
                  <Text style={styles.saveBtnText}>
                    {editingShop ? t('Update Shop') : t('Save Shop')}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardModalOverlay>
      </Modal>

      {/* Record Purchase Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={purchaseModalVisible}
        onRequestClose={() => setPurchaseModalVisible(false)}
      >
        <KeyboardModalOverlay style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalKicker}>{editingPurchase ? 'UPDATE INVENTORY' : 'INVENTORY ENTRY'}</Text>
                <Text style={styles.modalTitle}>{editingPurchase ? t('Edit Purchase') : t('Record Purchase')}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => {
                  setPurchaseModalVisible(false);
                  setEditingPurchase(null);
                }}
              >
                <Ionicons name="close" size={20} color={colors.slate600} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <ModernDatePicker
                label="Purchase Date"
                required
                value={purchaseDate}
                onChange={setPurchaseDate}
                containerStyle={{ marginBottom: spacing.md }}
              />

              {/* Items row list */}
              <View style={styles.itemsInputWrapper}>
                <View style={styles.itemsInputHeader}>
                  <Text style={styles.itemsSectionTitle}>{t('Line Items')}</Text>
                  <TouchableOpacity
                    style={styles.headerAddLineBtn}
                    onPress={handleAddPurchaseItemLine}
                  >
                    <Ionicons name="add" size={14} color={colors.primary} />
                    <Text style={styles.headerAddLineText}>{t('Add Line')}</Text>
                  </TouchableOpacity>
                </View>

                {purchaseItems.map((pItem, idx) => {
                  const lineTotal =
                    (parseFloat(pItem.quantity) || 0) * (parseFloat(pItem.unit_price) || 0);

                  return (
                    <View key={idx} style={styles.itemLineBlock}>
                      <View style={styles.itemLineHeader}>
                        <View style={styles.itemIndexBadge}>
                          <Text style={styles.itemIndexText}>#{idx + 1}</Text>
                        </View>
                        {lineTotal > 0 && (
                          <View style={styles.lineTotalBadge}>
                            <Text style={styles.lineTotalText}>₹{lineTotal.toFixed(2)}</Text>
                          </View>
                        )}
                        {purchaseItems.length > 1 && (
                          <TouchableOpacity
                            onPress={() => handleRemovePurchaseItemLine(idx)}
                            style={styles.removeLineBtn}
                          >
                            <Ionicons name="trash-outline" size={15} color={colors.danger} />
                          </TouchableOpacity>
                        )}
                      </View>

                      {/* Product Selector */}
                      <SearchableSelect
                        label="Select Input Product"
                        required
                        placeholder="Select Product"
                        searchPlaceholder="Search agro inputs..."
                        items={inputProducts.map((prod) => ({
                          value: prod.id.toString(),
                          label: prod.name,
                          sublabel: prod.category || undefined,
                          icon: 'flask-outline',
                        }))}
                        value={pItem.agro_input_product_id || null}
                        onSelect={(val) => {
                          const newItems = [...purchaseItems];
                          newItems[idx].agro_input_product_id = val as string;
                          setPurchaseItems(newItems);
                        }}
                        containerStyle={{ marginBottom: spacing.xs }}
                        emptyMessage="No input products found"
                      />

                      {/* Qty, Unit, Unit Price */}
                      <View style={styles.lineInputRow}>
                        <View style={{ flex: 1, marginRight: spacing.xs }}>
                          <Text style={styles.lineSubLabel}>Quantity *</Text>
                          <TextInput
                            style={styles.lineInput}
                            placeholder="10"
                            placeholderTextColor={colors.slate400}
                            keyboardType="decimal-pad"
                            value={pItem.quantity}
                            onChangeText={(text) => {
                              const newItems = [...purchaseItems];
                              newItems[idx].quantity = text;
                              setPurchaseItems(newItems);
                            }}
                          />
                        </View>

                        <View style={{ flex: 1.1, marginRight: spacing.xs }}>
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
                              const newItems = [...purchaseItems];
                              newItems[idx].unit = (val as string) || 'kg';
                              setPurchaseItems(newItems);
                            }}
                          />
                        </View>

                        <View style={{ flex: 1.2 }}>
                          <Text style={styles.lineSubLabel}>Unit Rate (₹) *</Text>
                          <TextInput
                            style={styles.lineInput}
                            placeholder="500"
                            placeholderTextColor={colors.slate400}
                            keyboardType="decimal-pad"
                            value={pItem.unit_price}
                            onChangeText={(text) => {
                              const newItems = [...purchaseItems];
                              newItems[idx].unit_price = text;
                              setPurchaseItems(newItems);
                            }}
                          />
                        </View>
                      </View>

                      {/* Unit Quick Chips */}
                      <View style={styles.unitChipContainer}>
                        {COMMON_UNITS.map((u) => (
                          <TouchableOpacity
                            key={u.value}
                            style={[
                              styles.miniUnitChip,
                              pItem.unit === u.value && styles.miniUnitChipActive,
                            ]}
                            onPress={() => {
                              const newItems = [...purchaseItems];
                              newItems[idx].unit = u.value;
                              setPurchaseItems(newItems);
                            }}
                          >
                            <Text
                              style={[
                                styles.miniUnitChipText,
                                pItem.unit === u.value && styles.miniUnitChipTextActive,
                              ]}
                            >
                              {u.label}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  );
                })}

                <TouchableOpacity
                  style={styles.addMoreLineBtn}
                  onPress={handleAddPurchaseItemLine}
                >
                  <Ionicons name="add-circle-outline" size={16} color={colors.primary} />
                  <Text style={styles.addMoreLineBtnText}>{t('Add Another Item')}</Text>
                </TouchableOpacity>
              </View>

              <ModernInput
                label="Purchase Notes"
                placeholder="Batch numbers, delivery terms, expiry dates..."
                multiline
                numberOfLines={3}
                value={purchaseNotes}
                onChangeText={setPurchaseNotes}
                containerStyle={{ marginTop: spacing.md }}
              />

              <View style={{ marginTop: spacing.md }}>
                <AttachmentPicker
                  label="Agro Shop Bill Photo / Invoice"
                  category="agro-shop-bills"
                  currentPath={purchaseBillPhotoPath}
                  currentUrl={purchaseBillPhotoUrl}
                  onAttachmentChange={(p, u) => {
                    setPurchaseBillPhotoPath(p);
                    setPurchaseBillPhotoUrl(u);
                  }}
                />
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.cancelBtn]}
                  onPress={() => {
                    setPurchaseModalVisible(false);
                    setEditingPurchase(null);
                  }}
                >
                  <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.saveBtn]}
                  onPress={handleSavePurchase}
                >
                  <Ionicons name="checkmark-circle-outline" size={18} color={colors.white} />
                  <Text style={styles.saveBtnText}>{editingPurchase ? t('Update Purchase') : t('Save Purchase')}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardModalOverlay>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={paymentModalVisible}
        onRequestClose={() => setPaymentModalVisible(false)}
      >
        <KeyboardModalOverlay style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalKicker}>{editingPayment ? 'UPDATE TRANSACTION' : 'LEDGER TRANSACTION'}</Text>
                <Text style={styles.modalTitle}>{editingPayment ? t('Edit Payment') : t('Record Payment')}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => {
                  setPaymentModalVisible(false);
                  setEditingPayment(null);
                }}
              >
                <Ionicons name="close" size={20} color={colors.slate600} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Linked Purchase Selector */}
              <SearchableSelect
                label="Link to Specific Purchase (Optional)"
                allowClear
                clearLabel="General (No Link)"
                placeholder="General (No Link)"
                searchPlaceholder="Search bills..."
                items={purchases
                  .filter((p) => p.balance > 0)
                  .map((p) => ({
                    value: p.id.toString(),
                    label: `Bill #${p.id} (Due: ₹${p.balance})`,
                    sublabel: p.date ? new Date(p.date).toLocaleDateString() : undefined,
                    icon: 'receipt-outline',
                  }))}
                value={paymentPurchaseId || null}
                onSelect={(val) => setPaymentPurchaseId((val as string) || '')}
                containerStyle={{ marginBottom: spacing.md }}
                emptyMessage="No pending bills with balance"
              />

              <ModernDatePicker
                label="Payment Date"
                required
                value={paymentDate}
                onChange={setPaymentDate}
                containerStyle={{ marginBottom: spacing.md }}
              />

              <ModernInput
                label="Payment Amount"
                required
                prefix="₹"
                placeholder="0.00"
                keyboardType="decimal-pad"
                value={paymentAmount}
                onChangeText={setPaymentAmount}
                containerStyle={{ marginBottom: spacing.md }}
              />

              {/* Payment Method */}
              <Text style={styles.inputLabel}>{t('Payment Method')}</Text>
              <View style={{ marginBottom: spacing.md }}>
                <QuickChipGroup
                  options={PAYMENT_METHODS}
                  selectedValue={paymentMethod}
                  onSelect={setPaymentMethod}
                />
              </View>

              <ModernInput
                label="Payment Notes / UTR Ref"
                placeholder="Transaction ID, receiver details, or notes..."
                multiline
                numberOfLines={3}
                value={paymentNotes}
                onChangeText={setPaymentNotes}
                containerStyle={{ marginBottom: spacing.md }}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.cancelBtn]}
                  onPress={() => {
                    setPaymentModalVisible(false);
                    setEditingPayment(null);
                  }}
                >
                  <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.saveBtn]}
                  onPress={handleSavePayment}
                >
                  <Ionicons name="checkmark-circle-outline" size={18} color={colors.white} />
                  <Text style={styles.saveBtnText}>{editingPayment ? t('Update Payment') : t('Save Payment')}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardModalOverlay>
      </Modal>

      {/* Attachment Full-Screen Preview Modal */}
      <Modal visible={Boolean(previewModalUrl)} transparent animationType="fade">
        <View style={styles.fullPreviewBackdrop}>
          <TouchableOpacity
            style={styles.closePreviewBtn}
            onPress={() => setPreviewModalUrl(null)}
          >
            <Ionicons name="close" size={24} color={colors.white} />
          </TouchableOpacity>
          {previewModalUrl ? (
            <Image
              source={{ uri: previewModalUrl }}
              style={styles.fullPreviewImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>

      <ConfirmModal
        visible={!!purchaseToDelete}
        title="Delete Purchase"
        message="Are you sure you want to delete this purchase? Any linked payments will remain in ledger history."
        confirmText="Delete Purchase"
        destructive
        loading={deletingPurchase}
        onConfirm={handleConfirmDeletePurchase}
        onCancel={() => setPurchaseToDelete(null)}
      />

      <ConfirmModal
        visible={!!paymentToDelete}
        title="Delete Payment"
        message="Are you sure you want to delete this payment record?"
        confirmText="Delete Payment"
        destructive
        loading={deletingPayment}
        onConfirm={handleConfirmDeletePayment}
        onCancel={() => setPaymentToDelete(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.slate50,
  },
  mainWrapper: {
    width: '100%',
    alignSelf: 'center',
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.bodySmall,
    color: colors.slate500,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: spacing.sm,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: colors.slate200,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleCol: {
    flex: 1,
    paddingTop: 2,
    overflow: 'visible',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.02,
    lineHeight: 30,
    paddingTop: 3,
    overflow: 'visible',
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 2,
  },
  searchSection: {
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate200,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  shopListContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: 130,
    gap: 12,
  },
  shopCard: {
    padding: spacing.md,
    borderRadius: 20,
    borderLeftWidth: 4,
    gap: spacing.sm,
  },
  shopCardActive: {
    borderLeftColor: colors.primary,
  },
  shopCardInactive: {
    borderLeftColor: colors.danger,
  },
  shopCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  shopCardTitle: {
    ...typography.title2,
    color: colors.slate900,
  },
  shopCardMeta: {
    gap: 4,
  },
  shopMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shopMetaKey: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate400,
    width: 60,
  },
  shopMetaValue: {
    ...typography.bodySmall,
    color: colors.slate700,
    flex: 1,
  },
  shopCardFinanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.slate100,
  },
  shopFinanceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shopFinanceKey: {
    ...typography.caption,
    fontSize: 11,
    color: colors.slate500,
  },
  shopFinanceVal: {
    ...typography.caption,
    fontSize: 12,
    fontWeight: '800',
    color: colors.slate800,
  },
  shopCardLinkRow: {
    position: 'absolute',
    right: 14,
    top: '50%',
    marginTop: -9,
  },
  shopViewTopbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: colors.slate200,
    gap: spacing.md,
  },
  shopViewBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#e2e8f0',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopViewTitleCol: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 2,
    overflow: 'visible',
  },
  shopViewTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    lineHeight: 24,
    paddingTop: 2,
    overflow: 'visible',
  },
  shopViewSubTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.slate500,
    marginTop: 1,
    textAlign: 'center',
  },
  shopViewEditBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: 'rgba(22, 101, 52, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterModalContent: {
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  filterOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  filterOptionItemActive: {
    backgroundColor: '#ecfdf5',
    borderColor: colors.primary,
  },
  filterOptionTextCol: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  filterOptionTitle: {
    ...typography.body,
    fontWeight: '700',
    color: colors.slate800,
  },
  filterOptionTitleActive: {
    color: colors.primaryDark,
  },
  filterOptionSub: {
    ...typography.caption,
    color: colors.slate500,
    marginTop: 2,
  },
  summaryGrid: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  summaryTile: {
    flex: 1,
  },
  tabContainer: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.slate200,
    borderRadius: radius.pill,
    padding: 3,
    gap: 2,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: radius.pill,
    gap: 6,
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
    ...shadows.subtle,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.slate700,
  },
  tabBtnTextActive: {
    color: colors.white,
  },
  tabCountBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.pill,
  },
  tabCountBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  tabCountBadgeInactive: {
    backgroundColor: colors.white,
  },
  tabCountText: {
    fontSize: 10,
    fontWeight: '800',
  },
  tabCountTextActive: {
    color: colors.white,
  },
  tabCountTextInactive: {
    color: colors.slate600,
  },
  tabListContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 130,
  },
  tabSummaryGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  listHeaderWrapper: {
    paddingVertical: spacing.sm,
  },
  searchBar: {
    marginBottom: 0,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: spacing.xs,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.slate100,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  emptyTitle: {
    ...typography.title2,
    color: colors.slate800,
  },
  emptySubtitle: {
    ...typography.bodySmall,
    color: colors.slate500,
    textAlign: 'center',
    maxWidth: 240,
  },
  purchaseCard: {
    marginBottom: 10,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardDate: {
    ...typography.caption,
    color: colors.slate600,
  },
  cardGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.slate50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.slate200,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  gridCell: {
    flex: 1,
    alignItems: 'center',
  },
  gridDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.slate200,
  },
  gridCellLabel: {
    ...typography.caption,
    fontSize: 10,
    color: colors.slate400,
  },
  gridCellValue: {
    ...typography.title3,
    color: colors.slate900,
    marginTop: 2,
  },
  itemsListContainer: {
    borderTopWidth: 1,
    borderTopColor: colors.slate100,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  itemsSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  itemsListHeader: {
    ...typography.caption,
    fontSize: 11,
    color: colors.slate600,
    fontWeight: '800',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate100,
  },
  itemNameText: {
    ...typography.body,
    fontWeight: '700',
    color: colors.slate800,
  },
  itemQtyText: {
    ...typography.bodySmall,
    color: colors.slate500,
    marginTop: 1,
  },
  itemAmountBadge: {
    backgroundColor: colors.slate100,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.xs,
  },
  itemAmountText: {
    ...typography.caption,
    color: colors.slate900,
    fontWeight: '800',
  },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.slate50,
    borderRadius: radius.sm,
    padding: spacing.sm,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  purchaseNotes: {
    ...typography.bodySmall,
    color: colors.slate600,
    flex: 1,
  },
  cardActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.slate100,
    paddingTop: spacing.sm,
    marginTop: 2,
  },
  attachmentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySurface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 4,
  },
  attachmentBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  editCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySurface,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    gap: 4,
  },
  editCardBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  deleteCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerSurface,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    gap: 4,
  },
  deleteCardBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.dangerText,
  },
  paymentCard: {
    marginBottom: 10,
    gap: spacing.sm,
  },
  paymentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paymentDate: {
    ...typography.caption,
    color: colors.slate600,
  },
  methodTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  paymentMethod: {
    ...typography.caption,
    color: colors.slate600,
    fontSize: 11,
  },
  amountPill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: colors.successSurface,
    borderWidth: 1,
    borderColor: colors.successBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  amountPillPrefix: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.successText,
    marginRight: 2,
  },
  paymentAmount: {
    ...typography.title2,
    fontWeight: '900',
    color: colors.successText,
  },
  paymentNotes: {
    ...typography.bodySmall,
    color: colors.slate600,
    flex: 1,
  },
  paymentFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoTabContainer: {
    padding: spacing.lg,
    paddingBottom: 130,
  },
  shopProfileCard: {
    gap: spacing.md,
  },
  profileHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  profileKickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  profileKicker: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '800',
  },
  profileName: {
    ...typography.title1,
    color: colors.slate900,
  },
  profileDetailsList: {
    borderTopWidth: 1,
    borderTopColor: colors.slate200,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  profileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  profileKeyCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: 100,
  },
  profileKey: {
    ...typography.caption,
    color: colors.slate500,
    fontSize: 11,
  },
  profileValue: {
    ...typography.body,
    flex: 1,
    textAlign: 'right',
    color: colors.slate800,
    fontWeight: '600',
  },
  profileStatusToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.slate200,
    paddingTop: spacing.md,
    marginTop: spacing.xs,
  },
  statusToggleLabel: {
    ...typography.title3,
    color: colors.slate900,
  },
  statusToggleSubLabel: {
    ...typography.bodySmall,
    color: colors.slate500,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.glowPrimary,
  },
  choiceOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  choiceBox: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.xl,
    ...shadows.medium,
  },
  choiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  choiceTitle: {
    ...typography.title2,
    color: colors.slate900,
  },
  choiceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.slate100,
    gap: spacing.md,
  },
  choiceIconCircle: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceText: {
    ...typography.title3,
    color: colors.slate800,
  },
  choiceSubtext: {
    ...typography.bodySmall,
    color: colors.slate500,
    marginTop: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  modalKicker: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '800',
  },
  modalTitle: {
    ...typography.title1,
    color: colors.slate900,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.slate100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    paddingBottom: 24,
  },
  inputLabel: {
    ...typography.caption,
    fontSize: 12,
    color: colors.slate700,
    fontWeight: '700',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.slate300,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.slate900,
    backgroundColor: colors.slate50,
  },
  textArea: {
    height: 80,
    paddingTop: spacing.sm,
    textAlignVertical: 'top',
  },
  pickerContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  pickerItem: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.slate100,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  pickerItemActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pickerItemText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.slate700,
  },
  pickerItemTextActive: {
    color: colors.white,
  },
  itemsInputWrapper: {
    marginTop: spacing.lg,
    backgroundColor: colors.slate50,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.slate200,
    gap: spacing.md,
  },
  itemsInputHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemsSectionTitle: {
    ...typography.caption,
    fontWeight: '800',
    color: colors.slate800,
  },
  headerAddLineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.xs,
    backgroundColor: colors.primarySurface,
  },
  headerAddLineText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  itemLineBlock: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.slate200,
    gap: spacing.xs,
  },
  itemLineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  itemIndexBadge: {
    backgroundColor: colors.slate100,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
  itemIndexText: {
    ...typography.caption,
    color: colors.slate600,
    fontWeight: '800',
  },
  lineTotalBadge: {
    backgroundColor: colors.primarySurface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
  lineTotalText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  removeLineBtn: {
    padding: 4,
  },
  lineSubLabel: {
    ...typography.caption,
    fontSize: 10,
    color: colors.slate500,
    marginTop: 4,
  },
  lineProductSelect: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingVertical: 4,
  },
  lineProductPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.slate100,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  lineProductPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  lineProductText: {
    fontSize: 11,
    color: colors.slate700,
    fontWeight: '600',
  },
  lineProductTextActive: {
    color: colors.white,
  },
  lineInputRow: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  lineInput: {
    height: 42,
    borderWidth: 1,
    borderColor: colors.slate300,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    fontSize: 14,
    color: colors.slate900,
    backgroundColor: colors.slate50,
  },
  unitChipContainer: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
  },
  miniUnitChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.xs,
    backgroundColor: colors.slate100,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  miniUnitChipActive: {
    backgroundColor: colors.slate800,
    borderColor: colors.slate800,
  },
  miniUnitChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.slate600,
  },
  miniUnitChipTextActive: {
    color: colors.white,
  },
  addMoreLineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    borderRadius: radius.md,
    gap: 6,
  },
  addMoreLineBtnText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '800',
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  modalBtn: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  cancelBtn: {
    backgroundColor: colors.slate100,
  },
  cancelBtnText: {
    ...typography.title3,
    color: colors.slate700,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    ...shadows.subtle,
  },
  saveBtnText: {
    ...typography.title3,
    color: colors.white,
  },
  fullPreviewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closePreviewBtn: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    padding: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 20,
  },
  fullPreviewImage: {
    width: '94%',
    height: '80%',
  },
});
