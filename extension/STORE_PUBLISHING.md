# Publish the IUB Genex Bridge

## Extension files

- Store upload ZIP: `extension/release/iub-genex-bridge-0.4.1.zip`
- Preview download served by the app: `/downloads/iub-genex-bridge-0.4.1.zip`
- Privacy policy URL after deployment: `https://iub-genex.smsmorsalin.workers.dev/privacy`

The preview ZIP extracts into one `iub-genex-bridge-0.4.1` folder containing `manifest.json`, `icons/`, and `src/`. It is not a one-click install. To test it, download and extract it, open `chrome://extensions` or `edge://extensions`, enable Developer mode, choose **Load unpacked**, and select that extracted folder. The store upload ZIP keeps `manifest.json` at the archive root for store submission.

## Upload to Chrome Web Store

1. Sign in to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
2. Choose **Add new item** and upload `extension/release/iub-genex-bridge-0.4.1.zip`.
3. Complete the listing, upload screenshots, and use `extension/icons/icon128.png` as the listing icon.
4. Enter the privacy policy URL above. Declare the extension purpose, permissions, and data handling accurately.
5. Submit for review. After approval, copy the published listing URL.

## Upload to Microsoft Edge Add-ons

1. Sign in to [Microsoft Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview).
2. Create an extension and upload the same ZIP.
3. Complete the listing, privacy, permission, and certification details.
4. Submit for review. After approval, copy the published listing URL.

## Connect the published listings to the app

Set these **build-time** Cloudflare environment variables, then redeploy:

```text
NEXT_PUBLIC_IRAS_BRIDGE_CHROME_STORE_URL=<published Chrome Web Store URL>
NEXT_PUBLIC_IRAS_BRIDGE_EDGE_STORE_URL=<published Edge Add-ons URL>
```

The app will then show the matching install links. Users must still approve the store install, open the extension popup, and sign in to IRAS. A website cannot silently install or configure a browser extension.

## Before public submission

The extension uses undocumented IRAS interfaces, and the project notes record no written IUB approval. Resolve that status and review store policies before submitting. Do not describe the extension as an official IUB product.
