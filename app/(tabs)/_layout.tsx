import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, useTheme, useViewport } from '../../src/theme';
import { SideRail } from '../../src/ui/SideRail';

export default function TabsLayout() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { isWide, isFull } = useViewport();

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      {isWide ? <SideRail compact={!isFull} /> : null}

      <View style={{ flex: 1 }}>
        <Tabs
          screenOptions={{
            headerShown: false,
            // The bar is the phone's version of the rail, so it takes the same
            // dark ground. The active tab glows brass, like a candle.
            tabBarActiveTintColor: c.flame,
            tabBarInactiveTintColor: c.railMuted,
            tabBarStyle: {
              backgroundColor: c.rail,
              borderTopColor: c.railHairline,
              borderTopWidth: 1,
              // The label needs a whole line of its own; a shorter bar clips it.
              height: 70 + insets.bottom,
              paddingTop: 7,
              paddingBottom: insets.bottom + 7,
              elevation: 0,
            },
            tabBarLabelStyle: {
              fontFamily: fonts.medium,
              fontSize: 10.5,
              lineHeight: 14,
              letterSpacing: 0.1,
              marginTop: 2,
            },
            sceneStyle: { backgroundColor: c.bg },
          }}
          // On a laptop the rail replaces the bar entirely.
          tabBar={isWide ? () => null : undefined}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: 'Today',
              tabBarIcon: ({ color }) => (
                <Ionicons name="home-outline" size={20} color={color as string} />
              ),
            }}
          />
          <Tabs.Screen
            name="messages"
            options={{
              // A whole word has to fit a sixth of a phone: "Messages" did not
              // at three hundred and twenty pixels, and a clipped label looks
              // like a mistake.
              title: 'Inbox',
              tabBarIcon: ({ color }) => (
                <Ionicons name="chatbubbles-outline" size={20} color={color as string} />
              ),
            }}
          />
          <Tabs.Screen
            name="circles"
            options={{
              title: 'Circles',
              tabBarIcon: ({ color }) => (
                <Ionicons name="people-outline" size={20} color={color as string} />
              ),
            }}
          />
          <Tabs.Screen
            name="rituals"
            options={{
              title: 'Dates',
              tabBarIcon: ({ color }) => (
                <Ionicons name="flame-outline" size={20} color={color as string} />
              ),
            }}
          />
          <Tabs.Screen
            name="village"
            options={{
              title: 'Village',
              tabBarIcon: ({ color }) => (
                <Ionicons name="hand-left-outline" size={20} color={color as string} />
              ),
            }}
          />
          <Tabs.Screen
            name="me"
            options={{
              title: 'You',
              tabBarIcon: ({ color }) => (
                <Ionicons name="person-outline" size={20} color={color as string} />
              ),
            }}
          />
        </Tabs>
      </View>
    </View>
  );
}
