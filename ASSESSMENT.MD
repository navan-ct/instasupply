# Developer Build Test

**InstaSupply** — Full-Stack Mobile Developer · React Native + Supabase

| Time | You need | Send to |
| :---: | :---: | :---: |
| **72 hours** | **A Mac** | **hiring@instasupply.ca** |

---

## The task

Build a small order-and-delivery app: a customer orders and pays, a driver delivers, and the customer tracks the delivery live. One React Native app with two roles (Customer and Driver) on Supabase, with Stripe in test mode.

`React Native` · `Supabase Auth` · `Database` · `Realtime` · `Edge Functions` · `Stripe test mode` · `Swift` · `Kotlin`

## Rules

- You need a Mac. Record your video on it, showing the app on iOS (the simulator is fine) and on a real Android phone. We do not review videos recorded on Windows or Linux.
- You can use any AI tools. Send us the complete, unedited chats.
- You have 72 hours from the moment you receive this.
- Keep your backend running for 14 days after you submit, so we can test it.
- Questions are welcome. Email hiring@instasupply.ca.

## Step 1: Write a short plan first

2 pages or less, committed before any code. It covers:

- Your database tables, and who can read or write each one
- How the money moves, and what can go wrong
- Every assumption you made where this brief is not clear

## Step 2: Build these six things

### 1. Sign in

- Email and password, then a phone code (OTP), using Supabase Auth. Test phone numbers are fine
- A user is a Customer or a Driver, and sees only their own screens and data

### 2. Order and pay

- The customer picks items from a short product list, places an order and pays with Stripe in test mode
- The order is confirmed only after Stripe confirms the payment to your backend
- The customer can cancel an order

### 3. Deliver

- A paid order becomes a delivery given to a driver. How you assign it is up to you
- The driver sees their deliveries update in real time, and marks each one picked up, then delivered
- A push notification arrives for every new delivery, with the app open, in the background and fully closed, on a real Android phone. Tapping it opens that delivery

### 4. Track

- While a delivery is on the way, the customer watches the driver move on a map, even when the driver's app is in the background

### 5. Native code

- Write your own native module in Swift and Kotlin (no third-party library) that reads battery level and low-power mode, and warn the driver before a delivery if the battery is under 20%

### 6. Security

- We will try to break in after you submit. Build it like real money and real customers depend on it

## What to send us

- Git repository (public) with its real commit history, not one single commit
- Your plan from Step 1
- Supabase migration SQL files and Edge Function code
- Automated tests for the payment logic
- `.env.example`, with no real keys in the repository
- README with setup steps, how to trigger a test delivery, and what is not finished
- Android APK we can install
- Test logins for 2 customers and 2 drivers, with their OTP codes
- Video of 5 minutes or less, with your face and screen: the full flow on iOS and Android, and the one decision you are least sure about
- Your complete AI chats, as exports or share links

---

**Send your build test to:** hiring@instasupply.ca

*If your work stands out, we invite you to a 30-minute live call.*
