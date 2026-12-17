import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  FlatList,
  Alert,
  TextInput,
  Platform,
  StatusBar,
  Modal,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { reportsApi } from '../src/api/reports';
import { useResponsive } from '../src/utils/responsive';
import {
  ReportFiltersData,
  AttendanceReportRow,
  PaymentReportRow,
  ActivityReportRow,
  ExpenseReportRow,
} from '../src/types';
import { extractErrorMessage } from '../src/api/client';
import {
  BentoCard,
  MetricTile,
  StatusBadge,
  QuickChipGroup,
  SearchableSelect,
  ModernDatePicker,
  ModalSheet,
  EmptyState,
} from '../src/components/ui';
import { colors, spacing, radius, typography, shadows } from '../src/theme/tokens';
import { useTranslation } from '../src/i18n/I18nContext';
import { downloadAndShareReport, ReportExportFormat } from '../src/utils/exportReport';

type ReportType = 'attendance' | 'payment' | 'activity' | 'expense' | null;

const MONTHS = [
  { value: 1, label: 'Jan' },
  { value: 2, label: 'Feb' },
  { value: 3, label: 'Mar' },
  { value: 4, label: 'Apr' },
  { value: 5, label: 'May' },
  { value: 6, label: 'Jun' },
  { value: 7, label: 'Jul' },
  { value: 8, label: 'Aug' },
  { value: 9, label: 'Sep' },
  { value: 10, label: 'Oct' },
  { value: 11, label: 'Nov' },
  { value: 12, label: 'Dec' },
];

// Temporary session cache for Attendance Report filters (persists across screen visits without server storage)
let cachedAttendanceFilters: {
  attFilterType: 'farm' | 'staff';
  selectedFarm: string;
  selectedWorker: string;
  selectedMonth: number;
  selectedYear: number;
} | null = null;

// Temporary session cache for Payment Report filters (persists across screen visits without server storage)
let cachedPaymentFilters: {
  selectedWorker: string;
  includeFamily: boolean;
  includeSettled: boolean;
  fromDate: string;
  toDate: string;
} | null = null;

// Temporary session cache for Activity & Expense Report filters
let cachedActivityFilters: {
  selectedFarm: string;
  selectedCycle: string;
  fromDate: string;
  toDate: string;
} | null = null;

let cachedExpenseFilters: {
  selectedFarm: string;
  selectedCycle: string;
  fromDate: string;
  toDate: string;
} | null = null;

export default function ReportsScreen() {
  const { t } = useTranslation();
  const { containerMaxWidth, isTablet } = useResponsive();
  const params = useLocalSearchParams();
  const paramType = (params.type as ReportType) || null;
  const paramWorkerId = params.worker_id ? String(params.worker_id) : undefined;
  const paramFarmId = params.farm_id ? String(params.farm_id) : undefined;

  const [activeReport, setActiveReport] = useState<ReportType>(paramType);
  const [filtersData, setFiltersData] = useState<ReportFiltersData | null>(null);
  const [loadingFilters, setLoadingFilters] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);

  useEffect(() => {
    if (paramType && ['attendance', 'payment', 'activity', 'expense'].includes(paramType)) {
      setActiveReport(paramType);
    }
    if (paramWorkerId) {
      setSelectedWorker(paramWorkerId);
      if (!paramFarmId) setAttFilterType('staff');
    }
    if (paramFarmId) {
      setSelectedFarm(paramFarmId);
      setAttFilterType('farm');
    }
  }, [paramType, paramWorkerId, paramFarmId]);

  // Defaults
  const defaultFromDate = useMemo(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
  }, []);

  const defaultToDate = useMemo(() => {
    return new Date().toISOString().split('T')[0];
  }, []);

  const defaultMonth = useMemo(() => new Date().getMonth() + 1, []);
  const defaultYear = useMemo(() => new Date().getFullYear(), []);

  // Export States
  const [exportLoading, setExportLoading] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ReportExportFormat | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);

  // Filter States
  const [attFilterType, setAttFilterType] = useState<'farm' | 'staff'>(
    paramWorkerId && !paramFarmId
      ? 'staff'
      : paramFarmId
      ? 'farm'
      : cachedAttendanceFilters?.attFilterType || 'farm'
  );
  const [selectedFarm, setSelectedFarm] = useState<string>(
    paramFarmId || (!paramWorkerId ? cachedAttendanceFilters?.selectedFarm || '' : '')
  );
  const [selectedWorker, setSelectedWorker] = useState<string>(
    paramWorkerId || (!paramFarmId ? cachedAttendanceFilters?.selectedWorker || '' : '')
  );
  const [includeFamily, setIncludeFamily] = useState<boolean>(false);
  const [includeSettled, setIncludeSettled] = useState<boolean>(false);
  const [selectedCycle, setSelectedCycle] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<number>(
    cachedAttendanceFilters?.selectedMonth || defaultMonth
  );
  const [selectedYear, setSelectedYear] = useState<number>(
    cachedAttendanceFilters?.selectedYear || defaultYear
  );
  const [fromDate, setFromDate] = useState<string>(defaultFromDate);
  const [toDate, setToDate] = useState<string>(defaultToDate);

  // Draft filter states for Filter Modal Sheet
  const [showFilterModal, setShowFilterModal] = useState<boolean>(false);
  const [draftAttFilterType, setDraftAttFilterType] = useState<'farm' | 'staff'>('farm');
  const [draftFarm, setDraftFarm] = useState<string>('');
  const [draftWorker, setDraftWorker] = useState<string>('');
  const [draftIncludeFamily, setDraftIncludeFamily] = useState<boolean>(false);
  const [draftIncludeSettled, setDraftIncludeSettled] = useState<boolean>(false);
  const [draftCycle, setDraftCycle] = useState<string>('');
  const [draftMonth, setDraftMonth] = useState<number>(defaultMonth);
  const [draftYear, setDraftYear] = useState<number>(defaultYear);
  const [draftFromDate, setDraftFromDate] = useState<string>(defaultFromDate);
  const [draftToDate, setDraftToDate] = useState<string>(defaultToDate);

  // Report Data States
  const [attendanceData, setAttendanceData] = useState<{
    rows: AttendanceReportRow[];
    summary: { present: number; half_day: number; absent: number; total_attendance: number };
  } | null>(null);
  const [attMatrixPage, setAttMatrixPage] = useState<number>(1);

  const [paymentData, setPaymentData] = useState<{
    rows: PaymentReportRow[];
    summary: { total_amount: number };
  } | null>(null);
  const [paymentListPage, setPaymentListPage] = useState<number>(1);

  const [activityData, setActivityData] = useState<{
    rows: ActivityReportRow[];
    summary: { total: number; completed: number; open: number };
  } | null>(null);
  const [activityListPage, setActivityListPage] = useState<number>(1);

  const [expenseData, setExpenseData] = useState<{
    rows: ExpenseReportRow[];
    summary: { total_spend: number; entries_count: number; completed_amount: number };
  } | null>(null);
  const [expenseListPage, setExpenseListPage] = useState<number>(1);

  // Resolved display names for chips and summary card
  const selectedFarmName = useMemo(() => {
    if (!selectedFarm || !filtersData?.farms) return null;
    return filtersData.farms.find((f) => f.id.toString() === selectedFarm)?.name || null;
  }, [selectedFarm, filtersData]);

  const selectedWorkerName = useMemo(() => {
    if (!selectedWorker || !filtersData?.workers) return null;
    return filtersData.workers.find((w) => w.ulid === selectedWorker)?.name || null;
  }, [selectedWorker, filtersData]);

  const selectedCycleName = useMemo(() => {
    if (!selectedCycle || !filtersData?.crop_cycles) return null;
    return filtersData.crop_cycles.find((c) => c.id.toString() === selectedCycle)?.label || null;
  }, [selectedCycle, filtersData]);

  // Format date helper for range labels
  const formatDateLabel = (isoDate: string) => {
    if (!isoDate) return '';
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const getSelectedRangeLabel = (from: string, to: string) => {
    if (from && to) {
      return `${formatDateLabel(from)} – ${formatDateLabel(to)}`;
    }
    if (from) {
      return t('From :date', { date: formatDateLabel(from) });
    }
    if (to) {
      return t('Up to :date', { date: formatDateLabel(to) });
    }
    return t('All Dates');
  };

  // Determine if active filters differ from default view
  const hasActiveFilters = useMemo(() => {
    if (!activeReport) return false;
    const defaultFarmId = filtersData?.farms?.[0]?.id?.toString() || '';
    const defaultWorkerId = paramWorkerId || filtersData?.workers?.[0]?.ulid || '';

    if (activeReport === 'attendance') {
      const isDefault =
        attFilterType === 'farm' &&
        selectedFarm === '' &&
        selectedWorker === '' &&
        selectedMonth === defaultMonth &&
        selectedYear === defaultYear;
      return !isDefault;
    }
    if (activeReport === 'payment') {
      const isDefault =
        selectedWorker === '' &&
        !includeFamily &&
        !includeSettled &&
        fromDate === '' &&
        toDate === '';
      return !isDefault;
    }
    if (activeReport === 'activity' || activeReport === 'expense') {
      const isDefault =
        selectedFarm === '' &&
        !selectedCycle &&
        fromDate === defaultFromDate &&
        toDate === defaultToDate;
      return !isDefault;
    }
    return false;
  }, [
    activeReport,
    attFilterType,
    selectedFarm,
    selectedWorker,
    selectedCycle,
    includeFamily,
    includeSettled,
    selectedMonth,
    selectedYear,
    fromDate,
    toDate,
    defaultFromDate,
    defaultToDate,
    defaultMonth,
    defaultYear,
    filtersData,
    paramWorkerId,
  ]);

  const filterModalSubtitle = useMemo(() => {
    if (activeReport === 'attendance') return t('Refined attendance search');
    if (activeReport === 'payment') return t('Refined payment search');
    if (activeReport === 'activity') return t('Refine activity records by farm, cycle, and date range.');
    if (activeReport === 'expense') return t('Refine expense records by farm, cycle, and date range.');
    return t('Filters');
  }, [activeReport, t]);

  // Open modal populated with current active filter states
  const openFiltersModal = () => {
    setDraftAttFilterType(attFilterType);
    setDraftFarm(selectedFarm);
    setDraftWorker(selectedWorker);
    setDraftIncludeFamily(includeFamily);
    setDraftIncludeSettled(includeSettled);
    setDraftCycle(selectedCycle);
    setDraftMonth(selectedMonth);
    setDraftYear(selectedYear);
    setDraftFromDate(fromDate);
    setDraftToDate(toDate);
    setShowFilterModal(true);
  };

  // Quick Preset Helper for draft date filters inside modal
  const applyDraftDatePreset = (preset: 'all' | 'month' | '30days' | 'quarter') => {
    if (preset === 'all') {
      setDraftFromDate('');
      setDraftToDate('');
      return;
    }
    const today = new Date();
    const to = today.toISOString().split('T')[0];
    let from = '';

    if (preset === 'month') {
      from = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
    } else if (preset === '30days') {
      const past = new Date();
      past.setDate(past.getDate() - 30);
      from = past.toISOString().split('T')[0];
    } else if (preset === 'quarter') {
      const past = new Date();
      past.setDate(past.getDate() - 90);
      from = past.toISOString().split('T')[0];
    }

    setDraftFromDate(from);
    setDraftToDate(to);
  };

  // Run/Fetch Attendance Report
  const fetchAttendanceReport = async (
    farmVal = selectedFarm,
    workerVal = selectedWorker,
    monthVal = selectedMonth,
    yearVal = selectedYear,
    farmsOverride?: { id: number | string; name: string }[]
  ) => {
    setReportLoading(true);
    try {
      if (!farmVal && !workerVal) {
        const allFarms = farmsOverride || filtersData?.farms || [];
        if (allFarms.length === 0) {
          setAttendanceData({
            rows: [],
            summary: { present: 0, half_day: 0, absent: 0, total_attendance: 0 },
          });
          setAttMatrixPage(1);
          return;
        }
        const results = await Promise.all(
          allFarms.map((f) =>
            reportsApi.getAttendanceReport({
              farm_id: f.id,
              month: monthVal,
              year: yearVal,
            })
          )
        );
        const seenIds = new Set<string | number>();
        const mergedRows: AttendanceReportRow[] = [];
        let present = 0;
        let half_day = 0;
        let absent = 0;
        let total_attendance = 0;
        results.forEach((res) => {
          (res.rows || []).forEach((r) => {
            if (!seenIds.has(r.id)) {
              seenIds.add(r.id);
              mergedRows.push(r);
            }
          });
          present += res.summary?.present || 0;
          half_day += res.summary?.half_day || 0;
          absent += res.summary?.absent || 0;
          total_attendance += res.summary?.total_attendance || 0;
        });
        mergedRows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setAttendanceData({
          rows: mergedRows,
          summary: { present, half_day, absent, total_attendance },
        });
        setAttMatrixPage(1);
        return;
      }

      const data = await reportsApi.getAttendanceReport({
        farm_id: farmVal,
        farm_staff_id: workerVal,
        month: monthVal,
        year: yearVal,
      });
      setAttendanceData(data);
      setAttMatrixPage(1);
    } catch (error) {
      console.error(error);
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to fetch attendance report.')));
    } finally {
      setReportLoading(false);
    }
  };

  // Compute PWA-style Attendance Matrix (dates, grouped staff rows, pagination)
  const attendanceMatrix = useMemo(() => {
    const MATRIX_PAGE_SIZE = 7;
    const rows = attendanceData?.rows || [];
    const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    const dates: { dayNum: string; weekdayLetter: string; dateKey: string }[] = [];
    const weekdayLetters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(selectedYear, selectedMonth - 1, d);
      const mm = String(selectedMonth).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      dates.push({
        dayNum: dd,
        weekdayLetter: weekdayLetters[dt.getDay()],
        dateKey: `${selectedYear}-${mm}-${dd}`,
      });
    }

    const staffMap = new Map<
      string,
      {
        name: string;
        present: number;
        halfDay: number;
        absent: number;
        cells: Record<string, string>;
      }
    >();
    const farmNamesSet = new Set<string>();

    rows.forEach((row) => {
      const name = row.staff_name || 'Unknown';
      if (row.farm_name && row.farm_name !== 'Unknown') {
        farmNamesSet.add(row.farm_name);
      }
      if (!staffMap.has(name)) {
        staffMap.set(name, {
          name,
          present: 0,
          halfDay: 0,
          absent: 0,
          cells: {},
        });
      }
      const entry = staffMap.get(name)!;
      const status = (row.status || '').toUpperCase();
      if (row.date && row.date !== '-') {
        entry.cells[row.date] = status;
      }
      if (status === 'PRESENT') entry.present += 1;
      else if (status === 'HALF_DAY') entry.halfDay += 1;
      else if (status === 'ABSENT') entry.absent += 1;
    });

    const allRows = Array.from(staffMap.values())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((entry) => {
        const parts = entry.name.trim().split(/\s+/);
        const initials =
          parts.length >= 2
            ? `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase()
            : entry.name.slice(0, 2).toUpperCase();
        const score = entry.present + entry.halfDay * 0.5;
        return {
          name: entry.name,
          initials,
          summary: `${entry.present}P · ${entry.halfDay}H · ${entry.absent}A`,
          score: Number.isInteger(score) ? score.toString() : score.toFixed(1),
          cells: entry.cells,
        };
      });

    const totalRows = allRows.length;
    const totalPages = Math.max(Math.ceil(totalRows / MATRIX_PAGE_SIZE), 1);
    const currentPage = Math.min(Math.max(attMatrixPage, 1), totalPages);
    const visibleRows = allRows.slice(
      (currentPage - 1) * MATRIX_PAGE_SIZE,
      currentPage * MATRIX_PAGE_SIZE
    );

    const monthObj = MONTHS.find((m) => m.value === selectedMonth);
    const rangeLabel = `${monthObj ? t(monthObj.label) : selectedMonth} ${selectedYear}`;

    return {
      dates,
      visibleRows,
      totalRows,
      totalPages,
      currentPage,
      rangeLabel,
      assignedFarmsLabel:
        farmNamesSet.size > 0 ? Array.from(farmNamesSet).join(', ') : t('All Farms'),
    };
  }, [attendanceData, selectedMonth, selectedYear, attMatrixPage, t]);

  // Run/Fetch Payment Report
  const fetchPaymentReport = async (
    workerVal = selectedWorker,
    fromVal = fromDate,
    toVal = toDate,
    familyVal = includeFamily,
    settledVal = includeSettled
  ) => {
    if (!workerVal) return;
    setReportLoading(true);
    try {
      const data = await reportsApi.getPaymentReport({
        farm_staff_id: workerVal,
        include_family: familyVal,
        include_settled: settledVal,
        from_date: fromVal,
        to_date: toVal,
      });
      setPaymentData(data);
      setPaymentListPage(1);
    } catch (error) {
      console.error(error);
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to fetch payment report.')));
    } finally {
      setReportLoading(false);
    }
  };

  // Compute PWA-style Payment Report metrics & 7-row paginated table
  const paymentViewData = useMemo(() => {
    const LIST_PAGE_SIZE = 7;
    const rows = paymentData?.rows || [];
    const methodCounts = new Map<string, number>();

    rows.forEach((r) => {
      const method = (r.payment_method || '').trim();
      if (method) {
        methodCounts.set(method, (methodCounts.get(method) || 0) + 1);
      }
    });

    let topMethodRaw = '';
    let topMethodMax = 0;
    methodCounts.forEach((count, method) => {
      if (count > topMethodMax) {
        topMethodMax = count;
        topMethodRaw = method;
      }
    });

    const formatMethod = (val: string) => {
      if (!val) return t('No data');
      return val
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    };

    const totalRows = rows.length;
    const totalPages = Math.max(Math.ceil(totalRows / LIST_PAGE_SIZE), 1);
    const currentPage = Math.min(Math.max(paymentListPage, 1), totalPages);
    const visibleRows = rows.slice(
      (currentPage - 1) * LIST_PAGE_SIZE,
      currentPage * LIST_PAGE_SIZE
    );

    return {
      totalRows,
      totalPages,
      currentPage,
      visibleRows,
      topMethod: formatMethod(topMethodRaw),
    };
  }, [paymentData, paymentListPage, t]);

  // Run/Fetch Activity Report
  const fetchActivityReport = async (
    farmVal = selectedFarm,
    cycleVal = selectedCycle,
    fromVal = fromDate,
    toVal = toDate
  ) => {
    if (!farmVal) return;
    setReportLoading(true);
    try {
      const data = await reportsApi.getActivityReport({
        farm_id: farmVal,
        crop_cycle_id: cycleVal,
        from_date: fromVal,
        to_date: toVal,
      });
      setActivityData(data);
      setActivityListPage(1);
    } catch (error) {
      console.error(error);
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to fetch activity report.')));
    } finally {
      setReportLoading(false);
    }
  };

  const activityViewData = useMemo(() => {
    const LIST_PAGE_SIZE = 7;
    const rows = activityData?.rows || [];
    const totalRows = rows.length;
    const totalPages = Math.max(Math.ceil(totalRows / LIST_PAGE_SIZE), 1);
    const currentPage = Math.min(Math.max(activityListPage, 1), totalPages);
    const visibleRows = rows.slice(
      (currentPage - 1) * LIST_PAGE_SIZE,
      currentPage * LIST_PAGE_SIZE
    );
    return { totalRows, totalPages, currentPage, visibleRows };
  }, [activityData, activityListPage]);

  // Run/Fetch Expense Report
  const fetchExpenseReport = async (
    farmVal = selectedFarm,
    cycleVal = selectedCycle,
    fromVal = fromDate,
    toVal = toDate
  ) => {
    if (!farmVal) return;
    setReportLoading(true);
    try {
      const data = await reportsApi.getExpenseReport({
        farm_id: farmVal,
        crop_cycle_id: cycleVal,
        from_date: fromVal,
        to_date: toVal,
      });
      setExpenseData(data);
      setExpenseListPage(1);
    } catch (error) {
      console.error(error);
      Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to fetch expense report.')));
    } finally {
      setReportLoading(false);
    }
  };

  const expenseViewData = useMemo(() => {
    const LIST_PAGE_SIZE = 7;
    const rows = expenseData?.rows || [];
    const totalRows = rows.length;
    const totalPages = Math.max(Math.ceil(totalRows / LIST_PAGE_SIZE), 1);
    const currentPage = Math.min(Math.max(expenseListPage, 1), totalPages);
    const visibleRows = rows.slice(
      (currentPage - 1) * LIST_PAGE_SIZE,
      currentPage * LIST_PAGE_SIZE
    );
    return { totalRows, totalPages, currentPage, visibleRows };
  }, [expenseData, expenseListPage]);

  // Load Filters Data & Preload active report if opening directly
  useEffect(() => {
    async function loadFilters() {
      try {
        const data = await reportsApi.getFilters();
        setFiltersData(data);

        const initialReport = (params.type as ReportType) || activeReport;
        const initialFarm = params.farm_id ? String(params.farm_id) : (data.farms?.[0]?.id?.toString() || '');
        const initialWorker = params.worker_id ? String(params.worker_id) : '';

        if (initialReport === 'attendance') {
          if (initialWorker && !params.farm_id) {
            setAttFilterType('staff');
            setSelectedFarm('');
            setSelectedWorker(initialWorker);
            fetchAttendanceReport('', initialWorker, defaultMonth, defaultYear, data.farms);
          } else if (params.farm_id) {
            const farmToUse = String(params.farm_id);
            setAttFilterType('farm');
            setSelectedFarm(farmToUse);
            setSelectedWorker('');
            fetchAttendanceReport(farmToUse, '', defaultMonth, defaultYear, data.farms);
          } else if (cachedAttendanceFilters) {
            setAttFilterType(cachedAttendanceFilters.attFilterType);
            setSelectedFarm(cachedAttendanceFilters.selectedFarm);
            setSelectedWorker(cachedAttendanceFilters.selectedWorker);
            setSelectedMonth(cachedAttendanceFilters.selectedMonth);
            setSelectedYear(cachedAttendanceFilters.selectedYear);
            fetchAttendanceReport(
              cachedAttendanceFilters.selectedFarm,
              cachedAttendanceFilters.selectedWorker,
              cachedAttendanceFilters.selectedMonth,
              cachedAttendanceFilters.selectedYear,
              data.farms
            );
          } else {
            setAttFilterType('farm');
            setSelectedFarm('');
            setSelectedWorker('');
            fetchAttendanceReport('', '', defaultMonth, defaultYear, data.farms);
          }
        } else if (initialReport === 'payment') {
          if (initialWorker) {
            setSelectedWorker(initialWorker);
            setIncludeFamily(false);
            setIncludeSettled(false);
            setFromDate('');
            setToDate('');
            fetchPaymentReport(initialWorker, '', '', false, false);
          } else if (cachedPaymentFilters) {
            setSelectedWorker(cachedPaymentFilters.selectedWorker);
            setIncludeFamily(cachedPaymentFilters.includeFamily);
            setIncludeSettled(cachedPaymentFilters.includeSettled);
            setFromDate(cachedPaymentFilters.fromDate);
            setToDate(cachedPaymentFilters.toDate);
            if (cachedPaymentFilters.selectedWorker) {
              fetchPaymentReport(
                cachedPaymentFilters.selectedWorker,
                cachedPaymentFilters.fromDate,
                cachedPaymentFilters.toDate,
                cachedPaymentFilters.includeFamily,
                cachedPaymentFilters.includeSettled
              );
            }
          } else {
            setSelectedWorker('');
            setIncludeFamily(false);
            setIncludeSettled(false);
            setFromDate('');
            setToDate('');
          }
        } else if (initialReport === 'activity') {
          if (params.farm_id) {
            const farmToUse = String(params.farm_id);
            setSelectedFarm(farmToUse);
            fetchActivityReport(farmToUse, '', defaultFromDate, defaultToDate);
          } else if (cachedActivityFilters) {
            setSelectedFarm(cachedActivityFilters.selectedFarm);
            setSelectedCycle(cachedActivityFilters.selectedCycle);
            setFromDate(cachedActivityFilters.fromDate);
            setToDate(cachedActivityFilters.toDate);
            if (cachedActivityFilters.selectedFarm) {
              fetchActivityReport(
                cachedActivityFilters.selectedFarm,
                cachedActivityFilters.selectedCycle,
                cachedActivityFilters.fromDate,
                cachedActivityFilters.toDate
              );
            }
          } else {
            setSelectedFarm('');
            setSelectedCycle('');
          }
        } else if (initialReport === 'expense') {
          if (params.farm_id) {
            const farmToUse = String(params.farm_id);
            setSelectedFarm(farmToUse);
            fetchExpenseReport(farmToUse, '', defaultFromDate, defaultToDate);
          } else if (cachedExpenseFilters) {
            setSelectedFarm(cachedExpenseFilters.selectedFarm);
            setSelectedCycle(cachedExpenseFilters.selectedCycle);
            setFromDate(cachedExpenseFilters.fromDate);
            setToDate(cachedExpenseFilters.toDate);
            if (cachedExpenseFilters.selectedFarm) {
              fetchExpenseReport(
                cachedExpenseFilters.selectedFarm,
                cachedExpenseFilters.selectedCycle,
                cachedExpenseFilters.fromDate,
                cachedExpenseFilters.toDate
              );
            }
          } else {
            setSelectedFarm('');
            setSelectedCycle('');
          }
        }
      } catch (error) {
        console.error('Error loading report filters:', error);
        Alert.alert(t('Error'), extractErrorMessage(error, t('Failed to load filters data.')));
      } finally {
        setLoadingFilters(false);
      }
    }
    loadFilters();
  }, [t]);

  // Switch report type & auto-seed default filters
  const selectReport = (type: ReportType) => {
    setActiveReport(type);
    if (!type) {
      setSelectedFarm('');
      setSelectedWorker('');
      setIncludeFamily(false);
      setIncludeSettled(false);
      setSelectedCycle('');
      setAttendanceData(null);
      setPaymentData(null);
      setActivityData(null);
      setExpenseData(null);
      return;
    }

    const firstFarmId = filtersData?.farms?.[0]?.id?.toString() || '';
    const firstWorkerId = paramWorkerId || filtersData?.workers?.[0]?.ulid || '';

    setFromDate(defaultFromDate);
    setToDate(defaultToDate);
    setSelectedMonth(defaultMonth);
    setSelectedYear(defaultYear);
    setIncludeFamily(false);
    setIncludeSettled(false);

    if (type === 'attendance') {
      setSelectedCycle('');
      setAttendanceData(null);
      if (cachedAttendanceFilters) {
        setAttFilterType(cachedAttendanceFilters.attFilterType);
        setSelectedFarm(cachedAttendanceFilters.selectedFarm);
        setSelectedWorker(cachedAttendanceFilters.selectedWorker);
        setSelectedMonth(cachedAttendanceFilters.selectedMonth);
        setSelectedYear(cachedAttendanceFilters.selectedYear);
        fetchAttendanceReport(
          cachedAttendanceFilters.selectedFarm,
          cachedAttendanceFilters.selectedWorker,
          cachedAttendanceFilters.selectedMonth,
          cachedAttendanceFilters.selectedYear
        );
      } else {
        setAttFilterType('farm');
        setSelectedFarm('');
        setSelectedWorker('');
        fetchAttendanceReport('', '', defaultMonth, defaultYear);
      }
    } else if (type === 'payment') {
      setSelectedFarm('');
      setSelectedCycle('');
      setPaymentData(null);
      if (cachedPaymentFilters) {
        setSelectedWorker(cachedPaymentFilters.selectedWorker);
        setIncludeFamily(cachedPaymentFilters.includeFamily);
        setIncludeSettled(cachedPaymentFilters.includeSettled);
        setFromDate(cachedPaymentFilters.fromDate);
        setToDate(cachedPaymentFilters.toDate);
        if (cachedPaymentFilters.selectedWorker) {
          fetchPaymentReport(
            cachedPaymentFilters.selectedWorker,
            cachedPaymentFilters.fromDate,
            cachedPaymentFilters.toDate,
            cachedPaymentFilters.includeFamily,
            cachedPaymentFilters.includeSettled
          );
        }
      } else {
        setSelectedWorker('');
        setIncludeFamily(false);
        setIncludeSettled(false);
        setFromDate('');
        setToDate('');
      }
    } else if (type === 'activity') {
      setSelectedWorker('');
      setActivityData(null);
      if (cachedActivityFilters) {
        setSelectedFarm(cachedActivityFilters.selectedFarm);
        setSelectedCycle(cachedActivityFilters.selectedCycle);
        setFromDate(cachedActivityFilters.fromDate);
        setToDate(cachedActivityFilters.toDate);
        if (cachedActivityFilters.selectedFarm) {
          fetchActivityReport(
            cachedActivityFilters.selectedFarm,
            cachedActivityFilters.selectedCycle,
            cachedActivityFilters.fromDate,
            cachedActivityFilters.toDate
          );
        }
      } else {
        setSelectedFarm('');
        setSelectedCycle('');
      }
    } else if (type === 'expense') {
      setSelectedWorker('');
      setExpenseData(null);
      if (cachedExpenseFilters) {
        setSelectedFarm(cachedExpenseFilters.selectedFarm);
        setSelectedCycle(cachedExpenseFilters.selectedCycle);
        setFromDate(cachedExpenseFilters.fromDate);
        setToDate(cachedExpenseFilters.toDate);
        if (cachedExpenseFilters.selectedFarm) {
          fetchExpenseReport(
            cachedExpenseFilters.selectedFarm,
            cachedExpenseFilters.selectedCycle,
            cachedExpenseFilters.fromDate,
            cachedExpenseFilters.toDate
          );
        }
      } else {
        setSelectedFarm('');
        setSelectedCycle('');
      }
    }
  };

  // Reset filters to default matching PWA resetFiltersToDefault()
  const resetFiltersToDefault = () => {
    const firstFarmId = filtersData?.farms?.[0]?.id?.toString() || '';
    const firstWorkerId = paramWorkerId || filtersData?.workers?.[0]?.ulid || '';

    setFromDate(defaultFromDate);
    setToDate(defaultToDate);
    setSelectedMonth(defaultMonth);
    setSelectedYear(defaultYear);
    setIncludeFamily(false);
    setIncludeSettled(false);

    if (activeReport === 'attendance') {
      cachedAttendanceFilters = null;
      setAttFilterType('farm');
      setSelectedFarm('');
      setSelectedWorker('');
      fetchAttendanceReport('', '', defaultMonth, defaultYear);
    } else if (activeReport === 'payment') {
      cachedPaymentFilters = null;
      setSelectedFarm('');
      setSelectedCycle('');
      setSelectedWorker('');
      setIncludeFamily(false);
      setIncludeSettled(false);
      setFromDate('');
      setToDate('');
      setPaymentData(null);
    } else if (activeReport === 'activity') {
      cachedActivityFilters = null;
      setSelectedFarm('');
      setSelectedCycle('');
      setActivityData(null);
    } else if (activeReport === 'expense') {
      cachedExpenseFilters = null;
      setSelectedFarm('');
      setSelectedCycle('');
      setExpenseData(null);
    }
  };

  // Apply filters from modal sheet
  const handleApplyFilters = () => {
    if (activeReport === 'attendance') {
      if (draftAttFilterType === 'farm') {
        cachedAttendanceFilters = {
          attFilterType: 'farm',
          selectedFarm: draftFarm,
          selectedWorker: '',
          selectedMonth: draftMonth,
          selectedYear: draftYear,
        };
        setAttFilterType('farm');
        setSelectedFarm(draftFarm);
        setSelectedWorker('');
        setSelectedMonth(draftMonth);
        setSelectedYear(draftYear);
        setShowFilterModal(false);
        fetchAttendanceReport(draftFarm, '', draftMonth, draftYear);
      } else {
        if (!draftWorker) {
          Alert.alert(t('Filter Required'), t('Please select a staff member.'));
          return;
        }
        cachedAttendanceFilters = {
          attFilterType: 'staff',
          selectedFarm: '',
          selectedWorker: draftWorker,
          selectedMonth: draftMonth,
          selectedYear: draftYear,
        };
        setAttFilterType('staff');
        setSelectedFarm('');
        setSelectedWorker(draftWorker);
        setSelectedMonth(draftMonth);
        setSelectedYear(draftYear);
        setShowFilterModal(false);
        fetchAttendanceReport('', draftWorker, draftMonth, draftYear);
      }
    } else if (activeReport === 'payment') {
      if (!draftWorker) {
        Alert.alert(t('Filter Required'), t('Please select a staff member.'));
        return;
      }
      cachedPaymentFilters = {
        selectedWorker: draftWorker,
        includeFamily: draftIncludeFamily,
        includeSettled: draftIncludeSettled,
        fromDate: draftFromDate,
        toDate: draftToDate,
      };
      setSelectedWorker(draftWorker);
      setIncludeFamily(draftIncludeFamily);
      setIncludeSettled(draftIncludeSettled);
      setFromDate(draftFromDate);
      setToDate(draftToDate);
      setShowFilterModal(false);
      fetchPaymentReport(
        draftWorker,
        draftFromDate,
        draftToDate,
        draftIncludeFamily,
        draftIncludeSettled
      );
    } else if (activeReport === 'activity') {
      if (!draftFarm) {
        Alert.alert(t('Filter Required'), t('Please select a farm.'));
        return;
      }
      cachedActivityFilters = {
        selectedFarm: draftFarm,
        selectedCycle: draftCycle,
        fromDate: draftFromDate,
        toDate: draftToDate,
      };
      setSelectedFarm(draftFarm);
      setSelectedCycle(draftCycle);
      setFromDate(draftFromDate);
      setToDate(draftToDate);
      setShowFilterModal(false);
      fetchActivityReport(draftFarm, draftCycle, draftFromDate, draftToDate);
    } else if (activeReport === 'expense') {
      if (!draftFarm) {
        Alert.alert(t('Filter Required'), t('Please select a farm.'));
        return;
      }
      cachedExpenseFilters = {
        selectedFarm: draftFarm,
        selectedCycle: draftCycle,
        fromDate: draftFromDate,
        toDate: draftToDate,
      };
      setSelectedFarm(draftFarm);
      setSelectedCycle(draftCycle);
      setFromDate(draftFromDate);
      setToDate(draftToDate);
      setShowFilterModal(false);
      fetchExpenseReport(draftFarm, draftCycle, draftFromDate, draftToDate);
    }
  };

  // Format currency
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const years = useMemo(
    () => Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i),
    []
  );

  // Trigger report export and sharing sheet
  const handleExport = async (format: ReportExportFormat) => {
    if (!activeReport) return;

    if (activeReport === 'attendance' && attFilterType === 'staff' && !selectedWorker) {
      Alert.alert(t('Filter Required'), t('Please select a staff member before exporting.'));
      return;
    }
    if (activeReport === 'payment' && !selectedWorker) {
      Alert.alert(t('Filter Required'), t('Please select a Staff member before exporting.'));
      return;
    }
    if ((activeReport === 'activity' || activeReport === 'expense') && !selectedFarm) {
      Alert.alert(t('Filter Required'), t('Please select a Farm before exporting.'));
      return;
    }

    setExportLoading(true);
    setExportingFormat(format);
    setShowExportModal(false);

    try {
      const params =
        activeReport === 'attendance'
          ? {
              farm_id: attFilterType === 'farm' && selectedFarm ? selectedFarm : undefined,
              farm_staff_id: attFilterType === 'staff' && selectedWorker ? selectedWorker : undefined,
              month: selectedMonth || undefined,
              year: selectedYear || undefined,
            }
          : {
              farm_id: selectedFarm || undefined,
              farm_staff_id: selectedWorker || undefined,
              include_family: activeReport === 'payment' ? includeFamily : undefined,
              include_settled: activeReport === 'payment' ? includeSettled : undefined,
              crop_cycle_id: selectedCycle || undefined,
              from_date: fromDate || undefined,
              to_date: toDate || undefined,
            };

      const titleName =
        activeReport === 'attendance'
          ? t('Attendance Report')
          : activeReport === 'payment'
          ? t('Payment Report')
          : activeReport === 'activity'
          ? t('Activities Report')
          : t('Expenses Report');

      await downloadAndShareReport(activeReport, format, params, {
        dialogTitle: `${titleName} (${format.toUpperCase()})`,
      });
    } finally {
      setExportLoading(false);
      setExportingFormat(null);
    }
  };

  // Render Active Filter Chips Bar (matches PWA .farm-report-filter-card)
  const renderActiveFilterChips = () => {
    if (!activeReport) return null;

    return (
      <View style={styles.filterCard}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScrollContent}
        >
          {/* Attendance Chips */}
          {activeReport === 'attendance' && (
            <>
              {attFilterType === 'farm' ? (
                <TouchableOpacity
                  style={[styles.chip, styles.chipGreen]}
                  onPress={openFiltersModal}
                  activeOpacity={0.7}
                >
                  <Ionicons name="business-outline" size={13} color="#0f8f64" />
                  <Text style={[styles.chipText, styles.chipTextGreen]}>
                    {t('By Farm: :name', { name: selectedFarmName || t('All Locations') })}
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.chip, styles.chipGreen]}
                  onPress={openFiltersModal}
                  activeOpacity={0.7}
                >
                  <Ionicons name="person-outline" size={13} color="#0f8f64" />
                  <Text style={[styles.chipText, styles.chipTextGreen]}>
                    {t('By Staff: :name', { name: selectedWorkerName || t('Select staff member') })}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.chip, styles.chipGreen]}
                onPress={openFiltersModal}
                activeOpacity={0.7}
              >
                <Ionicons name="calendar-outline" size={13} color="#0f8f64" />
                <Text style={[styles.chipText, styles.chipTextGreen]}>
                  {t('Date: :range', {
                    range: `${
                      MONTHS.find((m) => m.value === selectedMonth)?.label
                        ? t(MONTHS.find((m) => m.value === selectedMonth)!.label)
                        : selectedMonth
                    } ${selectedYear}`,
                  })}
                </Text>
              </TouchableOpacity>
            </>
          )}

          {/* Payment Chips */}
          {activeReport === 'payment' && (
            <>
              <TouchableOpacity
                style={[styles.chip, selectedWorkerName ? styles.chipGreen : styles.chipWarning]}
                onPress={openFiltersModal}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="person-outline"
                  size={13}
                  color={selectedWorkerName ? '#0f8f64' : '#b7791f'}
                />
                <Text
                  style={[
                    styles.chipText,
                    selectedWorkerName ? styles.chipTextGreen : styles.chipTextWarning,
                  ]}
                >
                  {t('Staff: :name', { name: selectedWorkerName || t('Select') })}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.chip, styles.chipGreen]}
                onPress={openFiltersModal}
                activeOpacity={0.7}
              >
                <Ionicons name="calendar-outline" size={13} color="#0f8f64" />
                <Text style={[styles.chipText, styles.chipTextGreen]}>
                  {t('Date: :range', { range: getSelectedRangeLabel(fromDate, toDate) })}
                </Text>
              </TouchableOpacity>

              {includeSettled && (
                <TouchableOpacity
                  style={[styles.chip, styles.chipGreen]}
                  onPress={openFiltersModal}
                  activeOpacity={0.7}
                >
                  <Ionicons name="checkmark-done-outline" size={13} color="#0f8f64" />
                  <Text style={[styles.chipText, styles.chipTextGreen]}>
                    {t('Settled: Included')}
                  </Text>
                </TouchableOpacity>
              )}

              {includeFamily && (
                <TouchableOpacity
                  style={[styles.chip, styles.chipGreen]}
                  onPress={openFiltersModal}
                  activeOpacity={0.7}
                >
                  <Ionicons name="people-outline" size={13} color="#0f8f64" />
                  <Text style={[styles.chipText, styles.chipTextGreen]}>
                    {t('Family: Included')}
                  </Text>
                </TouchableOpacity>
              )}
            </>
          )}

          {/* Activity & Expense Chips */}
          {(activeReport === 'activity' || activeReport === 'expense') && (
            <>
              <TouchableOpacity
                style={[styles.chip, selectedFarmName ? styles.chipGreen : styles.chipWarning]}
                onPress={openFiltersModal}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="business-outline"
                  size={13}
                  color={selectedFarmName ? '#0f8f64' : '#b7791f'}
                />
                <Text
                  style={[
                    styles.chipText,
                    selectedFarmName ? styles.chipTextGreen : styles.chipTextWarning,
                  ]}
                >
                  {t('Farm: :name', { name: selectedFarmName || t('Select') })}
                </Text>
              </TouchableOpacity>

              {selectedCycleName && (
                <TouchableOpacity
                  style={[styles.chip, styles.chipGreen]}
                  onPress={openFiltersModal}
                  activeOpacity={0.7}
                >
                  <Ionicons name="leaf-outline" size={13} color="#0f8f64" />
                  <Text style={[styles.chipText, styles.chipTextGreen]}>
                    {t('Farm Cycle: :name', { name: selectedCycleName })}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.chip, styles.chipGreen]}
                onPress={openFiltersModal}
                activeOpacity={0.7}
              >
                <Ionicons name="calendar-outline" size={13} color="#0f8f64" />
                <Text style={[styles.chipText, styles.chipTextGreen]}>
                  {t('Date: :range', { range: getSelectedRangeLabel(fromDate, toDate) })}
                </Text>
              </TouchableOpacity>
            </>
          )}

          {/* Reset All Chip when active filters exist */}
          {hasActiveFilters && (
            <TouchableOpacity
              style={[styles.chip, styles.chipReset]}
              onPress={resetFiltersToDefault}
              activeOpacity={0.7}
            >
              <Ionicons name="refresh-outline" size={13} color="#a16207" />
              <Text style={[styles.chipText, styles.chipTextReset]}>{t('Reset All')}</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>
    );
  };

  // Render Selected Entity Summary Card (matches PWA .farm-report-summary-card)
  const renderSummaryCard = () => {
    if (activeReport === 'attendance') {
      const titleVal = selectedWorkerName || selectedFarmName || t('All Farms');
      const metaVal = `${selectedWorkerName && selectedFarmName ? `${selectedFarmName} • ` : ''}${
        MONTHS.find((m) => m.value === selectedMonth)?.label
          ? t(MONTHS.find((m) => m.value === selectedMonth)!.label)
          : selectedMonth
      } ${selectedYear}`;

      return (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>
            {selectedWorkerName ? t('Selected Staff') : t('Selected Farm')}
          </Text>
          <Text style={styles.summaryValue}>{titleVal}</Text>
          <Text style={styles.summaryMeta}>{metaVal}</Text>
        </View>
      );
    }

    if (activeReport === 'payment' && selectedWorkerName) {
      return (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>{t('Selected Staff')}</Text>
          <Text style={styles.summaryValue}>{selectedWorkerName}</Text>
          <Text style={styles.summaryMeta}>
            {getSelectedRangeLabel(fromDate, toDate)}
            {includeFamily ? ` • ${t('Family: Included')}` : ''}
          </Text>
        </View>
      );
    }

    if ((activeReport === 'activity' || activeReport === 'expense') && selectedFarmName) {
      return (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>{t('Selected Farm')}</Text>
          <Text style={styles.summaryValue}>{selectedFarmName}</Text>
          <Text style={styles.summaryMeta}>
            {selectedCycleName || t('All Farm Cycles')} • {getSelectedRangeLabel(fromDate, toDate)}
          </Text>
        </View>
      );
    }

    return null;
  };

  // Reusable empty report card (matches PWA .farm-report-empty-card)
  const renderEmptyReport = (
    title: string,
    subtitle: string,
    iconName: keyof typeof Ionicons.glyphMap
  ) => (
    <View style={styles.emptyCard}>
      <View style={styles.emptyCardIcon}>
        <Ionicons name={iconName} size={32} color={colors.slate400} />
      </View>
      <Text style={styles.emptyCardTitle}>{title}</Text>
      <Text style={styles.emptyCardCopy}>{subtitle}</Text>
      <View style={styles.emptyCardActions}>
        <TouchableOpacity
          style={styles.emptyCardPrimaryBtn}
          onPress={openFiltersModal}
          activeOpacity={0.8}
        >
          <Ionicons name="funnel-outline" size={16} color={colors.white} />
          <Text style={styles.emptyCardPrimaryBtnText}>{t('Open Filters')}</Text>
        </TouchableOpacity>

        {hasActiveFilters && (
          <TouchableOpacity
            style={styles.emptyCardLinkBtn}
            onPress={resetFiltersToDefault}
            activeOpacity={0.7}
          >
            <Text style={styles.emptyCardLinkBtnText}>{t('Reset To Default View')}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  // Bottom Sheet Filter Modal (matches PWA .farm-report-modal)
  const renderFilterModal = () => (
    <ModalSheet
      visible={showFilterModal}
      onClose={() => setShowFilterModal(false)}
      title={t('Filter Reports')}
      kicker={filterModalSubtitle}
      footer={
        <View style={styles.modalFooterRow}>
          <TouchableOpacity
            style={styles.modalSecondaryBtn}
            onPress={() => setShowFilterModal(false)}
            activeOpacity={0.7}
          >
            <Text style={styles.modalSecondaryBtnText}>{t('Cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.modalPrimaryBtn}
            onPress={handleApplyFilters}
            activeOpacity={0.8}
          >
            <Text style={styles.modalPrimaryBtnText}>{t('Apply Filters')}</Text>
          </TouchableOpacity>
        </View>
      }
    >
      <View style={styles.modalBody}>
        {/* Attendance Filter Form */}
        {activeReport === 'attendance' && (
          <>
            <View style={styles.modalSection}>
              <Text style={styles.modalSectionLabel}>{t('Filter Type')}</Text>
              <View style={styles.filterTypeRow}>
                <TouchableOpacity
                  style={[
                    styles.filterTypeBtn,
                    draftAttFilterType === 'farm' && styles.filterTypeBtnActive,
                  ]}
                  onPress={() => setDraftAttFilterType('farm')}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name="business-outline"
                    size={16}
                    color={draftAttFilterType === 'farm' ? colors.white : colors.slate600}
                  />
                  <Text
                    style={[
                      styles.filterTypeBtnText,
                      draftAttFilterType === 'farm' && styles.filterTypeBtnTextActive,
                    ]}
                  >
                    {t('By Farm')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.filterTypeBtn,
                    draftAttFilterType === 'staff' && styles.filterTypeBtnActive,
                  ]}
                  onPress={() => setDraftAttFilterType('staff')}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name="person-outline"
                    size={16}
                    color={draftAttFilterType === 'staff' ? colors.white : colors.slate600}
                  />
                  <Text
                    style={[
                      styles.filterTypeBtnText,
                      draftAttFilterType === 'staff' && styles.filterTypeBtnTextActive,
                    ]}
                  >
                    {t('By Staff')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {draftAttFilterType === 'farm' ? (
              <SearchableSelect
                label={t('Farm')}
                placeholder={t('All Locations')}
                searchPlaceholder={t('Search farms...')}
                allowClear
                clearLabel={t('All Locations')}
                items={
                  filtersData?.farms.map((f) => ({
                    value: f.id.toString(),
                    label: f.name,
                    icon: 'business-outline',
                  })) || []
                }
                value={draftFarm}
                onSelect={(val) => setDraftFarm((val as string) || '')}
                containerStyle={{ marginBottom: spacing.md }}
              />
            ) : (
              <SearchableSelect
                label={t('Staff Member')}
                required
                placeholder={t('Select staff member')}
                searchPlaceholder={t('Search staff...')}
                items={
                  filtersData?.workers.map((w) => ({
                    value: w.ulid,
                    label: w.name,
                    icon: 'person-outline',
                  })) || []
                }
                value={draftWorker}
                onSelect={(val) => setDraftWorker((val as string) || '')}
                containerStyle={{ marginBottom: spacing.md }}
              />
            )}

            <View style={styles.modalSection}>
              <Text style={styles.modalSectionLabel}>{t('Month')}</Text>
              <QuickChipGroup
                options={MONTHS.map((m) => ({ label: t(m.label), value: m.value }))}
                selectedValue={draftMonth}
                onSelect={(val) => setDraftMonth(val as number)}
                scrollable
                size="sm"
              />
            </View>

            <View style={styles.modalSection}>
              <Text style={styles.modalSectionLabel}>{t('Year')}</Text>
              <QuickChipGroup
                options={years.map((y) => ({ label: y.toString(), value: y }))}
                selectedValue={draftYear}
                onSelect={(val) => setDraftYear(val as number)}
                scrollable
                size="sm"
              />
            </View>
          </>
        )}

        {/* Payment Filter Form */}
        {activeReport === 'payment' && (
          <>
            <SearchableSelect
              label={t('Staff Member')}
              required
              placeholder={t('Select staff member')}
              searchPlaceholder={t('Search staff members...')}
              items={
                filtersData?.workers.map((w) => ({
                  value: w.ulid,
                  label: w.name,
                  icon: 'person-outline',
                })) || []
              }
              value={draftWorker}
              onSelect={(val) => setDraftWorker((val as string) || '')}
              containerStyle={{ marginBottom: spacing.md }}
            />

            <View style={styles.familyToggleRow}>
              <View style={{ flex: 1, paddingRight: spacing.sm }}>
                <Text style={styles.familyToggleTitle}>{t('Include settled payments')}</Text>
                <Text style={styles.familyToggleSubtitle}>
                  {t('Show payments that have already been settled')}
                </Text>
              </View>
              <Switch
                value={draftIncludeSettled}
                onValueChange={setDraftIncludeSettled}
                trackColor={{ false: colors.slate200, true: colors.primarySurface }}
                thumbColor={draftIncludeSettled ? colors.primary : colors.slate400}
              />
            </View>

            <View style={styles.familyToggleRow}>
              <View style={{ flex: 1, paddingRight: spacing.sm }}>
                <Text style={styles.familyToggleTitle}>{t("Include family members' payments")}</Text>
                <Text style={styles.familyToggleSubtitle}>
                  {t('Aggregate payments for family members')}
                </Text>
              </View>
              <Switch
                value={draftIncludeFamily}
                onValueChange={setDraftIncludeFamily}
                trackColor={{ false: colors.slate200, true: colors.primarySurface }}
                thumbColor={draftIncludeFamily ? colors.primary : colors.slate400}
              />
            </View>

            <View style={styles.dateRowContainer}>
              <View style={{ flex: 1 }}>
                <ModernDatePicker
                  label={t('From Date')}
                  value={draftFromDate}
                  onChange={setDraftFromDate}
                />
              </View>
              <View style={{ flex: 1 }}>
                <ModernDatePicker
                  label={t('To Date')}
                  value={draftToDate}
                  onChange={setDraftToDate}
                />
              </View>
            </View>

            <View style={[styles.modalSection, { marginTop: spacing.sm }]}>
              <Text style={styles.modalSectionLabel}>{t('Window Presets:')}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.smallPresetRow}
              >
                <TouchableOpacity
                  style={styles.smallPresetChip}
                  onPress={() => applyDraftDatePreset('all')}
                >
                  <Text style={styles.smallPresetText}>{t('All Dates')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.smallPresetChip}
                  onPress={() => applyDraftDatePreset('month')}
                >
                  <Text style={styles.smallPresetText}>{t('This Month')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.smallPresetChip}
                  onPress={() => applyDraftDatePreset('30days')}
                >
                  <Text style={styles.smallPresetText}>{t('Last 30 Days')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.smallPresetChip}
                  onPress={() => applyDraftDatePreset('quarter')}
                >
                  <Text style={styles.smallPresetText}>{t('Quarter')}</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </>
        )}

        {/* Activity & Expense Filter Form */}
        {(activeReport === 'activity' || activeReport === 'expense') && (
          <>
            <SearchableSelect
              label={t('Farm')}
              required
              placeholder={t('Select farm')}
              searchPlaceholder={t('Search farms...')}
              items={
                filtersData?.farms.map((f) => ({
                  value: f.id.toString(),
                  label: f.name,
                  icon: 'business-outline',
                })) || []
              }
              value={draftFarm}
              onSelect={(val) => {
                const nextFarm = (val as string) || '';
                setDraftFarm(nextFarm);
                setDraftCycle('');
              }}
              containerStyle={{ marginBottom: spacing.md }}
            />

            {draftFarm ? (
              <SearchableSelect
                label={t('Farm Cycle')}
                placeholder={t('All Farm Cycles')}
                searchPlaceholder={t('Search farm cycles...')}
                allowClear
                clearLabel={t('All Farm Cycles')}
                items={
                  filtersData?.crop_cycles
                    .filter((c) => c.farm_id.toString() === draftFarm)
                    .map((c) => ({
                      value: c.id.toString(),
                      label: c.label,
                      icon: 'leaf-outline',
                    })) || []
                }
                value={draftCycle}
                onSelect={(val) => setDraftCycle((val as string) || '')}
                containerStyle={{ marginBottom: spacing.md }}
              />
            ) : null}

            <View style={styles.dateRowContainer}>
              <View style={{ flex: 1 }}>
                <ModernDatePicker
                  label={t('From Date')}
                  value={draftFromDate}
                  onChange={setDraftFromDate}
                />
              </View>
              <View style={{ flex: 1 }}>
                <ModernDatePicker
                  label={t('To Date')}
                  value={draftToDate}
                  onChange={setDraftToDate}
                />
              </View>
            </View>

            <View style={[styles.modalSection, { marginTop: spacing.sm }]}>
              <Text style={styles.modalSectionLabel}>{t('Window Presets:')}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.smallPresetRow}
              >
                <TouchableOpacity
                  style={styles.smallPresetChip}
                  onPress={() => applyDraftDatePreset('all')}
                >
                  <Text style={styles.smallPresetText}>{t('All Dates')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.smallPresetChip}
                  onPress={() => applyDraftDatePreset('month')}
                >
                  <Text style={styles.smallPresetText}>{t('This Month')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.smallPresetChip}
                  onPress={() => applyDraftDatePreset('30days')}
                >
                  <Text style={styles.smallPresetText}>{t('Last 30 Days')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.smallPresetChip}
                  onPress={() => applyDraftDatePreset('quarter')}
                >
                  <Text style={styles.smallPresetText}>{t('Quarter')}</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </>
        )}
      </View>
    </ModalSheet>
  );

  // Reusable export action bar rendered in each report screen
  const renderExportToolbar = () => (
    <View style={styles.exportToolbar}>
      <TouchableOpacity
        style={[styles.exportActionBtn, styles.exportPdfBtn]}
        onPress={() => handleExport('pdf')}
        disabled={exportLoading}
        activeOpacity={0.7}
      >
        {exportLoading && exportingFormat === 'pdf' ? (
          <ActivityIndicator size="small" color="#dc2626" />
        ) : (
          <>
            <Ionicons name="document-text" size={15} color="#dc2626" />
            <Text style={styles.exportPdfText}>{t('Export PDF')}</Text>
          </>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.exportActionBtn, styles.exportExcelBtn]}
        onPress={() => handleExport('xlsx')}
        disabled={exportLoading}
        activeOpacity={0.7}
      >
        {exportLoading && exportingFormat === 'xlsx' ? (
          <ActivityIndicator size="small" color="#15803d" />
        ) : (
          <>
            <Ionicons name="grid" size={15} color="#15803d" />
            <Text style={styles.exportExcelText}>{t('Export Excel')}</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );

  // Render Sub-Views based on activeReport
  const renderContent = () => {
    if (loadingFilters) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>{t('Loading analytics filters...')}</Text>
        </View>
      );
    }

    // Report Hub Dashboard Menu
    if (!activeReport) {
      return (
        <ScrollView contentContainerStyle={styles.menuContainer} showsVerticalScrollIndicator={false}>
          {/* Staff Reports */}
          <View style={styles.reportsSection}>
            <Text style={styles.sectionTitle}>{t('Staff Reports')}</Text>

            <TouchableOpacity
              style={[styles.reportCard, styles.isAttendance]}
              onPress={() => selectReport('attendance')}
              activeOpacity={0.7}
            >
              <View style={[styles.reportIconBox, { backgroundColor: '#ecfdf5' }]}>
                <Ionicons name="clipboard-outline" size={24} color="#059669" />
              </View>
              <View style={styles.reportContent}>
                <Text style={styles.reportTitle}>{t('Attendance Report')}</Text>
                <Text style={styles.reportDesc}>{t('Track daily staff presence, work hours, and availability.')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.reportCard, styles.isPayment]}
              onPress={() => selectReport('payment')}
              activeOpacity={0.7}
            >
              <View style={[styles.reportIconBox, { backgroundColor: '#eff6ff' }]}>
                <Ionicons name="card-outline" size={24} color="#2563eb" />
              </View>
              <View style={styles.reportContent}>
                <Text style={styles.reportTitle}>{t('Payment Report')}</Text>
                <Text style={styles.reportDesc}>{t('View staff salary disbursements, advances, and settlements.')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          <View style={styles.reportsSeparator} />

          {/* Farm Reports */}
          <View style={styles.reportsSection}>
            <Text style={styles.sectionTitle}>{t('Farm Reports')}</Text>

            <TouchableOpacity
              style={[styles.reportCard, styles.isActivity]}
              onPress={() => selectReport('activity')}
              activeOpacity={0.7}
            >
              <View style={[styles.reportIconBox, { backgroundColor: '#fff7ed' }]}>
                <Ionicons name="clipboard-outline" size={24} color="#ea580c" />
              </View>
              <View style={styles.reportContent}>
                <Text style={styles.reportTitle}>{t('Activities Report')}</Text>
                <Text style={styles.reportDesc}>{t('Review farm work logs by farm, cycle, and date range.')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.reportCard, styles.isExpense]}
              onPress={() => selectReport('expense')}
              activeOpacity={0.7}
            >
              <View style={[styles.reportIconBox, { backgroundColor: '#fef2f2' }]}>
                <Ionicons name="cash-outline" size={24} color="#dc2626" />
              </View>
              <View style={styles.reportContent}>
                <Text style={styles.reportTitle}>{t('Expenses Report')}</Text>
                <Text style={styles.reportDesc}>{t('Track expense entries and spending by farm, cycle, and date range.')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          {/* Coming Soon Card */}
          <View style={styles.soonCard}>
            <Text style={styles.soonTitle}>{t('More Reports Coming Soon')}</Text>
            <Text style={styles.soonCopy}>
              {t('We are adding more useful reports soon to help you track your farm operations better.')}
            </Text>
          </View>
        </ScrollView>
      );
    }

    // ----------------------------------------------------
    // ATTENDANCE REPORT VIEW
    // ----------------------------------------------------
    if (activeReport === 'attendance') {
      const staffDisplayName =
        selectedWorkerName || attendanceData?.rows?.[0]?.staff_name || t('Staff');
      const staffInitial = staffDisplayName.trim().slice(0, 1).toUpperCase() || 'S';

      return (
        <View style={styles.reportContainer}>
          {reportLoading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>{t('Generating attendance report...')}</Text>
            </View>
          ) : attFilterType === 'staff' && !selectedWorker ? (
            renderEmptyReport(
              t('Select a Staff Member'),
              t('Choose a staff member from the filters above to generate the attendance summary.'),
              'clipboard-outline'
            )
          ) : !attendanceData || attendanceData.rows.length === 0 ? (
            <ScrollView contentContainerStyle={styles.reportListContent}>
              {renderEmptyReport(
                t('No reports found'),
                t('No muster records found for this period. Try adjusting your month or filter.'),
                'calendar-outline'
              )}
            </ScrollView>
          ) : (
            <ScrollView
              contentContainerStyle={styles.reportListContent}
              showsVerticalScrollIndicator={false}
            >
              {/* By Staff: Staff Detail Card & 3 Metric Cards (Present / Half Day / Absent) */}
              {attFilterType === 'staff' && (
                <View style={{ gap: 12, marginBottom: 12 }}>
                  <View style={styles.attStaffDetailCard}>
                    <View style={styles.attStaffDetailRow}>
                      <View style={styles.attStaffDetailAvatar}>
                        <Text style={styles.attStaffDetailAvatarText}>{staffInitial}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.attStaffDetailName}>{staffDisplayName}</Text>
                        <View style={styles.attStaffDetailLocationRow}>
                          <Ionicons name="location-outline" size={13} color={colors.slate500} />
                          <Text style={styles.attStaffDetailLocationText} numberOfLines={1}>
                            {attendanceMatrix.assignedFarmsLabel}
                          </Text>
                        </View>
                        <View style={styles.attStaffDetailMetaRow}>
                          <View style={styles.attStaffDetailPill}>
                            <Text style={styles.attStaffDetailPillText}>
                              {attendanceMatrix.rangeLabel}
                            </Text>
                          </View>
                          <View style={styles.attStaffDetailPill}>
                            <Text style={styles.attStaffDetailPillText}>
                              {t('Total Attendance: :count', {
                                count: attendanceData.summary.total_attendance,
                              })}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  </View>

                  <View style={styles.attMetricsGrid}>
                    <View style={[styles.attMetricCard, styles.attMetricPresent]}>
                      <Text style={styles.attMetricLabel}>{t('Present')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#0f8f64' }]}>
                        {attendanceData.summary.present}
                      </Text>
                    </View>
                    <View style={[styles.attMetricCard, styles.attMetricHalf]}>
                      <Text style={styles.attMetricLabel}>{t('Half Day')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#b7791f' }]}>
                        {attendanceData.summary.half_day}
                      </Text>
                    </View>
                    <View style={[styles.attMetricCard, styles.attMetricAbsent]}>
                      <Text style={styles.attMetricLabel}>{t('Absent')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#475569' }]}>
                        {attendanceData.summary.absent}
                      </Text>
                    </View>
                  </View>
                </View>
              )}

              {/* Attendance Matrix Card */}
              <View style={styles.attMatrixCard}>
                <View style={styles.attMatrixHeader}>
                  <View>
                    <Text style={styles.attMatrixTitle}>{t('Attendance')}</Text>
                    <Text style={styles.attMatrixSubtitle}>{attendanceMatrix.rangeLabel}</Text>
                  </View>
                  <View style={styles.attLegendRow}>
                    <View style={styles.attLegendItem}>
                      <View style={[styles.attLegendDot, { backgroundColor: '#0f8f64' }]} />
                      <Text style={styles.attLegendText}>{t('Present')}</Text>
                    </View>
                    <View style={styles.attLegendItem}>
                      <View style={[styles.attLegendDot, { backgroundColor: '#f59e0b' }]} />
                      <Text style={styles.attLegendText}>{t('Half Day')}</Text>
                    </View>
                    <View style={styles.attLegendItem}>
                      <View style={[styles.attLegendDot, { backgroundColor: '#94a3b8' }]} />
                      <Text style={styles.attLegendText}>{t('Absent')}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.attMatrixTableWrap}>
                  {/* Fixed Left Column: Staff Name */}
                  <View style={styles.attMatrixFixedCol}>
                    <View style={[styles.attMatrixHeaderCell, styles.attMatrixStaffHeader]}>
                      <Text style={styles.attMatrixThText}>{t('Staff Name')}</Text>
                    </View>
                    {attendanceMatrix.visibleRows.map((row) => (
                      <View key={row.name} style={styles.attMatrixStaffCell}>
                        <View style={styles.attMatrixAvatar}>
                          <Text style={styles.attMatrixAvatarText}>{row.initials}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.attMatrixStaffName} numberOfLines={1}>
                            {row.name}
                          </Text>
                          <Text style={styles.attMatrixStaffMeta}>{row.summary}</Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* Horizontally Scrollable Day Columns + Total */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ flex: 1 }}
                  >
                    <View>
                      {/* Day Header Row */}
                      <View style={styles.attMatrixDaysHeaderRow}>
                        {attendanceMatrix.dates.map((d) => (
                          <View key={d.dateKey} style={styles.attMatrixDayHeaderCell}>
                            <Text style={styles.attMatrixDayLetter}>{d.weekdayLetter}</Text>
                            <Text style={styles.attMatrixDayNum}>{d.dayNum}</Text>
                          </View>
                        ))}
                        <View style={styles.attMatrixTotalHeaderCell}>
                          <Text style={styles.attMatrixThText}>{t('Total')}</Text>
                        </View>
                      </View>

                      {/* Day Body Rows */}
                      {attendanceMatrix.visibleRows.map((row) => (
                        <View key={row.name} style={styles.attMatrixDaysBodyRow}>
                          {attendanceMatrix.dates.map((d) => {
                            const status = row.cells[d.dateKey];
                            const dotColor =
                              status === 'PRESENT'
                                ? '#0f8f64'
                                : status === 'HALF_DAY'
                                ? '#f59e0b'
                                : status === 'ABSENT'
                                ? '#94a3b8'
                                : '#e2e8f0';
                            const isMissing = !status;

                            return (
                              <View key={d.dateKey} style={styles.attMatrixDayCell}>
                                <View
                                  style={[
                                    styles.attStatusDot,
                                    isMissing && styles.attStatusDotMissing,
                                    { backgroundColor: dotColor },
                                  ]}
                                />
                              </View>
                            );
                          })}
                          <View style={styles.attMatrixTotalCell}>
                            <Text style={styles.attMatrixTotalText}>{row.score}</Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                </View>

                {/* Matrix Pagination Footer */}
                {attendanceMatrix.totalRows > 7 && (
                  <View style={styles.attMatrixFooter}>
                    <TouchableOpacity
                      style={[
                        styles.attPageBtn,
                        attendanceMatrix.currentPage <= 1 && styles.attPageBtnDisabled,
                      ]}
                      disabled={attendanceMatrix.currentPage <= 1}
                      onPress={() => setAttMatrixPage((p) => Math.max(1, p - 1))}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.attPageBtnText}>{t('Prev')}</Text>
                    </TouchableOpacity>

                    <Text style={styles.attPageInfo}>
                      {t('Page :page of :total', {
                        page: attendanceMatrix.currentPage,
                        total: attendanceMatrix.totalPages,
                      })}
                    </Text>

                    <TouchableOpacity
                      style={[
                        styles.attPageBtn,
                        attendanceMatrix.currentPage >= attendanceMatrix.totalPages &&
                          styles.attPageBtnDisabled,
                      ]}
                      disabled={attendanceMatrix.currentPage >= attendanceMatrix.totalPages}
                      onPress={() =>
                        setAttMatrixPage((p) => Math.min(attendanceMatrix.totalPages, p + 1))
                      }
                      activeOpacity={0.75}
                    >
                      <Text style={styles.attPageBtnText}>{t('Next')}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              <View style={{ marginTop: 12 }}>{renderExportToolbar()}</View>
            </ScrollView>
          )}
        </View>
      );
    }

    // ----------------------------------------------------
    // PAYMENT REPORT VIEW
    // ----------------------------------------------------
    if (activeReport === 'payment') {
      const staffName = selectedWorkerName || t('Staff');
      const parts = staffName.trim().split(/\s+/);
      const staffInitials =
        parts.length >= 2
          ? `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase()
          : staffName.slice(0, 2).toUpperCase() || 'S';
      const rangeLabel = getSelectedRangeLabel(fromDate, toDate);

      return (
        <View style={styles.reportContainer}>
          {reportLoading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>{t('Loading payment vouchers...')}</Text>
            </View>
          ) : !selectedWorker ? (
            renderEmptyReport(
              t('Select a Staff Member'),
              t('Choose a staff member from the filters above to audit salary advances, payments, and payouts.'),
              'cash-outline'
            )
          ) : (
            <ScrollView
              contentContainerStyle={styles.reportListContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Staff Detail Card */}
              <View style={[styles.attStaffDetailCard, { marginBottom: 12 }]}>
                <View style={styles.attStaffDetailRow}>
                  <View style={styles.attStaffDetailAvatar}>
                    <Text style={styles.attStaffDetailAvatarText}>{staffInitials}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.payStaffDetailKicker}>{t('SELECTED STAFF')}</Text>
                    <Text style={styles.attStaffDetailName}>{staffName}</Text>
                    <View style={styles.attStaffDetailMetaRow}>
                      <View style={styles.attStaffDetailPill}>
                        <Text style={styles.attStaffDetailPillText}>{rangeLabel}</Text>
                      </View>
                      <View style={styles.attStaffDetailPill}>
                        <Text style={styles.attStaffDetailPillText}>
                          {includeSettled ? t('Settled Included') : t('Unsettled Only')}
                        </Text>
                      </View>
                      {includeFamily && (
                        <View style={styles.attStaffDetailPill}>
                          <Text style={styles.attStaffDetailPillText}>{t('Family Included')}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              </View>

              {!paymentData || paymentData.rows.length === 0 ? (
                renderEmptyReport(
                  t('No reports found'),
                  t('No payment records found for this period. Try adjusting your date range or staff filter.'),
                  'cash-outline'
                )
              ) : (
                <>
                  {/* 3 Metric Cards: Total Paid / Entries / Top Method */}
                  <View style={[styles.attMetricsGrid, { marginBottom: 12 }]}>
                    <View style={[styles.attMetricCard, styles.attMetricPresent]}>
                      <Text style={styles.attMetricLabel}>{t('Total Paid')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#0f8f64', fontSize: 16 }]}>
                        {formatCurrency(paymentData.summary.total_amount)}
                      </Text>
                    </View>
                    <View style={styles.attMetricCard}>
                      <Text style={styles.attMetricLabel}>{t('Entries')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#0f172a', fontSize: 16 }]}>
                        {paymentViewData.totalRows}
                      </Text>
                    </View>
                    <View style={styles.attMetricCard}>
                      <Text style={styles.attMetricLabel}>{t('Top Method')}</Text>
                      <Text
                        style={[styles.attMetricValue, { color: '#1d4ed8', fontSize: 14 }]}
                        numberOfLines={1}
                      >
                        {paymentViewData.topMethod}
                      </Text>
                    </View>
                  </View>

                  {/* Payment History Table Card */}
                  <View style={styles.attMatrixCard}>
                    <View style={styles.attMatrixHeader}>
                      <View>
                        <Text style={styles.attMatrixTitle}>{t('Payment History')}</Text>
                        <Text style={styles.attMatrixSubtitle}>{rangeLabel}</Text>
                      </View>
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View>
                        {/* Table Header */}
                        <View style={styles.payTableHeaderRow}>
                          <Text style={[styles.payTableTh, styles.payColDate]}>{t('Date')}</Text>
                          <Text style={[styles.payTableTh, styles.payColAmount]}>{t('Amount')}</Text>
                          <Text style={[styles.payTableTh, styles.payColMethod]}>{t('Method')}</Text>
                          <Text style={[styles.payTableTh, styles.payColGivenBy]}>{t('Given By')}</Text>
                          <Text style={[styles.payTableTh, styles.payColNotes]}>{t('Notes')}</Text>
                        </View>

                        {/* Table Body */}
                        {paymentViewData.visibleRows.map((item) => (
                          <View key={item.id} style={styles.payTableBodyRow}>
                            <Text style={[styles.payTableTd, styles.payColDate]}>
                              {item.date && item.date !== '-'
                                ? new Date(item.date).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })
                                : '-'}
                            </Text>
                            <Text style={[styles.payTableTdAmount, styles.payColAmount]}>
                              {formatCurrency(item.amount)}
                            </Text>
                            <Text style={[styles.payTableTdMeta, styles.payColMethod]} numberOfLines={1}>
                              {item.payment_method?.replace('_', ' ') || '-'}
                            </Text>
                            <Text style={[styles.payTableTd, styles.payColGivenBy]} numberOfLines={1}>
                              {item.given_by || '-'}
                            </Text>
                            <Text style={[styles.payTableTdMeta, styles.payColNotes]} numberOfLines={2}>
                              {item.notes || '-'}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </ScrollView>

                    {/* 7-Row Pagination Footer */}
                    {paymentViewData.totalRows > 7 && (
                      <View style={styles.attMatrixFooter}>
                        <TouchableOpacity
                          style={[
                            styles.attPageBtn,
                            paymentViewData.currentPage <= 1 && styles.attPageBtnDisabled,
                          ]}
                          disabled={paymentViewData.currentPage <= 1}
                          onPress={() => setPaymentListPage((p) => Math.max(1, p - 1))}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.attPageBtnText}>{t('Prev')}</Text>
                        </TouchableOpacity>

                        <Text style={styles.attPageInfo}>
                          {t('Page :page of :total', {
                            page: paymentViewData.currentPage,
                            total: paymentViewData.totalPages,
                          })}
                        </Text>

                        <TouchableOpacity
                          style={[
                            styles.attPageBtn,
                            paymentViewData.currentPage >= paymentViewData.totalPages &&
                              styles.attPageBtnDisabled,
                          ]}
                          disabled={paymentViewData.currentPage >= paymentViewData.totalPages}
                          onPress={() =>
                            setPaymentListPage((p) => Math.min(paymentViewData.totalPages, p + 1))
                          }
                          activeOpacity={0.75}
                        >
                          <Text style={styles.attPageBtnText}>{t('Next')}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  <View style={{ marginTop: 12 }}>{renderExportToolbar()}</View>
                </>
              )}
            </ScrollView>
          )}
        </View>
      );
    }

    // ----------------------------------------------------
    // ACTIVITIES REPORT VIEW
    // ----------------------------------------------------
    if (activeReport === 'activity') {
      const farmLabel = selectedFarmName || t('Farm');
      const farmInitials = farmLabel.trim().slice(0, 2).toUpperCase() || 'F';
      const rangeLabel = getSelectedRangeLabel(fromDate, toDate);

      return (
        <View style={styles.reportContainer}>
          {reportLoading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>{t('Fetching activity timeline...')}</Text>
            </View>
          ) : !selectedFarm ? (
            renderEmptyReport(
              t('Select a Farm'),
              t('Select a farm and adjust the date range to view farm activity records.'),
              'construct-outline'
            )
          ) : (
            <ScrollView
              contentContainerStyle={styles.reportListContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Farm Context Card */}
              <View style={[styles.attStaffDetailCard, { marginBottom: 12 }]}>
                <View style={styles.attStaffDetailRow}>
                  <View style={[styles.attStaffDetailAvatar, { backgroundColor: '#fff7ed' }]}>
                    <Text style={[styles.attStaffDetailAvatarText, { color: '#ea580c' }]}>
                      {farmInitials}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.payStaffDetailKicker}>{t('SELECTED FARM')}</Text>
                    <Text style={styles.attStaffDetailName}>{farmLabel}</Text>
                    <View style={styles.attStaffDetailMetaRow}>
                      <View style={styles.attStaffDetailPill}>
                        <Text style={styles.attStaffDetailPillText}>{rangeLabel}</Text>
                      </View>
                      <View style={styles.attStaffDetailPill}>
                        <Text style={styles.attStaffDetailPillText}>
                          {selectedCycleName || t('All Farm Cycles')}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </View>

              {!activityData || activityData.rows.length === 0 ? (
                renderEmptyReport(
                  t('No reports found'),
                  t('No activity logs recorded for this selection. Try adjusting your date range or farm filter.'),
                  'clipboard-outline'
                )
              ) : (
                <>
                  {/* 3 Metric Cards: Total Activities / Completed / Open */}
                  <View style={[styles.attMetricsGrid, { marginBottom: 12 }]}>
                    <View style={[styles.attMetricCard, styles.attMetricPresent]}>
                      <Text style={styles.attMetricLabel}>{t('Total Activities')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#0f8f64', fontSize: 18 }]}>
                        {activityData.summary.total}
                      </Text>
                    </View>
                    <View style={styles.attMetricCard}>
                      <Text style={styles.attMetricLabel}>{t('Completed')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#1d4ed8', fontSize: 18 }]}>
                        {activityData.summary.completed}
                      </Text>
                    </View>
                    <View style={[styles.attMetricCard, styles.attMetricHalf]}>
                      <Text style={styles.attMetricLabel}>{t('Open')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#b7791f', fontSize: 18 }]}>
                        {activityData.summary.open}
                      </Text>
                    </View>
                  </View>

                  {/* Activity History Table Card */}
                  <View style={styles.attMatrixCard}>
                    <View style={styles.attMatrixHeader}>
                      <View>
                        <Text style={styles.attMatrixTitle}>{t('Activity History')}</Text>
                        <Text style={styles.attMatrixSubtitle}>{rangeLabel}</Text>
                      </View>
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View>
                        <View style={styles.payTableHeaderRow}>
                          <Text style={[styles.payTableTh, styles.payColDate]}>{t('Date')}</Text>
                          <Text style={[styles.payTableTh, styles.actColActivity]}>{t('Activity')}</Text>
                          {!selectedCycle && (
                            <Text style={[styles.payTableTh, styles.actColCycle]}>{t('Farm Cycle')}</Text>
                          )}
                          <Text style={[styles.payTableTh, styles.actColStatus]}>{t('Status')}</Text>
                          <Text style={[styles.payTableTh, styles.payColNotes]}>{t('Notes')}</Text>
                        </View>

                        {activityViewData.visibleRows.map((item) => {
                          const isCompleted = item.status === 'COMPLETED';
                          return (
                            <View key={item.id} style={styles.payTableBodyRow}>
                              <Text style={[styles.payTableTd, styles.payColDate]}>
                                {item.date && item.date !== '-'
                                  ? new Date(item.date).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })
                                  : '-'}
                              </Text>
                              <Text style={[styles.payTableTd, styles.actColActivity]} numberOfLines={2}>
                                {item.activity || '-'}
                              </Text>
                              {!selectedCycle && (
                                <Text style={[styles.payTableTdMeta, styles.actColCycle]} numberOfLines={1}>
                                  {item.cycle || '-'}
                                </Text>
                              )}
                              <View style={styles.actColStatus}>
                                <StatusBadge
                                  label={isCompleted ? t('Completed') : t('Pending')}
                                  variant={isCompleted ? 'success' : 'warning'}
                                  dot
                                />
                              </View>
                              <Text style={[styles.payTableTdMeta, styles.payColNotes]} numberOfLines={2}>
                                {item.notes || '-'}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </ScrollView>

                    {activityViewData.totalRows > 7 && (
                      <View style={styles.attMatrixFooter}>
                        <TouchableOpacity
                          style={[
                            styles.attPageBtn,
                            activityViewData.currentPage <= 1 && styles.attPageBtnDisabled,
                          ]}
                          disabled={activityViewData.currentPage <= 1}
                          onPress={() => setActivityListPage((p) => Math.max(1, p - 1))}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.attPageBtnText}>{t('Prev')}</Text>
                        </TouchableOpacity>

                        <Text style={styles.attPageInfo}>
                          {t('Page :page of :total', {
                            page: activityViewData.currentPage,
                            total: activityViewData.totalPages,
                          })}
                        </Text>

                        <TouchableOpacity
                          style={[
                            styles.attPageBtn,
                            activityViewData.currentPage >= activityViewData.totalPages &&
                              styles.attPageBtnDisabled,
                          ]}
                          disabled={activityViewData.currentPage >= activityViewData.totalPages}
                          onPress={() =>
                            setActivityListPage((p) => Math.min(activityViewData.totalPages, p + 1))
                          }
                          activeOpacity={0.75}
                        >
                          <Text style={styles.attPageBtnText}>{t('Next')}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  <View style={{ marginTop: 12 }}>{renderExportToolbar()}</View>
                </>
              )}
            </ScrollView>
          )}
        </View>
      );
    }

    // ----------------------------------------------------
    // EXPENSES REPORT VIEW
    // ----------------------------------------------------
    if (activeReport === 'expense') {
      const farmLabel = selectedFarmName || t('Farm');
      const farmInitials = farmLabel.trim().slice(0, 2).toUpperCase() || 'F';
      const rangeLabel = getSelectedRangeLabel(fromDate, toDate);

      return (
        <View style={styles.reportContainer}>
          {reportLoading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>{t('Compiling farm financial audit...')}</Text>
            </View>
          ) : !selectedFarm ? (
            renderEmptyReport(
              t('Select a Farm'),
              t('Select a farm and adjust the date range to view farm expense records.'),
              'receipt-outline'
            )
          ) : (
            <ScrollView
              contentContainerStyle={styles.reportListContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Farm Context Card */}
              <View style={[styles.attStaffDetailCard, { marginBottom: 12 }]}>
                <View style={styles.attStaffDetailRow}>
                  <View style={[styles.attStaffDetailAvatar, { backgroundColor: '#fef2f2' }]}>
                    <Text style={[styles.attStaffDetailAvatarText, { color: '#dc2626' }]}>
                      {farmInitials}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.payStaffDetailKicker}>{t('SELECTED FARM')}</Text>
                    <Text style={styles.attStaffDetailName}>{farmLabel}</Text>
                    <View style={styles.attStaffDetailMetaRow}>
                      <View style={styles.attStaffDetailPill}>
                        <Text style={styles.attStaffDetailPillText}>{rangeLabel}</Text>
                      </View>
                      <View style={styles.attStaffDetailPill}>
                        <Text style={styles.attStaffDetailPillText}>
                          {selectedCycleName || t('All Farm Cycles')}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </View>

              {!expenseData || expenseData.rows.length === 0 ? (
                renderEmptyReport(
                  t('No reports found'),
                  t('No expense records found for this period. Try adjusting your date range or farm filter.'),
                  'wallet-outline'
                )
              ) : (
                <>
                  {/* 3 Metric Cards: Total Spend / Entries / Completed Payments */}
                  <View style={[styles.attMetricsGrid, { marginBottom: 12 }]}>
                    <View style={[styles.attMetricCard, styles.attMetricPresent]}>
                      <Text style={styles.attMetricLabel}>{t('Total Spend')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#0f8f64', fontSize: 15 }]}>
                        {formatCurrency(expenseData.summary.total_spend)}
                      </Text>
                    </View>
                    <View style={styles.attMetricCard}>
                      <Text style={styles.attMetricLabel}>{t('Entries')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#1d4ed8', fontSize: 15 }]}>
                        {expenseData.summary.entries_count}
                      </Text>
                    </View>
                    <View style={styles.attMetricCard}>
                      <Text style={styles.attMetricLabel}>{t('Completed')}</Text>
                      <Text style={[styles.attMetricValue, { color: '#0f172a', fontSize: 15 }]}>
                        {formatCurrency(expenseData.summary.completed_amount)}
                      </Text>
                    </View>
                  </View>

                  {/* Expense History Table Card */}
                  <View style={styles.attMatrixCard}>
                    <View style={styles.attMatrixHeader}>
                      <View>
                        <Text style={styles.attMatrixTitle}>{t('Expense History')}</Text>
                        <Text style={styles.attMatrixSubtitle}>{rangeLabel}</Text>
                      </View>
                    </View>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View>
                        <View style={styles.payTableHeaderRow}>
                          <Text style={[styles.payTableTh, styles.payColDate]}>{t('Date')}</Text>
                          <Text style={[styles.payTableTh, styles.actColActivity]}>{t('Expense')}</Text>
                          <Text style={[styles.payTableTh, styles.actColCycle]}>{t('Farm Cycle')}</Text>
                          <Text style={[styles.payTableTh, styles.payColAmount]}>{t('Amount')}</Text>
                          <Text style={[styles.payTableTh, styles.actColStatus]}>{t('Status')}</Text>
                          <Text style={[styles.payTableTh, styles.payColMethod]}>{t('Method')}</Text>
                          <Text style={[styles.payTableTh, styles.payColNotes]}>{t('Notes')}</Text>
                        </View>

                        {expenseViewData.visibleRows.map((item) => {
                          const isCompleted = item.payment_status === 'COMPLETED';
                          return (
                            <View key={item.id} style={styles.payTableBodyRow}>
                              <Text style={[styles.payTableTd, styles.payColDate]}>
                                {item.date && item.date !== '-'
                                  ? new Date(item.date).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })
                                  : '-'}
                              </Text>
                              <Text style={[styles.payTableTd, styles.actColActivity]} numberOfLines={2}>
                                {item.category || '-'}
                              </Text>
                              <Text style={[styles.payTableTdMeta, styles.actColCycle]} numberOfLines={1}>
                                {item.cycle || '-'}
                              </Text>
                              <Text style={[styles.payTableTdAmount, styles.payColAmount]}>
                                {formatCurrency(item.amount)}
                              </Text>
                              <View style={styles.actColStatus}>
                                <StatusBadge
                                  label={item.payment_status}
                                  variant={isCompleted ? 'success' : 'danger'}
                                  dot
                                />
                              </View>
                              <Text style={[styles.payTableTdMeta, styles.payColMethod]} numberOfLines={1}>
                                {item.payment_method?.replace('_', ' ') || '-'}
                              </Text>
                              <Text style={[styles.payTableTdMeta, styles.payColNotes]} numberOfLines={2}>
                                {item.notes || '-'}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </ScrollView>

                    {expenseViewData.totalRows > 7 && (
                      <View style={styles.attMatrixFooter}>
                        <TouchableOpacity
                          style={[
                            styles.attPageBtn,
                            expenseViewData.currentPage <= 1 && styles.attPageBtnDisabled,
                          ]}
                          disabled={expenseViewData.currentPage <= 1}
                          onPress={() => setExpenseListPage((p) => Math.max(1, p - 1))}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.attPageBtnText}>{t('Prev')}</Text>
                        </TouchableOpacity>

                        <Text style={styles.attPageInfo}>
                          {t('Page :page of :total', {
                            page: expenseViewData.currentPage,
                            total: expenseViewData.totalPages,
                          })}
                        </Text>

                        <TouchableOpacity
                          style={[
                            styles.attPageBtn,
                            expenseViewData.currentPage >= expenseViewData.totalPages &&
                              styles.attPageBtnDisabled,
                          ]}
                          disabled={expenseViewData.currentPage >= expenseViewData.totalPages}
                          onPress={() =>
                            setExpenseListPage((p) => Math.min(expenseViewData.totalPages, p + 1))
                          }
                          activeOpacity={0.75}
                        >
                          <Text style={styles.attPageBtnText}>{t('Next')}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  <View style={{ marginTop: 12 }}>{renderExportToolbar()}</View>
                </>
              )}
            </ScrollView>
          )}
        </View>
      );
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />

      <View style={[styles.mainWrapper, { maxWidth: containerMaxWidth }]}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => {
              if (activeReport) {
                selectReport(null);
              } else {
                router.back();
              }
            }}
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={20} color="#475569" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {activeReport === 'attendance'
              ? t('Attendance Report')
              : activeReport === 'payment'
              ? t('Payment Report')
              : activeReport === 'activity'
              ? t('Activities Report')
              : activeReport === 'expense'
              ? t('Expenses Report')
              : t('Reports')}
          </Text>
          {activeReport ? (
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={openFiltersModal}
                accessibilityLabel={t('Filter Reports')}
              >
                <Ionicons name="funnel-outline" size={18} color="#166534" />
                {hasActiveFilters ? <View style={styles.activeDot} /> : null}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.headerIconBtn}
                onPress={() => setShowExportModal(true)}
                disabled={exportLoading}
                accessibilityLabel="Export options"
              >
                {exportLoading ? (
                  <ActivityIndicator size="small" color="#166534" />
                ) : (
                  <Ionicons name="share-outline" size={18} color="#166534" />
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.headerSpacer} />
          )}
        </View>

        {activeReport ? renderActiveFilterChips() : null}
        {renderContent()}
      </View>

      {/* Filter Bottom Sheet Modal */}
      {renderFilterModal()}

      {/* Export Options Bottom Modal */}
      <Modal
        visible={showExportModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowExportModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowExportModal(false)}
        >
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            <View style={styles.modalDragIndicator} />
            <Text style={styles.modalTitle}>{t('Export & Share Report')}</Text>
            <Text style={styles.modalSubtitle}>
              {t('Download and share reports in PDF or Excel format.')}
            </Text>

            <TouchableOpacity
              style={styles.exportModalOption}
              onPress={() => handleExport('pdf')}
              activeOpacity={0.7}
            >
              <View style={[styles.modalOptionIcon, { backgroundColor: '#fee2e2' }]}>
                <Ionicons name="document-text" size={24} color="#dc2626" />
              </View>
              <View style={styles.modalOptionInfo}>
                <Text style={styles.modalOptionTitle}>{t('Export as PDF')}</Text>
                <Text style={styles.modalOptionDesc}>
                  {t('Formatted PDF report ready for printing, archiving, or sharing.')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.exportModalOption}
              onPress={() => handleExport('xlsx')}
              activeOpacity={0.7}
            >
              <View style={[styles.modalOptionIcon, { backgroundColor: '#dcfce7' }]}>
                <Ionicons name="grid" size={24} color="#15803d" />
              </View>
              <View style={styles.modalOptionInfo}>
                <Text style={styles.modalOptionTitle}>{t('Export as Excel (.xlsx)')}</Text>
                <Text style={styles.modalOptionDesc}>
                  {t('Structured spreadsheet data compatible with Excel and Google Sheets.')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={() => setShowExportModal(false)}
              activeOpacity={0.7}
            >
              <Text style={styles.modalCancelText}>{t('Cancel')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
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
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#166534',
    textAlign: 'center',
    flex: 1,
  },
  headerSpacer: {
    width: 38,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  activeDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0f8f64',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  menuContainer: {
    padding: 16,
    paddingBottom: 60,
    gap: 16,
  },
  reportsSection: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: '#166534',
    paddingHorizontal: 2,
  },
  reportsSeparator: {
    height: 1,
    backgroundColor: '#cbd5e1',
    marginVertical: 4,
  },
  reportCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  isAttendance: {},
  isPayment: {},
  isActivity: {},
  isExpense: {},
  reportIconBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportContent: {
    flex: 1,
  },
  reportTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
  },
  reportDesc: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 3,
    fontWeight: '500',
    lineHeight: 16,
  },
  soonCard: {
    marginTop: 6,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  soonTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  soonCopy: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
    color: '#64748b',
    textAlign: 'center',
  },
  reportContainer: {
    flex: 1,
  },
  // Active Filter Chips Card (matches PWA .farm-report-filter-card)
  filterCard: {
    backgroundColor: '#eef2f7',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(203, 213, 225, 0.7)',
    paddingVertical: 9,
  },
  chipsScrollContent: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  chipGreen: {
    backgroundColor: '#dff8ea',
  },
  chipWarning: {
    backgroundColor: '#fef3c7',
  },
  chipReset: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipTextGreen: {
    color: '#0f8f64',
  },
  chipTextWarning: {
    color: '#b7791f',
  },
  chipTextReset: {
    color: '#a16207',
  },

  // Summary Card (matches PWA .farm-report-summary-card)
  summaryCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 14,
    marginBottom: spacing.md,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: '#64748b',
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 4,
  },
  summaryMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },

  // Empty Report Card (matches PWA .farm-report-empty-card)
  emptyCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginHorizontal: 16,
  },
  emptyCardIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 6,
  },
  emptyCardCopy: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 18,
  },
  emptyCardActions: {
    width: '100%',
    gap: 10,
    alignItems: 'center',
  },
  emptyCardPrimaryBtn: {
    width: '100%',
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: '#0f8f64',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyCardPrimaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  emptyCardLinkBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  emptyCardLinkBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f8f64',
  },

  // Filter Modal Body & Controls
  modalBody: {
    paddingTop: spacing.xs,
    gap: spacing.sm,
  },
  modalSection: {
    marginBottom: spacing.xs,
  },
  modalSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate600,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  filterTypeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  filterTypeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterTypeBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterTypeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.slate600,
  },
  filterTypeBtnTextActive: {
    color: colors.white,
  },
  modalPresetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modalPresetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  modalPresetText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  smallPresetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smallPresetChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  smallPresetText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  dateRowContainer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  familyToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    marginBottom: spacing.xs,
  },
  familyToggleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e293b',
  },
  familyToggleSubtitle: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  modalFooterRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalSecondaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSecondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  modalPrimaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: '#0f8f64',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },

  metricsGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  summaryTile: {
    flex: 1,
  },
  reportListContent: {
    padding: spacing.lg,
    paddingBottom: 90,
  },
  rowCard: {
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rowDate: {
    ...typography.caption,
    color: colors.slate600,
  },
  amountText: {
    ...typography.title2,
    fontWeight: '800',
    color: colors.primary,
  },
  rowTitle: {
    ...typography.title3,
    color: colors.slate900,
  },
  rowMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  rowMetaText: {
    fontSize: 11,
    color: colors.slate600,
    fontWeight: '600',
  },
  paymentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  disbursedText: {
    ...typography.bodySmall,
    fontSize: 11,
    color: colors.slate500,
  },
  rowMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  methodLabel: {
    ...typography.caption,
    fontSize: 10,
    color: colors.slate500,
  },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.slate50,
    borderRadius: radius.xs,
    padding: spacing.xs,
    gap: 4,
    marginTop: 2,
  },
  rowNotes: {
    ...typography.bodySmall,
    fontSize: 11,
    color: colors.slate600,
    flex: 1,
  },
  exportHeaderBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.xs,
  },
  exportActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: radius.md,
    gap: 6,
    borderWidth: 1,
  },
  exportPdfBtn: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  exportPdfText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#dc2626',
  },
  exportExcelBtn: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  exportExcelText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803d',
  },
  shareWhatsappBtn: {
    backgroundColor: '#f0fdf4',
    borderColor: '#86efac',
  },
  shareWhatsappText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16a34a',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  modalDragIndicator: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#cbd5e1',
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: spacing.lg,
  },
  exportModalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  modalOptionIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOptionInfo: {
    flex: 1,
  },
  modalOptionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 2,
  },
  modalOptionDesc: {
    fontSize: 12,
    color: '#64748b',
    lineHeight: 16,
  },
  modalCancelBtn: {
    marginTop: spacing.sm,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#475569',
  },

  // PWA-style Attendance Report UI
  attStaffDetailCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#94a3b8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  attStaffDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  attStaffDetailAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#e8f1ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attStaffDetailAvatarText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#1d4ed8',
  },
  attStaffDetailName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  attStaffDetailLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  attStaffDetailLocationText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.slate500,
    flex: 1,
  },
  attStaffDetailMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  attStaffDetailPill: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  attStaffDetailPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  attMetricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  attMetricCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  attMetricPresent: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  attMetricHalf: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  attMetricAbsent: {
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  attMetricLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate500,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  attMetricValue: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: 4,
  },
  attMatrixCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    shadowColor: '#94a3b8',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 2,
  },
  attMatrixHeader: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  attMatrixTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  attMatrixSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.slate500,
    marginTop: 2,
  },
  attLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  attLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  attLegendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  attLegendText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.slate600,
  },
  attMatrixTableWrap: {
    flexDirection: 'row',
  },
  attMatrixFixedCol: {
    width: 148,
    borderRightWidth: 1,
    borderRightColor: '#e2e8f0',
    backgroundColor: colors.white,
  },
  attMatrixHeaderCell: {
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  attMatrixStaffHeader: {
    alignItems: 'flex-start',
  },
  attMatrixThText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate600,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  attMatrixStaffCell: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  attMatrixAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attMatrixAvatarText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#334155',
  },
  attMatrixStaffName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  attMatrixStaffMeta: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.slate500,
    marginTop: 1,
  },
  attMatrixDaysHeaderRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  attMatrixDayHeaderCell: {
    width: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attMatrixDayLetter: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.slate600,
  },
  attMatrixDayNum: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94a3b8',
    marginTop: 2,
  },
  attMatrixTotalHeaderCell: {
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: '#e2e8f0',
    height: '100%',
  },
  attMatrixDaysBodyRow: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  attMatrixDayCell: {
    width: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attStatusDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
  },
  attStatusDotMissing: {
    width: 6,
    height: 6,
    borderRadius: 3,
    opacity: 0.7,
  },
  attMatrixTotalCell: {
    width: 52,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: '#f1f5f9',
  },
  attMatrixTotalText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
  },
  attMatrixFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#f8fafc',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  attPageBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  attPageBtnDisabled: {
    opacity: 0.4,
  },
  attPageBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  attPageInfo: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.slate600,
  },

  // PWA-style Payment Report Table UI
  payStaffDetailKicker: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.slate500,
    marginBottom: 2,
  },
  payTableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  payTableTh: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.slate600,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  payTableBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  payTableTd: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0f172a',
  },
  payTableTdAmount: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f8f64',
  },
  payTableTdMeta: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.slate600,
  },
  payColDate: {
    width: 96,
    paddingRight: 8,
  },
  payColAmount: {
    width: 92,
    paddingRight: 8,
  },
  payColMethod: {
    width: 96,
    paddingRight: 8,
    textTransform: 'capitalize',
  },
  payColGivenBy: {
    width: 110,
    paddingRight: 8,
  },
  payColNotes: {
    width: 160,
  },
  actColActivity: {
    width: 130,
    paddingRight: 8,
  },
  actColCycle: {
    width: 120,
    paddingRight: 8,
  },
  actColStatus: {
    width: 110,
    paddingRight: 8,
    alignItems: 'flex-start',
  },
});
