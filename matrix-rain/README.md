# Matrix Rain · Mathematical City
A fullscreen ambient digital-rain web app. Classic green and Spectral Folio palettes; classic, recursive and mixed glyph streams. Touch settings, pause, adjustable font size, speed and brightness; local preferences; screen wake lock when supported. Runs offline after a successful service worker install. No analytics or third-party dependencies.

iPhone: open https://nicholaskouns-create.github.io/matrix-rain/ in Safari, Share → Add to Home Screen → Open as Web App → Add. Launch, tap the screen, then Start rain. This is an unlocked web app, not a system lock-screen screensaver. Wake lock may be unavailable or revoked; the settings panel reports the outcome. Use Auto-Lock Never only if needed, and restore it afterward. Continuous animation uses battery; OLED users may prefer lower brightness and intermittent use.

The scope of the service worker is /matrix-rain/ only. No existing research runtime is changed.

Local test: node --test matrix-rain/test.cjs
