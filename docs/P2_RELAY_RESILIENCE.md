# P2 phone-to-car relay resilience

## Defects
A failed realtime configuration attempt was kept forever per page. The display also published the QR before the lobby subscribed; its six-digit manual code was rejected by the host's own channel key validator. Repeated subscribe callbacks could create multiple retransmit timers; late events after completion could restart the timer. The phone treated lack of a reply as an expired QR, even with transient connectivity. The car could grant retries indefinitely after the short claim deadline, extending the grant each time.

## Correction
- Coalesce realtime config calls, cache only a successfully configured client, time out after eight seconds, discard a late result.
- Display the QR only after both lobby subscriptions confirm readiness. A bounded seven-second wait removes incomplete subscriptions on failure; reset/unmount guard prevents stale async responses reopening a pairing.
- Manual realtime fallback uses a fresh 48-bit hex capability, shown as three four-character groups. QR remains preferred and uses the existing 192-bit claim token. Dedicated WebSocket server six-digit PIN and legacy /connect route unchanged. This is capability-based, not an authenticated or encrypted end-to-end messaging claim.
- Claim closes exactly at its existing deadline even for retry, and repeats return the original grant and expiry. Validate request operation, nonce and reply shape. Bound resend and ignore late callbacks. Same phone can retry a lost reply before expiry.
- Distinguish no response from confirmed expiry and show parked retry. A newly scanned QR does not restore credentials for a different car. No sensor samples in test or production access; GPS fallback and sound are untouched.

## Verification
Unit tests cover bounded client retry, two fake peer channels through the actual lobby entry points, invalid codes/replies, deadline, subscription timeout and cleanup. Local browser regression covers manual code formatting/enablement and unreachable QR retry. No actual Tesla or iPhone pairing, network-provider behavior, audio output, or physical motion has been verified. See docs/NATIVE_COMPANION.md for native foundation.
