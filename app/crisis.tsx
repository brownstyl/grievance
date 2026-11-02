import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, radius, space } from '../src/theme';
import { palette } from '../src/theme';
import { Tap, Text } from '../src/ui/primitives';

const onNight = palette.dark.onNight;

const STEPS = [
  { n: '4', label: 'breathe in through your nose' },
  { n: '7', label: 'hold it, gently' },
  { n: '8', label: 'let it out through your mouth' },
];

export default function CrisisScreen() {
  const insets = useSafeAreaInsets();

  const open = (url: string) => {
    Linking.openURL(url).catch(() => {});
  };

  return (
    <LinearGradient
      colors={['#14100F', '#241E2B', '#372F3F']}
      style={{ flex: 1 }}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.9, y: 1 }}
    >
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + space.xxl,
          paddingHorizontal: 22,
          width: '100%',
          maxWidth: 560,
          alignSelf: 'center',
          gap: space.xl,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ alignItems: 'flex-end' }}>
          <Tap onPress={() => router.back()} accessibilityLabel="Close">
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: 'rgba(242,233,222,0.12)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="close" size={20} color={onNight} />
            </View>
          </Tap>
        </View>

        <View style={{ gap: space.md }}>
          <Text
            style={{
              fontFamily: fonts.display,
              fontSize: 30,
              lineHeight: 38,
              color: onNight,
            }}
          >
            You don’t have to be okay right now.
          </Text>
          <Text
            style={{
              fontFamily: fonts.body,
              fontSize: 15,
              lineHeight: 24,
              color: 'rgba(242,233,222,0.72)',
            }}
          >
            Whatever brought you to this screen, you are allowed to put everything
            down for a minute. Nothing here is shared with anyone.
          </Text>
        </View>

        <View
          style={{
            padding: space.lg,
            borderRadius: radius.lg,
            backgroundColor: 'rgba(242,233,222,0.06)',
            borderWidth: 1,
            borderColor: 'rgba(242,233,222,0.12)',
            gap: space.md,
          }}
        >
          <Text
            style={{
              fontFamily: fonts.semibold,
              fontSize: 10.5,
              letterSpacing: 1.4,
              color: 'rgba(242,233,222,0.6)',
            }}
          >
            IF YOUR BODY WON’T SETTLE
          </Text>
          {STEPS.map((step) => (
            <View key={step.n} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Text
                style={{
                  fontFamily: fonts.display,
                  fontSize: 26,
                  color: '#E9A83C',
                  width: 26,
                }}
              >
                {step.n}
              </Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 14.5, color: 'rgba(242,233,222,0.88)' }}>
                {step.label}
              </Text>
            </View>
          ))}
          <Text
            style={{
              fontFamily: fonts.body,
              fontSize: 12.5,
              lineHeight: 19,
              color: 'rgba(242,233,222,0.55)',
            }}
          >
            Twice is enough. You are not being graded.
          </Text>
        </View>

        <View style={{ gap: 10 }}>
          <Text
            style={{
              fontFamily: fonts.semibold,
              fontSize: 10.5,
              letterSpacing: 1.4,
              color: 'rgba(242,233,222,0.6)',
            }}
          >
            SOMEONE TO TALK TO, RIGHT NOW
          </Text>

          <CrisisButton
            label="Call 988"
            hint="Suicide & Crisis Lifeline · free, 24/7, US"
            icon="call"
            onPress={() => open('tel:988')}
          />
          <CrisisButton
            label="Text 988"
            hint="Same lifeline, if talking is too much"
            icon="chatbubble-ellipses"
            onPress={() => open('sms:988')}
          />
          <CrisisButton
            label="Text HOME to 741741"
            hint="Crisis Text Line · text only"
            icon="phone-portrait-outline"
            onPress={() => open('sms:741741&body=HOME')}
          />
        </View>

        <View style={{ gap: 10 }}>
          <Tap onPress={() => router.replace('/compose')}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: space.lg,
                borderRadius: radius.lg,
                backgroundColor: 'rgba(242,233,222,0.1)',
              }}
            >
              <Ionicons name="pencil" size={18} color={onNight} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: onNight }}>
                  Write it here instead
                </Text>
                <Text
                  style={{
                    fontFamily: fonts.body,
                    fontSize: 12.5,
                    color: 'rgba(242,233,222,0.6)',
                  }}
                >
                  Someone is awake in the “Just sit with me” feed.
                </Text>
              </View>
              <Ionicons name="arrow-forward" size={16} color="rgba(242,233,222,0.6)" />
            </View>
          </Tap>

          <Tap onPress={() => router.back()}>
            <View style={{ alignItems: 'center', paddingVertical: space.md }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: 'rgba(242,233,222,0.6)' }}>
                I’m safe, take me back
              </Text>
            </View>
          </Tap>
        </View>

        <Text
          style={{
            fontFamily: fonts.body,
            fontSize: 11.5,
            lineHeight: 18,
            textAlign: 'center',
            color: 'rgba(242,233,222,0.4)',
          }}
        >
          Outside the US, findahelpline.com lists a free line in your country. If
          someone here may be in danger, tap Report on their post. A moderator is
          alerted immediately.
        </Text>
      </ScrollView>
    </LinearGradient>
  );
}

function CrisisButton({
  label,
  hint,
  icon,
  onPress,
}: {
  label: string;
  hint: string;
  icon: string;
  onPress: () => void;
}) {
  return (
    <Tap onPress={onPress}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 14,
          paddingHorizontal: space.lg,
          borderRadius: radius.lg,
          backgroundColor: onNight,
        }}
      >
        <Ionicons name={icon as never} size={18} color="#241E2B" />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: '#241E2B' }}>{label}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 11.5, color: 'rgba(36,30,43,0.65)' }}>
            {hint}
          </Text>
        </View>
        <Ionicons name="arrow-forward" size={15} color="#241E2B" />
      </View>
    </Tap>
  );
}
