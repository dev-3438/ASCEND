import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/useTheme';
import { layout, spacing } from '@/theme/spacing';
import { SystemBackground } from '@/components/system/SystemUI';

interface AppScreenProps {
  children: ReactNode;
  scroll?: boolean;
  edges?: readonly Edge[];
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Screen scaffold: theme background, safe-area insets, standard horizontal
 * padding, and a centred max-width column for large screens / web preview.
 */
export function AppScreen({
  children,
  scroll = false,
  edges = ['top', 'left', 'right'],
  contentStyle,
}: AppScreenProps) {
  const { theme } = useTheme();

  const container: ViewStyle = { flex: 1, backgroundColor: theme.colors.background };
  const padded: ViewStyle = {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  };

  if (scroll) {
    return (
      <SafeAreaView style={container} edges={edges}>
        <SystemBackground />
        <ScrollView
          contentContainerStyle={[padded, { flexGrow: 1 }, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={container} edges={edges}>
      <SystemBackground />
      <View style={[padded, { flex: 1 }, contentStyle]}>{children}</View>
    </SafeAreaView>
  );
}

export const appScreenStyles = StyleSheet.create({});
