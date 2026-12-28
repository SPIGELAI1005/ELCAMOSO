# P2 native companion and real-device acceptance

## Source review and current release boundary

The Capacitor 8.5.2 iOS and Android project files and bundled fallback are present. The iOS scene delegate previously constructed the generic CAPBridgeViewController, overriding the storyboard's NativeBridgeViewController and bypassing the app-local capture-plugin registration. Use the existing custom bridge for the scene root. Android already registers NativeJourneyCapturePlugin in MainActivity.

The privileged WebView configuration now allows the exact canonical HTTPS app origin. Preview builds need a separately explicit, exact HTTPS origin; reject credentials, paths, queries, fragments, non-HTTPS and unapproved origins. A release must set CAPACITOR_RELEASE=1 and may not override the production origin. No server URL in development means the bundled fallback, not the full app. This is a startup configuration gate, not evidence that navigation redirects or native bridge privileges are isolated on actual hardware. Do not sign/distribute until these are verified.

Android opts out of automatic backup, with explicit pre-31 and 31+ cloud and device-transfer exclusions. iOS requests backup exclusion for the native trace directory and files after atomic saves: Apple documents this as guidance rather than a guarantee. The browser/WebView and OS restore behavior still need physical testing. There is no app-level cloud trace upload in this native change. No existing files are moved or deleted.

## Build evidence and blockers

- 25 focused TypeScript unit/integration cases passed (native import, JourneyTrace and exact native origin policy).
- Capacitor copy with release origin generated and verified both platforms' config JSON in a disposable checkout, without opening the remote URL. Unapproved origins must fail before generating a release.
- Installed Capacitor packages are all 8.5.2. Android doctor passed project checks, but no Android SDK/adb is installed; iOS doctor reports missing Xcode. Native compilation, signing, install, OS permission behavior, merged Android manifest, route isolation and backup behavior remain explicit release gates. No native binary was published, no real motion captured, no external account or payment changed.

## One 30-minute acceptance run per supported mode

Use a normal lawful route only if convenient, no test maneuvers or speed targets. All UI interactions take place safely parked or by a passenger; if alone, leave the app untouched until safely parked. Use a candidate preview or a separately approved production release. Record model/OS/browser/app commit, time to first sound, audio start/stop, usable speed source, interruptions, battery delta and audible comfort, not screenshots containing GPS, access tokens or account identifiers. Disable telemetry unless explicitly opted in.

| Stage | Minutes | Task and pass criteria |
| --- | ---: | --- |
| Parked setup | 0–5 | Tesla browser: standard 1× cockpit, larger size only if selected; Stop reachable. iPhone 16 Safari/other EV: Bluetooth media, GPS permission and precise location. Android Chrome same. Start sample; user hears actual cabin speakers in under 10s on a supported connection. Deny/retry GPS; state is honest, no automatic fake motion. |
| Ordinary drive | 5–20 | Start while parked. Passenger observes steady cruise/normal stops and acceleration, no repeating annoying electronic chirp or clipping, V8/V10/aircraft/carriage unchanged. No interaction required of driver. For optional Tesla phone relay, pair QR while parked first; if safe, passenger temporarily disables phone network and restores it. Car gracefully falls back to local sensors and resumes only when appropriate. For phone-only Bluetooth, browser remains visible; do not confuse this mode with QR relay. |
| Recovery | 20–25 | Park safely. Test manual 12-hex realtime fallback if QR unavailable, unanswered link retries without falsely claiming expiry, second phone cannot claim a used link. Prepare offline content while connected; airplane mode only while parked, then reopen Drive/Discover guest mode and verify actual recorded preview. Test premium unavailable offline message. |
| Return | 25–30 | Park and Stop; actual audio stops, no unintended resume. Review a locally captured journey (if explicitly enabled), clear local test data if desired, confirm volume/selection retained and no unrequested upload. Confirm 30-minute comfort and no sustained excessive battery/thermal symptom; inspect diagnostic counts without retaining sensitive logs. |

### Additional native-only gate after signed development installation
- On iPhone and Android devices, verify actual native plugin presence and permission denial/retry. Start Silent Capture while parked, lock/background for at least 15 minutes within a normal trip; Android foreground notification/Stop, iOS indicator and continued duration. On safe stop, import exactly one trace. Relaunch/recovery and intentionally interrupted capture must produce honest marked gaps and no duplicate import.
- Inspect actual trace JSON for absence of coordinates, verify native resource backup-exclusion attributes and OS backup/restore behavior, test WebView attempt to navigate an untrusted origin (no privileged plugin access). Inspect Android merged permissions and extraction rules; verify iOS target/entitlements and service teardown. Do not interpret simulator/Chromium evidence as physical-device pass.
- Existing detailed platform matrices: [iOS](BACKGROUND_CAPTURE_IOS.md), [Android](BACKGROUND_CAPTURE_ANDROID.md). Source guidance: [Apple backup exclusion](https://developer.apple.com/documentation/foundation/optimizing-your-app-s-data-for-icloud-backup), [Android Auto Backup](https://developer.android.com/identity/data/autobackup), [Capacitor iOS plugin guide](https://capacitorjs.com/docs/ios/custom-code).

Release only with explicit owner approval, independently verified physical tests, reviewed permissions/privacy disclosures, signing and store review. No store publication is implied.
