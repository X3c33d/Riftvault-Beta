# RiftVault changelog

## 0.2.0-beta — Phase 1 implementation (unreleased, development branch)

- Added client-only artwork fingerprinting (vision.js) using a 64-bit difference hash and 4×4 RGB region descriptors. Artwork images are discarded after hashing; metadata and descriptors are stored locally.
- Added continuous camera scanning with three-frame consensus, same-card suppression until removal, and explicit Next-copy override.
- Added automatic collection entry for high-confidence, unambiguous artwork matches; unmatched and ambiguous images are never automatically added.
- Added scanner correction fields for name, set and collector number, photo import and optional Tesseract.js OCR fallback.
- Added scanner Undo with last-scan snapshot safety: subsequent unrelated changes prevent destructive undo.
- Added artwork reference deletion without touching collection entries; fixed confirmation-function shadowing found by the browser integration test.
- Added offline local card metadata and artwork reference enrollment/import. Included one user-specified acceptance fixture: Twilight Shroud — Vendetta 031 (no artwork bundled).
- Preserved and extended the original riftvault-v1 JSON collection format; added catalog and artwork fingerprint arrays as optional fields included in backups.
- Kept all v0.1 collection, decks, manual pricing, external lookup, backup and legacy OCR functions; validated manual price input and incoming backup catalogs.
- Added Node tests covering vision matching, duplicate gate, safe storage transactions, and browser scanner controls. Added GitHub Actions CI.
- Updated progressive web app's service-worker asset cache without touching local collection data.

## 0.1.0 — original baseline

- Local inventory, quantities, manual market prices and valuation snapshots; saved decks and comparison; backup and restore; OpenRift search adapter; experimental OCR.