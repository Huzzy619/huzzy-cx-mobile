import { Stack } from 'expo-router';
import { Platform } from 'react-native';

import { t } from '@/i18n';
import { useTheme, type Theme } from '@/theme';
import { fontFamilies } from '@/theme/typography';
import { AccountButton } from './AccountButton';
import { TAB_SPECS, type TabName } from '../tabs';

/**
 * Native header options shared by every stack (MOB-IA-02): large titles that collapse on scroll. On iOS the
 * header is transparent so the system draws its material (Liquid Glass on iOS 26, blur before); Android uses
 * a solid Material top app bar.
 */
export function headerOptions(theme: Theme) {
  return {
    headerLargeTitle: true,
    headerTransparent: Platform.OS === 'ios',
    headerBlurEffect: Platform.OS === 'ios' ? ('systemChromeMaterial' as const) : undefined,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: theme.colors.canvas },
    headerTintColor: theme.colors.brandText,
    headerTitleStyle: { fontFamily: fontFamilies.semibold, color: theme.colors.textPrimary },
    headerLargeTitleStyle: { fontFamily: fontFamilies.bold, color: theme.colors.textPrimary },
    contentStyle: { backgroundColor: theme.colors.canvas },
  };
}

/** Each tab owns a native stack so pushes stay inside the tab. */
export function tabStack(name: TabName) {
  function TabStackLayout() {
    const theme = useTheme();
    return (
      <Stack screenOptions={headerOptions(theme)}>
        <Stack.Screen name="index" options={{ title: t(TAB_SPECS[name].title), headerLeft: () => <AccountButton /> }} />
      </Stack>
    );
  }
  TabStackLayout.displayName = `TabStack(${name})`;
  return TabStackLayout;
}
