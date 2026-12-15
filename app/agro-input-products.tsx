import React, { useState, useEffect, useCallback } from 'react';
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
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { mastersApi } from '../src/api/masters';
import { AgroInputProduct } from '../src/types';
import { extractErrorMessage } from '../src/api/client';
import { useTranslation } from '../src/i18n/I18nContext';
import { ModernInput, EmptyState, KeyboardModalOverlay } from '../src/components/ui';

export default function AgroInputProductsScreen() {
  const { t } = useTranslation();
  const [products, setProducts] = useState<AgroInputProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const TYPE_OPTIONS = [
    { key: 'ALL', label: t('All') },
    { key: 'FERTILIZER', label: t('Fertilizers') },
    { key: 'PESTICIDE', label: t('Pesticides') },
    { key: 'SEED', label: t('Seeds') },
    { key: 'TOOL', label: t('Tools') },
    { key: 'OTHER', label: t('Other') },
  ];

  // Form Modals
  const [modalVisible, setModalVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AgroInputProduct | null>(null);

  // Form Fields
  const [type, setType] = useState('FERTILIZER');
  const [name, setName] = useState('');
  const [nameGu, setNameGu] = useState('');
  const [nameHi, setNameHi] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [formulation, setFormulation] = useState('');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);

  const fetchProducts = useCallback(async (showIndicator = true) => {
    if (showIndicator) setLoading(true);
    try {
      const data = await mastersApi.getInputProducts();
      setProducts(data);
    } catch (error) {
      console.error('Error fetching products:', error);
      Alert.alert(t('Error'), t('Failed to load input products.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useEffect(() => {
    fetchProducts(true);
  }, [fetchProducts]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchProducts(false);
  };

  const handleToggleStatus = async (product: AgroInputProduct) => {
    if (product.farm_group_id === null || product.farm_group_id === undefined) {
      Alert.alert(t('System Default'), t('System products cannot be edited.'));
      return;
    }
    try {
      await mastersApi.toggleInputProductStatus(product.id);
      fetchProducts(false);
    } catch (error) {
      console.error('Error toggling status:', error);
      Alert.alert(t('Error'), t('Failed to update status.'));
    }
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setType('FERTILIZER');
    setName('');
    setNameGu('');
    setNameHi('');
    setBrand('');
    setCategory('');
    setFormulation('');
    setNotes('');
    setIsActive(true);
    setModalVisible(true);
  };

  const openEditModal = (product: AgroInputProduct) => {
    if (product.farm_group_id === null || product.farm_group_id === undefined) {
      Alert.alert(t('System Default'), t('System products cannot be edited.'));
      return;
    }
    setEditingProduct(product);
    setType(product.type);
    setName(product.name);
    setNameGu(product.name_gu || '');
    setNameHi(product.name_hi || '');
    setBrand(product.brand || '');
    setCategory(product.category || '');
    setFormulation(product.formulation || '');
    setNotes(product.notes || '');
    setIsActive(product.is_active);
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !type) {
      Alert.alert(t('Validation Error'), t('Product name and type are required.'));
      return;
    }

    const payload = {
      type,
      name,
      name_gu: nameGu || null,
      name_hi: nameHi || null,
      brand: brand || null,
      category: category || null,
      formulation: formulation || null,
      is_active: isActive,
      notes: notes || null,
    };

    try {
      if (editingProduct) {
        await mastersApi.updateInputProduct(editingProduct.id, payload);
        Alert.alert(t('Success'), t('Product updated successfully.'));
      } else {
        await mastersApi.createInputProduct(payload);
        Alert.alert(t('Success'), t('Product added successfully.'));
      }
      setModalVisible(false);
      fetchProducts(false);
    } catch (error: any) {
      console.error('Error saving product:', error);
      const msg = extractErrorMessage(error, t('Failed to save product.'));
      Alert.alert(t('Error'), msg);
    }
  };

  // Filter products by search & type
  const filteredProducts = products.filter(product => {
    const q = search.toLowerCase();
    const matchesSearch =
      product.name.toLowerCase().includes(q) ||
      (product.brand && product.brand.toLowerCase().includes(q)) ||
      (product.category && product.category.toLowerCase().includes(q)) ||
      product.type.toLowerCase().includes(q);
    const matchesType = typeFilter === 'ALL' || product.type.toUpperCase() === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={20} color="#334155" />
          </TouchableOpacity>
          <View style={styles.headerTitleCol}>
            <Text style={styles.headerTitle}>{t('Agro Inputs')}</Text>
            <Text style={styles.headerSubtitle}>{t('Manage farm input masters')}</Text>
          </View>
        </View>
      </View>

      {/* Search and Type Filter Chips */}
      <View style={styles.searchSection}>
        <View style={styles.searchContainer}>
          <Ionicons name="search-outline" size={18} color="#94a3b8" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder={t('Search by name, brand or type...')}
            placeholderTextColor="#94a3b8"
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color="#94a3b8" />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScrollContent}>
          {TYPE_OPTIONS.map((opt) => {
            const isSelected = typeFilter === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.typeChip, isSelected && styles.typeChipActive]}
                onPress={() => setTypeFilter(opt.key)}
                activeOpacity={0.7}
              >
                <Text style={[styles.typeChipText, isSelected && styles.typeChipTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* List */}
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#166534" />
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.ulid}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#166534']} />}
          ListEmptyComponent={
            <EmptyState
              icon="cube-outline"
              title={search || typeFilter !== 'ALL' ? t('No Matching Products') : t('No Products Registered')}
              message={
                search || typeFilter !== 'ALL'
                  ? t('No products match your search query or type filter.')
                  : t('Register agro input products like fertilizers, seeds, and pesticides.')
              }
              actionLabel={!search && typeFilter === 'ALL' ? t('+ Add First Product') : undefined}
              onAction={openAddModal}
              secondaryActionLabel={search || typeFilter !== 'ALL' ? t('Clear Filters') : undefined}
              onSecondaryAction={() => {
                setSearch('');
                setTypeFilter('ALL');
              }}
            />
          }
          renderItem={({ item }) => (
            <View style={styles.prodCard}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.prodNameText}>{item.name}</Text>
                  {item.brand ? (
                    <Text style={styles.brandText}>{t('Brand')}: {item.brand}</Text>
                  ) : null}
                </View>
                
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {item.farm_group_id === null || item.farm_group_id === undefined ? (
                    <View style={[styles.statusPill, styles.systemPill]}>
                      <Ionicons name="shield-checkmark-outline" size={11} color="#0f766e" style={{ marginRight: 3 }} />
                      <Text style={[styles.statusPillText, { color: '#0f766e' }]}>{t('System')}</Text>
                    </View>
                  ) : (
                    <View style={[styles.statusPill, styles.customPill]}>
                      <Ionicons name="person-outline" size={11} color="#1e40af" style={{ marginRight: 3 }} />
                      <Text style={[styles.statusPillText, { color: '#1e40af' }]}>{t('Custom')}</Text>
                    </View>
                  )}

                  <View style={[styles.statusPill, item.is_active ? styles.statusPillActive : styles.statusPillInactive]}>
                    <View style={[styles.pillDot, { backgroundColor: item.is_active ? '#14815f' : '#64748b' }]} />
                    <Text style={[styles.statusPillText, { color: item.is_active ? '#14815f' : '#64748b' }]}>
                      {item.is_active ? t('Active') : t('Inactive')}
                    </Text>
                  </View>
                </View>
              </View>

              {item.notes ? (
                <Text style={styles.notesText}>{item.notes}</Text>
              ) : null}

              {/* Specs Grid */}
              <View style={styles.specsGrid}>
                <View style={styles.specCell}>
                  <Text style={styles.specLabel}>{t('CATEGORY')}</Text>
                  <Text style={styles.specValue}>{item.category || item.type || '-'}</Text>
                </View>
                <View style={styles.specDivider} />
                <View style={styles.specCell}>
                  <Text style={styles.specLabel}>{t('FORMULATION')}</Text>
                  <Text style={styles.specValue}>{item.formulation || '-'}</Text>
                </View>
              </View>

              {/* Locales Row if present */}
              {(item.name_gu || item.name_hi) ? (
                <View style={styles.localesRow}>
                  {item.name_gu ? (
                    <View style={styles.localeBlock}>
                      <Text style={styles.localeLabel}>{t('GUJARATI')}</Text>
                      <Text style={styles.localeValue}>{item.name_gu}</Text>
                    </View>
                  ) : null}
                  {item.name_hi ? (
                    <View style={styles.localeBlock}>
                      <Text style={styles.localeLabel}>{t('HINDI')}</Text>
                      <Text style={styles.localeValue}>{item.name_hi}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.cardFooter}>
                {item.farm_group_id === null || item.farm_group_id === undefined ? (
                  <View style={styles.systemLockRow}>
                    <Ionicons name="lock-closed-outline" size={13} color="#64748b" />
                    <Text style={styles.systemLockText}>{t('System Default')}</Text>
                  </View>
                ) : (
                  <>
                    <View style={styles.statusToggleRow}>
                      <Text style={styles.statusLabel}>{t('Active')}</Text>
                      <Switch
                        value={item.is_active}
                        onValueChange={() => handleToggleStatus(item)}
                        trackColor={{ false: '#cbd5e1', true: '#86efac' }}
                        thumbColor={item.is_active ? '#166534' : '#f1f5f9'}
                      />
                    </View>

                    <TouchableOpacity style={styles.editBtn} onPress={() => openEditModal(item)} activeOpacity={0.7}>
                      <Ionicons name="pencil-outline" size={15} color="#475569" />
                      <Text style={styles.editBtnText}>{t('Edit')}</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          )}
        />
      )}

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={openAddModal} activeOpacity={0.85}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Add/Edit Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardModalOverlay style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingProduct ? t('Edit Product') : t('Add Product')}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close-outline" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>{t('Product Type')}*</Text>
              <View style={styles.pickerContainer}>
                {['FERTILIZER', 'PESTICIDE', 'SEED', 'EQUIPMENT', 'OTHER'].map((tVal) => (
                  <TouchableOpacity
                    key={tVal}
                    style={[styles.pickerItem, type === tVal && styles.pickerItemActive]}
                    onPress={() => setType(tVal)}
                  >
                    <Text style={[styles.pickerItemText, type === tVal && styles.pickerItemTextActive]}>
                      {tVal}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <ModernInput
                label={t('Product Name')}
                required
                placeholder="e.g. Urea"
                value={name}
                onChangeText={setName}
                containerStyle={{ marginTop: 8 }}
              />

              <ModernInput
                label={t('Brand / Manufacturer')}
                placeholder="e.g. IFFCO"
                value={brand}
                onChangeText={setBrand}
                containerStyle={{ marginTop: 8 }}
              />

              <ModernInput
                label={t('Category')}
                placeholder="e.g. Nitrogenous"
                value={category}
                onChangeText={setCategory}
                containerStyle={{ marginTop: 8 }}
              />

              <ModernInput
                label={t('Formulation / Form')}
                placeholder="e.g. Granular, Liquid"
                value={formulation}
                onChangeText={setFormulation}
                containerStyle={{ marginTop: 8 }}
              />

              <ModernInput
                label={t('Notes')}
                placeholder="Specifications, instructions, or notes..."
                multiline
                numberOfLines={2}
                value={notes}
                onChangeText={setNotes}
                containerStyle={{ marginTop: 8 }}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity style={[styles.modalBtn, styles.cancelBtn]} onPress={() => setModalVisible(false)}>
                  <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.modalBtn, styles.saveBtn]} onPress={handleSave}>
                  <Text style={styles.saveBtnText}>{t('Save')}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardModalOverlay>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.02,
    lineHeight: 26,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 2,
  },
  searchSection: {
    backgroundColor: '#f8fafc',
    paddingVertical: 10,
    paddingHorizontal: 16,
    gap: 10,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
    height: 40,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
  },
  chipsScrollContent: {
    gap: 8,
    paddingVertical: 2,
  },
  typeChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  typeChipActive: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a',
  },
  typeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  typeChipTextActive: {
    color: '#ffffff',
  },
  listContent: {
    padding: 16,
    paddingBottom: 90,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 120,
  },
  emptyText: {
    marginTop: 10,
    fontSize: 14,
    color: '#64748b',
    fontWeight: '600',
  },
  prodCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  prodNameText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  brandText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 6,
  },
  statusPillActive: {
    backgroundColor: '#e7faf1',
  },
  statusPillInactive: {
    backgroundColor: '#f1f5f9',
  },
  systemPill: {
    backgroundColor: '#ecfeff',
  },
  customPill: {
    backgroundColor: '#eff6ff',
  },
  pillDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  notesText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 8,
    lineHeight: 18,
  },
  specsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 10,
    marginTop: 12,
  },
  specCell: {
    flex: 1,
  },
  specLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
  },
  specValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1e293b',
    marginTop: 2,
  },
  specDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 12,
  },
  localesRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },
  localeBlock: {
    flex: 1,
  },
  localeLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.5,
  },
  localeValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    marginTop: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 12,
    marginTop: 12,
  },
  statusToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginRight: 8,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginLeft: 4,
  },
  systemLockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  systemLockText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#22c55e',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalScroll: {
    paddingBottom: 24,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  textArea: {
    height: 80,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  pickerContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 4,
  },
  pickerItem: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    marginRight: 8,
    marginBottom: 8,
  },
  pickerItemActive: {
    backgroundColor: '#166534',
  },
  pickerItemText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  pickerItemTextActive: {
    color: '#ffffff',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
  },
  modalBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtn: {
    backgroundColor: '#f1f5f9',
    marginRight: 12,
  },
  cancelBtnText: {
    color: '#475569',
    fontWeight: '700',
  },
  saveBtn: {
    backgroundColor: '#166534',
  },
  saveBtnText: {
    color: '#ffffff',
    fontWeight: '700',
  },
});
