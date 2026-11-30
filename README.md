# Califnco Water Purifier — E-Commerce Platform & AI Automation

Full-stack solution for **Califnco Round 1 Technical Assignment** (₹0 cost stack).

## Project Structure

```
califnco-water-purifier/
├── admin-panel/        # Next.js (App Router) + Tailwind Admin Dashboard (Vercel)
├── mobile-app/         # React Native (Expo) Android App (Customer & Dealer)
├── scripts/            # Firestore 50+ product seeder & sample data
└── automation/         # n8n daily Instagram + WAHA WhatsApp Status workflow
```

## Free-Tier Stack

- **Database & Auth**: Firebase Auth + Cloud Firestore (Spark Plan)
- **Push Alerts**: Firebase Cloud Messaging (FCM) / Expo Push Notifications
- **Product Images**: Cloudinary / ImgBB
- **Payments**: Razorpay Test Mode (`rzp_test_`)
- **Maps & Address**: OpenStreetMap (Nominatim) / Geoapify
- **Email & SMS**: EmailJS (Email) + TextBee (SMS)
- **AI Automation**: n8n (Docker) + Gemini/Groq (Captions) + Hugging Face (Images) + Meta Graph API
- **Bonus**: WAHA (Docker) for WhatsApp Status + Dark Mode, Lightbox, Animations, Referral Code

## Quick Start

### 1. Firebase & Environment Setup
1. Create a Firebase project on the free **Spark Plan**.
2. Enable **Authentication** (Email/Password) and **Cloud Firestore**.
3. Copy `.env.example` to `.env.local` in `admin-panel/` and `.env` in `mobile-app/`.

### 2. Seed 50+ Products
```bash
cd scripts
npm install firebase dotenv
node seed-products.mjs
```

### 3. Run Admin Panel (Next.js)
```bash
cd admin-panel
npm install
npm run dev
```
Deploy `admin-panel` directly to **Vercel** and add the `NEXT_PUBLIC_FIREBASE_*` environment variables.

### 4. Run Mobile App (React Native / Expo)
```bash
cd mobile-app
npm install
npx expo start --android
```
Build Android APK via `eas build -p android --profile preview`.

