import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';

import { t } from '@/i18n';
import { useTheme, type Theme } from '@/theme';
import { fontFamilies } from '@/theme/typography';
import { glassAvailable } from '@/ui/material';
import { AccountButton } from './AccountButton';
import { TAB_SPECS, type TabName } from '../tabs';

/**
 * Native header options shared by every stack (MOB-IA-02): large titles that collapse on scroll. On iOS the
 * header is transparent so the system draws its material; Android uses a solid Material top app bar.
 * With Liquid Glass (iOS 26+) the system's own scroll-edge effect is the material: adding a blur on top
 * paints a light band that ignores the app's theme. Older iOS gets the system blur.
 */
export function headerOptions(theme: Theme) {
  return {
    headerLargeTitle: true,
    headerTransparent: Platform.OS === 'ios',
    headerBlurEffect: Platform.OS === 'ios' && !glassAvailable() ? ('systemChromeMaterial' as const) : undefined,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: theme.colors.canvas },
    headerTintColor: theme.colors.brandText,
    headerTitleStyle: { fontFamily: fontFamilies.semibold, color: theme.colors.textPrimary },
    headerLargeTitleStyle: { fontFamily: fontFamilies.bold, color: theme.colors.textPrimary },
    contentStyle: { backgroundColor: theme.colors.canvas },
  };
}

/**
 * Each tab owns a native stack so pushes stay inside the tab. `headerRight` is the route's own header
 * button (Ask Kora, AK03): routes pass it in, since one feature doesn't import another.
 */
export function tabStack(name: TabName, options: { headerRight?: () => ReactNode } = {}) {
  function TabStackLayout() {
    const theme = useTheme();
    return (
      <Stack screenOptions={headerOptions(theme)}>
        <Stack.Screen
          name="index"
          options={{
            title: t(TAB_SPECS[name].title),
            headerLeft: () => <AccountButton />,
            headerRight: options.headerRight,
          }}
        />
      </Stack>
    );
  }
  TabStackLayout.displayName = `TabStack(${name})`;
  return TabStackLayout;
}
