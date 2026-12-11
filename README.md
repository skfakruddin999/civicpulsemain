# CivicPulse

A premium, responsive civic issue reporting and resolution-verification web app.

## Included features

- Citizen and admin demo roles
- Citizen issue reporting with image upload and coordinates
- Search, category/status filters and issue cards
- Interactive OpenStreetMap powered by Leaflet
- Priority score calculation
- Community support voting (one vote per demo user)
- Issue lifecycle and activity timeline
- Admin department assignment and status updates
- Repair evidence upload and citizen verification/reopening
- Notifications, analytics and public dashboard
- Local demo mode with browser persistence
- Optional Firebase Authentication, Firestore and Storage integration

## Run locally

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Demo mode

The app works immediately without Firebase. It starts with sample issues and persists changes in your browser's localStorage.

Use the **Admin view** switch in the top bar to test administrator controls. Switch back to Citizen view to test citizen verification.

The demo role switch is intentionally only for local demonstration. Do not use it as production authentication.

## Connect Firebase

1. Create a Firebase project at https://console.firebase.google.com/
2. Enable Email/Password in Authentication.
3. Create a Cloud Firestore database.
4. Enable Firebase Storage.
5. Copy `.env.example` to `.env`.
6. Add your Firebase web app configuration to `.env`.
7. Publish `firestore.rules` to Firestore Rules.
8. Publish `storage.rules` to Firebase Storage Rules.
8. Restart the dev server.

Example `.env`:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

### Important Firebase production notes

- The included rules are a starter, not a complete production security model.
- Do not let users self-assign admin roles. Provision admin users through a trusted Firebase Admin SDK environment or manually through a secure process.
- The included `storage.rules` is a starter policy; refine it to enforce administrator-only repair evidence and per-user upload paths.
- Add server-side validation for issue status transitions, votes, priority scores and evidence submissions.
- The current app stores some demo notifications locally. For multi-device notifications, add a Firestore notifications collection and Cloud Functions.
- The starter uses Firestore document IDs based on issue IDs. For a production app, generate IDs with Firestore and use transactions for vote counters.
- Configure Firestore composite indexes if prompted by the console.
- Map tiles require internet access and are subject to OpenStreetMap tile usage policies.

## Build for deployment

```bash
npm run build
npm run preview
```

Deploy the `dist/` folder to Firebase Hosting or another static host.

## Suggested next upgrades

- Use server-generated IDs and secure Cloud Functions for all admin operations.
- Add image moderation and report rate limiting.
- Add duplicate suggestions using geospatial distance + category + text similarity.
- Add actual email/push notifications.
- Add neighborhood-level privacy controls and moderation queue.
- Replace demo coordinates with location selection and geocoding.
