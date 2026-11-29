/* RiftVault 0.2 — continuous artwork scanner. No remote image uploads. */
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id);
  const Vision = root.RiftVaultVision;
  const Collection = () => root.RiftVaultCollection;
  const normalize = s => String(s || '').trim().replace(/\s+/g, ' ');
  const gate = new Vision.ScanGate({ stableFrames: 3, clearFrames: 2, cooldownMs: 1400 });
  let stream = null, timer = null, busy = false, stopped = true;
  let lastImage = null, ocrWorker = null, manualEditing = false, lastCandidate = null;
  const status = s => { if ($('scan-status')) $('scan-status').textContent = s; };
  const label = card => [card.name, card.set, card.number].filter(Boolean).join(' · ');
  const records = () => Collection().references();
  const identity = Vision.identity;
  function updateCounts() {
    const refs = records();
    $('scan-library-count').textContent = Collection().catalog().length + ' catalog cards · ' + refs.length + ' artwork references';
    $('scan-undo').disabled = !Collection().canUndoScan();
    const target = $('reference-list');
    if (target && typeof target.replaceChildren === 'function') {
      target.replaceChildren();
      const displayed = new Set();
      refs.forEach(ref => {
        const key = identity(ref);
        if (displayed.has(key)) return;
        displayed.add(key);
        const row = document.createElement('article');
        const name = document.createElement('span');
        name.textContent = label(ref);
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Remove references';
        button.addEventListener('click', () => {
          if (root.confirm('Remove all saved artwork references for ' + label(ref) + '?') &&
              Collection().removeReference(ref)) {
            updateCounts();
            status('Removed artwork references for ' + label(ref) + '. Collection cards were preserved.');
          }
        });
        row.append(name, button);
        target.append(row);
      });
    }
  }
  function setCandidate(card, confidence, raw = '') {
    if (!manualEditing) {
      $('scan-name').value = card.name || '';
      $('scan-set').value = card.set || '';
      $('scan-code').value = card.number || '';
    }
    if (raw) $('scan-raw').value = raw;
    $('scan-confirm').disabled = !normalize($('scan-name').value);
    $('scan-confidence').textContent = Number.isFinite(confidence) ? Math.round(confidence * 100) + '% artwork similarity (not a calibrated probability)' : 'Manual / OCR identification';
    lastCandidate = card;
  }
  function clearCandidate() {
    manualEditing = false;
    lastCandidate = null;
    $('scan-name').value = '';
    $('scan-set').value = '';
    $('scan-code').value = '';
    $('scan-raw').value = '';
    $('scan-confidence').textContent = '';
    $('scan-confirm').disabled = true;
  }
  async function analyzeSource(source, automatic) {
    if (busy || stopped && automatic) return;
    busy = true;
    try {
      const fingerprint = await Vision.describeSource(source);
      const result = Vision.match(records(), fingerprint);
      if (!result || !result.accepted) {
        if (automatic && !result) gate.observe('');
        if (!automatic) {
          if (result) {
            setCandidate(result.card, result.confidence);
            status('Uncertain artwork match. Check the fields; nothing was added automatically.');
          } else status('No reliable artwork match. Add a reference photo or enter the card manually.');
        } else if (!records().length) status('No artwork references yet. Add a reference photo below to enable recognition.');
        else status(result ? 'Best match: '+label(result.card)+' · '+Math.round(result.confidence*100)+'% similarity; need 91%. Nothing added.' : 'No usable artwork detected. Hold one card steady.');
        return;
      }
      if (automatic) {
        if (manualEditing) return;
        const id = identity(result.card);
        if (!gate.observe(id)) {
          if (gate.locked === id) status('Already captured. Remove the card before scanning another identical copy, or tap Next copy.');
          else status('Matching ' + label(result.card) + ' — hold steady…');
          return;
        }
        if (Collection().recordScan(result.card)) {
          clearCandidate(); updateCounts();
          status('Automatically added ' + label(result.card) + '. Remove it for the next scan.');
        } else status('Could not save the scan. Export a backup and check device storage.');
      } else {
        setCandidate(result.card, result.confidence);
        status('Artwork match found. Review and tap Add to collection.');
      }
    } catch (e) {
      if (automatic) gate.observe('');
      status('Image processing unavailable: ' + e.message);
    } finally { busy = false; }
  }
  async function frame() {
    const video = $('scan-video');
    if (stopped || !stream || document.hidden || !video.videoWidth || busy) return;
    await analyzeSource(video, true);
  }
  function stop() {
    stopped = true;
    if (timer) { clearInterval(timer); timer = null; }
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if ($('scan-video')) $('scan-video').srcObject = null;
    if ($('scan-start')) $('scan-start').disabled = false;
    gate.reset();
    status('Camera stopped. Collection remains saved locally.');
  }
  async function start() {
    stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status('Camera access requires HTTPS/localhost and device permission. Photo import still works.');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      $('scan-video').srcObject = stream;
      await $('scan-video').play();
      stopped = false;
      $('scan-start').disabled = true;
      status(records().length ? 'Hold one card centered upright in the camera frame.' : 'Camera ready. Import an artwork reference to begin recognition.');
      timer = setInterval(frame, 900);
    } catch (e) {
      stop();
      status('Camera unavailable: ' + e.message + '. Try a photo or adjust browser permission.');
    }
  }
  function next() {
    gate.reset();
    clearCandidate();
    status(stream ? 'Ready for the next copy. Hold the next card steady.' : 'Ready for another photo.');
  }
  function confirmScan() {
    const card = { name: normalize($('scan-name').value), set: normalize($('scan-set').value), number: normalize($('scan-code').value) };
    if (!card.name) return status('Enter a card name before adding.');
    if (Collection().recordScan(card)) {
      gate.locked = identity(card); gate.candidate = ''; gate.frames = 0;
      clearCandidate(); updateCounts();
      status('Added ' + label(card) + '. Undo is available. Remove the card or tap Next copy.');
    } else status('Failed to save this card. Your collection was not changed.');
  }
  function undo() {
    if (Collection().undoScan()) status('Undid the most recent scanner addition.');
    else status('Undo unavailable: the collection changed or no scanner addition exists.');
    updateCounts();
  }
  function parseOCR(text) {
    const lines = String(text || '').split(/\r?\n/).map(normalize).filter(Boolean);
    const joined = lines.join(' ');
    const number = joined.match(/\b(?:VENDETTA|VEND)[- ]*0*(\d{1,3})\b/i) || joined.match(/\b0*(\d{3})\s*\/\s*\d{2,3}\b/);
    const name = lines.find(line => /twilight\s+shroud/i.test(line)) ? 'Twilight Shroud' :
      (lines.find(line => /^[a-z][a-z ',:’\-]{3,40}$/i.test(line) && !/^(unit|spell|legend|battlefield|rarity|vendetta|rare|common)$/i.test(line)) || '');
    return { name, set: /\bvendetta\b/i.test(joined) ? 'Vendetta' : '', number: number ? number[1].padStart(3, '0') : '' };
  }
  async function runOCR() {
    let source = lastImage;
    if (!source && stream && $('scan-video').videoWidth) source = $('scan-video');
    if (!source) return status('Select a photo or start the camera first.');
    if (busy) return status('Scanner is processing an image. Try again shortly.');
    busy = true;
    try {
      status('Recognizing text. OCR may require an initial internet download…');
      if (!root.Tesseract) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
          s.onload = resolve; s.onerror = () => reject(new Error('Free OCR library download failed'));
          document.head.append(s);
        });
      }
      if (!ocrWorker) ocrWorker = await root.Tesseract.createWorker('eng');
      const res = await ocrWorker.recognize(source);
      const raw = res.data.text || '';
      setCandidate(parseOCR(raw), null, raw);
      manualEditing = true; // OCR-only guesses must never be auto-added.
      status('OCR complete. Correct the card details and choose Add to collection.');
    } catch (error) { status('Optional OCR failed: ' + error.message + '. Manual correction remains available.'); }
    finally { busy = false; }
  }
  async function addReference() {
    const report = s => { status(s); if ($('ref-status')) $('ref-status').textContent=s; };
    const file = $('ref-photo').files[0];
    const card = { name: normalize($('ref-name').value), set: normalize($('ref-set').value), number: normalize($('ref-code').value) };
    if (!file || !card.name) return report('Choose a reference image and enter its correct card name.');
    try {
      const fingerprint = await Vision.describeSource(file);
      if (fingerprint.variance < 50) return report('Reference image is too uniform. Use a clear card artwork photo.');
      if (!Collection().addReference({ ...card, fingerprint })) throw new Error('Browser storage is full or unavailable');
      $('ref-photo').value = '';
      updateCounts();
      report('Saved a local artwork reference for ' + label(card) + '. Camera matching is now available.');
    } catch (error) { report('Unable to save reference: ' + error.message); }
  }
  async function importCatalog() {
    const file = $('catalog-file').files[0];
    if (!file) return;
    try {
      if (file.size > 3000000) throw new Error('Catalog file exceeds 3MB limit');
      const data = JSON.parse(await file.text());
      const count = Collection().importCatalog(Array.isArray(data) ? data : data.cards);
      if (count === false) throw new Error('Invalid catalog or device storage unavailable');
      updateCounts(); status('Imported ' + count + ' new card records to local storage.');
    } catch (error) { status('Catalog import failed: ' + error.message); }
    finally { $('catalog-file').value = ''; }
  }
  function init() {
    if (!$('scan-start')) return;
    [['scan-start', start], ['scan-stop', stop], ['scan-next', next], ['scan-confirm', confirmScan],
      ['scan-undo', undo], ['scan-ocr', runOCR], ['ref-add', addReference], ['catalog-import', importCatalog]]
      .forEach(([id, fn]) => $(id).addEventListener('click', fn));
    ['scan-name', 'scan-set', 'scan-code'].forEach(id => $(id).addEventListener('input', () => {
      manualEditing = true; $('scan-confirm').disabled = !normalize($('scan-name').value);
    }));
    $('scan-photo').addEventListener('change', async event => {
      const file = event.target.files[0];
      if (!file) return;
      lastImage = file; manualEditing = false;
      await analyzeSource(file, false);
      event.target.value = '';
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
    if (typeof MutationObserver !== 'undefined') new MutationObserver(() => {
      if ($('scan').hidden && stream) stop();
    }).observe($('scan'), { attributes: true, attributeFilter: ['hidden'] });
    updateCounts();
  }
  root.RiftVaultScanner = { start, stop, next, parseOCR, analyzeSource, gate };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);