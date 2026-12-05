# Plan

## 1. Overview

We will build one React Native app with two roles: Customer and Driver. A customer chooses products, places an order and pays with Stripe in test mode. A driver receives the delivery, picks it up and delivers it. While the order is on the way, the customer follows the driver on a map. The screens, their states and their messages are described in [UX.md](UX.md).

### 1.1 Technology

| Area | Choice |
|---|---|
| Mobile app | React Native with Expo and TypeScript. The app runs as a development build, not in Expo Go, because it contains its own native code. Reviewers receive a release build of the Android app as an APK, with the JavaScript bundled inside, so it runs without a development server. |
| Backend | Supabase on the Free plan: Postgres with Row Level Security (RLS), Auth, Realtime, Edge Functions, Storage, pg_cron and pg_net. |
| Payments | Stripe in test mode. The app uses Stripe's PaymentSheet to collect card details. |
| Push notifications | Firebase Cloud Messaging (FCM), called directly from an Edge Function. |
| Maps | react-native-maps. It uses Apple Maps on iOS and Google Maps on Android. |

We will develop directly against one hosted Supabase project. All database changes are written as migration files in the repository and applied with the Supabase CLI.

### 1.2 Server-side code

The following Edge Functions run on Supabase:

| Function | Called by | Purpose |
|---|---|---|
| `create-order` | Customer app | Checks the cart and the drop-off point, calculates the price and the delivery fee, creates the order and creates the Stripe PaymentIntent. Returns the order's amounts and the PaymentIntent's client secret. |
| `sync-payment` | Customer app | Asks Stripe for the current state of an order's payment, and confirms the order if the payment has succeeded. The app calls it when Stripe's webhook is late, when the customer asks to check again, and before paying for an existing unpaid order. For an order that can still be paid, it returns the PaymentIntent's client secret. |
| `cancel-order` | Customer app | Cancels an order and refunds the payment when needed. |
| `stripe-webhook` | Stripe | Receives payment and refund events from Stripe. |
| `expire-orders` | pg_cron, every 5 minutes | Expires orders that have stayed unpaid for 30 minutes. |
| `send-push` | Database trigger, through pg_net | Sends push notifications to drivers' Android devices. |

The following database functions hold the rules that must be applied inside a single transaction:

| Function | Called by | Purpose |
|---|---|---|
| `begin_second_factor()` | App, after the password step | Records a sign-in challenge (see Section 2). |
| `set_online(online)` | Driver app | Sets the driver online or offline, and assigns waiting deliveries when the driver goes online. |
| `advance_delivery(delivery_id, status)` | Driver app | Marks a delivery as picked up or delivered. |
| `assign_delivery(delivery_id)` | Backend only | Chooses a driver for a delivery. |

## 2. Sign-in and roles

### 2.1 Requirement and constraint

The brief asks for sign-in with email and password, followed by a phone code (OTP), using Supabase Auth. Supabase has built-in phone multi-factor authentication, but it cannot be used here for two reasons. First, Supabase's test phone numbers do not work with phone multi-factor authentication, which always sends a real SMS, so we could not give reviewers fixed OTP codes. Second, it is a paid add-on that the Free plan does not include.

We will therefore enforce the second step ourselves. We will use Supabase's phone sign-in, which does support test phone numbers, together with a Custom Access Token Hook, which the Free plan supports.

### 2.2 Sign-in flow

1. The user signs in with email and password. This creates a first session, which cannot read or change any data.
2. Using this first session, the app calls `begin_second_factor()`. The function confirms that the session was created by a password sign-in a moment ago, and records a challenge for the user that expires after 5 minutes.
3. The app requests an OTP for the phone number stored on the user's account, and the user enters the code. Supabase verifies the code and creates a second session for the same user.
4. Supabase runs our Custom Access Token Hook before it issues any token. If the token is for a new OTP sign-in and the user has an unused, unexpired challenge, the hook marks the challenge as used, records the session as verified, and adds two claims to the token: `two_factor: true` and `user_role` (`customer` or `driver`). When a verified session later refreshes its token, the hook adds the same claims again. In every other case, the token does not receive the `two_factor` claim.

### 2.3 How the rule is enforced

- Every RLS policy, every database function the app can call (except `begin_second_factor()`), and every Edge Function the app calls requires `two_factor: true`. A password alone, or an OTP alone, therefore gives no access to any data.
- The role is read from the `profiles` table, which users cannot change. The role is never taken from user metadata, because users can edit their own metadata.
- The first, password-only session has no access to data, so it causes no harm if it remains valid until it expires.
- The app shows only the screens that belong to the user's role. The database enforces the same rule, so a modified app still cannot read another role's data.
- The app stores the session encrypted on the device. The encryption key is kept in the iOS Keychain or the Android Keystore.

### 2.4 Risk and fallback

Supabase's documentation shows the hook reading tables, but it does not show the hook writing to them. We will therefore build and test the hook before anything else. If the hook cannot record verified sessions, step 4 will move into an Edge Function that checks the OTP, records the session and returns it to the app.

## 3. Database tables and access

### 3.1 General rules

- RLS is enabled on every table. Anything that a policy does not explicitly allow is denied.
- Every policy requires the `two_factor` claim described in Section 2.
- The app never writes directly to `orders`, `order_items`, `payments` or `deliveries`. These tables change only through Edge Functions or database functions, which check every rule.
- Internal tables are kept in a private schema that the Supabase API does not expose.
- Rows in tables that the app watches through Realtime are never deleted. Realtime does not apply RLS to delete events, so records change status instead of being deleted.
- Database functions that run with elevated rights check the caller's identity and role themselves, and use a fixed search path.

### 3.2 Tables

| Table | What it stores | Who can read | Who can write |
|---|---|---|---|
| `profiles` | One row per user: role, first and last name, phone number, and, for drivers, whether they are online. | The user's own row. | Only the backend (the seed script). A driver changes their online status only through `set_online()`. |
| `products` | The product list: name, description, price in cents, image link, and whether the product is available. | Any signed-in user. | Only the backend. |
| `store` | The single store: name, address and location. | Any signed-in user. | Only the backend. |
| `orders` | One row per order: customer, status, item total, delivery distance, delivery fee, total, drop-off location, note (at most 200 characters), and timestamps. | The customer who placed the order. | Only Edge Functions. |
| `order_items` | The products in each order, with the quantity and the unit price at the time of ordering. | The customer who placed the order, and the driver assigned to its delivery. | Only Edge Functions. |
| `payments` | One row per order: Stripe PaymentIntent id, amount, currency, payment status and refund status. | The customer who placed the order. | Only Edge Functions. |
| `deliveries` | One row per paid order: the order id, the assigned driver, status and timestamps, plus a copy of the drop-off location and note, the customer's first name and the driver's first name. | The customer who placed the order, and the assigned driver. | The backend creates and assigns deliveries. The assigned driver changes the status only through `advance_delivery()`. |
| `driver_locations` | The latest position of each driver and the time it was recorded. | The driver, and each customer whose order the driver is currently carrying. | The driver, for their own row only, and only while carrying an order. |
| `push_tokens` | The FCM token of each Android device a driver has signed in on. Customers' devices and iOS devices do not register tokens. | The driver who owns the token. | The driver who owns the token, who can add or remove it. Customers cannot add tokens. |
| `stripe_events` (private) | The ids of Stripe events that have already been processed. | Nobody, through the API. | Only `stripe-webhook`. |
| `auth_challenges` (private) | Challenges created by `begin_second_factor()`. | Nobody, through the API. | `begin_second_factor()` and the hook. |
| `two_factor_sessions` (private) | Sessions that have completed both sign-in steps. | Nobody, through the API. | Only the hook. |

Product photos are stored in a public Storage bucket named `product-images`. Anyone can view the photos, but only the backend can upload them.

Drivers never read the `orders` table or customer profiles. The `deliveries` row contains only what a driver needs to complete the delivery. Customers see only the driver's first name and, during the delivery, the driver's position.

### 3.3 Statuses

- **Order:** `pending_payment` becomes `paid` when the payment is confirmed. An order can also become `cancelled` (by the customer) or `expired` (unpaid for 30 minutes).
- **Payment:** the payment status follows the status of the Stripe PaymentIntent. The refund status is `none`, `pending`, `succeeded` or `failed`. The payment status and the order status change in the same transaction, so an order that is still `pending_payment` can have a payment status of `succeeded` only when the payment did not match the order. The app shows such an order as "Payment under review" (Section 4.3).
- **Delivery:** `unassigned`, then `assigned`, then `picked_up`, then `delivered`. A delivery can become `cancelled` only before it is picked up.

## 4. How the money moves

### 4.1 Amounts

All amounts are stored as whole cents in Canadian dollars (CAD). The total is the sum of the items plus a delivery fee.

The delivery fee is $2.99 plus $0.99 for each kilometre of straight-line distance between the store and the drop-off point, rounded to the nearest cent. For example, a drop-off point 4.2 km from the store has a delivery fee of $7.15. Orders with a drop-off point more than 15 km from the store are refused.

The app shows the delivery fee in the cart using the same formula, but the server recalculates every amount when the order is placed, and only the server's amounts are charged. Because the base delivery fee alone is above Stripe's minimum charge of $0.50 CAD, every order can be charged.

### 4.2 Steps

1. **Place the order.** The app sends the product ids, quantities, drop-off location, note, and a new order id generated by the app to `create-order`. The app keeps the same order id when the customer retries after an error, until the cart or the drop-off point changes. The function checks that the caller is a customer, that every product exists and is available, that the quantities are within the limits, that the drop-off point is within 15 km of the store, and that the note is at most 200 characters. It reads the prices from the database, calculates the delivery fee from the distance, saves the order as `pending_payment`, and creates a Stripe PaymentIntent for the total. The order id is stored in the PaymentIntent's metadata and is also used as the idempotency key. The function returns the order's item total, delivery distance, delivery fee and total, together with the PaymentIntent's client secret. If the same order id is sent again, the function returns the existing order instead of creating a new one. If the total differs from the total that the app showed in the cart, the app shows the new total and asks the customer to confirm before it opens PaymentSheet.
2. **Pay.** The app opens Stripe's PaymentSheet with the client secret. The customer enters a card, and PaymentSheet handles 3-D Secure if the card requires it. Card details go directly from the app to Stripe and never pass through our servers.
3. **Wait for confirmation.** The app shows "Confirming payment" and watches the order through Realtime. The app does not treat PaymentSheet's success result as proof of payment.
4. **Confirm on the server.** Stripe sends a `payment_intent.succeeded` event to `stripe-webhook`. The function verifies Stripe's signature, then checks that the amount, currency and order id match the order. In a single database transaction, it records the event id, records the payment status, changes the order from `pending_payment` to `paid` (only if it is still `pending_payment`), creates the delivery and assigns a driver. The order is confirmed only at this point. If the amount, currency or order id does not match, the function records the event id and the payment status and logs the case for review, but does not confirm the order (Section 4.3).
5. **Handle a late webhook.** If the order is still unconfirmed after about 20 seconds, the app calls `sync-payment`. This function retrieves the PaymentIntent from Stripe on the server and, if the payment has succeeded, applies exactly the same checks and confirmation as step 4. If the order is still unconfirmed after about 60 seconds, the app tells the customer that the order will update on its own, and offers a "Check again" button, which calls `sync-payment` again. This matters in test mode, where Stripe retries a failed webhook delivery only three times over a few hours.
6. **Pay later.** If the customer closes PaymentSheet, or the card is declined, the order stays `pending_payment`, and the customer can pay for it later from the order screen. Before opening PaymentSheet again, the app calls `sync-payment`. If the payment has already succeeded, the function confirms the order as in step 4, and the app does not open PaymentSheet. Otherwise, the function returns the client secret of the order's existing PaymentIntent, and the app opens PaymentSheet with it. The function returns a client secret only for the caller's own order, only while the order is `pending_payment`, and only within 30 minutes of its creation. The app stops offering payment once 30 minutes have passed, even if `expire-orders` has not run yet.
7. **Cancel.** The customer can cancel an order through `cancel-order`:
   - If the order is unpaid, the function cancels the PaymentIntent and marks the order `cancelled`. If Stripe reports that the payment has already succeeded, for example on an order under review, the function refunds the payment instead of cancelling the PaymentIntent, marks the order `cancelled`, and sets the refund status to `pending`.
   - If the order is paid and the driver has not picked it up, the function cancels the delivery with an update that succeeds only while the delivery has not been picked up. It then marks the order `cancelled`, sets the refund status to `pending`, and asks Stripe for a full refund, using the order id as the idempotency key. Stripe's `charge.refunded` event sets the refund status to `succeeded`, and its `refund.failed` event sets it to `failed`.
   - If the driver has already picked up the order, the cancellation is refused.
8. **Expire unpaid orders.** Every 5 minutes, pg_cron calls `expire-orders`. Orders that have been unpaid for 30 minutes have their PaymentIntent cancelled and are marked `expired`. Orders whose payment is under review (Section 4.3) are left unchanged.

### 4.3 What can go wrong

| Problem | How the plan handles it |
|---|---|
| A modified app sends wrong prices, quantities or delivery fees. | The server ignores any prices or fees sent by the app. It calculates item prices from the database and the delivery fee from the drop-off point. Each product is limited to between 1 and 10 units, and each order to 20 units in total. Drop-off points more than 15 km from the store are refused. |
| The customer taps the order button twice, or the network repeats the request. | The order id generated by the app makes the request safe to repeat, and the app keeps the same order id for retries. A second request returns the same order and the same PaymentIntent. |
| The server's total differs from the total shown in the cart, for example because a price changed. | The app shows the new total and asks the customer before opening PaymentSheet (step 1). |
| A customer creates many unpaid orders. | A customer can have at most 3 unpaid orders at a time. Unpaid orders also expire after 30 minutes. |
| Someone sends a fake webhook. | The webhook verifies Stripe's signature and rejects any request that fails the check. The signature is the only access control on this endpoint, because Stripe cannot send a Supabase sign-in token. |
| Stripe sends the same event more than once. | Processed event ids are stored in the same transaction as the change they cause, so a repeated event has no effect. |
| Stripe sends events out of order. | Every change first checks the current status, so an older event cannot undo a newer state. |
| The webhook is late or never arrives. | After about 20 seconds, the app calls `sync-payment`, which asks Stripe directly. The customer can also tap "Check again" to repeat the check (step 5). |
| The customer reopens payment for an order that is already paid. | The app calls `sync-payment` before opening PaymentSheet again. The order is confirmed, and no payment form is shown (step 6). |
| A payment succeeds after the order was cancelled or expired. | The order is no longer `pending_payment`, so the webhook refunds the payment automatically and sets the refund status to `pending`. The customer sees the refund on the order. |
| The customer cancels at the same moment the driver marks the order picked up. | Both actions are conditional updates on the same delivery row, so only one of them succeeds. The other receives a clear error. |
| The card is declined, or 3-D Secure fails. | The PaymentIntent stays open. The customer can try again in PaymentSheet, or later from the order screen, until the order expires (step 6). |
| The amount paid does not match the order total. | The order is not confirmed, and the case is logged for review. The payment status is recorded as `succeeded` while the order stays `pending_payment`, so the app shows the order as "Payment under review". The customer can cancel the order for a full refund, and `expire-orders` does not expire it. |
| A refund fails. | The order shows "Refund failed", and the case is logged for follow-up. |
| Stripe is unavailable when the order is created. | The order is not created, and the app shows an error. Retrying with the same order id is safe. |
| A live Stripe key is configured by mistake. | The functions refuse to run unless the secret key starts with `sk_test_`. |
| A secret key is extracted from the app. | The app contains only public keys: the Supabase anon key, the Stripe publishable key and the Google Maps key. All secret keys are stored as Supabase secrets. |
| A customer disputes a payment with their bank. | Disputes and chargebacks are out of scope for this build. |

## 5. Deliveries, push notifications and tracking

### 5.1 Assigning deliveries

When a payment is confirmed, `assign_delivery()` gives the delivery to the online driver with the fewest active deliveries. The function takes a lock first, so two deliveries confirmed at the same moment are assigned one after the other. If no driver is online, the delivery stays `unassigned`. When a driver goes online, waiting deliveries are assigned, oldest first.

Each driver has an Online/Offline switch in the app, and only online drivers receive new deliveries. A driver cannot switch to offline while they have a delivery that is assigned or picked up: `set_online()` refuses the change, and the app disables the switch and explains why. Because this check is in the database, a modified app cannot get around it. When a driver signs out, the app first sets them offline, and the app does not allow a driver to sign out while they have an active delivery. If the app cannot set the driver offline, for example because the phone has no connection, the driver stays signed in, and the app explains why.

This rule concerns the driver's availability in the app, not the phone's connection. If the phone loses its connection, the delivery stays assigned to the driver and reappears when the app reconnects.

### 5.2 Driver workflow

The driver's list of deliveries updates in real time through Realtime, including new assignments and cancellations. The driver opens a delivery, marks it as picked up, and later marks it as delivered. `advance_delivery()` allows only these two steps, only in this order, and only for the driver's own deliveries.

### 5.3 Push notifications

- After a driver signs in on Android, the app registers the device's FCM token in `push_tokens`. On sign-out, the app removes it. Customers' devices and iOS devices do not register, because they receive no push notifications.
- The app asks for the Android notification permission when the driver first goes online, and explains why before the system prompt. If the driver refuses, the app shows that notifications are off, and new deliveries still appear in the live list.
- When a delivery is assigned to a driver, or an assigned delivery is cancelled, a database trigger calls `send-push` through pg_net. pg_net sends the request only after the transaction commits, so no notification is sent for a change that was rolled back.
- `send-push` sends an FCM notification with a title, a message and the delivery id. Android displays it in the notification tray when the app is in the background or fully closed. When the app is open, the app displays the notification itself as an in-app alert. The same change also reaches the app through Realtime, so the app shows one alert for each delivery and event, whichever arrives first. On iOS, in-app alerts come from Realtime only.
- Tapping the notification opens that delivery. When the tap starts the app from a closed state, the app reads the notification when it launches and then opens the delivery. Public reports show that this case has had bugs in Expo's notification library, so we will test it on the Android phone early. If it does not work reliably, we will use React Native Firebase Messaging, which documents this case explicitly.
- If FCM reports that a token is no longer valid, `send-push` deletes it.
- If a notification fails, the driver still sees the delivery in the live list.

### 5.4 Live tracking

- When the driver marks a delivery as picked up, the app starts background location updates using Expo Location. On Android, the updates run in a foreground service, which shows a permanent notification while tracking is active. On iOS, the app uses the background location mode, which requires the "Always" location permission.
- The app asks for background location permission when the driver first goes online, and again before a pickup while it is not granted. It explains why before the system prompt. A driver who refuses can still pick up and deliver orders, but customers cannot follow them, and the app shows the driver that location sharing is off.
- While the driver is moving, the app sends the driver's position every few seconds (the target is about every 5 seconds or 10 metres). Each update writes the driver's row in `driver_locations` with an ordinary HTTPS request, which is more reliable in the background than a long-lived connection.
- The customer's map listens to that row through Realtime and moves the driver's marker. The map also shows the store and the drop-off point.
- The customer's map shows how long ago the driver's position was recorded. If the position is older than about 60 seconds, the map shows it as delayed.
- Tracking stops when the driver has no order left in `picked_up` status. A customer can see the driver's position only while their own order is picked up and not yet delivered.
- Background location stops if the driver's app is fully closed. This is a platform limit. The customer's map then shows the position as delayed. The brief asks for tracking while the driver's app is in the background, which is supported.

### 5.5 Battery native module

- We will write our own Expo module in Swift for iOS and Kotlin for Android. It does not use any third-party library.
- The module returns the battery level and whether low-power mode is on. It also sends an event when either value changes. On iOS, it uses `UIDevice` battery monitoring and `ProcessInfo` for low-power mode. On Android, it uses `BatteryManager` and `PowerManager`.
- Before a driver marks a delivery as picked up, and when a driver goes online, the app checks the battery. If the level is below 20%, or low-power mode is on, the app shows a warning. The warning informs the driver but does not stop them.
- If the device cannot report the battery level, the app does not show the warning. The app does not show the battery level otherwise, because the phone's status bar already does.

## 6. Security

The brief asks us to build the app as if real money and real customers depended on it. The main protections are:

- **Data access:** RLS on every table, the `two_factor` claim on every request, and roles read only from the database (Sections 2 and 3).
- **Money:** server-side prices, signature checks on webhooks, idempotent operations, status checks on every change, and a refusal to run with live Stripe keys (Section 4).
- **Secrets:** the Stripe secret key, the Stripe webhook secret and the FCM service account are stored only as Supabase secrets. The repository contains a `.env.example` file with placeholder values and no real keys.
- **Input checks:** every Edge Function and database function validates its input and rejects unexpected fields. Each refusal returns a specific error code, so the app can show a clear message for each case (see UX.md).
- **Personal data:** drivers see only the customer's first name and the drop-off details of their own deliveries. Customers see only the driver's first name and, during the delivery, the driver's position.
- **Test phone numbers:** the fixed OTP codes are shared with reviewers. This is acceptable only because the password is also required, and such numbers would be removed in production.
- **Map key:** the Google Maps key is restricted to the Android app's package name and signing certificate.

## 7. Testing

- **Payment logic:** automated Deno unit tests cover price calculation and limits, order status changes, the webhook handler (invalid signature, repeated event, amount mismatch leaving the order under review, and payment after cancellation leading to a refund), `sync-payment` (late confirmation, and a client secret returned only for the caller's own order while it can still be paid), `expire-orders` (orders under review are skipped), cancellation before and after pickup, and repeated refund requests. Stripe is replaced by a fake in these tests.
- **Access rules:** a test script signs in as each test user against the hosted project and tries to read or change data it should not reach. It also checks that a password-only session cannot read any data, and that a customer cannot add a push token.
- **Continuous integration:** GitHub Actions runs the unit tests on every push.
- **Manual checks:** the full flow on the iOS simulator and on a real Android phone, including push notifications with the app open, in the background and fully closed.

## 8. Assumptions

These are the points where the brief is not explicit, and the decision we made for each.

1. **Accounts:** a seed script creates two customers and two drivers. The app has no sign-up, password reset, email confirmation or profile editing, and nobody can become a driver through the app.
2. **Roles:** each account has exactly one role, which never changes.
3. **OTP:** the phone code is required on every sign-in, not only the first one.
4. **Phone numbers:** all accounts use Supabase test phone numbers with fixed OTP codes, so no real SMS is sent. The test numbers are set to remain valid beyond the review period.
5. **Products:** the product list contains about eight invented products with free-licence stock photos.
6. **Prices:** prices are in Canadian dollars. The delivery fee depends on the straight-line distance from the store, as described in Section 4.1. There are no taxes, tips or discount codes.
7. **Payment methods:** only cards are accepted, through PaymentSheet. Cards are not saved, and Apple Pay and Google Pay are not offered. The payment is captured as soon as the customer pays.
8. **Cancellation:** a customer can cancel an order until the driver picks it up, and receives an automatic full refund. After pickup, the order cannot be cancelled. Drivers cannot cancel or decline deliveries.
9. **Pickup:** every order is picked up from one fixed store.
10. **Drop-off:** the customer sets the drop-off point using their current location or a pin on the map, and can add a note of up to 200 characters. There is no address search. The drop-off point must be within 15 km of the store in a straight line.
11. **Assignment:** deliveries are assigned automatically as described in Section 5.1. Drivers mark themselves online or offline, and cannot go offline or sign out while they have an active delivery.
12. **Several deliveries:** a driver can carry several orders at once. Their one position is shown to each customer whose order they have picked up.
13. **"On the way":** an order is on the way after the driver picks it up and before it is delivered. The customer can see the driver only during this time.
14. **Push notifications:** push notifications are built for Android, as the brief requires. On iOS, drivers receive the same updates inside the app through Realtime. Customers do not receive push notifications, and their devices do not register for them; they see status changes inside the app. Drivers also receive a push notification when one of their deliveries is cancelled.
15. **Battery warning:** "before a delivery" means before the driver marks a delivery as picked up. The app also checks when the driver goes online. The warning does not block the driver.
16. **Native module:** the module uses the Expo Modules API. The Swift and Kotlin code is our own; Expo provides only the bridge to JavaScript, in the same way that React Native's own module system would. We therefore do not consider it a third-party library.
17. **Unpaid orders:** a customer can pay for an unpaid order at any time within 30 minutes of its creation. After that, the order expires.
18. **Hosting:** the backend runs on the Supabase Free plan.
19. **Location permission:** a driver who refuses background location can still deliver. Customers cannot follow those deliveries, and the app shows the driver that location sharing is off.
20. **Payment under review:** an order whose payment does not match stays under review until the case is resolved, or until the customer cancels the order for a full refund.
