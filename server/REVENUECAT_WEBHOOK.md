# RevenueCat backend two-tier entitlement sync

The mobile SDK owns purchase UI and local `CustomerInfo`. The server webhook mirrors RevenueCat's two exact entitlements into durable server state so protected APIs make the same access decision:

| Aurax tier | RevenueCat entitlement | `users.membership_tier` | Compatibility `users.role` |
| --- | --- | --- | --- |
| No paid access | none active | `none` | `freemium` |
| Starter Pack only | `aurax_fit_starter` | `starter` | remains `freemium` |
| Premium | `aurax_fit_pro` | `premium` | `premium` |

The entitlement identifiers are case-sensitive machine IDs, not Dashboard display names. Each product must attach to exactly one entitlement:

- Starter products attach only to `aurax_fit_starter`.
- Premium products attach only to `aurax_fit_pro`.
- Premium inheritance over Starter is resolved by application/server hierarchy, not by attaching a Premium product to both entitlements.

RevenueCat recommends separate entitlements for distinct access tiers and entitlement-based access checks. See [Entitlements](https://www.revenuecat.com/docs/getting-started/entitlements).

## 1. Apply migrations 0065 and 0066

From the repository root:

```bash
npm run migrate --workspace server
```

Apply both migrations before enabling the webhook:

1. `0065_bitter_shinobi_shaw.sql`
   - creates provider-isolated `revenuecat_entitlements`;
   - stores one latest snapshot per user and entitlement;
   - creates `revenuecat_webhook_events` for durable event-ID idempotency.
2. `0066_luxuriant_bushwacker.sql`
   - creates enum `membership_tier = none | starter | premium`;
   - adds non-null `users.membership_tier`;
   - backfills active legacy/production RevenueCat Premium first, then production RevenueCat Starter;
   - deliberately excludes sandbox and unknown-environment RevenueCat rows from durable access.

`membership_tier` is the durable feature tier. `role` remains a compatibility field for existing premium API authorization:

- Starter by itself never sets `role=premium`.
- Active RevenueCat Premium sets tier and role to Premium.
- An active Paddle membership or coin pass in `user_subscriptions` has Premium precedence over RevenueCat Starter.
- Expiring one provider cannot revoke access supplied by another provider.
- Admin users remain `role=admin`.

Feature code that needs to distinguish Starter from Premium should use `membership_tier`, not infer the tier from `role`.

## 2. Configure server-only secrets and identifiers

Copy the RevenueCat block from [server/.env.example](.env.example) into the deployed server's secret configuration:

```dotenv
REVENUECAT_WEBHOOK_ENABLED=true
REVENUECAT_WEBHOOK_URL=https://api.aurax.fit/payments/revenuecat/webhook

# Must exactly match the Dashboard webhook Authorization header.
REVENUECAT_WEBHOOK_AUTHORIZATION=Bearer <at-least-32-random-characters>

# Optional defense in depth when HMAC signing is enabled in RevenueCat.
REVENUECAT_WEBHOOK_SIGNING_SECRET=<dashboard-hmac-signing-secret>
REVENUECAT_WEBHOOK_SIGNATURE_TOLERANCE_SECONDS=300

# Server-only RevenueCat v1 secret. Never expose this to the app.
REVENUECAT_REST_API_KEY=sk_<server-only-secret-key>
REVENUECAT_REST_TIMEOUT_MS=8000

REVENUECAT_STARTER_ENTITLEMENT_ID=aurax_fit_starter
REVENUECAT_PREMIUM_ENTITLEMENT_ID=aurax_fit_pro

# Optional comma-separated RevenueCat Dashboard app-ID allowlist.
REVENUECAT_APP_IDS=

# Production must be exactly PRODUCTION.
REVENUECAT_ALLOWED_ENVIRONMENTS=PRODUCTION

# Each value is a comma-separated alias group for one exact tier + period.
# These examples cover the matching Apple/Test Store IDs and Google base plans.
REVENUECAT_STARTER_MONTHLY_PRODUCT_IDS=starter_monthly,aurax_fit_starter:monthly
REVENUECAT_STARTER_YEARLY_PRODUCT_IDS=starter_yearly,aurax_fit_starter:yearly
REVENUECAT_PREMIUM_MONTHLY_PRODUCT_IDS=premium_monthly,aurax_fit_premium:monthly
REVENUECAT_PREMIUM_YEARLY_PRODUCT_IDS=premium_yearly,aurax_fit_premium:yearly
```

Important configuration rules:

- `REVENUECAT_WEBHOOK_AUTHORIZATION` is an independently generated strong secret. It is not a public `test_`, `appl_`, or `goog_` SDK key.
- `REVENUECAT_REST_API_KEY` must be a non-placeholder `sk_` secret in production. It is required for authoritative two-tier reconciliation and must never reach the mobile app.
- Starter and Premium entitlement IDs must differ.
- A product identifier may appear in only one of the four product groups.
- Product values are exact and case-sensitive.
- Comma-separated aliases let one group recognize equivalent Test Store, Apple, and Google products.
- `REVENUECAT_APP_IDS` may be blank to accept authenticated events from every app in the project, or contain real Dashboard app IDs. Placeholder values are rejected.
- `REVENUECAT_ALLOWED_ENVIRONMENTS` accepts exactly one value; a two-value list is rejected at startup. Production must be `PRODUCTION` and a development backend must be `SANDBOX`.

Startup fails closed on weak/placeholder secrets, duplicate products, identical entitlement IDs, invalid environments, and missing production REST credentials. RevenueCat documents public versus secret keys under [API-key authentication](https://www.revenuecat.com/docs/projects/authentication).

## 3. Configure all four product mappings

The server groups store-specific product IDs by exact tier and billing period:

| Tier | Period | Default Apple/Test ID | Exact Google ID | Environment variable | Server plan |
| --- | --- | --- | --- | --- | --- |
| Starter | Monthly | `starter_monthly` | `aurax_fit_starter:monthly` | `REVENUECAT_STARTER_MONTHLY_PRODUCT_IDS` | `monthly` |
| Starter | Yearly | `starter_yearly` | `aurax_fit_starter:yearly` | `REVENUECAT_STARTER_YEARLY_PRODUCT_IDS` | `yearly` |
| Premium | Monthly | `premium_monthly` | `aurax_fit_premium:monthly` | `REVENUECAT_PREMIUM_MONTHLY_PRODUCT_IDS` | `monthly` |
| Premium | Yearly | `premium_yearly` | `aurax_fit_premium:yearly` | `REVENUECAT_PREMIUM_YEARLY_PRODUCT_IDS` | `yearly` |

For Google Play, RevenueCat represents a newly configured subscription base plan as `<subscription_id>:<base_plan_id>`. Configure the full identifier, including the colon and base plan. The server deliberately does not strip the base-plan suffix and does not accept only `aurax_fit_starter` or `aurax_fit_premium`. See [Google Play product setup](https://www.revenuecat.com/docs/getting-started/entitlements/android-products).

Weekly billing is retired. The database plans named `weekly` (a three-day coin pass) and `weekly-membership` remain for Paddle and coin purchases only; no RevenueCat product maps to either, and the server rejects any weekly product identifier as unmapped.

If production App Store product IDs differ from the defaults above, add their exact IDs to the appropriate comma-separated group. Do not place an old product in multiple tier groups.

## 4. Configure products and entitlements in RevenueCat

The RevenueCat project must contain:

- entitlement `aurax_fit_starter`;
- entitlement `aurax_fit_pro`;
- three Starter products;
- three Premium products;
- the four custom packages and two-tab Offering/Paywall described in [the mobile setup guide](../client-mobile/REVENUECAT_SETUP.md).

For every store product:

1. Attach a Starter product only to `aurax_fit_starter`.
2. Attach a Premium product only to `aurax_fit_pro`.
3. Do not attach a product to both Aurax entitlements.
4. Confirm its exact identifier appears in one server environment group.

The webhook validates this invariant. A mapped product carrying the other entitlement, both entitlements, or no configured entitlement in a non-authoritative fallback is treated as a configuration failure rather than silently granting the wrong tier.

## 5. Configure the RevenueCat webhook

Create a RevenueCat webhook integration with:

- URL: `https://api.aurax.fit/payments/revenuecat/webhook`
- Method: `POST`
- Authorization header: exactly `REVENUECAT_WEBHOOK_AUTHORIZATION`
- Environment: production only for the production server
- HMAC signing: recommended; store the generated secret only on the server

The route reads the raw request body before JSON parsing so HMAC covers the exact bytes RevenueCat sent. It:

1. compares the Authorization value using constant-time comparison;
2. verifies `X-RevenueCat-Webhook-Signature` and timestamp tolerance when a signing secret is configured;
3. validates the JSON schema, app allowlist, environment, product, and entitlement;
4. records the event ID durably so redelivery is idempotent.

RevenueCat recommends returning quickly and retries failed webhook deliveries. This implementation returns a retryable failure when authoritative reconciliation cannot complete instead of acknowledging access state it did not commit. See [Webhooks and HMAC](https://www.revenuecat.com/docs/integrations/webhooks).

## 6. Authoritative one-fetch/two-snapshot reconciliation

Production does not grant or revoke access from a webhook event name alone. For each applicable lifecycle delivery:

1. Resolve the first known Aurax UUID from `app_user_id`, `original_app_user_id`, then aliases.
2. Make one authenticated `GET /v1/subscribers/{app_user_id}` request.
3. Use that single response and its `request_date_ms` to build two same-observation snapshots:
   - one for `aurax_fit_starter`;
   - one for `aurax_fit_pro`.
4. Validate each returned product against its exact entitlement and configured period group.
5. Treat a missing entitlement as expired, so a product change can clear the old tier instead of leaving stale access.
6. Account for the later of normal expiration and grace-period expiration.
7. In one database transaction:
   - claim the event ID;
   - lock the user and both entitlement rows in deterministic order;
   - ignore a snapshot older than the row's `last_event_at`;
   - upsert/expire the two provider snapshots;
   - recompute `membership_tier` and compatibility `role` across RevenueCat, Paddle, and coin access;
   - mark the event processed.

This one-fetch/two-snapshot design is important for cross-tier changes. RevenueCat documents `PRODUCT_CHANGE` as informative: the old product may remain effective until renewal. The authoritative customer response decides which entitlement is active now. See [Upgrades, Downgrades, and Management](https://www.revenuecat.com/docs/subscription-guidance/managing-subscriptions) and [Webhook event fields](https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields).

Production startup requires the REST key. Without it, cross-tier `PRODUCT_CHANGE` is rejected because a single event cannot safely describe both current tier snapshots. The webhook-payload fallback exists only for controlled non-production use.

The v1 request and response shape are documented in the [RevenueCat REST API v1](https://www.revenuecat.com/docs/api-v1). `CustomerInfo` semantics are covered by [CustomerInfo](https://www.revenuecat.com/docs/customers/customer-info).

## 7. Membership precedence

After every committed entitlement or transfer change, the server resolves the highest active access source:

1. Active Paddle/coin `user_subscriptions` -> Premium.
2. Active RevenueCat `aurax_fit_pro` -> Premium.
3. Otherwise active RevenueCat `aurax_fit_starter` -> Starter.
4. Otherwise -> None.

Consequences:

- Starter never grants Premium API role by itself.
- Premium includes Starter-level application access.
- A Starter purchase cannot downgrade active Paddle/coin Premium.
- RevenueCat Premium expiry cannot revoke active Paddle/coin Premium.
- Paddle/coin expiry cannot revoke active RevenueCat Premium.
- If Premium ends while Starter remains active, `membership_tier` becomes `starter` and a subscription-provided Premium role becomes `freemium`.
- Admin role is never demoted by subscription reconciliation.

Expired `user_subscriptions` and RevenueCat entitlement rows are marked expired before the highest tier is calculated.

## 8. Transfer handling

RevenueCat `TRANSFER` events are processed separately:

1. Resolve UUID candidates from `transferred_from` and `transferred_to`.
2. Require exactly one known destination user.
3. Fetch that destination's authoritative subscriber state once and derive both entitlement snapshots.
4. Exclude the destination UUID from source revocation, even if aliases overlap.
5. Lock all affected users and entitlement rows in sorted user/entitlement order to avoid inverse-lock deadlocks.
6. Revoke only source rows whose `last_event_at` is not newer than the transfer.
7. Apply destination snapshots only when they are not older than the destination row.
8. Recompute membership for every affected user in the same transaction.

A delayed transfer therefore cannot erase a newer source renewal or overwrite newer destination state. Event IDs remain idempotent. In non-production without a REST key, the fallback copies only applicable active source snapshots; production always uses the authoritative destination fetch.

Use the same stable backend user UUID as the RevenueCat App User ID. RevenueCat's restore/identity behavior is described in [Identifying Customers](https://www.revenuecat.com/docs/customers/identifying-customers) and [Restoring Purchases](https://www.revenuecat.com/docs/getting-started/restoring-purchases).

## 9. Development and integration tests

Use a separate development backend with:

```dotenv
NODE_ENV=development
REVENUECAT_ALLOWED_ENVIRONMENTS=SANDBOX
ACCESS_OVERRIDE_ENVIRONMENT=SANDBOX
```

Keep the production server at exactly `PRODUCTION`. Test Store and platform sandbox transactions are sandbox data and must never grant production access. See [RevenueCat Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store).

Run the server checks:

```bash
npm run typecheck --workspace server
npm test --workspace server
```

Then send a Dashboard test webhook and exercise real Test Store/platform sandbox purchases. Confirm:

- a Dashboard `TEST` event is authenticated and safely ignored;
- all four products resolve to the intended exact tier and billing period;
- a product carrying zero, both, or the wrong Aurax entitlement fails closed;
- duplicate delivery returns HTTP 200 with outcome `duplicate`;
- an older delivery cannot overwrite a newer entitlement snapshot;
- Starter alone produces `membership_tier=starter` and does not produce `role=premium`;
- Premium produces `membership_tier=premium` and `role=premium`;
- Premium inheritance unlocks Starter-level features without a second entitlement attachment;
- active Paddle/coin Premium outranks RevenueCat Starter;
- cancellation preserves paid access until expiration;
- expiration removes only the expired provider's access;
- Starter-to-Premium and Premium-to-Starter changes reconcile both snapshots;
- a deferred Premium-to-Starter downgrade remains Premium until the store makes Starter effective;
- grace-period access remains active until the authoritative grace expiration;
- restore/alias events resolve the correct Aurax UUID;
- transfer revokes eligible source state, grants the destination, and preserves newer rows;
- production ignores sandbox events and rejects sandbox-inclusive startup configuration;
- exact Google IDs such as `aurax_fit_premium:yearly` work, while the bare subscription ID does not.

Inspect `revenuecat_webhook_events`, the applicable Starter/Premium rows in `revenuecat_entitlements`, `users.membership_tier`, and `users.role` when diagnosing a mismatch. An absent, never-purchased inactive entitlement may have no persisted row even though reconciliation evaluated its expired snapshot.

## 10. Deployment checklist

1. Back up the production database according to the normal deployment process.
2. Deploy code that knows migrations 0065 and 0066 while the webhook remains disabled.
3. Run `npm run migrate --workspace server`.
4. Verify `revenuecat_entitlements`, `revenuecat_webhook_events`, and `users.membership_tier` exist and the tier backfill is correct.
5. Confirm both RevenueCat entitlement IDs are exact and distinct.
6. Confirm every Starter/Premium product is attached to exactly one entitlement.
7. Configure all four environment groups, including exact Google `subscription_id:base_plan_id` aliases.
8. Configure a strong webhook Authorization value, server-only `sk_` key, optional app allowlist, and HMAC signing secret.
9. Keep production `REVENUECAT_ALLOWED_ENVIRONMENTS=PRODUCTION`.
10. Configure App Store Server Notifications and Google Real-time Developer Notifications in RevenueCat.
11. Create the production webhook and verify its Authorization/HMAC values.
12. Test a Dashboard delivery while the webhook is still isolated from real access changes.
13. Enable `REVENUECAT_WEBHOOK_ENABLED=true`.
14. Complete one Apple and one Google sandbox end-to-end purchase/change test against a non-production backend.
15. Monitor retryable webhook failures, duplicate rate, unknown users, unmapped products, entitlement mismatches, and divergence between provider rows and `membership_tier`.

Before release, also follow RevenueCat's [subscription launch checklist](https://www.revenuecat.com/docs/test-and-launch/launch-checklist).

## Official RevenueCat references

- [Entitlements](https://www.revenuecat.com/docs/getting-started/entitlements)
- [Product configuration](https://www.revenuecat.com/docs/projects/configuring-products)
- [Google Play product setup](https://www.revenuecat.com/docs/getting-started/entitlements/android-products)
- [Webhooks and HMAC](https://www.revenuecat.com/docs/integrations/webhooks)
- [Webhook event types and fields](https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields)
- [REST API v1](https://www.revenuecat.com/docs/api-v1)
- [API-key authentication](https://www.revenuecat.com/docs/projects/authentication)
- [CustomerInfo](https://www.revenuecat.com/docs/customers/customer-info)
- [Identifying Customers](https://www.revenuecat.com/docs/customers/identifying-customers)
- [Restoring Purchases](https://www.revenuecat.com/docs/getting-started/restoring-purchases)
- [Upgrades, Downgrades, and Management](https://www.revenuecat.com/docs/subscription-guidance/managing-subscriptions)
- [Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store)
- [Launch checklist](https://www.revenuecat.com/docs/test-and-launch/launch-checklist)
