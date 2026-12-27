import type { NavigatorScreenParams, CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { Bank, Paise, VerifiedPayee } from '@rupeza/core';

export type TabParams = {
  Home: undefined;
  Activity: undefined;
  Accounts: undefined;
  You: undefined;
};

export type RootParams = {
  Welcome: undefined;
  Phone: undefined;
  Code: { phone: string; challengeId: string; simulatedCode?: string };
  Device: undefined;
  ChooseBank: { adding?: boolean } | undefined;
  ChooseAccount: { bank: Bank; adding?: boolean };

  Tabs: NavigatorScreenParams<TabParams> | undefined;
  Scan: undefined;
  Recipient: undefined;
  UpiId: { vpa: string } | undefined;
  Amount: { payee: VerifiedPayee; amount?: Paise; note?: string };
  Review: { payee: VerifiedPayee; amount: Paise; note?: string; idempotencyKey: string };
  Outcome: { paymentId: string };
  Payment: { paymentId: string };
  Support: { paymentId: string };
  Account: { accountId: string };
  UpiIds: undefined;
  MyCode: undefined;
  EditName: undefined;
  Security: undefined;
  Appearance: undefined;
  Help: undefined;
  TestBench: undefined;
};

export type RootScreen<Name extends keyof RootParams> = NativeStackScreenProps<RootParams, Name>;
export type TabScreen<Name extends keyof TabParams> = CompositeScreenProps<
  BottomTabScreenProps<TabParams, Name>,
  NativeStackScreenProps<RootParams>
>;

declare global {
  // The shape React Navigation documents for typing useNavigation everywhere.

  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootParams {}
  }
}
