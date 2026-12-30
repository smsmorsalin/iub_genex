# IUB Genex IRAS Sync

Unofficial browser extension for syncing your own IRAS data to IUB Genex. It is not affiliated with or endorsed by IUB. See [`../IRAS_BRIDGE.md`](../IRAS_BRIDGE.md) for the project security notes.

## Use it

1. Open IUB Genex and keep it open in the browser where you will sync.
2. Open the IUB Genex Bridge extension from the browser toolbar.
3. Enter your own IRAS Student ID/username and password, then choose **Sync with IRAS**.
4. Keep the popup open until it says the sync is complete. IUB Genex updates automatically.

The extension sends credentials directly to the fixed IRAS endpoints over HTTPS. Credentials and access tokens are used in memory for the sync only. The browser app receives only the sanitized snapshot through a same-origin extension handoff; no student data is sent to an IUB Genex server. Each browser keeps its own local data.

## Install for development

1. Open `chrome://extensions` or `edge://extensions` and enable Developer mode.
2. Choose **Load unpacked** and select this `extension/` folder.
3. Pin **IUB Genex Bridge** and reload the IUB Genex page.

After changing extension files, reload it from the browser extensions page. Store distribution is not configured yet.

## Checks

`npm test` runs the local sanitizer, sync helper, and app-bridge tests with fictional data. It does not contact IRAS.
