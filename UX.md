# UX

## 1. About this document

### 1.1 Purpose

This document describes the user experience of the InstaSupply app, screen by screen. It is based on [PLAN.md](PLAN.md) and covers every screen, element, state and message that the plan requires. It is the reference for building the screens and for checking that nothing is missing. The backend behind each screen is described in PLAN.md. This document names backend functions and data only where they help explain what a screen does.

### 1.2 What is required and what is suggested

This document defines the UX: what each screen is for, what it contains, the states it can be in, what the user can do, and what happens next. These parts are requirements.

This document does not define the UI. The following are suggestions only and may change during design and build:

- **Text.** All text in quotation marks, such as titles, labels and messages. The meaning of a message is required; its wording is not.
- **Controls.** Names of controls, such as switch, sheet, tab bar, banner or dialog. Any control that behaves in the same way is acceptable.
- **Look and layout.** Placement, order on screen, colours, icons, typography, imagery and animation. Elements are listed in order of importance, not in a fixed layout.
- **Example values.** Names, times, amounts and order numbers used in examples.

### 1.3 How each screen is described

Each screen has an ID (for example, C3) and the following parts:

- **Purpose:** why the screen exists.
- **Opens from:** how the user reaches the screen.
- **Elements:** everything the screen contains.
- **States:** each condition the screen can be in, and what the user sees.
- **Actions:** what the user can do, and what happens as a result.
- **Errors:** what can fail, and what the user is told.

### 1.4 Screen index

| ID | Screen | Role |
|---|---|---|
| A1 | Launch | All users |
| A2 | Sign in | All users |
| A3 | Phone code | All users |
| C1 | Shop | Customer |
| C2 | Product details | Customer |
| C3 | Cart | Customer |
| C4 | Drop-off point | Customer |
| C5 | Payment | Customer |
| C6 | Order details | Customer |
| C7 | Orders | Customer |
| C8 | Account | Customer |
| D1 | Deliveries | Driver |
| D2 | Delivery details | Driver |
| D3 | Account | Driver |
| D4 | Permission request | Driver |
| D5 | Battery warning | Driver |

Notifications shown outside the app are described in Section 8.

## 2. UX principles

1. **One main task per screen.** Each screen has at most one primary action.
2. **Show the confirmed state.** The app shows what the server has confirmed, not what it expects. For example, an order is shown as confirmed only after the server confirms the payment.
3. **Explain unavailable actions.** When an action is not available, the app says why.
4. **Confirm irreversible actions.** Cancelling an order, marking a delivery as picked up and marking it as delivered each need a confirmation.
5. **Give feedback for every wait.** Every action that takes time shows progress and cannot be started twice.
6. **Make every error useful.** Each error message says what happened and what the user can do next. Messages never show technical details such as codes.
7. **Update live.** Lists and statuses update on their own. The user never needs to refresh, although pull-to-refresh is available.
8. **Ask for permissions in context.** The app asks for a permission only when it is needed, and explains why before the system prompt appears.
9. **Show each role only what it needs.** Customers and drivers see only their own screens and data. Each sees only the other person's first name.

## 3. App structure and navigation

### 3.1 Roles

The app has two roles: Customer and Driver. Each account has exactly one role, which never changes. After sign-in, the user sees only the screens of their role. There is no way to switch roles, sign up, or become a driver in the app.

### 3.2 Main sections

| Role | Main sections | Default after sign-in |
|---|---|---|
| Customer | Shop (C1), Orders (C7), Account (C8) | Shop (C1) |
| Driver | Deliveries (D1), Account (D3) | Deliveries (D1) |

The main sections are reachable from every main screen (suggested: a tab bar). All other screens open on top of a main section.

### 3.3 Navigation map

```mermaid
flowchart TD
  A1[A1 Launch] -->|No verified session| A2[A2 Sign in]
  A2 --> A3[A3 Phone code]
  A1 -->|Customer| C1
  A3 -->|Customer| C1
  A1 -->|Driver| D1
  A3 -->|Driver| D1

  subgraph Customer
    C1[C1 Shop] --> C2[C2 Product details]
    C1 --> C3[C3 Cart]
    C3 --> C4[C4 Drop-off point]
    C3 -->|Order created| C5[C5 Payment]
    C5 --> C6[C6 Order details]
    C6 -->|Pay now| C5
    C7[C7 Orders] --> C6
    C1 -->|Active order notice| C6
    C8[C8 Account]
  end

  subgraph Driver
    D1[D1 Deliveries] --> D2[D2 Delivery details]
    N[Push notification] --> D2
    D3[D3 Account]
  end
```

D4 (Permission request) and D5 (Battery warning) appear over other screens when they are needed.

### 3.4 Back navigation

Back (the back control, the back gesture or the Android back button) returns to the previous screen, with these exceptions:

- **A3 Phone code:** back returns to A2 Sign in and ends the unfinished sign-in.
- **After an order is created:** the Cart (C3) and Drop-off point (C4) screens are removed from the history, because the cart is now empty. Back from Order details (C6) returns to Shop (C1).
- **Delivery details opened from a notification:** back returns to Deliveries (D1).
- **Dialogs and sheets:** back closes them and takes the safe option (for example, "Keep order").

### 3.5 Main journeys

**Customer orders and tracks a delivery**

1. Signs in with email and password (A2), then enters the phone code (A3).
2. Adds products to the cart (C1, C2).
3. Opens the cart, sets the drop-off point and an optional note, and reviews the total (C3, C4).
4. Continues to payment. The order is created, and the payment form opens (C5).
5. Pays. The order shows "Confirming payment" until the server confirms it (C6).
6. Follows the order: finding a driver, driver assigned, on the way with a live map, delivered (C6).

**Driver completes a delivery**

1. Signs in (A2, A3) and goes online (D1).
2. Receives a new delivery. It appears in the live list on both platforms, and a push notification arrives on Android (D1, Section 8).
3. Opens the delivery (D2), collects the order from the store and marks it as picked up. The app starts sharing the driver's location.
4. Delivers the order and marks it as delivered. Location sharing stops when no picked-up order is left.
5. Goes offline when no delivery is active (D1).

## 4. Shared patterns

### 4.1 Loading

- **First load:** the screen shows placeholder content in the shape of the data (suggested: skeleton rows), or a progress indicator.
- **Refresh:** the current content stays visible while new data loads.
- **Actions:** the control that started an action shows progress and is disabled until the action ends. Other actions that would conflict with it are also disabled. This prevents double submission.

### 4.2 Empty states

Every list has an empty state. It states why the list is empty and, when there is one, offers the next step.

### 4.3 Errors

- **The screen cannot load:** the screen shows a short message and "Try again".
- **An action fails:** the screen shows the message close to the action or in a dialog. The screen keeps everything the user entered.
- **Common messages:**

| Situation | Suggested message |
|---|---|
| No connection | "You're offline. Check your connection and try again." |
| Request timed out | "This is taking longer than usual. Please try again." |
| Unexpected server error | "Something went wrong. Please try again." |
| The server rejects the session | The app follows the session-ended flow (Section 4.8). |

Each refusal from the server has its own error code (PLAN.md Section 6), so each screen can show the specific messages listed in its Errors table.

### 4.4 Connection and live updates

- **Offline notice:** when the device has no connection, signed-in screens show a notice (suggested: a banner): "You're offline. Information may be out of date." It disappears when the connection returns. Actions that need the server are disabled while offline, with the reason shown.
- **Live updates:** orders, deliveries and the driver's position update automatically through Realtime. If the live connection drops, the app reconnects on its own. While it reconnects, screens that depend on live data show a small notice: "Reconnecting…".
- **Catching up:** after reconnecting, and whenever the app returns to the foreground, the app reloads the data on the current screen, so no change is missed.
- **Pull-to-refresh:** available on every list and details screen.

### 4.5 Confirmations and feedback

- **Confirmation dialogs** are used for irreversible actions. The title asks the question ("Cancel this order?"). The body states the consequence. The action button names the action ("Cancel order"). The safe button names what is kept ("Keep order"). Closing the dialog takes the safe option.
- **Success messages** are short and disappear on their own (suggested: a toast), for example "Order cancelled".
- **In-app alerts** for live events, such as a new delivery, are described in Section 8.2.

### 4.6 Formats

| Value | Rule | Example |
|---|---|---|
| Money | Canadian dollars, two decimals, dollar sign. Amounts come from the server in cents and are only formatted for display. | "$7.15" |
| Distance | Kilometres with one decimal. All distances are straight-line distances. | "4.2 km" |
| Time | Local time, following the device's 12-hour or 24-hour setting. Today's times show the time only. Older times also show the date. | "2:35 PM", "Dec 3, 2:35 PM" |
| Time since an update | Used for the driver's position. | "Updated 5 s ago" |
| Order number | A short reference made from the order id. The customer and the driver see the same reference. | "#7F3A2C" |
| Other person's name | First name only. | "Sam" |
| Phone number | Masked except for the last four digits. | "+1 ••• ••• 4567" |

### 4.7 Status labels

The same labels are used on every screen.

**Customer order status.** The customer sees one label for each order, made from the order status, the payment status and the delivery status (PLAN.md Section 3.3).

| Label | When it is shown | Data | Explanation shown | Group |
|---|---|---|---|---|
| "Awaiting payment" | The order is created, and no payment has gone through. | Order `pending_payment`; payment not `processing` or `succeeded` | "Pay by 2:35 PM to place this order." | Active |
| "Confirming payment" | The customer has paid, and the server has not yet confirmed the payment. | Order `pending_payment`; PaymentSheet completed on this device, or payment `processing` | "Confirming your payment…" | Active |
| "Payment under review" | The payment went through, but the server could not confirm the order (for example, the amount did not match). | Order `pending_payment`; payment `succeeded` | "We received your payment but couldn't confirm this order." | Active |
| "Finding a driver" | The payment is confirmed, and no driver is assigned yet. | Order `paid`; delivery `unassigned` | "Your order is confirmed. We're finding a driver." | Active |
| "Driver assigned" | A driver is assigned and has not yet picked up the order. | Order `paid`; delivery `assigned` | "Sam will pick up your order from the store." | Active |
| "On the way" | The driver has picked up the order. | Order `paid`; delivery `picked_up` | "Sam is on the way." | Active |
| "Delivered" | The driver has delivered the order. | Order `paid`; delivery `delivered` | "Delivered at 3:02 PM." | Past |
| "Cancelled" | The customer cancelled the order. | Order `cancelled` | "Cancelled at 2:10 PM." and the refund line below. | Past |
| "Expired" | The order was not paid within 30 minutes. | Order `expired` | "This order wasn't paid within 30 minutes." and the refund line below. | Past |

The group decides where the order appears in C7 and whether it appears in the active order notice in C1.

**Refund line.** Shown on cancelled and expired orders.

| Refund status | Situation | Suggested text |
|---|---|---|
| `none` | The customer was never charged. | "You have not been charged." |
| `pending` | Refund in progress. | "Refund of $22.12 in progress. Refunds usually appear on your statement within 5 to 10 business days." |
| `succeeded` | Refund completed. | "Refunded $22.12 on Dec 4." |
| `failed` | Refund failed. | "Refund failed. We're looking into it." |

**Driver delivery status.** Drivers see only deliveries assigned to them, so they never see `unassigned` deliveries.

| Delivery status | Stage | Label |
|---|---|---|
| `assigned` | Assigned, not yet picked up | "To pick up" |
| `picked_up` | Picked up | "Picked up" |
| `delivered` | Delivered | "Delivered" |
| `cancelled` | Cancelled by the customer | "Cancelled" |

### 4.8 Session and sign-out

- **Staying signed in:** a completed sign-in stays valid between app launches until the user signs out or the session ends.
- **Session ended:** if the session cannot be renewed, or the server rejects it, the app clears the session and the data stored on the device, and opens A2 Sign in with the message "Your session has ended. Please sign in again."
- **Signing out:** described in C8 (customer) and D3 (driver). Signing out clears the session, the cart and the remembered drop-off point from the device.

### 4.9 Accessibility

- Every control has an accessible name, including controls that show only an icon.
- Status is never shown by colour alone. It is always also given as text.
- Text follows the system text size.
- Everything shown on a map is also given as text: the status, the driver's first name, the time since the last update, the distance and the drop-off note.
- The customer can set the drop-off point with "Use my current location" without moving the map.
- Live changes, such as a new delivery or a new order status, are announced to screen readers.

## 5. Sign-in screens

### A1. Launch

**Purpose:** decide where the user starts.

**Opens from:** app start, including an app start caused by tapping a notification.

**Elements**

| Element | Details |
|---|---|
| App name or logo | Suggested only. |
| Progress indicator | Shown only if the checks take longer than a moment. |

**Behaviour**

1. The app reads the session stored on the device.
2. If the session is from a completed sign-in (its token has the `two_factor` claim; see PLAN.md Section 2), the app renews it if needed, reads the user's role, and opens C1 Shop for a customer or D1 Deliveries for a driver.
3. If there is no session, or the session is from an unfinished sign-in (password only), the app discards it and opens A2 Sign in.
4. If the app was opened by tapping a delivery notification, the app opens D1 Deliveries and then D2 Delivery details for that delivery. If the user must sign in first, the app opens the delivery after sign-in, and only if the user is a driver.

**States**

| State | What the user sees |
|---|---|
| Checking | App name and, if slow, a progress indicator. |
| Offline, session still valid | The role's main screen, with the offline notice. |
| Offline, session needs renewal | "You're offline. Connect to the internet to continue." and "Try again". |
| Profile could not be loaded | "We couldn't load your account." with "Try again" and "Sign out". |

### A2. Sign in

**Purpose:** first sign-in step, with email and password.

**Opens from:** A1, sign-out, session ended, back from A3.

**Elements**

| Element | Details |
|---|---|
| Title | "Sign in" |
| Explanation | "Use the email and password provided to you." The app has no sign-up, password reset or email confirmation. |
| Information message | Shown only when the user arrives after the session ended: "Your session has ended. Please sign in again." |
| Email field | Email keyboard, no auto-correct and no auto-capitalisation. Supports password manager autofill. "Next" on the keyboard moves to the password field. |
| Password field | Hidden by default, with a "Show" and "Hide" control. Supports password manager autofill. "Done" on the keyboard submits the form. |
| "Sign in" button | Primary action. Enabled when both fields contain text. |

**Actions**

On "Sign in", the app checks that the email is in a valid format, then shows one progress state ("Signing in…") while it:

1. Signs in with email and password.
2. Calls `begin_second_factor()`, which starts the 5-minute limit for the second step.
3. Requests a code for the phone number stored on the account.

When all three succeed, the app opens A3 Phone code. The user sees these three steps as one.

**States**

| State | What the user sees |
|---|---|
| Ready | Empty or filled fields, and the button. |
| Signing in | Fields and button disabled, progress on the button. |
| Error | The message below the fields. The email stays filled, and the password is cleared. |

**Errors**

If an error happens after step 1, the app ends the unfinished sign-in, so the next attempt starts cleanly from this screen.

| Problem | Suggested message |
|---|---|
| Invalid email format | "Enter a valid email address." |
| Wrong email or password | "Email or password is incorrect." The message never says which one is wrong. |
| Too many attempts | "Too many attempts. Please wait a few minutes and try again." |
| The account has no phone number | "This account can't be used to sign in. Please contact InstaSupply." |
| The code could not be sent | "We couldn't send a code to your phone. Please try again." |
| No connection or server error | Common messages (Section 4.3). |

### A3. Phone code

**Purpose:** second sign-in step, with a code sent to the phone number on the account.

**Opens from:** A2, after the password step succeeds.

**Elements**

| Element | Details |
|---|---|
| Title | "Enter the code" |
| Explanation | "We sent a 6-digit code to +1 ••• ••• 4567." The phone number comes from the account and cannot be changed here. |
| Code field | Six digits, numeric keyboard. Accepts paste. Supports one-time-code autofill where the platform offers it. Submits on its own when six digits are entered. |
| "Verify" button | Primary action, for users who do not rely on automatic submission. |
| Time limit note | "For your security, enter the code within 5 minutes." The limit starts at the password step. |
| "Resend code" | Disabled for 60 seconds after each send, with a countdown: "Resend code in 0:42". |
| "Back to sign in" | Returns to A2 and ends the unfinished sign-in. |

**States**

| State | What the user sees |
|---|---|
| Waiting for code | The explanation and an empty field. |
| Verifying | Field and buttons disabled, progress shown. |
| Wrong code | "That code isn't right. Check it and try again." The field is cleared and focused. |
| Code expired | "This code has expired. Tap Resend code to get a new one." |
| Code resent | "A new code has been sent." |
| Sign-in timed out | Dialog: "Your sign-in timed out. Please sign in again." The only button returns to A2. Shown when 5 minutes have passed since the password step, or when the new session is not marked as verified (the token has no `two_factor` claim). |
| Too many attempts | "Too many attempts. Please sign in again later." with a button that returns to A2. |
| Success | The app opens C1 Shop for a customer or D1 Deliveries for a driver. |

**Notes**

- All accounts use test phone numbers with fixed codes, so no SMS arrives. The screen is the same as for a real SMS, and the app never shows the code.
- After a driver signs in on Android, the app registers the device for push notifications. The notification permission is asked later, when the driver first goes online (D4).

## 6. Customer screens

### C1. Shop

**Purpose:** browse products and add them to the cart. This is the customer's main screen.

**Opens from:** sign-in, the Shop section, and back from C6 after an order is created.

**Elements**

| Element | Details |
|---|---|
| Store line | The store's name and the delivery range, for example: "Delivering from InstaSupply Downtown · within 15 km". |
| Active order notice | Shown when the customer has at least one active order (Section 4.7). With one active order, it shows that order's status, for example "Your order is on the way", and opens C6. With more than one, it shows "2 active orders" and opens C7. It updates live. |
| Product list | All products, with available products first. There is no search, filter or category, because the list is short (about eight products). |
| Product item: photo | A placeholder is shown if the photo is missing or fails to load. |
| Product item: name and short description | The description is shortened to fit. The full text is in C2. |
| Product item: price | "$4.99" |
| Product item: add control | "Add" adds one unit. Once the product is in the cart, the control shows the quantity with "−" and "+". "−" at a quantity of 1 removes the product from the cart. |
| Product item: unavailable | Unavailable products are marked "Unavailable" and have no add control. |
| Cart summary | Shown when the cart has at least one item: "View cart · 3 items · $14.97". The amount is the item subtotal, before the delivery fee. Opens C3. |

Tapping a product, outside its add control, opens C2.

**Quantity limits**

| Limit | Behaviour |
|---|---|
| At most 10 of one product | "+" is disabled at 10, and the product shows "Up to 10 of each item." |
| At most 20 items per order | All "+" and "Add" controls are disabled when the cart holds 20 items, and the cart summary shows "An order can have up to 20 items." |

**Cart rules**

- The cart is stored on the device for the signed-in customer and is kept when the app restarts.
- The cart is cleared when an order is created and when the customer signs out.

**States**

| State | What the user sees |
|---|---|
| Loading | Placeholder product rows. |
| Loaded | The product list, and the cart summary if the cart has items. |
| Empty | "No products are available right now. Please check back later." |
| Error | "We couldn't load products." with "Try again". |

### C2. Product details

**Purpose:** show the full details of one product.

**Opens from:** tapping a product in C1 (suggested: a sheet over C1).

**Elements**

| Element | Details |
|---|---|
| Photo | Larger than in the list. A placeholder if missing. |
| Name and price | "$4.99" |
| Full description | |
| Quantity selector | From 1 to 10, also limited by the 20-item order limit. |
| Primary button | "Add to cart · $9.98" if the product is not in the cart. "Update cart" if it is. |
| "Remove from cart" | Shown only if the product is in the cart. |
| Close | Returns to C1. |

**States**

| State | What the user sees |
|---|---|
| Available, not in cart | Quantity 1 and "Add to cart". |
| Available, in cart | The current quantity and "Update cart". |
| Limit reached | "+" disabled, with the limit message from C1. |
| Unavailable | "This product is currently unavailable." No quantity selector and no button. |

**Actions:** adding, updating or removing closes the screen, updates the cart summary, and shows a short message, for example "Added to cart".

### C3. Cart

**Purpose:** review the items, set the drop-off point and note, see the total, and continue to payment.

**Opens from:** the cart summary in C1.

**Elements**

| Element | Details |
|---|---|
| Item list | Each item shows the name, unit price, quantity control ("−" and "+", with the same limits as C1), line total and "Remove". Removing an item shows "Removed" with "Undo". |
| Drop-off section, not set | "Set drop-off point". Opens C4. |
| Drop-off section, set | A small map preview with the pin, the source ("Your current location" or "Pin on map"), the distance ("4.2 km from the store") and "Change", which opens C4. |
| Note for the driver | Optional text field: "Add a note for the driver (optional)", with an example such as "Buzzer 204, leave at the door". Limited to 200 characters, which the server also checks, with a counter near the limit. |
| Items subtotal | "$14.97" |
| Delivery fee | "$7.15", with the explanation "$2.99 + $0.99 per km × 4.2 km". Before the drop-off point is set: "Set a drop-off point to see the delivery fee." |
| Total | "$22.12". Shown as "—" until the drop-off point is set. |
| Total note | "The final total is confirmed when you place the order." |
| Test mode note | "Test mode: use a Stripe test card. No real money is charged." For this build only. |
| "Continue to payment" | Primary action. When disabled, the reason is shown next to it (see States). |

The cart has no fields for taxes, tips or discount codes, because the app has none.

**Drop-off memory:** if the customer has placed an order on this device before, the drop-off point and note start with the last values used. The customer can change them.

**Freshness:** when C3 opens, the app reloads the products, so the cart shows current prices and availability. The server still recalculates every amount when the order is placed.

**States**

| State | What the user sees |
|---|---|
| Empty cart | "Your cart is empty." with "Browse products", which opens C1. |
| Drop-off not set | "Continue to payment" disabled: "Set a drop-off point to continue." |
| Drop-off out of range | The drop-off section shows "This point is 18.3 km from the store. We deliver within 15 km." "Continue to payment" disabled: "Choose a drop-off point within 15 km." |
| Item unavailable | The item shows "No longer available. Remove it to continue." "Continue to payment" disabled. |
| Ready | All parts filled, "Continue to payment" enabled. |
| Placing order | The button shows "Placing order…". Editing is disabled. |
| Error | The message near the button. All entries are kept. |

**Actions**

On "Continue to payment":

1. The app sends the order to `create-order`, with an order id that the app generates. If the customer retries after an error, the app sends the same order id, so the retry never creates a second order. A new order id is used once the cart or the drop-off point changes.
2. Once the order is created, the cart is cleared, C3 and C4 leave the back history, and C6 opens for the new order.
3. `create-order` returns the order's amounts. If the server's total differs from the total shown in the cart, a dialog opens over C6: "Your total has changed to $22.45" with "Continue to payment" and "Not now". "Not now" leaves the order awaiting payment in C6.
4. Otherwise, or after "Continue to payment", C5 Payment opens over C6.

**Errors**

| Problem | Suggested message |
|---|---|
| A product has become unavailable | "Oat Milk is no longer available. Remove it to continue." The item is marked. |
| A quantity is over the limit | "You can add up to 10 of each item and 20 items per order." |
| The drop-off point is out of range | "This drop-off point is more than 15 km from the store. Choose a closer point." |
| The customer has 3 unpaid orders | "You have 3 unpaid orders. Pay for or cancel one before placing a new order." with "View orders", which opens C7. |
| Stripe is unavailable | "We couldn't start your payment. You have not been charged. Please try again." |
| No connection or server error | Common messages (Section 4.3). |

### C4. Drop-off point

**Purpose:** choose where the order is delivered. There is no address search.

**Opens from:** the drop-off section in C3.

**Elements**

| Element | Details |
|---|---|
| Map | Centred on the chosen point if there is one, otherwise on the store. Shows the store, labelled with its name, and the delivery range of 15 km (suggested: a circle). |
| Drop-off pin | The customer moves the map, or the pin, to place it (suggested: a pin fixed at the centre of the map). |
| Hint | "Move the map to place the pin where the driver should deliver." |
| "Use my current location" | Moves the pin to the device's location. Asks for location permission the first time. |
| Distance and fee | Updates as the pin moves: "4.2 km from the store · Delivery fee $7.15". |
| "Confirm drop-off point" | Primary action. Disabled when the pin is out of range. |
| Back | Returns to C3 without changes. |

**States**

| State | What the user sees |
|---|---|
| Map loading | Placeholder for the map. |
| In range | The distance and fee, and the confirm button enabled. |
| Out of range | "18.3 km from the store. We deliver within 15 km." Confirm disabled. |
| Finding location | "Finding your location…" |
| Location approximate | "Your location is approximate. Check the pin and move it if needed." |
| Location permission refused | "Location access is off. Turn it on in Settings, or place the pin on the map." with "Open Settings". |
| Location unavailable | "We couldn't find your location. Place the pin on the map instead." |
| Map failed to load | "The map couldn't load." with "Try again". "Use my current location" still works. |

**Actions:** "Confirm drop-off point" returns to C3 with the point, its source and its distance. The source is "Your current location" if the pin came from "Use my current location" and was not moved, and "Pin on map" otherwise.

### C5. Payment

**Purpose:** collect the card details and pay. Stripe's PaymentSheet provides this screen. The app controls only what happens before and after it.

**Opens from:** C3, after the order is created, and "Pay now" in C6.

**Elements** (provided by Stripe)

| Element | Details |
|---|---|
| Merchant name | "InstaSupply" |
| Card fields | Card number, expiry date, security code and postal code. Only cards are accepted. Cards are not saved. Apple Pay and Google Pay are not offered. |
| Pay button | Shows the total charged by the server. |
| 3-D Secure | Stripe shows its own verification steps if the card needs them. |
| Close | Returns to C6. |

**Before opening:** if the payment form takes a moment to open, C6 shows "Preparing payment…". When opened from "Pay now", the app first calls `sync-payment`. If the payment has already succeeded, `sync-payment` confirms the order, the form does not open, and C6 shows the order's new status. Otherwise, `sync-payment` returns the client secret of the order's PaymentIntent, and the form opens.

**Results**

| Result | What happens |
|---|---|
| Payment completed | C6 shows "Confirming payment" until the server confirms the payment. The app does not treat PaymentSheet's result as proof of payment. |
| Closed by the customer | C6 shows "Awaiting payment", with "Pay now" and the deadline. |
| Card declined or 3-D Secure failed | Stripe shows the error in the form, and the customer can try again. If the form closes after a failure, C6 shows "Your payment didn't go through. Please try again or use a different card." |
| The form could not open | C6 shows "We couldn't open the payment form. Please try again." |

### C6. Order details

**Purpose:** show one order: its status, live tracking, items and amounts. The customer can pay for an unpaid order and cancel an order here.

**Opens from:** C3 and C5 after an order is created, a row in C7, and the active order notice in C1.

**Elements**

| Element | Details |
|---|---|
| Header | The order number and the time it was placed: "#7F3A2C · Placed at 2:05 PM". |
| Status | The label and explanation from Section 4.7. |
| Progress | The steps "Placed", "Confirmed", "Driver assigned", "Picked up" and "Delivered", with the current step marked. Not shown for cancelled or expired orders. |
| Live map | Only while the order is on the way. Shows the driver, the store and the drop-off point. The view fits all three. If the customer moves the map, it stops following, and "Recenter" appears. |
| Last update | Only while the order is on the way: "Updated 5 s ago". |
| Driver | From "Driver assigned" onward: "Your driver: Sam". The app shows no other driver details. |
| "Pay now" and deadline | Only while awaiting payment: "Pay by 2:35 PM. Unpaid orders expire after 30 minutes." |
| Items | Each item with quantity, name and line total, at the prices of the order. |
| Amounts | Items subtotal, delivery fee with distance, and total. |
| Payment | "Not paid" until a payment goes through, and "Paid by card" after that. Cancelled and expired orders show the refund line from Section 4.7 instead. |
| Drop-off | A small map preview, the distance from the store, and the note ("No note" if empty). |
| "Cancel order" | Shown only while the order can be cancelled. After pickup it is replaced by: "Orders can't be cancelled after pickup." |

No arrival time is shown, because the app does not calculate routes.

**States**

| State | What the user sees |
|---|---|
| Loading | Placeholder content. |
| Awaiting payment | "Pay now", the deadline and "Cancel order". |
| Awaiting payment, last attempt failed | As above, with "Your last payment attempt didn't go through." |
| Awaiting payment, time over | "Time to pay has run out. This order will expire shortly." "Pay now" is not shown, even if the order has not been marked as expired yet. "Cancel order" stays available. |
| Confirming payment | Progress and "Confirming your payment… This usually takes a few seconds." |
| Confirming, after about 20 seconds | The app calls `sync-payment` on its own. The message changes to "Still confirming your payment. This can take a little longer." |
| Confirming, after about 60 seconds | "We haven't received confirmation yet. This page updates automatically, and you can leave it." with "Check again", which calls `sync-payment` again. The button shows progress while the check runs. |
| Payment under review | "We received your payment but couldn't confirm this order. We're reviewing it. You can cancel the order for a full refund." Shown when the payment status is `succeeded` but the order is still `pending_payment`. This happens only when the payment did not match the order (PLAN.md Section 4.3). |
| Payment confirmed | A one-time message: "Payment confirmed. Your order is placed." The status changes to "Finding a driver" or a later status. |
| Finding a driver | "Your order is confirmed. We're finding a driver. Your order will be assigned as soon as a driver is available." |
| Driver assigned | "Sam will pick up your order from the store." |
| On the way, no position yet | The map shows the store and the drop-off point, with "Waiting for Sam's location…". |
| On the way, live | The driver's position moves on the map, with "Updated 5 s ago". |
| On the way, delayed | When the last position is older than about 60 seconds: "Last updated 3 min ago. Sam's location may be delayed." The driver's marker is shown as out of date. |
| Delivered | "Delivered at 3:02 PM." The map is removed. |
| Cancelled | "Cancelled at 2:10 PM." and the refund line. |
| Expired | "This order wasn't paid within 30 minutes." and the refund line. |
| Not available | "This order isn't available." with a button that returns to the previous screen. |

If a payment arrives after an order was cancelled or expired, the payment is refunded automatically, and the refund line shows the refund.

The status, driver, position and refund line update live.

**Cancel an order**

1. The customer taps "Cancel order".
2. A confirmation dialog opens:
   - Order not paid: "Cancel this order? You have not been charged." If a payment is being confirmed, the body adds: "If your payment went through, it will be refunded in full."
   - Order paid, or payment under review: "Cancel this order? Your payment of $22.12 will be refunded in full. Refunds usually appear on your statement within 5 to 10 business days."
   - Buttons: "Cancel order" and "Keep order".
3. While the request runs, the button shows "Cancelling…", and other actions are disabled.
4. On success, the status changes to "Cancelled", with the refund line, and the message "Order cancelled" appears.

| Problem | Suggested message |
|---|---|
| The driver picked up the order first | "Sam has already picked up this order, so it can't be cancelled." The screen updates to "On the way". |
| The order has already changed (for example, it expired) | The screen reloads and shows the current state. |
| No connection or server error | "We couldn't cancel your order. Please try again." |

### C7. Orders

**Purpose:** list all the customer's orders.

**Opens from:** the Orders section, the "View orders" button in C3, and the active order notice in C1.

**Elements**

| Element | Details |
|---|---|
| "Active" group | Orders that are awaiting payment, confirming, finding a driver, driver assigned or on the way. Newest first. |
| "Past" group | Delivered, cancelled and expired orders. Newest first. More rows load as the customer scrolls (suggested: 20 at a time). |
| Order row | The order number, the date and time placed, the number of items ("3 items"), the total, and the status label. A cancelled or expired order also shows its refund status, for example "Cancelled · Refunded". Opens C6. |

**States**

| State | What the user sees |
|---|---|
| Loading | Placeholder rows. |
| Empty | "No orders yet. Your orders will appear here." with "Start shopping", which opens C1. |
| Error | "We couldn't load your orders." with "Try again". |
| Loaded | The groups. Statuses update live. A group with no orders is not shown. |

### C8. Account (customer)

**Purpose:** show the customer's details and allow sign-out.

**Opens from:** the Account section.

**Elements**

| Element | Details |
|---|---|
| Name | First and last name. |
| Email | |
| Phone number | Masked. |
| Role | "Customer" |
| Note | "To change your details, contact InstaSupply." The details cannot be edited in the app. |
| "Sign out" | Opens a confirmation. |
| App version | Suggested. |

**Actions:** "Sign out" opens a confirmation: "Sign out? Your cart will be cleared." with "Sign out" and "Cancel". Signing out clears the session, the cart and the remembered drop-off point, and opens A2. Signing out works without a connection, because customers' devices are not registered for push notifications.

## 7. Driver screens

### D1. Deliveries

**Purpose:** set availability, see the battery status, and follow all deliveries live. This is the driver's main screen.

**Opens from:** sign-in, the Deliveries section, and back from D2.

**Elements**

| Element | Details |
|---|---|
| Availability switch | "Online" or "Offline", with a status line (see Availability states). |
| Battery status | The battery level and low-power mode, read from the app's battery native module and updated live when either changes: "Battery 64%", "Battery 15% · Low", "Low Power Mode is on" (iOS) or "Battery Saver is on" (Android), or "Battery level unknown". |
| Location sharing status | Shown while the driver carries at least one picked-up order: "Sharing your location with 2 customers." If location access is missing: "Location sharing is off. Customers can't see you on the map." with "Turn on", which opens D4. |
| Notification status | Android only, shown when notifications are turned off: "Notifications are off. You won't be alerted about new deliveries when the app is closed." with "Turn on". |
| "Active" list | Deliveries that are to be picked up or are picked up. Picked-up deliveries come first, then deliveries to pick up, oldest first. |
| "Recent" list | Delivered and cancelled deliveries, newest first, limited in length (suggested: the last 20). |
| Delivery row | The order number, the customer's first name, the status label, the number of items, the distance from the store, the time assigned, and whether the customer left a note. Opens D2. |

New deliveries and changed deliveries (for example, cancelled ones) are briefly highlighted and announced to screen readers. An in-app alert also appears (Section 8.2).

**Availability states**

| State | Status line | Switch |
|---|---|---|
| Offline | "You're offline. Go online to receive deliveries." | Enabled |
| Online, no active delivery | "You're online. New deliveries are assigned to you automatically." | Enabled |
| Online, active delivery | "You can go offline after you finish your active deliveries." | Disabled |
| Changing | The switch shows progress. It changes position only after the server confirms. | Disabled |
| No connection | "Connect to the internet to change your status." | Disabled |

Closing the app or losing the connection does not set the driver offline. Assigned deliveries stay assigned and appear again when the app reconnects.

**List states**

| State | What the user sees |
|---|---|
| Loading | Placeholder rows. |
| Offline, no deliveries | "You're offline. Go online to start receiving deliveries." |
| Online, no deliveries | "Waiting for deliveries. New deliveries appear here automatically." |
| Has deliveries | The lists. The "Recent" list is hidden if empty. |
| Error | "We couldn't load your deliveries." with "Try again". |

**Going online**

1. The driver turns the switch on.
2. The app reads the battery. If the level is below 20%, or low-power mode is on, D5 Battery warning opens. "Go online" continues. "Not now" leaves the driver offline.
3. If the app has not asked before, D4 asks for notification permission (Android only).
4. If location access for deliveries is not granted, D4 asks for it. The driver can choose "Not now" and still go online.
5. The app calls `set_online(true)`. On success: "You're online." Any waiting deliveries are assigned at once and appear in the list with alerts.

**Going offline**

The driver turns the switch off. The app calls `set_online(false)`. On success: "You're offline."

**Errors**

| Problem | Suggested message |
|---|---|
| `set_online()` refuses because a delivery is active (for example, one was just assigned) | "You have an active delivery, so you can't go offline yet." The switch stays on. |
| No connection or server error | "We couldn't change your status. Please try again." The switch returns to its previous position. |

### D2. Delivery details

**Purpose:** show everything needed to complete one delivery, and mark it as picked up and then delivered.

**Opens from:** a row in D1, a push notification (Section 8.1), and the "View" button of an in-app alert (Section 8.2).

**Elements**

| Element | Details |
|---|---|
| Header | The order number, status label and time assigned. |
| Status message | See States. |
| Map | Shows the store and the drop-off point, and the driver's own position if location access is granted. |
| Pickup | The store's name and address, with "Directions", which opens the device's maps app. |
| Drop-off | The customer's first name, the distance from the store, the note ("No note" if empty) and "Directions". |
| Items | Each item with quantity and name, and the total number of items. Prices are not shown to drivers. |
| Location sharing status | While picked up: "Sharing your location with Sam." Or, if location access is missing: "Location sharing is off. Sam can't see you on the map." with "Turn on", which opens D4. |
| Primary action | "Mark as picked up" when the delivery is to be picked up. "Mark as delivered" when it is picked up. No action when it is delivered or cancelled. |
| Timeline | The times the delivery was assigned, picked up, and delivered or cancelled. |

Drivers cannot cancel or decline a delivery, so the screen offers no such action.

**States**

| State | What the user sees |
|---|---|
| Loading | Placeholder content. |
| To pick up | "Collect this order from InstaSupply Downtown." and "Mark as picked up". |
| Picked up | "Deliver this order to Sam." with the location sharing status and "Mark as delivered". |
| Updating | The primary button shows progress. Other actions are disabled. |
| Delivered | "Delivered at 3:02 PM." No action. |
| Cancelled | "The customer cancelled this order. Don't pick it up." No action. If this happens while the screen is open, any open dialog closes, the screen updates, and the change is announced. |
| Not available | "This delivery isn't available." with a button that returns to D1. Shown for a delivery that does not exist or belongs to another driver. |

**Mark as picked up**

1. The driver taps "Mark as picked up".
2. If location access for deliveries is not granted, D4 asks for it first. The driver can choose "Not now".
3. A confirmation dialog opens: "Mark as picked up? Confirm that you have collected this order. Sam will be able to follow your location until it is delivered." If the battery is below 20% or low-power mode is on, the dialog also shows the D5 warning text. Buttons: "Picked up" and "Cancel".
4. The app calls `advance_delivery()`. On success, the status changes to "Picked up", location sharing starts, and the message "Picked up. Sharing your location with Sam." appears. On Android, the location sharing notification appears (Section 8.3).

**Mark as delivered**

1. The driver taps "Mark as delivered".
2. A confirmation dialog opens: "Mark as delivered? Confirm that you have handed this order to Sam." Buttons: "Delivered" and "Cancel".
3. The app calls `advance_delivery()`. On success, the app returns to D1 and shows "Delivery completed." If no other picked-up order is left, location sharing stops, and the Android notification disappears.

**Errors**

| Problem | Suggested message |
|---|---|
| The customer cancelled before the pickup was recorded | "The customer cancelled this order before pickup. Don't pick it up." The screen shows the cancelled state. |
| The status has already changed (for example, on another device) | The screen reloads and shows the current state. |
| Location sharing could not start | The status still changes. The location sharing status shows that sharing is off, with "Turn on". |
| No connection or server error | "We couldn't update this delivery. Please try again." Nothing changes. |

### D3. Account (driver)

**Purpose:** show the driver's details and allow sign-out.

**Opens from:** the Account section.

**Elements**

| Element | Details |
|---|---|
| Name | First and last name. |
| Email | |
| Phone number | Masked. |
| Role | "Driver" |
| Availability | "Online" or "Offline", for information only. It is changed in D1. |
| Note | "To change your details, contact InstaSupply." The details cannot be edited in the app. |
| "Sign out" | Disabled while the driver has an active delivery, with the reason: "You can sign out after you finish your active deliveries." |
| App version | Suggested. |

**Actions**

1. The driver taps "Sign out". A confirmation opens: "Sign out? You'll be set to offline and won't receive new deliveries." Buttons: "Sign out" and "Cancel".
2. The app sets the driver offline with `set_online(false)`, removes the device's push token, clears the session, and opens A2. While this happens, the button shows "Signing out…".

**Errors**

| Problem | Suggested message |
|---|---|
| A delivery was assigned just before sign-out | "A new delivery was just assigned to you. Complete it before signing out." with "View delivery", which opens D2. |
| No connection or server error | "We couldn't sign you out. Check your connection and try again." The driver stays signed in. Signing out needs a connection, because the driver must be set offline first. |

### D4. Permission request

**Purpose:** explain why a permission is needed before the system asks for it, and help the user recover when a permission is refused.

**Opens from:** the moments listed in Section 9. It appears over the current screen (suggested: a sheet).

**Elements**

| Element | Details |
|---|---|
| Title | Depends on the variant. |
| Explanation | Why the permission is needed and when it is used. |
| Steps | What the user should choose in the system prompt, where the platform needs more than one step. |
| "Continue" | Opens the system prompt. If the system will no longer show its prompt, because the user refused it before, "Continue" opens the app's page in Settings instead. |
| "Not now" | Closes the request. The task continues without the permission. |

**Variant: location for deliveries (driver)**

- Title: "Share your location during deliveries"
- Explanation: "Customers can follow you on a map while you carry their order. Your location is shared only between pickup and delivery, including when the app is in the background."
- Steps on iOS: "Choose 'Allow While Using App', then 'Change to Always Allow' when asked."
- Steps on Android: "Choose 'Allow all the time' on the next screen."

| Result | What the user sees |
|---|---|
| Granted with background access | The request closes, and the task continues. |
| Granted only while using the app | "Your location stops updating when the app is in the background. Allow it all the time in Settings." with "Open Settings". |
| Precise location off (iOS) | "Precise location is off, so customers may see the wrong position." with "Open Settings". |
| Refused | "Location is off. Customers can't follow your deliveries." with "Open Settings". |

**Variant: notifications (driver, Android)**

- Title: "Get alerts for new deliveries"
- Explanation: "We'll let you know when a delivery is assigned to you or cancelled, even when the app is closed."
- If refused: D1 shows the notification status with "Turn on".

Customers do not see D4. When a customer taps "Use my current location" in C4, the system prompt appears directly, because the reason is already clear. C4 handles the results.

### D5. Battery warning

**Purpose:** warn the driver about a low battery before going online and before a pickup. The warning informs the driver and never stops them.

**Opens from:** going online in D1 (as its own dialog), and "Mark as picked up" in D2 (as part of the confirmation dialog).

**When it appears:** the app reads the battery at the moment of the action. The warning appears if the level is below 20% or low-power mode is on. If the device cannot report the level, no warning appears, and D1 shows "Battery level unknown".

**Content**

| Case | Suggested text |
|---|---|
| Low level | "Your battery is at 15%. Deliveries use your location and can drain your battery. Consider charging your phone." |
| Low-power mode on | "Low Power Mode is on. It can delay your location updates to customers. Consider turning it off." On Android: "Battery Saver is on." |
| Both | Both texts together. |

**Buttons (going online):** "Go online" and "Not now".

The warning is shown only at these two moments. If the battery becomes low during a delivery, D1 shows the new level but no warning appears.

## 8. Notifications and alerts

### 8.1 Push notifications (drivers, Android)

| Event | Suggested title | Suggested message | Tap opens |
|---|---|---|---|
| A delivery is assigned to the driver | "New delivery" | "Order #7F3A2C for Sam. Tap to view." | D2 for that delivery |
| An assigned delivery is cancelled | "Delivery cancelled" | "Order #7F3A2C was cancelled. Don't pick it up." | D2 for that delivery |

**Behaviour by app state**

| App state | What the driver sees |
|---|---|
| Open | No system notification. The app shows an in-app alert (Section 8.2), and the list updates. |
| In the background | A notification in the notification tray. Tapping it opens D2. |
| Fully closed | A notification in the notification tray. Tapping it starts the app, which opens D2 on top of D1 (see A1). |
| Signed out | No notification, because the device's push token is removed at sign-out. |

**Other rules**

- Notifications use their own channel (suggested name: "Deliveries"), set to alert with sound, so the driver can control them in the system settings.
- If a notification fails to arrive, the driver still sees the delivery in the live list in D1.

### 8.2 In-app alerts (drivers, both platforms)

- While the app is open, a new assignment or a cancellation shows an in-app alert (suggested: a banner) with the same title and message as the push notification, and a "View" button that opens D2.
- On iOS, which has no push notifications in this build, in-app alerts and the live list are how drivers learn about new deliveries and cancellations.
- Each event shows one alert only. On Android, the same event can arrive both as a push notification and through Realtime; the app shows whichever arrives first and ignores the other.
- No alert is shown for a delivery whose D2 screen is already open. The screen itself updates.

### 8.3 Location sharing notification (drivers, Android)

- While location sharing is active, Android shows a permanent notification, which the platform requires for background location: "Sharing your location" with "Customers can follow you until you finish your deliveries."
- Tapping it opens D2 if exactly one order is picked up, and D1 otherwise.
- It disappears when location sharing stops.
- On iOS, the system shows its own location indicator while location is used in the background.

### 8.4 Customers

Customers do not receive push notifications. They see every status change inside the app: in C6, in the active order notice in C1, and in C7.

## 9. Permissions

| Permission | Who | Platform | When the app asks | If refused |
|---|---|---|---|---|
| Location while using the app | Customer | iOS and Android | On "Use my current location" in C4 | The customer places the pin on the map. C4 explains and offers "Open Settings". |
| Location at all times (background) | Driver | iOS and Android | The first time the driver goes online, and again before each pickup while it is not granted | The driver can continue. Customers cannot follow the delivery. D1 and D2 show that location sharing is off, with "Turn on". |
| Notifications | Driver | Android | The first time the driver goes online | D1 shows that notifications are off, with "Turn on". New deliveries still appear in the live list. |

The battery native module needs no permission. The app asks for no other permission.
