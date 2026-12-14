import { Stack } from 'expo-router';

/** The Ask tab: the conversation full screen, with its own title row. */
export default function AskTabLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
