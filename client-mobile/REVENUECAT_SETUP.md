# RevenueCat setup for Aurax Fit

Aurax Fit uses two subscription tiers:

- **Starter Pack**
- **Premium**

Each tier is sold with monthly and yearly billing. The React Native integration is already implemented for the Expo 54 / React Native 0.81 app. This guide covers the RevenueCat Dashboard and store setup that must match the checked-in code, then shows how to use the public hook safely.

## 1. Subscription model

The stable RevenueCat entitlement identifiers are:

| Tier | Entitlement identifier | Dashboard display name |
| --- | --- | --- |
| Starter Pack | `aurax_fit_starter` | Aurax Fit Starter Pack |
| Premium | `aurax_fit_pro` | Aurax Fit Premium |

The four custom package identifiers are:

| Tier | Monthly | Yearly |
| --- | --- | --- |
| Starter Pack | `starter_monthly` | `starter_yearly` |
| Premium | `premium_monthly` | `premium_yearly` |

Our chosen entitlement model is intentionally exact:

- each Starter product attaches only to `aurax_fit_starter`;
- each Premium product attaches only to `aurax_fit_pro`;
- Premium inherits Starter-level feature access in application code;
- Premium products are **not** attached to the Starter entitlement.

This keeps the purchased tier unambiguous in `CustomerInfo`. The helper `hasRevenueCatStarterAccess(customerInfo)` implements the hierarchy as "Starter entitlement OR Premium entitlement," while `getActiveRevenueCatTier(customerInfo)` gives Premium precedence. RevenueCat recommends using separate entitlements when an app has distinct access tiers and checking entitlements instead of product IDs. See [Entitlements](https://www.revenuecat.com/docs/getting-started/entitlements).

## 2. Install the SDK and create a native build

The workspace currently resolves both RevenueCat packages to 10.6.0:

```bash
cd client-mobile
npm install --save react-native-purchases react-native-purchases-ui
```

`expo-dev-client` is also installed because RevenueCat uses native modules. Expo Go can use preview behavior, but Test Store, App Store, Google Play, Paywalls, and Customer Center must be verified in a native development build:

```bash
# From the repository root
npm run build:dev:android --workspace client-mobile
npm run start --workspace client-mobile

# Or build Android locally
npm run android --workspace client-mobile
```

For iOS, create an EAS/Xcode development build and enable the In-App Purchase capability.

The checked-in Expo configuration already:

- adds `com.android.vending.BILLING`;
- uses Android `singleTop` so payment verification can return to the same activity;
- sets the iOS deployment target to 15.1 for native Paywalls and Customer Center.

See RevenueCat's [React Native installation](https://www.revenuecat.com/docs/getting-started/installation/reactnative) and [Expo integration](https://www.revenuecat.com/docs/getting-started/installation/expo).

## 3. Configure public SDK keys

The ignored local `.env` uses the supplied development Test Store key. The relevant values in `.env.example` are:

```dotenv
EXPO_PUBLIC_APP_ENV=development
EXPO_PUBLIC_REVENUECAT_TEST_API_KEY=test_AyspqpasthagpXDhZiCIanTpFza

# Replace these for store releases
EXPO_PUBLIC_REVENUECAT_IOS_API_KEY=appl_REPLACE_ME
EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY=goog_REPLACE_ME

EXPO_PUBLIC_REVENUECAT_STARTER_ENTITLEMENT_ID=aurax_fit_starter
EXPO_PUBLIC_REVENUECAT_PREMIUM_ENTITLEMENT_ID=aurax_fit_pro
EXPO_PUBLIC_REVENUECAT_OFFERING_ID=default
```

`test_`, `appl_`, and `goog_` values are public SDK keys and may be embedded in the app. Never place a RevenueCat secret `sk_` key in an `EXPO_PUBLIC_` variable.

Use:

- development/preview: `EXPO_PUBLIC_REVENUECAT_TEST_API_KEY=test_...`;
- production iOS: `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY=appl_...`;
- production Android: `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY=goog_...`.

The app fails closed if the selected key is absent or has the wrong prefix. It also rejects a configuration where the Starter and Premium entitlement identifiers are identical. Production builds reject the Test Store key. RevenueCat also warns never to submit a store build with a `test_` key; see [Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store).

## 4. Create the four products

### RevenueCat Test Store

Create these Test Store products first:

| Product identifier | Duration | Attach to entitlement |
| --- | --- | --- |
| `starter_monthly` | 1 month | `aurax_fit_starter` |
| `starter_yearly` | 1 year | `aurax_fit_starter` |
| `premium_monthly` | 1 month | `aurax_fit_pro` |
| `premium_yearly` | 1 year | `aurax_fit_pro` |

Test Store product IDs intentionally match the package IDs. This makes development easy while still allowing platform-specific production product identifiers. RevenueCat's product setup flow is documented under [Configuring Products](https://www.revenuecat.com/docs/projects/configuring-products).

### App Store Connect

Create four auto-renewable subscription products. Using the same IDs as Test Store is the simplest convention:

```text
starter_monthly
starter_yearly
premium_monthly
premium_yearly
```

Put all four in one App Store subscription group so customers can switch between them. Configure:

- all Premium products at the higher subscription level;
- all Starter products at the lower subscription level;
- all durations within the same tier at the same level.

With this structure, Apple handles upgrades, downgrades, and crossgrades. Premium upgrades can take effect immediately, Starter downgrades normally take effect at the next renewal, and same-level cadence changes follow Apple's crossgrade timing. There is no special React Native purchase code for App Store product changes. See [iOS product setup](https://www.revenuecat.com/docs/getting-started/entitlements/ios-products) and [Upgrades, Downgrades, and Management](https://www.revenuecat.com/docs/subscription-guidance/managing-subscriptions).

### Google Play Console

Create two Google Play subscription products:

| Subscription ID | Base plans |
| --- | --- |
| `aurax_fit_starter` | `monthly`, `yearly` |
| `aurax_fit_premium` | `monthly`, `yearly` |

Activate every base plan and configure its period, price, availability, and any offers. RevenueCat maps a Google base plan to a product using `<subscription_id>:<base_plan_id>`, producing:

```text
aurax_fit_starter:monthly
aurax_fit_starter:yearly
aurax_fit_premium:monthly
aurax_fit_premium:yearly
```

See [Google Play product setup](https://www.revenuecat.com/docs/getting-started/entitlements/android-products).

## 5. Create the default Offering and packages

Create exactly one primary Offering:

- Identifier: `default`
- State: current/default

Add four **custom** packages. Each package groups the equivalent Test Store, App Store, and Google Play product:

| Custom package | Test Store | App Store | Google Play |
| --- | --- | --- | --- |
| `starter_monthly` | `starter_monthly` | `starter_monthly` | `aurax_fit_starter:monthly` |
| `starter_yearly` | `starter_yearly` | `starter_yearly` | `aurax_fit_starter:yearly` |
| `premium_monthly` | `premium_monthly` | `premium_monthly` | `aurax_fit_premium:monthly` |
| `premium_yearly` | `premium_yearly` | `premium_yearly` | `aurax_fit_premium:yearly` |

Do not use `$rc_monthly` or `$rc_annual` here. Those standard identifiers can occur only once per Offering and cannot distinguish two tiers. RevenueCat's current Paywall guidance specifically recommends unique custom package identifiers for tiered plans. See [Paywall components and tabs](https://www.revenuecat.com/docs/tools/paywalls/creating-paywalls/components).

The app first uses `offerings.current` and falls back to `offerings.all.default`. RevenueCat recommends serving the current Offering so products and Paywalls can be changed remotely. See [Offerings](https://www.revenuecat.com/docs/offerings/overview).

## 6. Build one Paywall with two tabs

Create one Paywall and attach it to the `default` Offering:

1. Add a Tabs component.
2. Name the tabs **Starter Pack** and **Premium**.
3. Put `starter_monthly` and `starter_yearly` package components in the Starter Pack tab.
4. Put `premium_monthly` and `premium_yearly` package components in the Premium tab.
5. Choose an intentional default package for each tab.
6. Add localized feature comparisons, dynamic store price variables, purchase/restore controls, legal links, and a close button.
7. Preview both platforms and publish the Paywall. Draft Paywalls are not served.

Tabs are designed for different package groups and multiple service tiers. All four packages must belong to the Offering used by the Paywall. See [Creating Paywalls](https://www.revenuecat.com/docs/tools/paywalls/creating-paywalls) and [Displaying Paywalls in React Native](https://www.revenuecat.com/docs/tools/paywalls/displaying-paywalls).

Aurax Fit's `presentPaywallIfNeeded()` uses `aurax_fit_pro` as the required entitlement:

- a Premium subscriber receives `NOT_PRESENTED`;
- a Starter subscriber sees the Paywall as an upgrade path;
- a customer without a subscription can choose either tier.

`presentPaywall()` always presents the current Paywall.

## 7. Configure upgrades and downgrades

### App Store

The single subscription group and subscription levels control Apple changes. Test every tier/cadence path in the Apple sandbox, including introductory-offer upgrades, because Apple may temporarily report two active products when an upgrade occurs during an intro period. RevenueCat documents that behavior in [subscription management](https://www.revenuecat.com/docs/subscription-guidance/managing-subscriptions).

### Google Play

In the RevenueCat Paywall editor, open Paywall settings and configure:

- Play Store upgrade replacement mode: **Charge prorated price**
- Play Store downgrade replacement mode: **Deferred**

Also configure Google Real-time Developer Notifications. RevenueCat requires server notifications for deferred changes to converge correctly.

This Paywall setting handles changes between the Starter and Premium Google subscription products. Without product-change configuration, a customer can end up with two simultaneous Google subscriptions. Changes between monthly/yearly base plans of the same Google subscription are handled by Google using the base-plan replacement behavior configured in Play Console; the Paywall setting applies only between different products. See [Google Play product changes](https://www.revenuecat.com/docs/tools/paywalls/creating-paywalls/product-changes).

The checked-in Settings flow deliberately uses the hosted Paywall for Starter-to-Premium changes. The direct purchase hook shown below calls `purchasePackage` without an explicit old Google product/replacement mode, so use it for initial acquisition, not for a Google cross-tier change. A custom Android plan-change flow must pass the old product ID and replacement mode as described by RevenueCat's [subscription management guide](https://www.revenuecat.com/docs/subscription-guidance/managing-subscriptions).

Only the customer can initiate a store upgrade or downgrade; the app cannot silently change a subscription on the customer's behalf.

## 8. Checked-in architecture

| File | Responsibility |
| --- | --- |
| `src/config/revenueCat.ts` | Tier, entitlement, package, offering, and environment IDs |
| `src/services/revenueCat.ts` | SDK configuration, identity-safe operations, purchases, Paywall, Customer Center, error mapping |
| `src/store/subscriptionStore.ts` | Non-persisted `CustomerInfo`, Offering, and operation state |
| `src/components/RevenueCatBridge.tsx` | Auth identity sync, listener lifecycle, attributes, foreground refresh, retry/backoff |
| `src/hooks/useRevenueCat.ts` | UI-facing two-tier subscription API |
| `src/components/SubscriptionSettingsSection.tsx` | Settings Paywall, upgrade, restore, and Customer Center UI |
| `App.tsx` | Mounts the bridge once |

`RevenueCatBridge` uses the authenticated backend user UUID as RevenueCat's App User ID, never an email address. Identity changes and billing operations are serialized, and stale results are rejected if the signed-in user changes while a store screen is open. RevenueCat explains why a stable App User ID matters in [Identifying Customers](https://www.revenuecat.com/docs/customers/identifying-customers).

Subscription state is not persisted by Zustand. RevenueCat owns the purchase cache; Aurax Fit refreshes `CustomerInfo` after meaningful actions and when returning to the foreground.

## 9. Entitlement and CustomerInfo checks

Use exact tier checks for tier-specific features and the hierarchy helper for features available to either paid tier:

```tsx
import React from 'react';
import { ActivityIndicator, Text } from 'react-native';

import { useRevenueCat } from './src/hooks/useRevenueCat';

export function SubscriptionGate() {
  const {
    isInitializing,
    isStarter,       // Exact Starter entitlement
    isPremium,       // Exact Premium entitlement
    hasStarterAccess, // Starter OR Premium
    activeTier,
    activeProductIdentifier,
    expirationDate,
    willRenew,
    error,
  } = useRevenueCat();

  if (isInitializing) return <ActivityIndicator />;
  if (error && !hasStarterAccess) return <Text>{error.message}</Text>;

  if (!hasStarterAccess) {
    return <Text>Starter Pack or Premium is required.</Text>;
  }

  return (
    <Text>
      {activeTier === 'premium' ? 'Premium' : 'Starter Pack'} is active
      {activeProductIdentifier ? ` via ${activeProductIdentifier}` : ''}
      {expirationDate
        ? `; ${willRenew ? 'renews' : 'ends'} ${expirationDate}`
        : ''}
      {isStarter && !isPremium ? '; Premium features remain locked' : ''}
    </Text>
  );
}
```

Retrieve fresh `CustomerInfo` and inspect both exact entitlements:

```ts
import { REVENUECAT_ENTITLEMENT_IDENTIFIERS } from './src/config/revenueCat';
import { useRevenueCat } from './src/hooks/useRevenueCat';
import {
  getActiveRevenueCatTier,
  hasRevenueCatStarterAccess,
} from './src/services/revenueCat';

const { refreshCustomerInfo } = useRevenueCat();

const customerInfo = await refreshCustomerInfo();
const starter =
  customerInfo.entitlements.active[
    REVENUECAT_ENTITLEMENT_IDENTIFIERS.starter
  ];
const premium =
  customerInfo.entitlements.active[
    REVENUECAT_ENTITLEMENT_IDENTIFIERS.premium
  ];

const exactStarterIsActive = Boolean(starter?.isActive);
const exactPremiumIsActive = Boolean(premium?.isActive);
const canUseStarterFeatures = hasRevenueCatStarterAccess(customerInfo);
const activeTier = getActiveRevenueCatTier(customerInfo);
```

Do not infer access from a product ID, button press, or locally stored boolean. RevenueCat documents `CustomerInfo` as the source for current entitlement state; see [CustomerInfo](https://www.revenuecat.com/docs/customers/customer-info).

## 10. Direct purchase example using the actual hook

The hook signatures are:

```ts
purchasePlan(tier, period)
purchaseStarter(period)
purchasePremium(period)
purchaseMonthly(tier?)  // defaults to Premium
purchaseYearly(tier?)   // defaults to Premium
```

The generic signature is `purchasePlan(tier: 'starter' | 'premium', period: 'monthly' | 'yearly')`. A successful result also reports:

- `requestedTierIsActive`: the exact requested entitlement is active now;
- `tierChangePending`: a store-managed Premium-to-Starter downgrade was accepted but is deferred, so Premium remains active until renewal.

This custom acquisition screen uses those exact signatures and finds display data through the four custom package IDs:

```tsx
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Button, Text, View } from 'react-native';

import { REVENUECAT_PACKAGE_IDENTIFIERS } from './src/config/revenueCat';
import { useRevenueCat } from './src/hooks/useRevenueCat';
import {
  normalizeRevenueCatError,
  type RevenueCatPlan,
} from './src/services/revenueCat';

const PLANS: RevenueCatPlan[] = [
  { tier: 'starter', period: 'monthly' },
  { tier: 'starter', period: 'yearly' },
  { tier: 'premium', period: 'monthly' },
  { tier: 'premium', period: 'yearly' },
];

export function CustomSubscriptionScreen() {
  const {
    currentOffering,
    isInitializing,
    isPurchasing,
    isRestoring,
    purchasingPlan,
    refreshOfferings,
    purchasePlan,
  } = useRevenueCat();
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!currentOffering && !isInitializing) {
      void refreshOfferings().catch(() => undefined);
    }
  }, [currentOffering, isInitializing, refreshOfferings]);

  const options = useMemo(
    () =>
      PLANS.map((plan) => {
        const packageID =
          REVENUECAT_PACKAGE_IDENTIFIERS[plan.tier][plan.period];
        const pkg = currentOffering?.availablePackages.find(
          (candidate) => candidate.identifier === packageID,
        );
        return { plan, packageID, pkg };
      }),
    [currentOffering],
  );

  const buy = async ({ tier, period }: RevenueCatPlan) => {
    setMessage(null);

    try {
      const result = await purchasePlan(tier, period);
      if (!result) return; // Cancellation is a normal outcome.

      if (result.tierChangePending) {
        setMessage(
          'Your Starter Pack downgrade is scheduled. Premium remains active until the current subscription period ends.',
        );
        return;
      }

      setMessage(
        result.requestedTierIsActive
          ? `${tier === 'premium' ? 'Premium' : 'Starter Pack'} is active.`
          : 'The transaction completed; access is being confirmed.',
      );
    } catch (error) {
      const normalized = normalizeRevenueCatError(error);
      if (normalized.kind !== 'cancelled') {
        setMessage(normalized.message);
      }
    }
  };

  if (isInitializing) return <ActivityIndicator />;

  return (
    <View>
      {options.map(({ plan, packageID, pkg }) => (
        <Button
          key={packageID}
          title={
            pkg
              ? `${plan.tier === 'premium' ? 'Premium' : 'Starter'} ${plan.period} - ${pkg.product.priceString}`
              : `${packageID} unavailable`
          }
          disabled={!pkg || isPurchasing || isRestoring}
          onPress={() => void buy(plan)}
        />
      ))}

      {purchasingPlan ? (
        <Text>
          Purchasing {purchasingPlan.tier} {purchasingPlan.period}...
        </Text>
      ) : null}

      {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
    </View>
  );
}
```

Always show `pkg.product.priceString` and other store-supplied product metadata instead of hardcoding prices. RevenueCat recommends purchasing packages fetched from Offerings; see [Displaying Products](https://www.revenuecat.com/docs/getting-started/displaying-products) and [Making Purchases](https://www.revenuecat.com/docs/getting-started/making-purchases).

## 11. Paywall example

```ts
import { PAYWALL_RESULT, useRevenueCat } from './src/hooks/useRevenueCat';
import {
  getActiveRevenueCatTier,
  hasActiveRevenueCatPaidEntitlement,
  normalizeRevenueCatError,
} from './src/services/revenueCat';

const {
  presentPaywallIfNeeded,
  refreshCustomerInfo,
} = useRevenueCat();

try {
  const result = await presentPaywallIfNeeded();

  switch (result) {
    case PAYWALL_RESULT.NOT_PRESENTED:
      // Premium was already active.
      break;
    case PAYWALL_RESULT.CANCELLED:
      // Normal dismissal; do not show an error.
      break;
    case PAYWALL_RESULT.PURCHASED:
    case PAYWALL_RESULT.RESTORED: {
      const info = await refreshCustomerInfo();
      if (hasActiveRevenueCatPaidEntitlement(info)) {
        console.log('Active tier:', getActiveRevenueCatTier(info));
      } else {
        console.log('No active Starter Pack or Premium entitlement.');
      }
      break;
    }
  }
} catch (error) {
  console.warn(normalizeRevenueCatError(error).message);
}
```

The hook refreshes `CustomerInfo` after Paywall completion and verifies that a completed purchase activated at least one paid tier. A store transaction is not treated as access until an entitlement is active.

## 12. Restore purchases and Customer Center

Keep restore as a user-triggered action:

```ts
import { useRevenueCat } from './src/hooks/useRevenueCat';
import {
  getActiveRevenueCatTier,
  hasActiveRevenueCatPaidEntitlement,
  normalizeRevenueCatError,
} from './src/services/revenueCat';

const { restorePurchases } = useRevenueCat();

try {
  const customerInfo = await restorePurchases();
  const message = hasActiveRevenueCatPaidEntitlement(customerInfo)
    ? `Restored ${getActiveRevenueCatTier(customerInfo)} access.`
    : 'No active Starter Pack or Premium purchase was found.';
  console.log(message);
} catch (error) {
  console.warn(normalizeRevenueCatError(error).message);
}
```

Do not call `restorePurchases()` automatically at launch. RevenueCat recommends exposing an explicit restore action. See [Restoring Purchases](https://www.revenuecat.com/docs/getting-started/restoring-purchases).

Open Customer Center only in a supported native build:

```ts
const {
  isStarter,
  isPremium,
  hasPurchaseHistory,
  isCustomerCenterSupported,
  presentCustomerCenter,
} = useRevenueCat();

if (
  isCustomerCenterSupported &&
  (isStarter || isPremium || hasPurchaseHistory)
) {
  const refreshedCustomerInfo = await presentCustomerCenter();
  // The hook returns refreshed CustomerInfo, or null if that refresh
  // temporarily failed after Customer Center closed.
}
```

Configure cancellation, missing-purchase help, support, and retention paths in the RevenueCat Dashboard. Customer Center plan changes are currently iOS-only. On Android, use the Paywall product-change flow for tier changes. Customer Center also requires an eligible RevenueCat plan. See [Customer Center](https://www.revenuecat.com/docs/tools/customer-center) and [Customer Center for React Native](https://www.revenuecat.com/docs/tools/customer-center/customer-center-react-native).

## 13. Error handling and subscription rules

`normalizeRevenueCatError()` maps SDK failures to:

```text
busy
cancelled
configuration
network
payment_pending
product_unavailable
store
unsupported
unknown
```

Follow these rules:

- Treat cancellation as a normal, silent outcome.
- A pending payment is not access; wait for an active entitlement.
- Check the exact purchased tier after a direct purchase.
- Use `hasRevenueCatStarterAccess` for features shared by both tiers.
- Give Premium precedence if both exact entitlements are active.
- Disable duplicate purchase, restore, Paywall, and Customer Center actions.
- Reject stale results if authentication changes mid-operation.
- Treat missing products, packages, Offerings, or entitlements as configuration errors.
- Do not persist a permanent "subscribed" boolean.
- Do not routinely call `syncPurchases()`; it is primarily a migration tool.
- Never log receipts, purchase tokens, authorization values, or secret API keys.

## 14. Backend synchronization

Client entitlement checks provide responsive UI, but protected server APIs must use server-side RevenueCat state. Aurax Fit includes:

```text
POST /payments/revenuecat/webhook
```

Apply migrations 0065 and 0066 before enabling the webhook:

```bash
npm run migrate --workspace server
```

The server verifies webhook authorization/signatures, deduplicates events, refreshes authoritative RevenueCat state, and reconciles access alongside existing providers. Its product and entitlement configuration must include both exact tier entitlements and all four products. Use [server/REVENUECAT_WEBHOOK.md](../server/REVENUECAT_WEBHOOK.md) as the single source of truth for server variables, product mappings, deployment order, and webhook tests.

RevenueCat's related guidance is [Webhooks](https://www.revenuecat.com/docs/integrations/webhooks) and [API authentication](https://www.revenuecat.com/docs/projects/authentication).

## 15. Test checklist

### Test Store development build

- Confirm `offerings.current.identifier` is `default`.
- Confirm all four custom package IDs are returned.
- Confirm the Paywall shows Starter Pack and Premium tabs.
- Purchase every tier/cadence combination.
- Confirm each Starter product activates only `aurax_fit_starter`.
- Confirm each Premium product activates only `aurax_fit_pro`.
- Confirm Premium still unlocks Starter-level features through app hierarchy logic.
- Confirm Starter never unlocks Premium-only features.
- Test cancellation, simulated failure, pending payment, offline recovery, and rapid duplicate taps.
- Test restore with an active purchase and with no active purchase.
- Test Paywall `PURCHASED`, `RESTORED`, `CANCELLED`, and Premium `NOT_PRESENTED`.
- Test Customer Center for active, lapsed, and no-history customers.
- Test logout/account switching while a purchase screen is open.
- Verify webhook idempotency and that sandbox events cannot grant production access.

Test Store renewals are accelerated and update `CustomerInfo`, entitlements, and Dashboard history. See [RevenueCat Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store).

### Platform sandboxes

Test Store does not prove platform-specific subscription-change behavior. Also test:

- all four App Store products through StoreKit/App Store sandbox;
- Starter-to-Premium upgrade and Premium-to-Starter downgrade timing;
- monthly/yearly crossgrades;
- all four Google base plans with a license tester;
- Google cross-tier Paywall replacement modes;
- Google same-tier base-plan changes;
- deferred changes with Real-time Developer Notifications;
- intro offers, renewals, billing failures, cancellations, refunds, and expiry.

RevenueCat provides a dedicated [sandbox testing guide](https://www.revenuecat.com/docs/test-and-launch/sandbox).

## 16. Release checklist

1. Replace the `test_` key with the platform-specific `appl_` or `goog_` key in the production EAS environment.
2. Confirm RevenueCat, App Store, and Play Store app identifiers match `com.aurax.fit`.
3. Confirm both entitlements exist with exact, case-sensitive IDs.
4. Confirm each product attaches only to its exact tier entitlement.
5. Confirm the `default` Offering contains all four custom packages and is current.
6. Publish the two-tab Paywall and Customer Center configuration.
7. Complete store agreements, tax/banking, availability, localization, pricing, and review metadata.
8. Confirm all four Apple products are in one subscription group with correct levels.
9. Confirm both Google subscriptions and all four base plans are active.
10. Configure App Store Server Notifications and Google Real-time Developer Notifications through RevenueCat.
11. Apply migrations 0065 and 0066 and complete the server webhook steps in `server/REVENUECAT_WEBHOOK.md`.
12. Test the release candidate through TestFlight and Google Play internal testing.
13. Follow RevenueCat's [launch checklist](https://www.revenuecat.com/docs/test-and-launch/launch-checklist).

## Official RevenueCat references

- [React Native installation](https://www.revenuecat.com/docs/getting-started/installation/reactnative)
- [Expo installation](https://www.revenuecat.com/docs/getting-started/installation/expo)
- [Configuring products](https://www.revenuecat.com/docs/projects/configuring-products)
- [Entitlements](https://www.revenuecat.com/docs/getting-started/entitlements)
- [Offerings](https://www.revenuecat.com/docs/offerings/overview)
- [Google Play product setup](https://www.revenuecat.com/docs/getting-started/entitlements/android-products)
- [iOS product setup](https://www.revenuecat.com/docs/getting-started/entitlements/ios-products)
- [Paywall components and tabs](https://www.revenuecat.com/docs/tools/paywalls/creating-paywalls/components)
- [Displaying Paywalls](https://www.revenuecat.com/docs/tools/paywalls/displaying-paywalls)
- [Google Play product changes](https://www.revenuecat.com/docs/tools/paywalls/creating-paywalls/product-changes)
- [Upgrades, downgrades, and management](https://www.revenuecat.com/docs/subscription-guidance/managing-subscriptions)
- [CustomerInfo](https://www.revenuecat.com/docs/customers/customer-info)
- [Restoring purchases](https://www.revenuecat.com/docs/getting-started/restoring-purchases)
- [Customer Center](https://www.revenuecat.com/docs/tools/customer-center)
- [Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store)
- [Sandbox testing](https://www.revenuecat.com/docs/test-and-launch/sandbox)
- [Launch checklist](https://www.revenuecat.com/docs/test-and-launch/launch-checklist)
