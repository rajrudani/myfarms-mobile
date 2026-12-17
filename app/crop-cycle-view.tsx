import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  RefreshControl,
  Platform,
  KeyboardAvoidingView,
  StatusBar,
  Image,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { cropCyclesApi } from '../src/api/cropCycles';
import { farmActivitiesApi } from '../src/api/farmActivities';
import { expensesApi } from '../src/api/expenses';
import { salesApi } from '../src/api/sales';
import { farmsApi } from '../src/api/farms';
import { mastersApi } from '../src/api/masters';
import {
  CropCycle,
  FarmActivity,
  FarmExpense,
  Sale,
  Farm,
  FarmActivityMaster,
  Crop,
  AgroInputProduct,
} from '../src/types';
import { extractErrorMessage, getBaseUrl } from '../src/api/client';
import { colors, radius, spacing, shadows } from '../src/theme/tokens';
import { QuickChipGroup, ChipOption, ModalSheet, ModernInput, SearchableSelect, ModernDatePicker, KeyboardModalOverlay } from '../src/components/ui';
import { useResponsive } from '../src/utils/responsive';
import { useTranslation } from '../src/i18n/I18nContext';
import { useToast } from '../src/context/ToastContext';

export const getAbsoluteImageUrl = (urlPath?: string | null) => {
  if (!urlPath) return undefined;
  if (urlPath.startsWith('http://') || urlPath.startsWith('https://')) {
    return urlPath;
  }
  const apiBase = getBaseUrl().replace('/api', '');
  return `${apiBase}${urlPath.startsWith('/') ? '' : '/'}${urlPath}`;
};

const AREA_UNIT_OPTIONS: ChipOption<string>[] = [
  { label: 'Acre', value: 'acre' },
  { label: 'Bigha', value: 'bigha' },
  { label: 'Hectare', value: 'hectare' },
  { label: 'Guntha', value: 'guntha' },
];

const EXPENSE_CATEGORIES = [
  'Seeds / Saplings',
  'Fertilizers',
  'Pesticides / Fungicides',
  'Labor / Wages',
  'Irrigation / Water',
  'Machinery / Tractor Rental',
  'Fuel / Electricity',
  'Packaging / Crates',
  'Transport / Freight',
  'Consulting / Inspection',
  'Other Operational',
];

const HARVEST_UNITS: ChipOption<string>[] = [
  { label: 'KG (kg)', value: 'kg' },
  { label: 'Quintal (q)', value: 'quintal' },
  { label: 'Ton (t)', value: 'ton' },
  { label: 'Piece (pc)', value: 'piece' },
];

const EXPENSE_PAYMENT_METHODS: ChipOption<string>[] = [
  { label: 'Cash', value: 'cash' },
  { label: 'UPI', value: 'upi' },
  { label: 'Bank Transfer', value: 'bank_transfer' },
  { label: 'Cheque', value: 'cheque' },
  { label: 'Other', value: 'other' },
];

const findFallbackMaster = (selectedName: string) => {
  if (!selectedName) return undefined;
  const normalized = selectedName.trim().toLowerCase();

  const nameMappings = [
    { key: 'f1', names: ['pesticide application', 'જંતુનાશક છંટકાવ', 'कीटनाशक छिड़काव'] },
    { key: 'f2', names: ['fertilizer application', 'ખાતર ઉપયોગ', 'उर्वरक अनुप्रयोग'] },
    { key: 'f3', names: ['harvesting/picking', 'કાપણી/તોડણી', 'कटाई/तोड़ाई'] },
    { key: 'f4', names: ['irrigation', 'સિંચાઈ', 'सिंचाई'] },
    { key: 'f5', names: ['sowing/planting', 'વાવેતર/રોપણ', 'बुवाई/रोपाई'] },
    { key: 'f6', names: ['other', 'અન્ય', 'अन्य'] },
  ];

  const matched = nameMappings.find((m) => m.names.includes(normalized));
  if (matched) {
    return fallbackActivityMasters.find((f) => f.id === matched.key);
  }
  return undefined;
};

const fallbackActivityMasters: FarmActivityMaster[] = [
  {
    id: 'f1',
    ulid: 'f1',
    name: 'Pesticide Application',
    is_active: true,
    fields: [
      { key: 'product_id', label: 'Pesticide', type: 'morph', required: true, morph: 'agro_input_products' },
      { key: 'quantity', label: 'Quantity', type: 'number', required: true, min: 0 },
      { key: 'quantity_unit', label: 'Unit', type: 'enum', required: true, options: { LITRE: 'Litre', ML: 'ML', KG: 'KG', GRAM: 'Gram' } },
    ],
  },
  {
    id: 'f2',
    ulid: 'f2',
    name: 'Fertilizer Application',
    is_active: true,
    fields: [
      { key: 'product_id', label: 'Fertilizer', type: 'morph', required: true, morph: 'agro_input_products' },
      { key: 'quantity', label: 'Quantity', type: 'number', required: true, min: 0 },
      { key: 'quantity_unit', label: 'Unit', type: 'enum', required: true, options: { KG: 'KG', GRAM: 'Gram', BAGS: 'Bags' } },
    ],
  },
  {
    id: 'f3',
    ulid: 'f3',
    name: 'Harvesting/Picking',
    is_active: true,
    fields: [
      { key: 'quantity', label: 'Quantity', type: 'number', required: true, min: 0 },
      { key: 'quantity_unit', label: 'Unit', type: 'enum', required: true, options: { KG: 'KG', TONS: 'Tons', BAGS: 'Bags', QUINTAL: 'Quintal' } },
    ],
  },
  {
    id: 'f4',
    ulid: 'f4',
    name: 'Irrigation',
    is_active: true,
    fields: [
      { key: 'duration_hours', label: 'Duration (Hours)', type: 'decimal', required: false, min: 0 },
    ],
  },
  {
    id: 'f5',
    ulid: 'f5',
    name: 'Sowing/Planting',
    is_active: true,
    fields: [
      { key: 'quantity', label: 'Quantity', type: 'number', required: true, min: 0 },
      { key: 'quantity_unit', label: 'Unit', type: 'enum', required: true, options: { KG: 'KG', GRAM: 'Gram', SEEDLINGS: 'Seedlings' } },
    ],
  },
];

const getNormalizedOptions = (opts: any): { key: string; label: string }[] => {
  if (!opts) return [];
  if (Array.isArray(opts)) {
    return opts.map((item: any) => {
      if (typeof item === 'string') return { key: item, label: item };
      return { key: item.key || item.value || '', label: item.label || item.value || '' };
    });
  }
  if (typeof opts === 'object') {
    return Object.entries(opts).map(([k, v]) => ({
      key: k,
      label: typeof v === 'string' ? v : (v as any)?.label || k,
    }));
  }
  return [];
};

export default function CropCycleViewScreen() {
  const params = useLocalSearchParams();
  const cycleIdentifier = (params.cycle_ulid as string) || (params.ulid as string) || (params.cycle_id as string) || (params.id as string);
  const { containerMaxWidth, isTablet } = useResponsive();
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [cycle, setCycle] = useState<CropCycle | null>(null);
  const [farm, setFarm] = useState<Farm | null>(null);
  const [activities, setActivities] = useState<FarmActivity[]>([]);
  const [expenses, setExpenses] = useState<FarmExpense[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [activityMasters, setActivityMasters] = useState<FarmActivityMaster[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [imageError, setImageError] = useState(false);

  // Pagination states (5 records per page, server-side)
  const PER_PAGE = 5;
  const [activityPage, setActivityPage] = useState(1);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activityTotalPages, setActivityTotalPages] = useState(1);
  const [loadingActivities, setLoadingActivities] = useState(false);

  const [expensePage, setExpensePage] = useState(1);
  const [expenseTotal, setExpenseTotal] = useState(0);
  const [expenseTotalPages, setExpenseTotalPages] = useState(1);
  const [loadingExpenses, setLoadingExpenses] = useState(false);

  const [salePage, setSalePage] = useState(1);
  const [saleTotal, setSaleTotal] = useState(0);
  const [saleTotalPages, setSaleTotalPages] = useState(1);
  const [loadingSales, setLoadingSales] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals state
  const [editCycleModalVisible, setEditCycleModalVisible] = useState(false);
  const [harvestModalVisible, setHarvestModalVisible] = useState(false);
  const [editNotesModalVisible, setEditNotesModalVisible] = useState(false);
  const [addActivityModalVisible, setAddActivityModalVisible] = useState(false);
  const [addExpenseModalVisible, setAddExpenseModalVisible] = useState(false);

  // Option lists with translations
  const areaUnitOptions: ChipOption<string>[] = useMemo(() => [
    { label: t('Acre'), value: 'acre' },
    { label: t('Bigha'), value: 'bigha' },
    { label: t('Hectare'), value: 'hectare' },
    { label: t('Guntha'), value: 'guntha' },
  ], [t]);

  const harvestUnitOptions: ChipOption<string>[] = useMemo(() => [
    { label: t('KG (kg)'), value: 'kg' },
    { label: t('Quintal (q)'), value: 'quintal' },
    { label: t('Ton (t)'), value: 'ton' },
    { label: t('Piece (pc)'), value: 'piece' },
  ], [t]);

  const expensePaymentMethodOptions: ChipOption<string>[] = useMemo(() => [
    { label: t('Cash'), value: 'cash' },
    { label: t('UPI'), value: 'upi' },
    { label: t('Bank Transfer'), value: 'bank_transfer' },
    { label: t('Cheque'), value: 'cheque' },
    { label: t('Other'), value: 'other' },
  ], [t]);

  // Edit Cycle form state
  const [farmsList, setFarmsList] = useState<Farm[]>([]);
  const [allCycles, setAllCycles] = useState<CropCycle[]>([]);
  const [editFarmId, setEditFarmId] = useState('');
  const [editCropId, setEditCropId] = useState('');
  const [editCropType, setEditCropType] = useState('');
  const [editAllocatedArea, setEditAllocatedArea] = useState('');
  const [editAllocatedAreaUnit, setEditAllocatedAreaUnit] = useState('acre');
  const [editSeasonName, setEditSeasonName] = useState('');
  const [editStartedOn, setEditStartedOn] = useState('');
  const [editExpectedHarvestOn, setEditExpectedHarvestOn] = useState('');
  const [editCycleNotes, setEditCycleNotes] = useState('');

  const editFarmAreaInfo = useMemo(() => {
    if (!editFarmId) return null;
    const targetFarm = farmsList.find(
      (f) => f.ulid === editFarmId || f.id?.toString() === editFarmId.toString()
    );
    if (!targetFarm) return null;
    const farmTotal = parseFloat(String(targetFarm.area || 0));
    const excludeId = cycle?.id || cycle?.ulid;
    const activeCyclesArea = allCycles
      .filter((c) => {
        const matchesFarm =
          c.farm_id?.toString() === targetFarm.id?.toString() ||
          (targetFarm.ulid && c.farm_id === targetFarm.ulid);
        const notExcluded = !excludeId || (c.id !== excludeId && c.ulid !== excludeId);
        return matchesFarm && c.status?.toUpperCase() === 'ACTIVE' && notExcluded;
      })
      .reduce((sum, c) => sum + (parseFloat(String(c.allocated_area)) || 0), 0);
    const remaining = Math.max(0, farmTotal - activeCyclesArea);
    return {
      total: farmTotal,
      remaining: Math.round(remaining * 100) / 100,
      unit: targetFarm.area_unit,
      name: targetFarm.name,
    };
  }, [editFarmId, farmsList, allCycles, cycle?.id, cycle?.ulid]);
  const [updatingCycle, setUpdatingCycle] = useState(false);

  // Harvest form state
  const [harvestIsHarvested, setHarvestIsHarvested] = useState(true);
  const [createNextCycle, setCreateNextCycle] = useState(false);
  const [harvestDate, setHarvestDate] = useState('');
  const [harvestAmount, setHarvestAmount] = useState('');
  const [harvestUnit, setHarvestUnit] = useState('kg');
  const [savingHarvest, setSavingHarvest] = useState(false);

  // Notes form state
  const [notesText, setNotesText] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  // Quick Add Activity form state
  const [selectedActivityMasterId, setSelectedActivityMasterId] = useState<string | number>('');
  const [activityDate, setActivityDate] = useState('');
  const [activityNotes, setActivityNotes] = useState('');
  const [inputProductsList, setInputProductsList] = useState<AgroInputProduct[]>([]);
  const [activityFieldsValues, setActivityFieldsValues] = useState<Record<string, any>>({});
  const [activityErrors, setActivityErrors] = useState<Record<string, string>>({});
  const [showFieldDropdowns, setShowFieldDropdowns] = useState<Record<string, boolean>>({});
  const [customProductNames, setCustomProductNames] = useState<Record<string, string>>({});
  const [savingActivity, setSavingActivity] = useState(false);

  // Quick Add Expense form state
  const [expenseCategory, setExpenseCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [expenseIsPaid, setExpenseIsPaid] = useState(true);
  const [expensePaymentMethod, setExpensePaymentMethod] = useState('cash');
  const [expenseNotes, setExpenseNotes] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);

  const handleSelectActivityMaster = (masterId: string | number) => {
    setSelectedActivityMasterId(masterId);
    const m = (activityMasters.length > 0 ? activityMasters : fallbackActivityMasters).find(
      (act) => act.id.toString() === masterId.toString()
    );
    const initialVals: Record<string, any> = {};
    let fields = m?.fields || [];
    if (fields.length === 0 && m) {
      const fallback = findFallbackMaster(m.name);
      if (fallback) {
        fields = fallback.fields || [];
      }
    }
    fields.forEach((f: any) => {
      if (f.default !== undefined) {
        initialVals[f.key] = f.default;
      } else if (f.type === 'boolean') {
        initialVals[f.key] = false;
      }
    });
    setActivityFieldsValues(initialVals);
    setActivityErrors({});
  };

  const fetchCycleData = useCallback(async () => {
    if (!cycleIdentifier) return;
    try {
      const cycleData = await cropCyclesApi.getById(cycleIdentifier);
      setCycle(cycleData);

      // Populate edit states
      setEditFarmId(cycleData.farm_id?.toString() || cycleData.farm?.id?.toString() || '');
      setEditCropId(cycleData.crop_id?.toString() || (cycleData as any)?.crop?.id?.toString() || '');
      setEditCropType(cycleData.crop_type || '');
      setEditAllocatedArea(cycleData.allocated_area?.toString() || '');
      setEditAllocatedAreaUnit(cycleData.allocated_area_unit || 'acre');
      setEditSeasonName(cycleData.season_name || '');
      setEditStartedOn(cycleData.started_on ? cycleData.started_on.split('T')[0] : '');
      setEditExpectedHarvestOn(cycleData.expected_harvest_on ? cycleData.expected_harvest_on.split('T')[0] : '');
      setEditCycleNotes(cycleData.notes || '');
      setHarvestIsHarvested(cycleData.status?.toUpperCase() === 'HARVESTED');
      setCreateNextCycle(false);
      setHarvestDate(cycleData.actual_harvest_on ? cycleData.actual_harvest_on.split('T')[0] : new Date().toISOString().split('T')[0]);
      setHarvestAmount(cycleData.harvest_amount?.toString() || '');
      setHarvestUnit((cycleData.harvest_unit || 'kg').toLowerCase());
      setNotesText(cycleData.notes || '');

      const dbCycleId = cycleData.id || cycleIdentifier;

      // Fetch related data in parallel - load only first page (5 records) on initial opening
      const [actsRes, expsRes, slsRes, farmData, allFarmsData, allActiveCycles, masters, cropsData, inputProds] = await Promise.all([
        farmActivitiesApi.getPaginated({ crop_cycle_id: dbCycleId, page: 1, per_page: PER_PAGE }).catch(() => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: PER_PAGE, total: 0 } } as any)),
        expensesApi.getPaginated({ crop_cycle_id: dbCycleId, page: 1, per_page: PER_PAGE }).catch(() => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: PER_PAGE, total: 0 } } as any)),
        salesApi.getSalesPaginated({ crop_cycle_id: dbCycleId, page: 1, per_page: PER_PAGE }).catch(() => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: PER_PAGE, total: 0 } } as any)),
        cycleData.farm_id ? farmsApi.getById(cycleData.farm_id).catch(() => null) : Promise.resolve(null),
        farmsApi.getAll().catch(() => []),
        cropCyclesApi.getAll({ status: 'ACTIVE' }).catch(() => []),
        mastersApi.getActivities().catch(() => []),
        mastersApi.getCrops().catch(() => []),
        mastersApi.getInputProducts({ status: 'active' }).catch(() => []),
      ]);

      setActivities(actsRes.data || []);
      setActivityPage(1);
      setActivityTotal(actsRes.meta?.total ?? (actsRes.data?.length || 0));
      setActivityTotalPages(actsRes.meta?.last_page || Math.max(1, Math.ceil((actsRes.meta?.total ?? actsRes.data?.length ?? 0) / PER_PAGE)));

      setExpenses(expsRes.data || []);
      setExpensePage(1);
      setExpenseTotal(expsRes.meta?.total ?? (expsRes.data?.length || 0));
      setExpenseTotalPages(expsRes.meta?.last_page || Math.max(1, Math.ceil((expsRes.meta?.total ?? expsRes.data?.length ?? 0) / PER_PAGE)));

      setSales(slsRes.data || []);
      setSalePage(1);
      setSaleTotal(slsRes.meta?.total ?? (slsRes.data?.length || 0));
      setSaleTotalPages(slsRes.meta?.last_page || Math.max(1, Math.ceil((slsRes.meta?.total ?? slsRes.data?.length ?? 0) / PER_PAGE)));

      if (farmData) setFarm(farmData);
      setFarmsList(allFarmsData.filter((f: Farm) => f.is_active !== false));
      setAllCycles(allActiveCycles || []);
      const effectiveMasters = masters.length > 0 ? masters : fallbackActivityMasters;
      setActivityMasters(effectiveMasters);
      setCrops(cropsData);
      const matchedCrop = (cycleData as any).crop || cropsData.find(
        (c: Crop) => c.id?.toString() === cycleData.crop_id?.toString() || c.ulid === cycleData.crop_id
      );
      if (cycleData.status?.toUpperCase() !== 'HARVESTED' && matchedCrop?.is_perennial) {
        setCreateNextCycle(true);
      }
      setInputProductsList(inputProds);
      if (effectiveMasters.length > 0 && !selectedActivityMasterId) {
        setSelectedActivityMasterId(effectiveMasters[0].id);
      }
    } catch (error) {
      console.error('Error fetching crop cycle data:', error);
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to fetch crop cycle details.')));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cycleIdentifier, selectedActivityMasterId, t]);

  useEffect(() => {
    fetchCycleData();
  }, [fetchCycleData]);

  useFocusEffect(
    useCallback(() => {
      fetchCycleData();
    }, [fetchCycleData])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    fetchCycleData();
  };

  const fetchActivitiesPage = useCallback(async (pageNum: number) => {
    const dbCycleId = cycle?.id || cycleIdentifier;
    if (!dbCycleId) return;
    setLoadingActivities(true);
    try {
      const res = await farmActivitiesApi.getPaginated({
        crop_cycle_id: dbCycleId,
        page: pageNum,
        per_page: PER_PAGE,
      });
      setActivities(res.data || []);
      setActivityPage(res.meta?.current_page || pageNum);
      setActivityTotal(res.meta?.total ?? (res.data?.length || 0));
      setActivityTotalPages(res.meta?.last_page || Math.max(1, Math.ceil((res.meta?.total ?? res.data?.length ?? 0) / PER_PAGE)));
    } catch (err) {
      console.error('Error fetching paginated activities:', err);
    } finally {
      setLoadingActivities(false);
    }
  }, [cycle?.id, cycleIdentifier]);

  const fetchExpensesPage = useCallback(async (pageNum: number) => {
    const dbCycleId = cycle?.id || cycleIdentifier;
    if (!dbCycleId) return;
    setLoadingExpenses(true);
    try {
      const res = await expensesApi.getPaginated({
        crop_cycle_id: dbCycleId,
        page: pageNum,
        per_page: PER_PAGE,
      });
      setExpenses(res.data || []);
      setExpensePage(res.meta?.current_page || pageNum);
      setExpenseTotal(res.meta?.total ?? (res.data?.length || 0));
      setExpenseTotalPages(res.meta?.last_page || Math.max(1, Math.ceil((res.meta?.total ?? res.data?.length ?? 0) / PER_PAGE)));
    } catch (err) {
      console.error('Error fetching paginated expenses:', err);
    } finally {
      setLoadingExpenses(false);
    }
  }, [cycle?.id, cycleIdentifier]);

  const fetchSalesPage = useCallback(async (pageNum: number) => {
    const dbCycleId = cycle?.id || cycleIdentifier;
    if (!dbCycleId) return;
    setLoadingSales(true);
    try {
      const res = await salesApi.getSalesPaginated({
        crop_cycle_id: dbCycleId,
        page: pageNum,
        per_page: PER_PAGE,
      });
      setSales(res.data || []);
      setSalePage(res.meta?.current_page || pageNum);
      setSaleTotal(res.meta?.total ?? (res.data?.length || 0));
      setSaleTotalPages(res.meta?.last_page || Math.max(1, Math.ceil((res.meta?.total ?? res.data?.length ?? 0) / PER_PAGE)));
    } catch (err) {
      console.error('Error fetching paginated sales:', err);
    } finally {
      setLoadingSales(false);
    }
  }, [cycle?.id, cycleIdentifier]);

  const renderPagination = (
    currentPage: number,
    totalPages: number,
    totalItems: number,
    onPageChange: (p: number) => void,
    isBusy?: boolean
  ) => {
    if (totalItems <= PER_PAGE) return null;
    const startItem = (currentPage - 1) * PER_PAGE + 1;
    const endItem = Math.min(currentPage * PER_PAGE, totalItems);

    const startPage = Math.max(1, Math.min(currentPage - 1, totalPages - 2));
    const endPage = Math.min(totalPages, Math.max(startPage + 2, 1));
    const pages: number[] = [];
    for (let p = startPage; p <= endPage; p++) {
      pages.push(p);
    }

    return (
      <View style={styles.paginationWrap}>
        <View style={styles.paginationRow}>
          <TouchableOpacity
            style={[styles.pageBtn, (currentPage <= 1 || isBusy) && styles.pageBtnDisabled]}
            disabled={currentPage <= 1 || isBusy}
            onPress={() => onPageChange(currentPage - 1)}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-back" size={14} color={currentPage <= 1 || isBusy ? '#cbd5e1' : '#1e293b'} />
          </TouchableOpacity>

          {pages.map((p) => (
            <TouchableOpacity
              key={p}
              style={[styles.pageBtn, currentPage === p && styles.pageBtnActive]}
              disabled={isBusy}
              onPress={() => onPageChange(p)}
              activeOpacity={0.7}
            >
              <Text style={[styles.pageBtnText, currentPage === p && styles.pageBtnTextActive]}>
                {p}
              </Text>
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={[styles.pageBtn, (currentPage >= totalPages || isBusy) && styles.pageBtnDisabled]}
            disabled={currentPage >= totalPages || isBusy}
            onPress={() => onPageChange(currentPage + 1)}
            activeOpacity={0.7}
          >
            <Ionicons name="chevron-forward" size={14} color={currentPage >= totalPages || isBusy ? '#cbd5e1' : '#1e293b'} />
          </TouchableOpacity>

          {isBusy && (
            <ActivityIndicator size="small" color="#16a34a" style={{ marginLeft: 6 }} />
          )}
        </View>

        <Text style={styles.paginationMeta}>
          {t('Showing %{from}-%{to} of %{total}', { from: startItem, to: endItem, total: totalItems })}
        </Text>
      </View>
    );
  };

  const isHarvested = useMemo(() => {
    if (!cycle?.status) return false;
    const s = cycle.status.toUpperCase();
    return s === 'HARVESTED' || s === 'COMPLETED';
  }, [cycle?.status]);

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const formatCurrency = (val: number | string) => {
    const num = typeof val === 'number' ? val : parseFloat(val || '0');
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(isNaN(num) ? 0 : num);
  };

  const totalExpenseSum = useMemo(() => {
    return expenses.reduce((acc, curr) => acc + (parseFloat(curr.amount as string) || 0), 0);
  }, [expenses]);

  const totalGrossSales = useMemo(() => {
    return sales.reduce((acc, curr) => acc + (parseFloat(curr.gross_total as unknown as string) || 0), 0);
  }, [sales]);

  const totalFinalSales = useMemo(() => {
    return sales.reduce((acc, curr) => acc + (parseFloat(curr.final_amount as unknown as string) || 0), 0);
  }, [sales]);

  const progressPercent = useMemo(() => {
    if (!cycle?.started_on) return null;
    const start = new Date(cycle.started_on).getTime();
    const target = cycle.actual_harvest_on
      ? new Date(cycle.actual_harvest_on).getTime()
      : cycle.expected_harvest_on
      ? new Date(cycle.expected_harvest_on).getTime()
      : 0;

    if (!target || target <= start) return null;
    const now = Date.now();
    const progress = Math.min(100, Math.max(0, Math.round(((now - start) / (target - start)) * 100)));
    return progress;
  }, [cycle?.started_on, cycle?.expected_harvest_on, cycle?.actual_harvest_on]);

  // Handle Edit Cycle
  const handleSaveCycle = async () => {
    if (!cycleIdentifier || !cycle) return;
    if (!editCropId) {
      Alert.alert(t('Validation Error'), t('Please select a crop.'));
      return;
    }
    if (!editAllocatedArea.trim() || isNaN(Number(editAllocatedArea)) || Number(editAllocatedArea) <= 0) {
      Alert.alert(t('Validation Error'), t('Allocated area must be a valid positive number.'));
      return;
    }

    setUpdatingCycle(true);
    try {
      const selectedCropObj = crops.find(
        (c) => c.id?.toString() === editCropId || c.ulid?.toString() === editCropId
      );
      const payload: CropCycle = {
        ...cycle,
        farm_id: editFarmId || cycle.farm_id,
        crop_id: editCropId || cycle.crop_id,
        crop_name: selectedCropObj?.name || cycle.crop_name,
        crop_type: editCropType,
        allocated_area: parseFloat(editAllocatedArea),
        allocated_area_unit: editAllocatedAreaUnit,
        season_name: editSeasonName,
        started_on: editStartedOn || cycle.started_on,
        expected_harvest_on: editExpectedHarvestOn || cycle.expected_harvest_on,
        notes: editCycleNotes,
      };

      const updated = await cropCyclesApi.update(cycleIdentifier, payload);
      setCycle(updated);
      setEditCycleModalVisible(false);
      showToast(t('Crop cycle updated successfully!'), 'success');
      fetchCycleData();
    } catch (error) {
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to update crop cycle.')));
    } finally {
      setUpdatingCycle(false);
    }
  };

  // Handle Harvest Crop
  const handleSaveHarvest = async () => {
    if (!cycleIdentifier || !cycle) return;
    if (harvestIsHarvested && !harvestDate.trim()) {
      Alert.alert(t('Validation Error'), t('Actual harvest date is required.'));
      return;
    }

    setSavingHarvest(true);
    try {
      const payload: CropCycle = {
        ...cycle,
        status: (harvestIsHarvested ? 'harvested' : 'active') as any,
        actual_harvest_on: harvestIsHarvested ? harvestDate : undefined,
        harvest_amount: harvestIsHarvested && harvestAmount ? parseFloat(harvestAmount) : undefined,
        harvest_unit: harvestIsHarvested ? (harvestUnit || 'kg') : undefined,
        create_next_cycle: harvestIsHarvested ? createNextCycle : false,
      };

      const updated = await cropCyclesApi.update(cycleIdentifier, payload);
      setCycle(updated);
      setHarvestModalVisible(false);
      showToast(
        harvestIsHarvested
          ? (createNextCycle ? t('Harvest saved and next cycle created!') : t('Harvest record saved successfully!'))
          : t('Cycle moved back to Active status!'),
        'success'
      );
      fetchCycleData();
    } catch (error) {
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to save harvest.')));
    } finally {
      setSavingHarvest(false);
    }
  };

  // Handle Save Notes
  const handleSaveNotes = async () => {
    if (!cycleIdentifier || !cycle) return;
    setSavingNotes(true);
    try {
      const payload: CropCycle = {
        ...cycle,
        notes: notesText,
      };

      const updated = await cropCyclesApi.update(cycleIdentifier, payload);
      setCycle(updated);
      setEditNotesModalVisible(false);
      showToast(t('Field notes updated.'), 'success');
    } catch (error) {
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to save notes.')));
    } finally {
      setSavingNotes(false);
    }
  };

  // Quick Add Activity
  const handleCreateActivity = async () => {
    if (!cycle?.farm_id || !selectedActivityMasterId) {
      Alert.alert(t('Validation Error'), t('Please select an activity master.'));
      return;
    }

    const selectedMaster = activityMasters.find(
      (m) => m.id.toString() === selectedActivityMasterId.toString()
    );
    let fields = selectedMaster?.fields || [];
    if (fields.length === 0 && selectedMaster) {
      const fallback = findFallbackMaster(selectedMaster.name);
      if (fallback) {
        fields = fallback.fields || [];
      }
    }

    // Validate dynamic fields
    const errors: Record<string, string> = {};
    let hasError = false;
    fields.forEach((f: any) => {
      const val = activityFieldsValues[f.key];
      if (f.required && (val === undefined || val === null || val === '')) {
        errors[f.key] = t('%{label} is required.', { label: f.label });
        hasError = true;
      }
      if (val === 'new' && (!customProductNames[f.key] || !customProductNames[f.key].trim())) {
        errors[f.key] = t('Please enter custom %{label} name.', { label: f.label });
        hasError = true;
      }
    });

    if (hasError) {
      setActivityErrors(errors);
      return;
    }

    setSavingActivity(true);
    try {
      const updatedFieldsValues = { ...activityFieldsValues };
      for (const f of fields) {
        if (f.type === 'morph' && updatedFieldsValues[f.key] === 'new') {
          const customName = customProductNames[f.key];
          if (customName && customName.trim()) {
            const newProduct = await mastersApi.createInputProduct({
              name: customName.trim(),
              is_active: true,
            });
            setInputProductsList((prev) => [...prev, newProduct]);
            updatedFieldsValues[f.key] = newProduct.id;
          }
        }
      }

      await farmActivitiesApi.create({
        farm_id: cycle.farm_id,
        crop_cycle_id: cycle.id || cycleIdentifier,
        farm_activity_master_id: selectedActivityMasterId,
        date: activityDate || new Date().toISOString().split('T')[0],
        activity_type: selectedMaster?.name || 'General',
        status: activityDate && new Date(activityDate) > new Date() ? 'scheduled' : 'completed',
        notes: activityNotes || undefined,
        details_json: Object.keys(updatedFieldsValues).length > 0 ? updatedFieldsValues : undefined,
      });

      setAddActivityModalVisible(false);
      setActivityNotes('');
      setActivityFieldsValues({});
      setCustomProductNames({});
      showToast(t('Activity added successfully!'), 'success');
      fetchActivitiesPage(1);
    } catch (error) {
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to create activity.')));
    } finally {
      setSavingActivity(false);
    }
  };

  // Quick Add Expense
  const handleCreateExpense = async () => {
    if (!cycle?.farm_id || !expenseAmount.trim()) {
      Alert.alert(t('Validation Error'), t('Please enter a valid expense amount.'));
      return;
    }

    setSavingExpense(true);
    try {
      await expensesApi.create({
        farm_id: cycle.farm_id,
        crop_cycle_id: cycle.id || cycleIdentifier,
        expense_category: expenseCategory,
        amount: parseFloat(expenseAmount),
        date: expenseDate || new Date().toISOString().split('T')[0],
        payment_method: expenseIsPaid ? (expensePaymentMethod || 'cash') : undefined,
        payment_status: expenseIsPaid ? 'PAID' : 'UNPAID',
        notes: expenseNotes || undefined,
      });

      setAddExpenseModalVisible(false);
      setExpenseAmount('');
      setExpenseNotes('');
      showToast(t('Expense logged successfully!'), 'success');
      fetchExpensesPage(1);
    } catch (error) {
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to log expense.')));
    } finally {
      setSavingExpense(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#16a34a" />
        <Text style={styles.loadingText}>{t('Loading crop cycle details...')}</Text>
      </View>
    );
  }

  const cropTitle = cycle?.crop_name || cycle?.crop_type || 'Crop Cycle';
  const matchedCrop = crops.find(
    (c) =>
      (cycle?.crop_id && (c.id === cycle.crop_id || c.ulid === (cycle.crop_id as any))) ||
      c.name?.toLowerCase() === cycle?.crop_name?.toLowerCase() ||
      c.name?.toLowerCase() === cycle?.crop_type?.toLowerCase()
  );
  const rawCropImage =
    cycle?.crop_details?.image_url ||
    (cycle as any)?.crop?.image_url ||
    (cycle as any)?.crop?.image_path ||
    matchedCrop?.image_url ||
    (matchedCrop as any)?.image_path;
  const cropImageUrl = getAbsoluteImageUrl(rawCropImage);
  const farmName = farm?.name || cycle?.farm?.name || (cycle as any)?.farm_name || '-';
  const farmLocation = farm?.location || 'Location not set';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#f8fafc" />

      <View style={[styles.mainWrapper, { maxWidth: containerMaxWidth }]}>
        {/* Top Sticky Bar */}
        <View style={styles.topStickyBar}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => router.back()}
            activeOpacity={0.7}
            accessibilityLabel={t('Back')}
          >
            <Ionicons name="arrow-back" size={20} color="#166534" />
          </TouchableOpacity>

          <Text style={styles.topBarTitle}>{t('Crop Cycle')}</Text>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setEditCycleModalVisible(true)}
            activeOpacity={0.7}
            accessibilityLabel={t('Edit Crop Cycle')}
          >
            <Ionicons name="create-outline" size={20} color="#166534" />
          </TouchableOpacity>
        </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={['#16a34a']}
            tintColor="#16a34a"
          />
        }
      >
        {/* 1. Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroHead}>
            <View style={styles.heroLeft}>
              <View style={styles.heroImageWrap}>
                {cropImageUrl && !imageError ? (
                  <Image
                    source={{ uri: cropImageUrl }}
                    style={styles.heroImage}
                    resizeMode="cover"
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <Ionicons name="leaf" size={28} color="#166534" />
                )}
              </View>

              <View style={styles.heroTitleBlock}>
                <View style={styles.heroTitleRow}>
                  <Text style={styles.heroTitle}>{cropTitle}</Text>
                  {cycle?.crop_type && cycle.crop_type !== cropTitle ? (
                    <Text style={styles.heroType}>({cycle.crop_type})</Text>
                  ) : null}
                </View>

                {cycle?.season_name ? (
                  <View style={styles.seasonRow}>
                    <Ionicons name="flower-outline" size={13} color="#64748b" />
                    <Text style={styles.seasonText}>{cycle.season_name}</Text>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={[styles.statusPill, isHarvested && styles.statusPillHarvested]}>
              <Text style={[styles.statusPillText, isHarvested && styles.statusPillTextHarvested]}>
                {isHarvested ? t('HARVESTED') : t('ACTIVE')}
              </Text>
            </View>
          </View>

          {/* Area & Farm Stats Grid */}
          <View style={styles.statGrid}>
            <View style={styles.statCard}>
              <View style={styles.statIconWrap}>
                <Ionicons name="map-outline" size={16} color="#14532d" />
              </View>
              <View style={styles.statCopy}>
                <Text style={styles.statLabel}>{t('AREA')}</Text>
                <Text style={styles.statValue}>
                  {cycle?.allocated_area ? Number(cycle.allocated_area).toFixed(2) : '-'}
                </Text>
                <Text style={styles.statUnit}>
                  {cycle?.allocated_area_unit
                    ? t(cycle.allocated_area_unit.toLowerCase() === 'acre' ? 'Acre' : cycle.allocated_area_unit.toLowerCase() === 'bigha' ? 'Bigha' : cycle.allocated_area_unit.toLowerCase() === 'hectare' ? 'Hectare' : cycle.allocated_area_unit.toLowerCase() === 'guntha' ? 'Guntha' : cycle.allocated_area_unit)
                    : t('Acres')}
                </Text>
              </View>
            </View>

            <View style={styles.statCard}>
              <View style={styles.statIconWrap}>
                <Ionicons name="location-outline" size={16} color="#14532d" />
              </View>
              <View style={styles.statCopy}>
                <Text style={styles.statLabel}>{t('FARM')}</Text>
                <Text style={styles.statText} numberOfLines={1}>
                  {farmName}
                </Text>
                <Text style={styles.statSubtext} numberOfLines={1}>
                  {farmLocation === 'Location not set' ? t('Location not set') : farmLocation}
                </Text>
              </View>
            </View>
          </View>

          {/* Secondary Quick Actions */}
          <View style={styles.divider} />
          <View style={styles.quickActionsRow}>
            <TouchableOpacity
              style={styles.actionBtnActivity}
              onPress={() => {
                setActivityDate(new Date().toISOString().split('T')[0]);
                setAddActivityModalVisible(true);
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="clipboard-outline" size={16} color="#166534" />
              <Text style={styles.actionBtnActivityText}>{t('Add Activity')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtnExpense}
              onPress={() => {
                setExpenseDate(new Date().toISOString().split('T')[0]);
                setAddExpenseModalVisible(true);
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="cash-outline" size={16} color="#b45309" />
              <Text style={styles.actionBtnExpenseText}>{t('Add Expense')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Cycle Timeline Section */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeading}>
            <Ionicons name="calendar-outline" size={18} color="#14532d" />
            <Text style={styles.sectionTitle}>{t('Cycle Timeline')}</Text>
          </View>

          <View style={styles.timelineContainer}>
            {/* Started */}
            <View style={styles.timelineItem}>
              <View style={[styles.timelineDot, styles.timelineDotGreen]} />
              <View style={styles.timelineContent}>
                <Text style={[styles.timelineLabel, { color: '#166534' }]}>{t('STARTED')}</Text>
                <Text style={styles.timelineDate}>{formatDate(cycle?.started_on)}</Text>
              </View>
            </View>
            <View style={styles.timelineLine} />

            {/* Expected Harvest */}
            <View style={styles.timelineItem}>
              <View style={[styles.timelineDot, styles.timelineDotAmber]} />
              <View style={styles.timelineContent}>
                <Text style={[styles.timelineLabel, { color: '#b45309' }]}>{t('EXPECTED HARVEST')}</Text>
                <Text style={styles.timelineDate}>
                  {cycle?.expected_harvest_on ? formatDate(cycle.expected_harvest_on) : t('Not Set')}
                </Text>

                {progressPercent !== null && (
                  <View style={styles.progressBlock}>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
                    </View>
                    <Text style={styles.progressText}>
                      {isHarvested ? t('Harvest completed') : t('%{percent}% through cycle', { percent: progressPercent })}
                    </Text>
                  </View>
                )}
              </View>
            </View>
            <View style={styles.timelineLine} />

            {/* Actual Harvest */}
            <View style={styles.timelineItem}>
              <View
                style={[
                  styles.timelineDot,
                  cycle?.actual_harvest_on ? styles.timelineDotGreen : styles.timelineDotMuted,
                ]}
              />
              <View style={styles.timelineContent}>
                <Text
                  style={[
                    styles.timelineLabel,
                    { color: cycle?.actual_harvest_on ? '#166534' : '#9ca3af' },
                  ]}
                >
                  {t('ACTUAL HARVEST')}
                </Text>
                <Text
                  style={[
                    styles.timelineDate,
                    !cycle?.actual_harvest_on && { color: '#94a3b8', fontStyle: 'italic' },
                  ]}
                >
                  {cycle?.actual_harvest_on ? formatDate(cycle.actual_harvest_on) : t('Awaiting harvest log')}
                </Text>
                {cycle?.harvest_amount ? (
                  <Text style={styles.harvestYieldText}>
                    {t('Yield:')} {cycle.harvest_amount} {t(cycle.harvest_unit || 'KG')}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        </View>

        {/* 3. Field Notes Section */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeading}>
              <Ionicons name="document-text-outline" size={18} color="#14532d" />
              <Text style={styles.sectionTitle}>{t('Field Notes')}</Text>
            </View>

            <TouchableOpacity
              style={styles.pillActionBtn}
              onPress={() => setEditNotesModalVisible(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="pencil-outline" size={14} color="#166534" />
              <Text style={styles.pillActionBtnText}>{t('Edit Note')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.notesBox}>
            <Text style={[styles.notesText, !cycle?.notes && styles.notesTextEmpty]}>
              {cycle?.notes || t('No field notes added yet.')}
            </Text>
          </View>
        </View>

        {/* 4. Activities Section */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeading}>
              <Ionicons name="clipboard-outline" size={18} color="#14532d" />
              <Text style={styles.sectionTitle}>{t('Activities')}</Text>
            </View>

            <TouchableOpacity
              style={[styles.pillActionBtn, styles.pillActionBtnReport]}
              onPress={() => router.push('/reports')}
              activeOpacity={0.7}
            >
              <Ionicons name="bar-chart-outline" size={14} color="#166534" />
              <Text style={[styles.pillActionBtnText, { color: '#166534' }]}>{t('Report')}</Text>
            </TouchableOpacity>
          </View>

          {activities.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>{t('No activities logged for this crop cycle yet.')}</Text>
            </View>
          ) : (
            <View>
              <View style={styles.listBlock}>
                {activities.map((act, index) => (
                  <TouchableOpacity
                    key={act.ulid || act.id || index}
                    style={styles.activityItemCard}
                    activeOpacity={0.7}
                    onPress={() => router.push({
                      pathname: '/activity-view',
                      params: { activity_id: act.id?.toString(), activity_ulid: act.ulid },
                    })}
                  >
                    <View style={styles.activityHeadRow}>
                      <Text style={styles.activityName} numberOfLines={1}>
                        {act.farm_activity_master?.name || act.activity_type || t('Activity')}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={styles.activityStatusPill}>
                          <Text style={styles.activityStatusText}>
                            {t((act.status || 'Completed').toUpperCase())}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
                      </View>
                    </View>

                    <View style={styles.activityDateRow}>
                      <Ionicons name="calendar-outline" size={12} color="#166534" />
                      <Text style={styles.activityDateText}>{formatDate(act.date)}</Text>
                    </View>

                    {act.notes ? (
                      <Text style={styles.activityNotesText} numberOfLines={2}>
                        {act.notes}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
              {renderPagination(activityPage, activityTotalPages, activityTotal, fetchActivitiesPage, loadingActivities)}
            </View>
          )}
        </View>

        {/* 5. Expenses Section */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeading}>
              <Ionicons name="wallet-outline" size={18} color="#14532d" />
              <Text style={styles.sectionTitle}>{t('Expenses')}</Text>
            </View>

            <TouchableOpacity
              style={[styles.pillActionBtn, styles.pillActionBtnExpenseReport]}
              onPress={() => router.push('/reports')}
              activeOpacity={0.7}
            >
              <Ionicons name="bar-chart-outline" size={14} color="#b45309" />
              <Text style={[styles.pillActionBtnText, { color: '#b45309' }]}>{t('Report')}</Text>
            </TouchableOpacity>
          </View>

          {expenses.length > 0 && (
            <View style={styles.expenseSummaryBanner}>
              <View>
                <Text style={styles.summaryLabel}>{t('PAGE EXPENSES')}</Text>
                <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {formatCurrency(totalExpenseSum)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.summaryLabel}>{t('TOTAL RECORDS')}</Text>
                <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {expenseTotal}
                </Text>
              </View>
            </View>
          )}

          {expenses.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>{t('No expenses logged for this crop cycle yet.')}</Text>
            </View>
          ) : (
            <View>
              <View style={styles.listBlock}>
                {expenses.map((exp, index) => (
                  <TouchableOpacity
                    key={exp.ulid || exp.id || index}
                    style={styles.expenseItemCard}
                    activeOpacity={0.7}
                    onPress={() => router.push({
                      pathname: '/expense-view',
                      params: { expense_id: exp.id?.toString(), expense_ulid: exp.ulid },
                    })}
                  >
                    <View style={styles.expenseHeadRow}>
                      <Text style={styles.expenseCategory} numberOfLines={1}>
                        {exp.expense_name ? t(exp.expense_name) : (exp.expense_category ? t(exp.expense_category) : '')}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.expenseAmountText}>{formatCurrency(exp.amount)}</Text>
                        <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
                      </View>
                    </View>

                    <View style={styles.expenseMetaRow}>
                      <Text style={styles.expenseDateText}>{formatDate(exp.date)}</Text>
                      {exp.payment_method ? (
                        <Text style={styles.expenseMethodText}>• {t(exp.payment_method)}</Text>
                      ) : null}
                    </View>

                    {exp.notes ? (
                      <Text style={styles.expenseNotesText} numberOfLines={2}>
                        {exp.notes}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
              {renderPagination(expensePage, expenseTotalPages, expenseTotal, fetchExpensesPage, loadingExpenses)}
            </View>
          )}
        </View>

        {/* 6. Sales Section */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionHeading}>
              <Ionicons name="pricetag-outline" size={18} color="#14532d" />
              <Text style={styles.sectionTitle}>{t('Sales')}</Text>
            </View>

            <TouchableOpacity
              style={styles.pillActionBtn}
              onPress={() => router.push('/sales')}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={15} color="#166534" />
              <Text style={styles.pillActionBtnText}>{t('Add Sale')}</Text>
            </TouchableOpacity>
          </View>

          {sales.length > 0 && (
            <View style={styles.salesSummaryBanner}>
              <View>
                <Text style={[styles.summaryLabel, { color: '#15803d' }]}>{t('GROSS AMOUNT')}</Text>
                <Text style={[styles.summaryValue, { color: '#14532d' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {formatCurrency(totalGrossSales)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.summaryLabel, { color: '#15803d' }]}>{t('FINAL AMOUNT')}</Text>
                <Text style={[styles.summaryValue, { color: '#14532d' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {formatCurrency(totalFinalSales)}
                </Text>
              </View>
            </View>
          )}

          {sales.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>{t('No sales logged for this crop cycle yet.')}</Text>
            </View>
          ) : (
            <View>
              <View style={styles.listBlock}>
                {sales.map((sale, index) => (
                  <TouchableOpacity
                    key={sale.ulid || sale.id || index}
                    style={styles.saleItemCard}
                    activeOpacity={0.7}
                    onPress={() => router.push({
                      pathname: '/sale-view',
                      params: { sale_id: sale.id?.toString(), sale_ulid: sale.ulid },
                    })}
                  >
                    <View style={styles.saleHeadRow}>
                      <Text style={styles.saleBuyerName} numberOfLines={1}>
                        {sale.buyer_name || t('Buyer Sale')}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.saleFinalAmount}>+{formatCurrency(sale.final_amount ?? sale.gross_total)}</Text>
                        <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
                      </View>
                    </View>

                    <View style={styles.saleMetaRow}>
                      <Text style={styles.saleDateText}>{formatDate(sale.date)}</Text>
                      <Text style={styles.saleGrossText}>{t('Total:')} {formatCurrency(sale.gross_total)}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
              {renderPagination(salePage, saleTotalPages, saleTotal, fetchSalesPage, loadingSales)}
            </View>
          )}
        </View>

        {/* Non-sticky Footer Actions at the end of the page */}
        <View style={styles.footerActionsContainer}>
          <TouchableOpacity
            style={styles.footerEditBtn}
            onPress={() => setEditCycleModalVisible(true)}
            activeOpacity={0.8}
          >
            <Ionicons name="pencil-outline" size={17} color="#334155" />
            <Text style={styles.footerEditBtnText}>{t('Edit Cycle')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.footerHarvestBtn, isHarvested && styles.footerHarvestBtnDone]}
            onPress={() => {
              const matchedCrop = (cycle as any)?.crop || crops.find(
                (c) => c.id?.toString() === cycle?.crop_id?.toString() || c.ulid === cycle?.crop_id
              );
              setCreateNextCycle(!isHarvested && Boolean(matchedCrop?.is_perennial));
              setHarvestModalVisible(true);
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="checkmark-circle-outline" size={18} color="#ffffff" />
            <Text style={styles.footerHarvestBtnText}>
              {isHarvested ? t('Edit Harvest') : t('Harvest Crop')}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      </View>

      {/* MODAL 1: Edit Cycle */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={editCycleModalVisible}
        onRequestClose={() => setEditCycleModalVisible(false)}
      >
        <KeyboardModalOverlay style={styles.editModalOverlay}>
          <View style={styles.editModalContent}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 24 }}
            >
              <View style={styles.editModalHeaderRow}>
                <Text style={styles.editModalTitle}>{t('Edit Crop Cycle')}</Text>
                <TouchableOpacity onPress={() => setEditCycleModalVisible(false)}>
                  <Ionicons name="close" size={22} color={colors.slate600} />
                </TouchableOpacity>
              </View>

              <SearchableSelect
                label={t('Crop')}
                required
                placeholder={t('Select Crop')}
                searchPlaceholder={t('Search crops by name or category...')}
                items={crops.map((c) => ({
                  value: (c.id || c.ulid!).toString(),
                  label: c.name,
                  sublabel: c.category || undefined,
                  icon: 'leaf-outline',
                }))}
                value={editCropId || null}
                onSelect={(cid) => {
                  setEditCropId(cid);
                  const c = crops.find((crop) => (crop.id || crop.ulid!).toString() === cid);
                  if (c && !editSeasonName) {
                    const year = new Date(editStartedOn || Date.now()).getFullYear() || new Date().getFullYear();
                    const varText = editCropType.trim() ? ` ${editCropType.trim()}` : '';
                    setEditSeasonName(`${c.name}${varText} ${year}`);
                  }
                }}
                emptyMessage={t('No crops available. Create a crop in Masters first.')}
              />

              <ModernInput
                label={t('Variety / Crop Type (Optional)')}
                value={editCropType}
                onChangeText={(val) => {
                  setEditCropType(val);
                  const selCrop = crops.find(
                    (c) => c.id?.toString() === editCropId || c.ulid?.toString() === editCropId
                  );
                  if (selCrop && !editSeasonName) {
                    const year = new Date(editStartedOn || Date.now()).getFullYear() || new Date().getFullYear();
                    const varText = val.trim() ? ` ${val.trim()}` : '';
                    setEditSeasonName(`${selCrop.name}${varText} ${year}`);
                  }
                }}
                placeholder="e.g. Bhagwa, Kesar, Alphonso"
                placeholderTextColor={colors.slate400}
                containerStyle={{ marginTop: spacing.sm }}
              />

              <ModernInput
                label={t('Allocated Area')}
                required
                value={editAllocatedArea}
                onChangeText={setEditAllocatedArea}
                keyboardType="decimal-pad"
                suffix={editAllocatedAreaUnit}
                placeholder="e.g. 5.0"
                placeholderTextColor={colors.slate400}
                containerStyle={{ marginTop: spacing.sm }}
              />
              {editFarmAreaInfo && (
                <View style={styles.areaInfoBox}>
                  <Ionicons name="pie-chart-outline" size={14} color="#059669" />
                  <Text style={styles.areaInfoText}>
                    {t('Remaining on')} {editFarmAreaInfo.name}:{' '}
                    <Text style={{ fontWeight: '700' }}>
                      {editFarmAreaInfo.remaining} {editFarmAreaInfo.unit}
                    </Text>{' '}
                    ({t('Total')}: {editFarmAreaInfo.total} {editFarmAreaInfo.unit})
                  </Text>
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 10, marginTop: spacing.sm, marginBottom: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <ModernDatePicker
                    label={t('Start Date')}
                    required
                    value={editStartedOn}
                    onChange={setEditStartedOn}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ModernDatePicker
                    label={t('Expected Harvest Date')}
                    value={editExpectedHarvestOn}
                    onChange={setEditExpectedHarvestOn}
                    minDate={editStartedOn || undefined}
                  />
                </View>
              </View>

              <ModernInput
                label={t('Season / Cycle Name')}
                value={editSeasonName}
                onChangeText={setEditSeasonName}
                placeholder="e.g. Kharif 2026, Summer"
                placeholderTextColor={colors.slate400}
                containerStyle={{ marginBottom: spacing.sm }}
              />

              <ModernInput
                label={t('Notes')}
                placeholder="Any special remarks or sowing details..."
                value={editCycleNotes}
                onChangeText={setEditCycleNotes}
                multiline
                numberOfLines={3}
                containerStyle={{ marginBottom: spacing.sm }}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.cancelBtn]}
                  onPress={() => setEditCycleModalVisible(false)}
                  disabled={updatingCycle}
                  activeOpacity={0.7}
                >
                  <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalBtn, styles.saveBtn]}
                  onPress={handleSaveCycle}
                  disabled={updatingCycle}
                  activeOpacity={0.7}
                >
                  {updatingCycle ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.saveBtnText}>{t('Save Changes')}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardModalOverlay>
      </Modal>

      {/* MODAL 2: Harvest Crop */}
      <ModalSheet
        visible={harvestModalVisible}
        onClose={() => setHarvestModalVisible(false)}
        title={harvestIsHarvested ? t('Harvest Crop Cycle') : t('Update Cycle Status')}
        maxHeight="88%"
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Harvested Toggle */}
          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: spacing.sm }}>
              <Text style={styles.switchTitle}>{t('Harvested')}</Text>
              <Text style={styles.switchSubtitle}>
                {harvestIsHarvested
                  ? t('Turn off to move this cycle back to Active status')
                  : t('Turn on to mark this crop cycle as harvested')}
              </Text>
            </View>
            <Switch
              value={harvestIsHarvested}
              onValueChange={(val) => {
                setHarvestIsHarvested(val);
                if (val && !harvestDate) {
                  setHarvestDate(new Date().toISOString().split('T')[0]);
                }
              }}
              trackColor={{ false: colors.slate200, true: '#86efac' }}
              thumbColor={harvestIsHarvested ? colors.primary : colors.slate400}
            />
          </View>

          {harvestIsHarvested ? (
            <>
              {/* Create New Cycle Toggle (for Perennial crops like Mango, Lemon, etc.) */}
              <View style={[styles.switchRow, { marginTop: spacing.md }]}>
                <View style={{ flex: 1, paddingRight: spacing.sm }}>
                  <Text style={styles.switchTitle}>{t('Create New Cycle')}</Text>
                  <Text style={styles.switchSubtitle}>
                    {t('For perennial crops (mango, lemon, chikoo, etc.) where planting continues after each harvest')}
                  </Text>
                </View>
                <Switch
                  value={createNextCycle}
                  onValueChange={setCreateNextCycle}
                  trackColor={{ false: colors.slate200, true: '#86efac' }}
                  thumbColor={createNextCycle ? colors.primary : colors.slate400}
                />
              </View>

              <ModernDatePicker
                label={t('Actual Harvest Date')}
                required
                value={harvestDate}
                onChange={setHarvestDate}
                containerStyle={{ marginTop: spacing.md, marginBottom: spacing.md }}
              />

              <ModernInput
                label={t('Harvest Yield Amount')}
                value={harvestAmount}
                onChangeText={setHarvestAmount}
                keyboardType="decimal-pad"
                placeholder={t('e.g. 1200')}
                placeholderTextColor={colors.slate400}
                containerStyle={{ marginBottom: spacing.sm }}
              />

              <Text style={styles.inputLabel}>{t('Yield Unit')}</Text>
              <QuickChipGroup
                options={harvestUnitOptions}
                selectedValue={harvestUnit.toLowerCase()}
                onSelect={(val) => setHarvestUnit(val.toString())}
                size="sm"
              />
            </>
          ) : null}

          <View style={styles.modalActions}>
            <TouchableOpacity
              style={[styles.modalBtn, styles.cancelBtn]}
              onPress={() => setHarvestModalVisible(false)}
              disabled={savingHarvest}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalBtn, styles.saveBtn]}
              onPress={handleSaveHarvest}
              disabled={savingHarvest}
              activeOpacity={0.7}
            >
              {savingHarvest ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.saveBtnText}>
                  {harvestIsHarvested ? t('Save Harvest') : t('Move to Active')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </ModalSheet>

      {/* MODAL 3: Edit Field Notes */}
      <ModalSheet
        visible={editNotesModalVisible}
        onClose={() => setEditNotesModalVisible(false)}
        title={t('Field Notes')}
        maxHeight="60%"
      >
        <ModernInput
          label={t('Notes')}
          value={notesText}
          onChangeText={setNotesText}
          placeholder={t('Record crop observations, watering notes, soil remarks...')}
          placeholderTextColor={colors.slate400}
          multiline
          numberOfLines={5}
          containerStyle={{ marginBottom: spacing.md }}
        />

        <View style={styles.modalActions}>
          <TouchableOpacity
            style={[styles.modalBtn, styles.cancelBtn]}
            onPress={() => setEditNotesModalVisible(false)}
            disabled={savingNotes}
            activeOpacity={0.7}
          >
            <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modalBtn, styles.saveBtn]}
            onPress={handleSaveNotes}
            disabled={savingNotes}
            activeOpacity={0.7}
          >
            {savingNotes ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.saveBtnText}>{t('Save Note')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </ModalSheet>

      {/* MODAL 4: Quick Add Activity */}
      <ModalSheet
        visible={addActivityModalVisible}
        onClose={() => setAddActivityModalVisible(false)}
        title={t('Log Field Activity')}
        maxHeight="90%"
      >

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>{t('Select Activity Type *')}</Text>
              <View style={styles.chipSelectorWrap}>
                {activityMasters.map((master) => {
                  const isSel = selectedActivityMasterId?.toString() === master.id?.toString();
                  return (
                    <TouchableOpacity
                      key={master.id}
                      style={[styles.masterChip, isSel && styles.masterChipSelected]}
                      onPress={() => handleSelectActivityMaster(master.id)}
                    >
                      <Text
                        style={[styles.masterChipText, isSel && styles.masterChipTextSelected]}
                      >
                        {t(master.name)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Dynamic Master Fields Section */}
              {selectedActivityMasterId && (() => {
                const selectedMaster = activityMasters.find(
                  (m) => m.id.toString() === selectedActivityMasterId.toString()
                );
                if (!selectedMaster) return null;
                let fields = selectedMaster.fields || [];
                if (fields.length === 0) {
                  const fallback = findFallbackMaster(selectedMaster.name);
                  if (fallback) {
                    fields = fallback.fields || [];
                  }
                }
                if (fields.length === 0) return null;

                return (
                  <View style={styles.dynamicFieldsCard}>
                    <View style={styles.dynamicFieldsHeader}>
                      <Ionicons name="options-outline" size={16} color={colors.slate700} style={{ marginRight: 6 }} />
                      <Text style={styles.dynamicFieldsTitle}>
                        {t('%{name} Details', { name: t(selectedMaster.name) })}
                      </Text>
                    </View>

                    {fields.map((f: any) => {
                      const val = activityFieldsValues[f.key];
                      const error = activityErrors[f.key];

                      if (f.type === 'string') {
                        return (
                          <View key={f.key} style={{ marginBottom: 12 }}>
                            <Text style={styles.inputLabel}>
                              {t(f.label)} {f.required && <Text style={{ color: colors.danger }}>*</Text>}
                            </Text>
                            <TextInput
                              style={[styles.input, { backgroundColor: colors.white }, error ? styles.inputErrorBorder : null]}
                              value={val || ''}
                              onChangeText={(txt) => {
                                setActivityFieldsValues((prev) => ({ ...prev, [f.key]: txt }));
                                if (activityErrors[f.key]) {
                                  setActivityErrors((prev) => ({ ...prev, [f.key]: '' }));
                                }
                              }}
                              placeholder={t('Enter %{label}', { label: t(f.label).toLowerCase() })}
                              placeholderTextColor={colors.slate400}
                            />
                            {error ? <Text style={styles.inputErrorText}>{error}</Text> : null}
                          </View>
                        );
                      }

                      if (f.type === 'number' || f.type === 'decimal') {
                        return (
                          <View key={f.key} style={{ marginBottom: 12 }}>
                            <Text style={styles.inputLabel}>
                              {t(f.label)} {f.required && <Text style={{ color: colors.danger }}>*</Text>}
                            </Text>
                            <TextInput
                              style={[styles.input, { backgroundColor: colors.white }, error ? styles.inputErrorBorder : null]}
                              value={val !== undefined && val !== null ? val.toString() : ''}
                              onChangeText={(txt) => {
                                setActivityFieldsValues((prev) => ({ ...prev, [f.key]: txt }));
                                if (activityErrors[f.key]) {
                                  setActivityErrors((prev) => ({ ...prev, [f.key]: '' }));
                                }
                              }}
                              placeholder={t('e.g. 10')}
                              placeholderTextColor={colors.slate400}
                              keyboardType="numeric"
                            />
                            {error ? <Text style={styles.inputErrorText}>{error}</Text> : null}
                          </View>
                        );
                      }

                      if (f.type === 'boolean') {
                        return (
                          <View key={f.key} style={styles.dynamicBoolRow}>
                            <Text style={styles.dynamicBoolLabel}>{t(f.label)}</Text>
                            <Switch
                              value={!!val}
                              onValueChange={(boolVal) => {
                                setActivityFieldsValues((prev) => ({ ...prev, [f.key]: boolVal }));
                              }}
                              trackColor={{ false: colors.slate200, true: '#86efac' }}
                              thumbColor={val ? colors.primary : colors.slate400}
                            />
                          </View>
                        );
                      }

                      if (f.type === 'enum') {
                        const normalizedOpts = getNormalizedOptions(f.options);
                        return (
                          <View key={f.key} style={{ marginBottom: 12 }}>
                            <Text style={styles.inputLabel}>
                              {t(f.label)} {f.required && <Text style={{ color: colors.danger }}>*</Text>}
                            </Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
                              {normalizedOpts.map((opt) => {
                                const isSelected = val === opt.key;
                                return (
                                  <TouchableOpacity
                                    key={opt.key}
                                    style={[styles.enumChip, isSelected && styles.enumChipSelected]}
                                    onPress={() => {
                                      setActivityFieldsValues((prev) => ({ ...prev, [f.key]: opt.key }));
                                      if (activityErrors[f.key]) {
                                        setActivityErrors((prev) => ({ ...prev, [f.key]: '' }));
                                      }
                                    }}
                                    activeOpacity={0.7}
                                  >
                                    <Text style={[styles.enumChipText, isSelected && styles.enumChipTextSelected]}>
                                      {t(opt.label)}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </View>
                            {error ? <Text style={styles.inputErrorText}>{error}</Text> : null}
                          </View>
                        );
                      }

                      if (f.type === 'morph') {
                        const isCustom = val === 'new';

                        const dropdownItems = [
                          ...inputProductsList.map((p) => ({
                            value: p.id.toString(),
                            label: p.name,
                            icon: 'flask-outline' as const,
                          })),
                          { value: 'new', label: t('+ Add Custom Product...'), icon: 'add-circle-outline' as const },
                        ];

                        return (
                          <View key={f.key} style={{ marginBottom: 12 }}>
                            <SearchableSelect
                              label={t(f.label)}
                              required={f.required}
                              placeholder={t('Select %{label}', { label: t(f.label) })}
                              searchPlaceholder={t('Search %{label}...', { label: t(f.label) })}
                              items={dropdownItems}
                              value={val?.toString() || null}
                              onSelect={(selectedId) => {
                                setActivityFieldsValues((prev) => ({ ...prev, [f.key]: selectedId }));
                                if (activityErrors[f.key]) {
                                  setActivityErrors((prev) => ({ ...prev, [f.key]: '' }));
                                }
                              }}
                              error={error}
                            />

                            {isCustom && (
                              <TextInput
                                style={[styles.input, { marginTop: 6, backgroundColor: colors.white }]}
                                placeholder={t('Enter custom %{label} name', { label: t(f.label).toLowerCase() })}
                                placeholderTextColor={colors.slate400}
                                value={customProductNames[f.key] || ''}
                                onChangeText={(txt) => {
                                  setCustomProductNames((prev) => ({ ...prev, [f.key]: txt }));
                                  if (activityErrors[f.key]) {
                                    setActivityErrors((prev) => ({ ...prev, [f.key]: '' }));
                                  }
                                }}
                              />
                            )}
                          </View>
                        );
                      }

                      return null;
                    })}
                  </View>
                );
              })()}

              <ModernDatePicker
                label={t('Date')}
                value={activityDate}
                onChange={setActivityDate}
                containerStyle={{ marginBottom: spacing.md }}
              />

              <ModernInput
                label={t('Notes / Remarks')}
                value={activityNotes}
                onChangeText={setActivityNotes}
                placeholder={t('Workers count, chemicals used, etc.')}
                multiline
                numberOfLines={3}
                containerStyle={{ marginBottom: spacing.md }}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.cancelBtn]}
                  onPress={() => setAddActivityModalVisible(false)}
                  disabled={savingActivity}
                >
                  <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalBtn, styles.saveBtn]}
                  onPress={handleCreateActivity}
                  disabled={savingActivity}
                >
                  {savingActivity ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.saveBtnText}>{t('Save Activity')}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
      </ModalSheet>

      {/* MODAL 5: Quick Add Expense */}
      <ModalSheet
        visible={addExpenseModalVisible}
        onClose={() => setAddExpenseModalVisible(false)}
        title={t('Log Farm Expense')}
        maxHeight="88%"
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          <Text style={styles.inputLabel}>{t('Expense Category *')}</Text>
          <View style={styles.chipSelectorWrap}>
            {EXPENSE_CATEGORIES.map((cat) => {
              const isSel = expenseCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.masterChip, isSel && styles.masterChipSelected]}
                  onPress={() => setExpenseCategory(cat)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[styles.masterChipText, isSel && styles.masterChipTextSelected]}
                  >
                    {t(cat)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ModernInput
            label={t('Amount')}
            required
            value={expenseAmount}
            onChangeText={setExpenseAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={colors.slate400}
            prefix={<Text style={{ color: '#059669', fontWeight: '700', marginRight: 4 }}>₹</Text>}
            containerStyle={{ marginBottom: spacing.md }}
          />

          <ModernDatePicker
            label={t('Expense Date')}
            value={expenseDate}
            onChange={setExpenseDate}
            containerStyle={{ marginBottom: spacing.sm }}
          />

          {/* Paid Toggle Switch */}
          <View style={[styles.switchRow, { marginTop: spacing.xs }]}>
            <View style={{ flex: 1, paddingRight: spacing.sm }}>
              <Text style={styles.switchTitle}>{t('Paid')}</Text>
              <Text style={styles.switchSubtitle}>
                {expenseIsPaid ? t('Expense has been settled') : t('Expense is pending / unpaid')}
              </Text>
            </View>
            <Switch
              value={expenseIsPaid}
              onValueChange={(val) => {
                setExpenseIsPaid(val);
                if (!val) setExpensePaymentMethod('');
                else if (!expensePaymentMethod) setExpensePaymentMethod('cash');
              }}
              trackColor={{ false: colors.slate200, true: '#86efac' }}
              thumbColor={expenseIsPaid ? colors.primary : colors.slate400}
            />
          </View>

          {/* Payment Method (conditional) */}
          {expenseIsPaid && (
            <View style={{ marginTop: spacing.sm }}>
              <Text style={styles.inputLabel}>{t('Payment Method')}</Text>
              <QuickChipGroup
                options={expensePaymentMethodOptions}
                selectedValue={expensePaymentMethod}
                onSelect={(val) => setExpensePaymentMethod(val.toString())}
                size="sm"
              />
            </View>
          )}

          <ModernInput
            label={t('Notes')}
            value={expenseNotes}
            onChangeText={setExpenseNotes}
            placeholder={t('Vendor name, bill number, remarks...')}
            placeholderTextColor={colors.slate400}
            multiline
            numberOfLines={3}
            containerStyle={{ marginTop: spacing.md, marginBottom: spacing.md }}
          />

          <View style={styles.modalActions}>
            <TouchableOpacity
              style={[styles.modalBtn, styles.cancelBtn]}
              onPress={() => setAddExpenseModalVisible(false)}
              disabled={savingExpense}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelBtnText}>{t('Cancel')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalBtn, styles.saveBtn]}
              onPress={handleCreateExpense}
              disabled={savingExpense}
              activeOpacity={0.7}
            >
              {savingExpense ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.saveBtnText}>{t('Save Expense')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  mainWrapper: {
    width: '100%',
    alignSelf: 'center',
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    color: colors.slate500,
    fontWeight: '600',
  },
  topStickyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: 'rgba(22, 101, 52, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.subtle,
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#14532d',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 16,
    ...shadows.subtle,
  },
  heroHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  heroLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroImageWrap: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: '#f4f8f5',
    borderWidth: 1,
    borderColor: 'rgba(20, 83, 45, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  heroTitleBlock: {
    flex: 1,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 4,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#14532d',
  },
  heroType: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
  seasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  seasonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  statusPillHarvested: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
    letterSpacing: 0.5,
  },
  statusPillTextHarvested: {
    color: '#1d4ed8',
  },
  statGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statCopy: {
    flex: 1,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 1,
  },
  statUnit: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f172a',
  },
  statText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 1,
  },
  statSubtext: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 14,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtnActivity: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    backgroundColor: '#f0fdf4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionBtnActivityText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#166534',
  },
  actionBtnExpense: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
    backgroundColor: '#fffbeb',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionBtnExpenseText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#b45309',
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 16,
    marginTop: 14,
    ...shadows.subtle,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  pillActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#ffffff',
  },
  pillActionBtnReport: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  pillActionBtnExpenseReport: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  pillActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
  },
  timelineContainer: {
    marginTop: 14,
    paddingLeft: 4,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  timelineDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginTop: 2,
  },
  timelineDotGreen: {
    backgroundColor: '#dcfce7',
    borderWidth: 2.5,
    borderColor: '#166534',
  },
  timelineDotAmber: {
    backgroundColor: '#ffedd5',
    borderWidth: 2.5,
    borderColor: '#fb923c',
  },
  timelineDotMuted: {
    backgroundColor: '#f1f5f9',
    borderWidth: 2,
    borderColor: '#cbd5e1',
  },
  timelineLine: {
    width: 2,
    height: 24,
    backgroundColor: '#e2e8f0',
    marginLeft: 6,
    marginVertical: 2,
  },
  timelineContent: {
    flex: 1,
  },
  timelineLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  timelineDate: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 2,
  },
  harvestYieldText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
    marginTop: 3,
  },
  progressBlock: {
    marginTop: 8,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#e2e8f0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#166534',
    borderRadius: 3,
  },
  progressText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 4,
  },
  notesBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
  },
  notesText: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 20,
    fontStyle: 'italic',
  },
  notesTextEmpty: {
    fontStyle: 'normal',
    color: '#94a3b8',
  },
  emptyCard: {
    padding: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  emptyCardText: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },
  listBlock: {
    marginTop: 12,
    gap: 10,
  },
  activityItemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    gap: 4,
  },
  activityHeadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginRight: 8,
  },
  activityStatusPill: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  activityStatusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#047857',
  },
  activityDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  activityDateText: {
    fontSize: 12,
    color: '#166534',
    fontWeight: '700',
  },
  activityNotesText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  expenseSummaryBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  salesSummaryBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#d97706',
    letterSpacing: 0.5,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#92400e',
    marginTop: 1,
  },
  expenseItemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    gap: 4,
  },
  expenseHeadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  expenseCategory: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginRight: 8,
  },
  expenseAmountText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  expenseMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  expenseDateText: {
    fontSize: 12,
    color: '#166534',
    fontWeight: '700',
  },
  expenseMethodText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
  },
  expenseNotesText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  saleItemCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    gap: 4,
  },
  saleHeadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  saleBuyerName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginRight: 8,
  },
  saleFinalAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: '#16a34a',
  },
  saleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  saleDateText: {
    fontSize: 12,
    color: '#166534',
    fontWeight: '700',
  },
  saleGrossText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  footerActionsContainer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    marginBottom: 28,
  },
  footerEditBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footerEditBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  footerHarvestBtn: {
    flex: 1.2,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#16a34a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#16a34a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  footerHarvestBtnDone: {
    backgroundColor: '#1d4ed8',
    shadowColor: '#1d4ed8',
  },
  footerHarvestBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    maxHeight: '90%',
    ...shadows.medium,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.slate700,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: colors.slate200,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
    color: colors.slate900,
    backgroundColor: colors.slate50,
  },
  multilineInput: {
    height: 90,
    textAlignVertical: 'top',
    paddingTop: 10,
  },
  chipSelectorWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  masterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  masterChipSelected: {
    backgroundColor: '#ecfdf5',
    borderColor: '#86efac',
  },
  masterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  masterChipTextSelected: {
    color: '#166534',
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    gap: 12,
  },
  modalBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtn: {
    backgroundColor: colors.slate100,
  },
  cancelBtnText: {
    color: colors.slate700,
    fontWeight: '700',
    fontSize: 14,
  },
  saveBtn: {
    backgroundColor: '#16a34a',
  },
  saveBtnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14,
  },
  paginationWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    alignItems: 'center',
    gap: 8,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pageBtn: {
    minWidth: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  pageBtnActive: {
    backgroundColor: '#166534',
    borderColor: '#166534',
  },
  pageBtnDisabled: {
    opacity: 0.35,
    backgroundColor: '#f8fafc',
  },
  pageBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  pageBtnTextActive: {
    color: '#ffffff',
  },
  paginationMeta: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  switchSubtitle: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  dynamicFieldsCard: {
    marginTop: 14,
    backgroundColor: '#f1f5f9',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dynamicFieldsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  dynamicFieldsTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  inputErrorBorder: {
    borderColor: colors.danger,
  },
  inputErrorText: {
    fontSize: 11,
    color: colors.danger,
    marginTop: 3,
    fontWeight: '600',
  },
  dynamicBoolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  dynamicBoolLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  enumChip: {
    backgroundColor: '#ffffff',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    marginRight: 6,
    marginBottom: 6,
  },
  enumChipSelected: {
    backgroundColor: '#16a34a',
    borderColor: '#16a34a',
  },
  enumChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  enumChipTextSelected: {
    color: '#ffffff',
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  dropdownTriggerText: {
    fontSize: 13,
    color: '#94a3b8',
    fontWeight: '500',
  },
  dynamicDropdownMenu: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 4,
    overflow: 'hidden',
    ...shadows.medium,
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  dropdownItemText: {
    fontSize: 13,
    color: '#334155',
  },
  areaInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 6,
    marginBottom: spacing.xs,
  },
  areaInfoText: {
    fontSize: 12,
    color: '#065f46',
    flex: 1,
  },
  editModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  editModalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? 40 : spacing.lg,
    maxHeight: '90%',
    ...shadows.medium,
  },
  editModalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  editModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.slate900,
  },
});
