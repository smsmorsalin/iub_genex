# Edge and Firefox store submission

## Submission status

The store packages can be built for review, but **do not publish them yet**.
The project has not received written IUB/IRAS permission, and the extension
uses undocumented IRAS endpoints. Obtain written authorization for this
automated access before making a public listing. Also confirm that an
authorized test account or test environment is available for store reviewers;
never give a reviewer a real student's IRAS credentials.

The extension only syncs after the user enters their own credentials and
explicitly starts the operation. Credentials go directly to IRAS over HTTPS.
The sanitized result remains in browser session storage and is handed to the
IUB Genex page in the same browser; it is not uploaded to an IUB Genex server.
The extension is unofficial and must not be presented as IUB-approved.

## Build the store ZIPs on Windows

From the repository root in PowerShell, run:

```powershell
.\extension\package-store-zips.ps1
```

The script packages only runtime files and puts `manifest.json` at the ZIP
root. It creates:

- `extension/release/iub-genex-bridge-edge-0.4.5.zip`
- `extension/release/iub-genex-bridge-firefox-0.4.5.zip`

The Edge package uses the production-only Chromium manifest. The Firefox
package uses its own Manifest V3 background-script configuration, stable Gecko
ID (`iub-genex-bridge@smsmorsalin.workers.dev`), minimum Firefox 142, and data
disclosure categories. Both store manifests omit localhost development
origins. The script refuses to overwrite an existing version; increment the
version in both `manifest.edge.json` and `manifest.firefox.json` before building
a later release.

Before any submission, run the extension tests:

```powershell
npx vitest run extension/src
```

Install each ZIP temporarily in its target browser and verify the popup, the
explicit sync disclosure, same-browser handoff, empty state, errors, and
removal of extension data. Do not test with another person's IRAS account.
The current environment has not verified live IRAS login in Firefox.

## Store listing content

Suggested name: **IUB Genex Bridge (unofficial)**

Suggested short description:

> User-initiated transfer of your own IRAS course and degree-planning records
> to IUB Genex in the same browser. Unofficial; not affiliated with IUB.

In the full description, explain plainly that users enter their own IRAS
credentials in the extension popup, the extension contacts IRAS directly,
which academic fields it reads, and that a sanitized snapshot is handed to
the IUB Genex page and stored locally in that browser. State that the extension
uses undocumented IRAS endpoints, only syncs after the user clicks the button,
and is not an official IUB product. Do not claim IUB approval unless written
authorization has been granted.

For both stores, use the deployed privacy policy URL:
`https://iub-genex.smsmorsalin.workers.dev/privacy`

Use the extension's 128px icon for the store icon and capture genuine screenshots
from the packaged extension. Screenshots must not expose real usernames,
passwords, student IDs, grades, or other student data.

Disclose permissions accurately:

- `storage`: keeps the sanitized snapshot in browser session storage.
- `declarativeNetRequestWithHostAccess`: applies the IRAS-required `Referer`
  only to extension-originated API requests to the fixed IRAS API host.
- IRAS host access: signs in and reads the user's own IRAS data after an
  explicit popup action.
- IUB Genex content scripts: hand the sanitized snapshot to the listed app
  origins when that page requests it.

Firefox's manifest declares the required authentication, identifying, and
website-content data categories. Ensure the listing and privacy policy explain
the same flows; do not select "no data" in the store questionnaire.

## Submit to Microsoft Edge Add-ons

After written authorization and a suitable reviewer test plan are in place:

1. Sign in to the [Microsoft Edge Add-ons Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview) with the publisher account.
2. Create a new extension listing and upload
   `extension/release/iub-genex-bridge-edge-0.4.5.zip`.
3. Enter the listing name, summary, full description, category, language,
   icon, screenshots, support contact, and privacy policy URL.
4. Complete all permission and data-use disclosures. Explain why each
   permission is required and describe the direct IRAS sign-in and local
   snapshot handoff accurately.
5. Add reviewer testing instructions that do not contain real student
   credentials. If the store requires credentials to verify the main feature,
   stop until an authorized test account/environment is available.
6. Review the certification declarations and submit for review. Do not claim
   the listing is official or IUB-endorsed.
7. After approval, save the public listing URL.

See Microsoft's [extension submission guide](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension) and [developer policies](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies).

## Submit to Firefox Add-ons (AMO)

After written authorization and a suitable reviewer test plan are in place:

1. Sign in to the [AMO Developer Hub](https://addons.mozilla.org/developers/).
2. Choose **Submit a New Add-on**, select **On this site** for a public listing,
   and upload `extension/release/iub-genex-bridge-firefox-0.4.5.zip`.
3. Run AMO's validator and resolve every error. Review all warnings; do not
   bypass a warning about permissions, data collection, or reviewer access.
4. Complete the listing description, support contact, privacy policy, icon,
   and screenshots. Disclose that credentials go directly to IRAS and that
   the sanitized snapshot is transferred only to IUB Genex in the same
   browser.
5. Provide reviewer instructions. Never provide a real student's credentials.
   If reviewers need an account to test direct sync, stop until an authorized
   test account/environment is available.
6. Submit for AMO review. Keep the Gecko ID unchanged for future updates.
7. After approval, save the public listing URL.

See Mozilla's [submission guide](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/) and [add-on policies](https://extensionworkshop.com/documentation/publish/add-on-policies/).

## After approval

The IUB Genex app currently has install-link support for Chrome and Edge, but
not Firefox. Add Firefox store-link support to the app before advertising the
AMO listing. Set the existing Edge build variable only after Edge approval:

```text
NEXT_PUBLIC_IRAS_BRIDGE_EDGE_STORE_URL=<published Edge Add-ons URL>
```

Then rebuild and deploy the app. A store migration or database push is not
needed for publishing the extension.
