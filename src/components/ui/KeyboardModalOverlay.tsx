import React from 'react';
import { View, StyleProp, ViewStyle } from 'react-native';
import { useKeyboardHeight } from '../../hooks/useKeyboardHeight';

export interface KeyboardModalOverlayProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Drop-in replacement for `<View style={styles.modalOverlay}>` or `<KeyboardAvoidingView>`
 * inside React Native `<Modal>` bottom-sheet forms. Uses `useKeyboardHeight()` so
 * form fields and action buttons always stay visible above the keyboard on iOS and Android.
 */
export const KeyboardModalOverlay: React.FC<KeyboardModalOverlayProps> = ({ children, style }) => {
  const keyboardHeight = useKeyboardHeight();

  return (
    <View style={[style, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
      {children}
    </View>
  );
};
