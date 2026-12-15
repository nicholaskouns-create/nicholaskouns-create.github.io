# Matrix Rain · Mathematical City
A fullscreen ambient digital-rain web app. Classic green and Spectral Folio palettes; classic, recursive and mixed glyph streams. Touch settings, pause, adjustable font size, speed and brightness; local preferences; screen wake lock when supported. Runs offline after a successful service worker install. No analytics or third-party dependencies.

iPhone: open https://nicholaskouns-create.github.io/matrix-rain/ in Safari, Share → Add to Home Screen → Open as Web App → Add. Launch, tap the screen, then Start rain. This is an unlocked web app, not a system lock-screen screensaver. Wake lock may be unavailable or revoked; the settings panel reports the outcome. Use Auto-Lock Never only if needed, and restore it afterward. Continuous animation uses battery; OLED users may prefer lower brightness and intermittent use.

The scope of the service worker is /matrix-rain/ only. No existing research runtime is changed.

Local test: node --test matrix-rain/test.cjs

## E47 laboratory
The original ambient display remains. Open the laboratory from settings. Full 7-qubit joint statevector, exact-model spin-2 Casimir calculated numerically, conditional projector / Γ / Φ4, dephasing block norms, thermal model, unitary penalty evolution, projective geometry, site currents and specified Berry loop. State-driven rain uses actual sector weights. See engine-receipt.json for checks executed during authoring. Gauge mode is a specified illustrative U(1) loop, not a general derived non-Abelian connection. No external data or hardware execution. Engine uses floating-point complex amplitudes, not exact rational arithmetic.

Live Γ⋆ rain is optional: once per second it advances the normalized conditional state and multiplies the cumulative success weight. It stops when the panel is opened, the app is hidden or paused, the state converges, or the total cycle limit is reached. Snapshot rain never changes the state. Memory diagnostics assume no coherences between overflow and physical carrier.
