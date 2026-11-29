# RiftVault Beta — v0.2 physical testing

**This is the separate beta test site.** Production remains at https://x3c33d.github.io/Riftvault/ and is not changed by development here.

## Open beta

https://x3c33d.github.io/Riftvault-Beta/

GitHub Pages must be enabled: repository **Settings → Pages → Deploy from a branch → main → /(root) → Save**.

## First card test — Twilight Shroud, Vendetta 031

1. Open the beta URL on your phone or desktop browser; select **Scanner**.
2. In **Teach RiftVault artwork locally**, enter name **Twilight Shroud**, set **Vendetta**, number **031**.
3. Choose your brighter photograph in **Reference card image** and click **Save local artwork reference**. Only the fingerprint is stored, not your image.
4. Click **Start continuous camera** and allow camera permission. Hold the physical card upright and centered.
5. Verify auto-add, duplicate protection (keep card still), **Next copy**, **Undo**, manual correction, and refresh persistence.
6. Export a backup as needed. This beta site has separate browser local storage from production, but *beta data is local to each browser/device* and is not automatically synced.

## Important limitations

Artwork matching is still based on image fingerprints, not trained ML; lighting, rotation, perspective and background differences can prevent a match. No comprehensive artwork database is included. Unknown/ambiguous cards require manual correction. Do **not** move the source code to the production site until physical Android and desktop testing is complete. This site is free and needs no account or paid API; OCR optionally downloads a free library when used.

CI runs on pull requests and commits to main using Node and Chromium.

Source: https://github.com/X3c33d/Riftvault/pull/1

## v0.2.1 staging
Experimental rectangular border detection, live similarity feedback, inline enrollment feedback. No threshold reduction. Beta now uses its own storage key because GitHub Pages project paths share an origin; old shared storage is untouched. Export old data before upgrading if needed; enroll reference again. Perspective correction and robust feature matching remain pending.
