import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Platform, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { onNetworkStatusChange, notifyNetworkStatus, apiClient } from '../api/client';
import { onQueueChange, offlineSync } from '../utils/offlineSync';
import { useTranslation } from '../i18n/I18nContext';

export const OfflineBanner: React.FC = () => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0);

  const [isOffline, setIsOffline] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [restored, setRestored] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    offlineSync.getQueue().then((q) => setPendingCount(q.length));

    const unsubscribeQueue = onQueueChange((count) => {
      setPendingCount(count);
    });

    const unsubscribeNet = onNetworkStatusChange((online) => {
      if (!online) {
        setIsOffline(true);
        setRestored(false);
      } else if (isOffline) {
        setIsOffline(false);
        setRestored(true);
        const timer = setTimeout(() => setRestored(false), 3500);
        return () => clearTimeout(timer);
      }
    });

    return () => {
      unsubscribeQueue();
      unsubscribeNet();
    };
  }, [isOffline]);

  const handleManualCheck = async () => {
    setRetrying(true);
    try {
      await apiClient.get('/me', { timeout: 4000 });
      notifyNetworkStatus(true);
      setIsOffline(false);
      await offlineSync.flush();
      setRestored(true);
      setTimeout(() => setRestored(false), 3000);
    } catch (e: any) {
      if (e.response) {
        notifyNetworkStatus(true);
        setIsOffline(false);
        await offlineSync.flush();
        setRestored(true);
        setTimeout(() => setRestored(false), 3000);
      } else {
        setIsOffline(true);
      }
    } finally {
      setRetrying(false);
    }
  };

  if (restored) {
    return (
      <View style={[styles.banner, styles.restoredBanner, { paddingTop: topPad > 0 ? topPad + 4 : 8 }]}>
        <Ionicons name="checkmark-circle" size={16} color="#15803d" />
        <Text style={[styles.bannerText, styles.restoredText]}>
          {pendingCount > 0
            ? t('Connection restored - syncing offline records...')
            : t('Connection restored')}
        </Text>
      </View>
    );
  }

  if (!isOffline && pendingCount === 0) {
    return null;
  }

  const isQueueOnly = !isOffline && pendingCount > 0;

  return (
    <View
      style={[
        styles.banner,
        isQueueOnly ? styles.syncBanner : styles.offlineBanner,
        { paddingTop: topPad > 0 ? topPad + 4 : 8 },
      ]}
    >
      <View style={[styles.iconPill, isQueueOnly ? styles.syncIconPill : styles.offlineIconPill]}>
        <Ionicons
          name={isQueueOnly ? 'sync-outline' : 'cloud-offline-outline'}
          size={15}
          color={isQueueOnly ? '#1d4ed8' : '#b45309'}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={[styles.bannerText, isQueueOnly ? styles.syncText : styles.offlineText]}
          numberOfLines={1}
        >
          {isQueueOnly
            ? `${pendingCount} ${t('pending')} ${t('Sync')}`
            : pendingCount > 0
            ? `${t('Working Offline')} • ${pendingCount} ${t('pending')}`
            : t('Working offline (Using cached data)')}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.actionBtn, isQueueOnly ? styles.syncActionBtn : styles.offlineActionBtn]}
        onPress={handleManualCheck}
        disabled={retrying}
        activeOpacity={0.75}
      >
        {retrying ? (
          <ActivityIndicator size="small" color={isQueueOnly ? '#1d4ed8' : '#78350f'} />
        ) : (
          <Text style={[styles.actionText, isQueueOnly ? styles.syncActionText : styles.offlineActionText]}>
            {isQueueOnly ? t('Sync Now') : t('Retry')}
          </Text>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 9,
    paddingHorizontal: 14,
    gap: 10,
    zIndex: 9999,
  },
  offlineBanner: {
    backgroundColor: '#fffbeb',
    borderBottomWidth: 1,
    borderBottomColor: '#fde68a',
  },
  syncBanner: {
    backgroundColor: '#eff6ff',
    borderBottomWidth: 1,
    borderBottomColor: '#bfdbfe',
  },
  restoredBanner: {
    backgroundColor: '#dcfce7',
    borderBottomWidth: 1,
    borderBottomColor: '#bbf7d0',
    justifyContent: 'center',
  },
  iconPill: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineIconPill: {
    backgroundColor: '#fef3c7',
  },
  syncIconPill: {
    backgroundColor: '#dbeafe',
  },
  bannerText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  offlineText: {
    color: '#92400e',
  },
  syncText: {
    color: '#1e40af',
  },
  restoredText: {
    color: '#166534',
  },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    minWidth: 62,
    alignItems: 'center',
  },
  offlineActionBtn: {
    backgroundColor: '#fde68a',
  },
  syncActionBtn: {
    backgroundColor: '#dbeafe',
  },
  actionText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  offlineActionText: {
    color: '#78350f',
  },
  syncActionText: {
    color: '#1e3a8a',
  },
});
