/* RiftVault 0.2: safe scanner transactions against the original riftvault-beta-v1 key.
 * All reference descriptors and card metadata are included in the existing JSON backup.
 */
(function (root) {
  'use strict';
  const KEY = 'riftvault-beta-v1';
  const STARTER_CARDS = Object.freeze([
    { name: 'Twilight Shroud', set: 'Vendetta', number: '031' } // user-specified acceptance fixture
  ]);
  const normalize = value => String(value || '').trim().replace(/\s+/g, ' ');
  const id = card => [normalize(card.name).toLowerCase(), normalize(card.set).toLowerCase(), normalize(card.number).toLowerCase()].join('|');
  const validCard = c => !!(c && typeof c.name === 'string' && normalize(c.name) && normalize(c.name).length <= 140 &&
    (c.set == null || typeof c.set === 'string' && c.set.length <= 80) &&
    (c.number == null || typeof c.number === 'string' && c.number.length <= 40));
  let undo = null;
  function persist(before) {
    let after;
    try {
      after = JSON.stringify(state);
      localStorage.setItem(KEY, after);
    } catch (error) {
      state = JSON.parse(before);
      try { render(); } catch (_) { /* UI may be unavailable during startup */ }
      status('Cannot save locally. Export a JSON backup and check browser storage.');
      return null;
    }
    try { render(); } catch (_) { status('Saved locally. Refresh the page if the collection display is stale.'); }
    return after;
  }
  function commit(action) {
    const before = JSON.stringify(state);
    try {
      if (action() === false) { state = JSON.parse(before); return false; }
      return !!persist(before);
    } catch (_) { state = JSON.parse(before); return false; }
  }
  function catalog() {
    const entries = [...STARTER_CARDS, ...(Array.isArray(state.catalog) ? state.catalog : [])];
    return [...new Map(entries.filter(validCard).map(c => [id(c), { name: normalize(c.name), set: normalize(c.set), number: normalize(c.number) }])).values()];
  }
  function references() {
    return (Array.isArray(state.artworkRefs) ? state.artworkRefs : []).filter(ref =>
      validCard(ref) && root.RiftVaultVision && root.RiftVaultVision.validFingerprint(ref.fingerprint));
  }
  function recordScan(card) {
    if (!validCard(card)) return false;
    const before = JSON.stringify(state);
    const name = normalize(card.name), set = normalize(card.set), number = normalize(card.number);
    const variant = [set, number].filter(Boolean).join(' ');
    let existing = state.cards.find(c => normalize(c.name).toLowerCase() === name.toLowerCase() && normalize(c.variant).toLowerCase() === variant.toLowerCase());
    if (existing) {
      if (!Number.isSafeInteger(existing.qty) || existing.qty < 1 || existing.qty >= 999999) return false;
      existing.qty += 1;
    } else {
      state.cards.push({ name, variant, id: [set, number].filter(Boolean).join('-'), price: null, qty: 1 });
    }
    const after = persist(before);
    if (!after) return false;
    undo = { before, after };
    return true;
  }
  function undoScan() {
    if (!undo || JSON.stringify(state) !== undo.after) return false;
    const current = JSON.stringify(state);
    state = JSON.parse(undo.before);
    const ok = !!persist(current);
    if (ok) undo = null;
    return ok;
  }
  function canUndoScan() { return !!undo && JSON.stringify(state) === undo.after; }
  function addReference(reference) {
    if (!validCard(reference) || !root.RiftVaultVision || !root.RiftVaultVision.validFingerprint(reference.fingerprint)) return false;
    const card = { name: normalize(reference.name), set: normalize(reference.set), number: normalize(reference.number) };
    const existing = references().some(x => id(x) === id(card) && x.fingerprint.hash === reference.fingerprint.hash &&
      JSON.stringify(x.fingerprint.colors) === JSON.stringify(reference.fingerprint.colors));
    if (existing) return true;
    return commit(() => {
      if (!Array.isArray(state.artworkRefs)) state.artworkRefs = [];
      if (state.artworkRefs.length >= 15000) return false;
      state.artworkRefs.push({ ...card, fingerprint: reference.fingerprint });
      if (!catalog().some(entry => id(entry) === id(card))) {
        if (!Array.isArray(state.catalog)) state.catalog = [];
        state.catalog.push(card);
      }
    });
  }
  function importCatalog(entries) {
    if (!Array.isArray(entries) || entries.length > 15000 || !entries.every(validCard)) return false;
    const current = new Set(catalog().map(id));
    const additional = [];
    for (const c of entries) {
      const card = { name: normalize(c.name), set: normalize(c.set), number: normalize(c.number) };
      if (!current.has(id(card))) { current.add(id(card)); additional.push(card); }
    }
    if (additional.length && !commit(() => {
      if (!Array.isArray(state.catalog)) state.catalog = [];
      if (state.catalog.length + additional.length > 15000) return false;
      state.catalog.push(...additional);
    })) return false;
    return additional.length;
  }
  function removeReference(card) {
    return commit(() => {
      if (!Array.isArray(state.artworkRefs)) return false;
      state.artworkRefs = state.artworkRefs.filter(ref => id(ref) !== id(card));
    });
  }
  root.RiftVaultCollection = { catalog, references, recordScan, undoScan, canUndoScan, addReference, importCatalog, removeReference };
})(window);