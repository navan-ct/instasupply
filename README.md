# InstaSupply

InstaSupply is a small order-and-delivery app, built for the InstaSupply developer build test. It is one React Native app with two roles. A customer chooses products from a store, pays with Stripe in test mode and follows the delivery on a map. A driver receives the delivery, picks it up and delivers it.

The app runs on iOS and Android. The backend runs on Supabase, using Postgres with row-level security, Auth, Realtime, Edge Functions, Storage and scheduled jobs. Push notifications on Android are sent through Firebase Cloud Messaging.

## What is in this repository

| Path | Contents |
|---|---|
| `PLAN.md` | The plan written before any code: database tables and access rules, how the money moves, what can go wrong, and the assumptions made where the brief was not clear. |
| `UX.md` | A screen-by-screen description of the app. |
| `app/` | The React Native app (Expo SDK 58, Expo Router, TypeScript). |
| `app/modules/battery/` | The native module that reads the battery level and low-power mode, written in Swift and Kotlin. |
| `supabase/migrations/` | The database migrations. |
| `supabase/functions/` | The Edge Functions and their unit tests. |
| `supabase/scripts/` | Scripts that create the store, the products and the test accounts. |
| `supabase/tests/access/` | Tests that sign in as each test user against the hosted backend and check what each user can and cannot reach. |
| `conversations/` | The chats with Claude Code that were used to build the project. |

## Installing the Android app

The Android app is provided as a release APK named `instasupply.apk`, attached to the latest release of this repository:

https://github.com/navan-ct/instasupply/releases/latest

The APK contains the JavaScript bundle and connects to the hosted backend, so it needs no development server. To install it, download the file on an Android phone and open it. Android asks for permission to install apps from that source the first time.

The APK is signed with a development certificate, so Google Play Protect may show a warning. The app can still be installed by choosing to install it anyway.

## Test accounts

Every account signs in with an email and a password, and then with a code sent to the account's phone number. The phone numbers are Supabase test numbers, so no SMS is sent and the code is always the same.

| Role | Name | Email | Password | Phone | Code |
|---|---|---|---|---|---|
| Customer | Olivia Chen | `olivia@example.com` | `Password-2026` | +1 416 555 0101 | `123456` |
| Customer | Daniel Okafor | `daniel@example.com` | `Password-2026` | +1 416 555 0102 | `123456` |
| Driver | Marcus Reid | `marcus@example.com` | `Password-2026` | +1 416 555 0103 | `123456` |
| Driver | Aisha Khan | `aisha@example.com` | `Password-2026` | +1 416 555 0104 | `123456` |

Supabase allows one code request per phone number per minute. If two sign-ins with the same account happen within a minute, wait a minute and try again.

The app has no sign-up screen. Accounts can only be created by the seed script.

## Paying in test mode

Stripe runs in test mode, so no real money moves. Use one of Stripe's test cards with any future expiry date, any three-digit CVC and any postal code.

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | The payment succeeds. |
| `4000 0025 0000 3155` | The bank asks for 3-D Secure authentication, and the payment succeeds once it is approved. |
| `4000 0000 0000 9995` | The card is declined. The order stays unpaid and can be paid later from the order screen. |

## Triggering a test delivery

The full flow needs two devices: one for the driver and one for the customer. The driver should use the Android phone, because push notifications are sent to Android only. The customer can use a second phone, an Android emulator or the iOS simulator.

The store is InstaSupply Downtown, at 460 King St W, Toronto. Orders can be delivered anywhere within 15 km of the store in a straight line. The drop-off screen opens at the store, so a drop-off point can be chosen by moving the pin on the map, wherever the tester is. In the iOS simulator, the current location can be set to Toronto from Features > Location > Custom Location, for example latitude 43.6532 and longitude -79.3832.

1. On the Android phone, sign in as Marcus Reid.
2. Turn on the **Online** switch. The app explains why it needs notifications and location, and then shows the system prompts. Allow notifications, and allow location **all the time**, so the customer can follow the driver while the app is in the background.
3. On the customer's device, sign in as Olivia Chen.
4. Add a few products to the cart, open the cart and set a drop-off point.
5. Tap **Continue to payment** and pay with the card `4242 4242 4242 4242`.
6. The order shows that the payment is being confirmed. The order is confirmed only after Stripe reports the payment to the backend, which usually takes a few seconds.
7. The paid order becomes a delivery and is given to the online driver. The driver's list updates at once, and the Android phone shows a push notification. Tapping the notification opens the delivery.
8. On the driver's phone, tap **Mark as picked up**. The phone starts sharing its location, and Android shows a notification while it does.
9. On the customer's device, the order screen shows the driver moving on a map. This continues while the driver's app is in the background.
10. On the driver's phone, tap **Mark as delivered**.

Deliveries are given to the online driver with the fewest active deliveries. If both drivers are online, the delivery may go to Aisha Khan instead. To make sure the delivery reaches the phone being tested, sign in as Aisha Khan once and switch her to offline. If no driver is online, the delivery waits and is given to the first driver who goes online.

The flow can also be tested on a single phone. Place and pay for the order as the customer, sign out, sign in as a driver and go online. The waiting delivery is then given to that driver. Live tracking cannot be seen this way, because the customer's screen is not open at the same time.

### Push notifications

A push notification arrives for every new delivery, whether the driver's app is open, in the background or fully closed. To test the closed case, swipe the app away from the recent apps screen before the customer pays. Tapping the notification opens the app on that delivery. Drivers also receive a notification when one of their deliveries is cancelled.

### Cancelling an order

The customer can cancel an order from the order screen until the driver picks it up. A paid order is refunded in full, and the refund appears on the order. After pickup, the order can no longer be cancelled. An order that stays unpaid for 30 minutes expires automatically.

### Battery warning

When the driver goes online, and before the driver marks a delivery as picked up, the app checks the battery. If the level is below 20%, or low-power mode (Battery Saver on Android) is on, the app shows a warning. The warning does not stop the driver.

On Android, turning on Battery Saver shows the warning. A low battery level can also be simulated over USB with these commands, and the second command restores the real values:

```bash
adb shell dumpsys battery unplug && adb shell dumpsys battery set level 15
```

```bash
adb shell dumpsys battery reset
```

The iOS simulator does not report a battery level, so on iOS the warning can only be seen on a real device.

## Running the tests

The payment logic is covered by unit tests that run with Deno. Stripe and the database are replaced by fakes, so the tests need no keys or network access beyond downloading their dependencies.

```bash
cd supabase/functions && deno test --allow-env tests/
```

The access tests run against a live Supabase project. They sign in as each test account and try to read or change data that the account should not reach. They need `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `supabase/.env`. Because of the limit of one code request per phone number per minute, wait a minute between runs.

```bash
node --env-file=supabase/.env --test supabase/tests/access/*.test.ts
```

## Setting up the project from scratch

These steps create a separate copy of the backend and build the app against it.

### Requirements

- A Mac with Xcode, for the iOS app
- Android Studio with the Android SDK, for the Android app
- Node.js 22.18 or later (the project was built with Node.js 24)
- The Supabase CLI and Deno 2
- Accounts with Supabase, Stripe, Firebase and Google Cloud

### Backend

1. Create a Supabase project, then sign in to the CLI and link the repository to the project:

   ```bash
   supabase login
   ```

   ```bash
   supabase link --project-ref <project-ref>
   ```

2. Copy `supabase/.env.example` to `supabase/.env`. Fill in the Supabase URL and keys from the Supabase dashboard, under Project Settings > API Keys. For `CRON_SECRET`, use a long random value, such as the output of `openssl rand -hex 32`.
3. In the Stripe dashboard, in test mode, add a webhook endpoint at `https://<project-ref>.supabase.co/functions/v1/stripe-webhook` that listens for these events:
   - `payment_intent.succeeded`
   - `payment_intent.processing`
   - `payment_intent.payment_failed`
   - `payment_intent.requires_action`
   - `payment_intent.canceled`
   - `charge.refunded`
   - `refund.updated`
   - `refund.failed`

   Copy the endpoint's signing secret into `STRIPE_WEBHOOK_SECRET`, and the test-mode secret key into `STRIPE_SECRET_KEY`.
4. In the Firebase console, create a project with an Android app for the package `com.navaneethct.instasupply`. Download its `google-services.json` into `app/`. Then create a service account key under Project settings > Service accounts, and copy its JSON, on one line, into `FCM_SERVICE_ACCOUNT`.
5. Apply the migrations. They create the tables, the access rules, the database functions, the storage bucket for product photos and the scheduled job that expires unpaid orders.

   ```bash
   supabase db push
   ```

6. In the SQL editor of the Supabase dashboard, store the project URL and the value of `CRON_SECRET` in Vault. The scheduled job and the push trigger read them from there.

   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
   select vault.create_secret('<the value of CRON_SECRET>', 'cron_secret');
   ```

7. Push the auth settings. They turn off sign-up, enable the test phone numbers and their codes, and register the access token hook that enforces the two-step sign-in.

   ```bash
   supabase config push
   ```

8. Upload the Edge Function secrets and deploy the functions:

   ```bash
   supabase secrets set --env-file supabase/.env
   ```

   ```bash
   supabase functions deploy
   ```

9. Create the store, the products and the four test accounts:

   ```bash
   node --env-file=supabase/.env supabase/scripts/seed-catalog.ts
   ```

   ```bash
   node --env-file=supabase/.env supabase/scripts/seed-users.ts
   ```

### App

1. Install the dependencies:

   ```bash
   cd app && npm install
   ```

2. Copy `app/.env.example` to `app/.env.local` and fill in the public keys. The Google Maps key should be restricted to the package `com.navaneethct.instasupply` and the SHA-1 fingerprint of the signing certificate.
3. Build and run the app on the iOS simulator:

   ```bash
   npx expo run:ios
   ```

4. Build and run the app on an Android phone connected over USB:

   ```bash
   npx expo run:android
   ```

The app contains its own native code, so it runs as a development build and cannot run in Expo Go.

### Release APK

To build the release APK, generate the native Android project and build it with Gradle. Android Studio's bundled JDK can be used by setting `JAVA_HOME` to it.

```bash
cd app && npx expo prebuild --platform android
```

```bash
cd app/android && ./gradlew assembleRelease
```

The APK is written to `app/android/app/build/outputs/apk/release/app-release.apk`. Like the provided APK, it is signed with the development certificate that Expo generates.

## What is not finished

- **Continuous integration.** The plan describes a GitHub Actions workflow that runs the unit tests on every push. It was not added, so the tests are run by hand.
- **Push notifications on iOS.** Push notifications are sent to Android only, as the brief requires. Drivers on iOS see new and cancelled deliveries inside the app through Realtime. Customers do not receive push notifications on either platform.
- **Tracking from a closed app.** Location sharing continues while the driver's app is in the background, but it stops if the driver closes the app completely. This is a limit of both platforms. The customer's map then shows that the driver's position is delayed.
- **Review and support tools.** A payment that does not match its order is held as "Payment under review", and a failed refund is shown as "Refund failed". Both cases are logged, but there is no screen for staff to resolve them.
- **Disputes and chargebacks.** These are out of scope for this build.
- **Production signing.** The APK is signed with a development certificate, not a release key.

## AI conversations

The `conversations/` folder contains the chats with Claude Code that were used to build the project. There is one Markdown file for each session, numbered in the order in which the sessions took place. Each file contains the messages sent to Claude and Claude's replies. Secret keys are replaced with `[REDACTED]`.

| File | Session |
|---|---|
| `01-assessment-brief-to-markdown.md` | Converting the assessment brief to Markdown |
| `02-implementation-plan.md` | Writing the implementation plan |
| `03-ux-blueprint.md` | Writing the screen-by-screen UX blueprint |
| `04-project-setup-and-sign-in.md` | Setting up the project and building the two-step sign-in |
| `05-customer-ordering-payment-and-tracking.md` | Building ordering, payment and live tracking for customers |
| `06-driver-deliveries-push-and-battery-module.md` | Building deliveries, push notifications, location sharing and the battery module for drivers |
| `07-readme-apk-and-chat-export.md` | Writing this README, building the release APK and exporting these chats |
