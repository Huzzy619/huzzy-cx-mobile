import { NativeTabs } from 'expo-router/native-tabs';

import { t } from '@/i18n';
import { badgeText, useCounts } from '@/stores/counts';
import { usePersona } from '@/stores/session';
import { useTheme } from '@/theme';
import { icons } from '@/ui/icons';
import { ALL_TABS, showsTabBar, TAB_SPECS, tabsFor } from '../tabs';

/**
 * Native tab bar per persona (MOB-IA-01): system Liquid Glass on iOS 26 (minimises on scroll), Material 3
 * navigation bar on Android. Every tab route is declared; the persona's tabs come first, in order, and the
 * rest are hidden — so the landing tab is the first trigger (MOB-IA-10).
 */
export function TabsLayout() {
  const persona = usePersona();
  const counts = useCounts();
  const theme = useTheme();
  const visible = tabsFor(persona);
  const ordered = [...visible, ...ALL_TABS.filter((name) => !visible.includes(name))];

  return (
    <NativeTabs
      hidden={!showsTabBar(persona)}
      minimizeBehavior="onScrollDown"
      tintColor={theme.colors.brandText}
      labelStyle={{ default: { fontFamily: 'PlusJakartaSans_500Medium' } }}
    >
      {ordered.map((name) => {
        const spec = TAB_SPECS[name];
        const badge = spec.badge ? badgeText(counts[spec.badge]) : undefined;
        return (
          <NativeTabs.Trigger key={name} name={name} hidden={!visible.includes(name)} testID={`tab-${name}`}>
            <NativeTabs.Trigger.Icon sf={icons[spec.icon].ios} md={icons[spec.icon].android} />
            <NativeTabs.Trigger.Label>{t(spec.title)}</NativeTabs.Trigger.Label>
            {badge ? <NativeTabs.Trigger.Badge>{badge}</NativeTabs.Trigger.Badge> : null}
          </NativeTabs.Trigger>
        );
      })}
    </NativeTabs>
  );
}
