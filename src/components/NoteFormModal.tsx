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
import { KeyboardModalOverlay, ModernDatePicker, ModernInput } from './ui';
import { NoteReminder } from '../types';
import { useTranslation } from '../i18n/I18nContext';
import { colors, spacing } from '../theme/tokens';

export interface NoteFormPayload {
  title: string;
  details: string;
  notify_enabled: boolean;
  notify_at: string | null;
  attachment_path: string | null;
  attachment_url?: string | null;
}

export interface NoteFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: NoteFormPayload) => Promise<void>;
  initialNote?: NoteReminder | null;
}

export const NoteFormModal: React.FC<NoteFormModalProps> = ({
  visible,
  onClose,
  onSubmit,
  initialNote = null,
}) => {
  const { t } = useTranslation();

  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [notifyEnabled, setNotifyEnabled] = useState(false);
  const [notifyAt, setNotifyAt] = useState('');
  const [attachmentPath, setAttachmentPath] = useState<string | null>(null);
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const wasVisibleRef = useRef(false);

  const todayStr = new Date().toISOString().split('T')[0];

  useEffect(() => {
    if (!visible) {
      wasVisibleRef.current = false;
      return;
    }
    if (wasVisibleRef.current) return;
    wasVisibleRef.current = true;

    if (initialNote) {
      setTitle(initialNote.title || '');
      setDetails(initialNote.details || '');
      setNotifyEnabled(Boolean(initialNote.notify_enabled));
      setAttachmentPath(initialNote.attachment_path || null);
      setAttachmentUrl(initialNote.attachment_url || null);
      if (initialNote.notify_at) {
        setNotifyAt(initialNote.notify_at.split('T')[0]);
      } else {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        setNotifyAt(tomorrow.toISOString().split('T')[0]);
      }
    } else {
      setTitle('');
      setDetails('');
      setNotifyEnabled(false);
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      setNotifyAt(tomorrow.toISOString().split('T')[0]);
      setAttachmentPath(null);
      setAttachmentUrl(null);
    }
  }, [visible, initialNote]);

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert(t('Validation Error'), t('Title is required.'));
      return;
    }
    if (notifyEnabled && !notifyAt.trim()) {
      Alert.alert(t('Validation Error'), t('Notification date is required when reminder is enabled.'));
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        details: details.trim(),
        notify_enabled: notifyEnabled,
        notify_at: notifyEnabled ? notifyAt : null,
        attachment_path: attachmentPath,
        attachment_url: attachmentUrl,
      });
    } finally {
      setSaving(false);
    }
  };

  const isEdit = Boolean(initialNote);
  const modalTitle = isEdit
    ? notifyEnabled
      ? t('Edit Reminder')
      : t('Edit Note')
    : notifyEnabled
    ? t('New Reminder')
    : t('New Note');

  const submitLabel = isEdit
    ? t('Update')
    : notifyEnabled
    ? t('Save Reminder')
    : t('Save Note');

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardModalOverlay style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.head}>
            <Text style={styles.title}>{modalTitle}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#64748b" />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <ModernInput
              label={t('Title')}
              required
              value={title}
              onChangeText={setTitle}
              placeholder={t('e.g. Check irrigation valves')}
              containerStyle={{ marginBottom: spacing.md }}
            />

            <ModernInput
              label={t('Details & Instructions')}
              value={details}
              onChangeText={setDetails}
              placeholder={t('Write observations, notes or instructions...')}
              multiline
              numberOfLines={6}
              inputStyle={{ minHeight: 120, textAlignVertical: 'top' }}
              containerStyle={{ marginBottom: spacing.md }}
            />

            {/* Reminder Switch */}
            <View style={styles.switchRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.switchLabel}>{t('Enable Reminder')}</Text>
                <Text style={styles.switchSub}>{t('Schedule date for task alert')}</Text>
              </View>
              <Switch
                value={notifyEnabled}
                onValueChange={setNotifyEnabled}
                trackColor={{ false: '#94a3b8', true: '#86efac' }}
                thumbColor={notifyEnabled ? colors.primary : '#ffffff'}
                ios_backgroundColor="#94a3b8"
              />
            </View>

            {notifyEnabled && (
              <View style={styles.notifyBlock}>
                <ModernDatePicker
                  label={t('Notify At')}
                  required
                  value={notifyAt}
                  onChange={setNotifyAt}
                  minDate={todayStr}
                />
              </View>
            )}

            {/* Attachment Picker */}
            <View style={{ marginTop: 12 }}>
              <AttachmentPicker
                label={t('Attachment (Photo / Document)')}
                category="note-reminders"
                currentPath={attachmentPath}
                currentUrl={attachmentUrl}
                onAttachmentChange={(path, url) => {
                  setAttachmentPath(path);
                  setAttachmentUrl(url);
                }}
              />
            </View>

            {/* Modal Buttons */}
            <View style={styles.buttons}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={saving}>
                <Text style={styles.cancelText}>{t('Cancel')}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
                {saving ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.saveText}>{submitLabel}</Text>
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
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: 24,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    padding: 20,
    paddingBottom: 28,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  switchSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1,
  },
  notifyBlock: {
    marginTop: 10,
    gap: 8,
    padding: 12,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#16a34a',
    alignItems: 'center',
  },
  saveText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});
