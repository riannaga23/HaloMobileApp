# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

The app and distress emails use the **Halo** name. Configure the email sender with `HALO_FROM_EMAIL`; `HALO_EMAIL_HOST` and `HALO_EMAIL_PORT` configure the optional standalone server. Saved contacts and tap patterns are migrated automatically to `halo.*` storage keys. The previous storage keys and provider keys for existing incidents are retained only for upgrade compatibility. The native link scheme is now `halomobileapp`; rebuild the Android development app with `npm run android:build` to register it on an existing installation.

## App navigation and appearance

The app uses Midnight Navy and Lavender: primary `#173B70`, accent `#A99BD4`, secondary `#E9E5F5`, background `#F7F8FC`, text `#172B4D`, and alert red `#C62828`. The home screen displays the lowercase halo wordmark and “Your safety comes first.” Its connection wording reflects the actual bracelet state. The home screen uses regular buttons for Tapping pattern, Emergency contacts, and Location sharing; no manual SOS action is added. Each page groups status, feature actions, and settings into separate labelled cards. Contact fields retain visible name and email labels. The wearable connection card is light green only after Bluetooth and permissions are confirmed ready, light red when blocked, and lavender while checking. Opening that page checks readiness without prompting or scanning; tapping Find my wearable requests access when needed. Readiness refreshes when the app returns to the foreground and follows Bluetooth state changes.

## Optional profile and privacy

On the first visit, Halo offers optional profile setup before wearable setup. Saving a name and optional phone number requires enabling **Save my profile on this device**; skipping records only that setup was dismissed. Native apps use SecureStore, while the web version uses the current browser's local storage. **Include my details in distress emails** is a separate choice, off by default. Profile settings let the user edit or remove their details and change these choices. The homepage refreshes its personalised greeting when returning from settings. Unreadable optional profile storage falls back to an anonymous alert instead of blocking it.

Only users who enable both choices have profile details attached to a confirmed distress alert. Each initiated incident snapshots its consented profile, contacts and location once; retries keep those values unchanged. Saved privacy changes affect future incidents, and previously emailed details cannot be recalled. The server validates explicit sharing consent, names and phone numbers, incorporates the profile in idempotency checks, and acknowledges whether it was included. Named emails describe the user's reported location at the phone's capture time, with a Maps link and accuracy, or explain why location was unavailable.

The homepage test-mode footer is removed. The email service's existing development-only gate and clearly labelled test-email subjects remain in place. The standalone health response includes `profileReportingVersion: 1` as well as location reporting support; restart it after updating its code.

## Tapping pattern recording

Press **Begin wearable setup** to send `BEGIN SET UP` and start a new setup session. The Bluetooth service accepts tap counts only after that command write succeeds. Before then, `TAP` notifications are discarded before they update the shared wearable message or emit tap-count events; the screen also checks the shared recording gate. Opening or resetting the screen does not start a session.

Reset, leaving the screen, backgrounding, disconnecting, a failed command, and firmware completion all close the shared gate. A late command completion cannot re-arm a cancelled session. Notifications received during the command write are buffered until success so immediate first taps are retained. Firmware files are not included in this app project; the gate controls which received notifications the app records and displays.

## Confirmed distress email setup

The root listener automatically submits a **test email** when the selected wearable's HALO notification characteristic sends `CONFIRMEDDISTRESS` (also accepts spaces, underscores, hyphens, and letter case variations). It uses the Expo server's `/api/distress` route. No separate email server is required.

1. Copy `.env.example` to `.env.local` if needed, and configure `EXPO_PUBLIC_API_URL`, `RESEND_API_KEY`, and `HALO_FROM_EMAIL`. Save your recipients on the app's **Emergency Contacts** screen (up to 10 unique email addresses). Existing `.env.local` values should be preserved.
2. Use a URL reachable from the phone. On the same Wi-Fi, use your computer's LAN address and port `8083`. With USB, run `adb reverse tcp:8083 tcp:8083` and use `http://127.0.0.1:8083`. `10.0.2.2` is an Android emulator address; on physical devices the distress flow substitutes Expo's development host when available.
3. Fully restart Expo with `npm run android:email` (or `npm run start:ble` for a LAN development build), connect the wearable, and receive a confirmed distress signal. Keep the app active for this development flow.

Automatic distress emails go to **all emergency contacts saved on the phone**. Each new incident snapshots the latest saved contacts; retries keep that list unchanged, and the next incident picks up contact edits. No request is sent if there are no saved contacts or any saved address is invalid. The old `HALO_TEST_RECIPIENTS` and `HALO_TEST_EMAIL` settings are ignored; there is no fallback recipient. Never put the Resend key in an `EXPO_PUBLIC_` variable. The `onboarding@resend.dev` sender can only send to your Resend account address; configure a verified sender domain to send to other addresses.

**Location Sharing** contains a persistent **Share my location with app** switch. It defaults to off, including for existing installations with Android location permission already granted. Only an explicit enable action requests foreground location permission. Opening the page checks access and services without obtaining coordinates or opening the phone's share menu. The switch stays available during an enable request so it can be cancelled; a late permission grant or storage write cannot undo a newer disable choice. The preference is stored in native SecureStore or web browser storage, and unreadable preferences fail closed.

When the switch is on, confirmed distress alerts request a balanced-accuracy fix using a temporary, cancellable foreground subscription for up to eight seconds. If that fails, they may use a last-known position no older than one minute with reported accuracy within 1 km, labelled as recent. The full preference/permission/services/location flow is limited to 12 seconds. Permission is not prompted for during automatic alerts. With the switch off, no location APIs are called by the alert, and the email explains that location sharing was turned off. Alerts still go to all saved emergency contacts.

Disabling takes effect immediately in memory and cancels an active subscription, including removal of a subscription whose registration completes late. Coordinates are removed from an alert that has not yet been submitted. Already submitted alerts cannot be recalled. To avoid sending revoked coordinates again, a location-bearing request is not retried after a disable, even if sharing is later re-enabled; an uncertain earlier submission is reported honestly. The next incident uses the current preference. Native storage write failures keep location disabled for the session and explain that the user should retry saving the choice. Every normal success, failure, timeout, or revocation stops its subscription. Halo does not continuously track location.

The server acknowledges which location section was included in the accepted email. The app only confirms inclusion when that acknowledgement matches the incident. An older server response shows a location-inclusion warning without resending an already accepted email. Restart **both the standalone email server and Expo** after changes to their code. The standalone adapter's `GET /health` returns `service: halo-distress-email` and `locationReportingVersion: 1`; this endpoint sends no email. If an email has no location section at all, check that the running server was started from this repository with the updated code.

Repeated notifications from one device within 60 seconds share an incident. The client retries transient failures up to three times with timeouts and an unchanged event ID. The server shares concurrent requests, caches confirmed acceptance, and sends the same provider idempotency key and email body on retries. Multiple contacts receive separate messages in one batch. The recipient list is included in the incident fingerprint, so the same event ID cannot be reused for another contact list. The server also limits new incidents to one per minute; rejected operations release that limit. The screen and alert distinguish provider acceptance from confirmed inbox delivery.

For the optional standalone adapter, run `npm run email:server` and set `EXPO_PUBLIC_DISTRESS_EMAIL_URL` to its full `/distress` URL. It defaults to `127.0.0.1:8787`; use `adb reverse tcp:8787 tcp:8787` for USB, or explicitly set `HALO_EMAIL_HOST=0.0.0.0` for LAN access. Use only a trusted development network. This adapter and the Expo route use the same validation and sending code.

If a distress request returns `Not found` or HTTP 404 from Expo, fully restart Expo so it registers `/api/distress`, or use the standalone adapter. For USB, set `EXPO_PUBLIC_API_URL=http://127.0.0.1:8083` and `EXPO_PUBLIC_DISTRESS_EMAIL_URL=http://127.0.0.1:8787/distress`, then restart Expo and run `npm run email:server` in a second terminal. Each `.env.local` assignment must contain the variable name once followed by `=` and the URL. The app reports HTTP errors and unexpected text/HTML responses without exposing JSON parser errors or claiming delivery succeeded.

This remains a development test: production requests are rejected. It does not authenticate users/devices, persist pending incidents across app restarts, run a background BLE service, or track delivered/bounced webhooks. Those capabilities are required before treating it as a production emergency notification service. Duplicate detection without firmware incident IDs uses a 60-second window, so a separate signal from the same device within that window is treated as a repeat.

Run `npm test` and `npm run typecheck` to verify the flow with mocked provider responses; the tests do not send real email.

The app screens contain wearable setup, tapping-pattern recording, emergency contacts, location preferences, profile settings, and alert status. Distress simulation, email previews, manual test email controls and their API route, raw Bluetooth/GPS displays, and the starter Explore route have been removed. Technical transport errors remain available internally while the UI presents plain-language guidance. Expo's development-client menu is supplied by the development build; use a release build when preparing a production app, together with a production-ready alert backend.

For an "Alert needs attention" / "Your alert could not be confirmed" error with the standalone server over USB, follow the [port-forwarding troubleshooting steps](../README.md#alert-needs-attention--your-alert-could-not-be-confirmed). The phone needs port **8787** forwarded separately from Metro's **8083**; restarting the app or email server does not restore missing ADB rules.

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
