# RiftVault roadmap and bug tracker

## v0.2.0-beta Phase 1 — scanner and collection

- [x] Full source audit (initial 0.1 + draft scanner branch)
- [x] On-device artwork descriptors and local reference list
- [x] Local metadata catalog + JSON import
- [x] Continuous camera scanning with three-frame stable matching
- [x] Automatic collection entry for confident, unambiguous artwork matches
- [x] Duplicate scan protection / physical separation and Next-copy override
- [x] Manual correction, photo fallback, optional OCR, and Undo last scan
- [x] Original v0.1 collection key and prior content preserved; JSON export includes new descriptors
- [x] Automated unit and mocked camera workflow tests
- [ ] Physical Android rear-camera acceptance test for Twilight Shroud — Vendetta 031
- [ ] Physical desktop webcam acceptance test with variable lighting
- [ ] Licensed, comprehensive offline Riftbound artwork dataset (no copyrighted artwork shipped without permission)
- [ ] Real-world recognition benchmark and calibration of score thresholds / card ROI alignment

## Confirmed bugs fixed in this branch

- BUG-001: v0.1 scanner required manual restart after each capture; changed to repeated image analysis of a live camera feed.
- BUG-002: OCR parsing could choose unrelated text as a card; OCR is now correction-only. Exact artwork references drive automatic entry.
- BUG-003: repeated recognition could multiply the same physical card; three-frame recognition and removal lock implemented.
- BUG-004: scans had no user reversal; added safe Undo, refusing to overwrite subsequent edits.
- BUG-005: a failed localStorage write could still appear to complete; scanner writes now roll back if save fails.
- BUG-006: v0.1 manual price accepted invalid or negative typed numbers; validation added.
- BUG-007: new scanner and vision assets weren't included in PWA cache; updated asset list/version.
- BUG-008: old scanner test included duplicated asset assertion and no camera/data tests; comprehensive Node tests added.
- BUG-009: artwork reference removal dialog was shadowed by scanner's own confirm function; fixed by using the browser's explicit window.confirm and tested in Chromium.

## Known limitations / open issues

- LIMIT-001: No licensed public art package was provided. Artwork recognition is functional only for user-enrolled reference images; metadata names alone cannot recognize a card. The Twilight Shroud acceptance test still needs a user-supplied reference photo and physical device test.
- LIMIT-002: Difference hashes and coarse colors are weak under perspective distortion, glare, rotated cards and crop offsets. They are not a trained ML recognition model. A larger licensed reference corpus and benchmark images are required to establish reliability.
- LIMIT-003: Chromium-based browsers with canvas and getUserMedia are the target. Permission and actual camera operation require HTTPS/localhost; cannot be fully validated without devices.
- LIMIT-004: Image capture assumes a centered, upright card. Cards partly outside the dashed guide may fail.
- LIMIT-005: Optional legacy OCR loads Tesseract from a CDN on first use. The main artwork system is fully local, but OCR is not guaranteed offline. Users can always type correction fields without OCR.
- LIMIT-006: The existing app uses browser localStorage. Browser/site data clearing removes collections; export JSON regularly. Many thousands of descriptors may eventually exceed localStorage quota; IndexedDB migration should be additive and tested.
- LIMIT-007: Undo keeps the last scanner transaction in memory only; refreshing the page clears its Undo button.
- LIMIT-008: Auto-add deliberately rejects ambiguous artworks, including distinct printings using nearly identical artwork. Users must distinguish them manually.
- LIMIT-009: Backup restore replaces the saved state after confirmation. Export a backup first. Image files are never retained, only image fingerprints.
- LIMIT-010: Local Chromium browser navigation is restricted in the assistant runtime, so a physical or permitted browser end-to-end run is still necessary.

## Future phases (not part of v0.2)

- Phase 2: Authorized/licensed TCGplayer-derived prices and collection valuation (never scrape or charge without user approval).
- Phase 3: Deck building and import/legality with licensed metadata.
- Phase 4: Collection-aware deck upgrades and purchase comparisons.
- Phase 5: Locally trained recognition with licensed images and meaningful accuracy tests.

## Data and cost rules

No paid APIs, mandatory account, hosted database, monthly subscriptions, or external image processing. Original key riftvault-v1 stays unchanged; scanner data is additive, included in standard JSON backup and restore. Do not deploy from the dev branch until physical acceptance testing and review.