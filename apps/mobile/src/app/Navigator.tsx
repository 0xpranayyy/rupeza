import { DarkTheme, DefaultTheme, NavigationContainer, type NavigationState } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useMemo, useRef } from 'react';
import { t, useLanguage } from '@/i18n';
import { useSession } from '@/data/session';
import { Account } from '@/features/accounts/Account';
import { Accounts } from '@/features/accounts/Accounts';
import { MyCode } from '@/features/accounts/MyCode';
import { UpiIds } from '@/features/accounts/UpiIds';
import { Activity } from '@/features/activity/Activity';
import { PaymentDetails } from '@/features/activity/Payment';
import { Support } from '@/features/activity/Support';
import { Home } from '@/features/home/Home';
import { ChooseAccount } from '@/features/onboarding/ChooseAccount';
import { ChooseBank } from '@/features/onboarding/ChooseBank';
import { Code } from '@/features/onboarding/Code';
import { Device } from '@/features/onboarding/Device';
import { Phone } from '@/features/onboarding/Phone';
import { Welcome } from '@/features/onboarding/Welcome';
import { Amount } from '@/features/pay/Amount';
import { Outcome } from '@/features/pay/Outcome';
import { Recipient } from '@/features/pay/Recipient';
import { Scan } from '@/features/pay/Scan';
import { UpiId } from '@/features/pay/UpiId';
import { Appearance } from '@/features/you/Appearance';
import { EditName } from '@/features/you/EditName';
import { Help } from '@/features/you/Help';
import { Security } from '@/features/you/Security';
import { TestBench } from '@/features/you/TestBench';
import { You } from '@/features/you/You';
import { simulator } from '@/providers';
import { useTheme } from '@/theme/ThemeProvider';
import { TabBar } from '@/ui/TabBar';
import type { RootParams, TabParams } from './navigation';

const Stack = createNativeStackNavigator<RootParams>();
const Tab = createBottomTabNavigator<TabParams>();

function Tabs() {
  return (
    <Tab.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Home" component={Home} />
      <Tab.Screen name="Activity" component={Activity} />
      <Tab.Screen name="Accounts" component={Accounts} />
      <Tab.Screen name="You" component={You} />
    </Tab.Navigator>
  );
}

/** Each phase only contains the screens it allows, so nothing can navigate around setup. */
export function Navigator() {
  const theme = useTheme();
  const phase = useSession((state) => state.phase);
  const navigationTheme = useMemo(() => {
    const base = theme.name === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: theme.background,
        card: theme.background,
        text: theme.ink,
        border: theme.rule,
        primary: theme.ink,
      },
    };
  }, [theme]);
  const language = useLanguage();
  const place = useRef<NavigationState | undefined>(undefined);
  if (phase === 'loading') return null;

  return (
    <NavigationContainer
      // Screens are remounted in the new language, on the page they were on.
      key={language}
      // eslint-disable-next-line react-hooks/refs -- only read when the language remounts this
      initialState={place.current}
      onStateChange={(state) => {
        place.current = state;
      }}
      theme={navigationTheme}
      documentTitle={{ formatter: () => `Rupeza (${t('Test mode')})` }}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {phase === 'signedOut' ? (
          <Stack.Group>
            <Stack.Screen name="Welcome" component={Welcome} />
            <Stack.Screen name="Phone" component={Phone} />
            <Stack.Screen name="Code" component={Code} />
          </Stack.Group>
        ) : phase === 'needsDevice' ? (
          <Stack.Screen name="Device" component={Device} />
        ) : phase === 'needsAccount' ? (
          <Stack.Group navigationKey="setup">
            <Stack.Screen name="ChooseBank" component={ChooseBank} />
            <Stack.Screen name="ChooseAccount" component={ChooseAccount} />
          </Stack.Group>
        ) : (
          <Stack.Group>
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen name="Scan" component={Scan} options={{ animation: 'fade_from_bottom' }} />
            <Stack.Screen name="Recipient" component={Recipient} />
            <Stack.Screen name="UpiId" component={UpiId} />
            <Stack.Screen name="Amount" component={Amount} />
            <Stack.Screen name="Outcome" component={Outcome} options={{ gestureEnabled: false, animation: 'fade' }} />
            <Stack.Screen name="Payment" component={PaymentDetails} />
            <Stack.Screen name="Support" component={Support} />
            <Stack.Screen name="Account" component={Account} />
            <Stack.Screen name="ChooseBank" component={ChooseBank} />
            <Stack.Screen name="ChooseAccount" component={ChooseAccount} />
            <Stack.Screen name="UpiIds" component={UpiIds} />
            <Stack.Screen name="MyCode" component={MyCode} />
            <Stack.Screen name="EditName" component={EditName} />
            <Stack.Screen name="Security" component={Security} />
            <Stack.Screen name="Appearance" component={Appearance} />
            <Stack.Screen name="Help" component={Help} />
            {simulator ? <Stack.Screen name="TestBench" component={TestBench} /> : null}
          </Stack.Group>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
