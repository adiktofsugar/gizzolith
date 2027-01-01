# iOS

Most of my friends have iOS devices. Nothing has been built or tried on iOS yet; this comes from reading the code.

## Plan

1. Get it running in the simulator, on my old Mac or a GitHub runner. This is free.
2. Have a friend sideload it, to see how painful that is. This build can have everything, including the PDF reader.
3. Decide whether TestFlight or the App Store is worth $99 a year.

## Building

It needs Xcode, so a Mac or a macOS runner. `docs/packaging.md` says how to add a platform to the release workflow. The
runner doesn't have to build the pages, because they're an artifact from an earlier job.

The Mac's newest supported macOS limits its Xcode version. Xcode 26 needs at least macOS 15.6. An older one may have
trouble with devices on a newer iOS.

## Porting

Can be written on Linux, but not compiled or tested there:

- [ ] `file_viewer.rs` is built for all mobile targets but calls `register_android_plugin`, so it won't compile. iOS needs
      a Swift plugin, probably with Quick Look.
- [ ] `TauriPlatform.ts` and core's `Platform` don't know about iOS, so the app throws when it starts.
- [ ] `generate-icons.ts` doesn't make iOS icons.

Needs a Mac:

- [ ] Run `tauri ios init` and commit `gen/apple`.
- [ ] Sharing into the app needs a Share Extension. Probably the largest piece, and the app is usable without it.
- [ ] Try OPML export, PDF rendering, memory use in WKWebView, and the layout around the notch.

## Getting it onto devices

| Route | Cost | Catch |
|---|---|---|
| Xcode, from a Mac | Free | Expires after 7 days |
| AltStore | Free | Refreshes over Wi-Fi, if a computer on the same network is on often enough |
| SideStore | Free | Refreshes on the device through a local VPN, after setup with a computer |
| Install from a link | $99/year | Each device has to be registered. Lasts up to a year |
| TestFlight | $99/year | Needs a new build at least every 90 days |
| App Store | $99/year | Review |

For AltStore and SideStore, a runner can build an unsigned IPA, and each friend signs it with their own free Apple account.
Both are unofficial, and iOS updates sometimes break them. If a refresh is missed, the app won't open until it's
refreshed, but the library should still be there. More privacy-focused friends may not want either.

## Licensing

Sideloading is fine under the AGPL, as long as friends can get the source.

TestFlight and the App Store are the problem. Section 10 of the AGPL forbids adding "further restrictions", and Apple's
terms limit copying and which devices an app can be used on. A link to the source doesn't fix that. It's the common
reading, not settled law. The risk is a copyright holder objecting, as happened to VLC in 2011.

I can add an exception for my own code, but not for these, which are all for PDFs:

- Zotero's `document-worker`: references and footnotes
- `mupdf`: opening, rendering and extracting text. Artifex also sells commercial licenses
- `libk2pdfopt`: reflow

So that build would leave out the PDF reader and open PDFs in Quick Look. `pdf.js` is Apache-licensed, if PDFs should open
inside the app. No other npm package or Rust crate is only available under the GPL or AGPL.

## Web app instead

It has no signing or expiry, and is fine under the AGPL with a link to the source. But browsers can't read most other
sites, so `fetch_site` would need a proxy, with a login or on a private network. The database, saved content and snapshots
would need browser versions. It also couldn't appear in the share sheet, and iOS can delete its data.
