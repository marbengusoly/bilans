// Prépare le logo sur l'appareil : fond blanc, marges vides retirées, taille raisonnable pour le PDF.
export async function preparerLogo(fichier) {
  let image;
  try { image = await createImageBitmap(fichier); } catch { throw new Error('Cette image ne peut pas être lue. Choisissez un fichier PNG ou JPEG.'); }
  const toile = (l, h) => { const t = document.createElement('canvas'); t.width = l; t.height = h; const c = t.getContext('2d', { willReadFrequently: true }); c.fillStyle = '#fff'; c.fillRect(0, 0, l, h); return [t, c]; };
  const e = Math.min(1, 1600 / Math.max(image.width, image.height)), L = Math.max(1, Math.round(image.width * e)), H = Math.max(1, Math.round(image.height * e));
  const [a, ca] = toile(L, H); ca.drawImage(image, 0, 0, L, H);
  const p = ca.getImageData(0, 0, L, H).data;
  let x0 = L, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const i = (y * L + x) * 4; if (Math.min(p[i], p[i + 1], p[i + 2]) < 240) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < 0) throw new Error('Ce logo est invisible sur du papier blanc. Choisissez sa version foncée ou en couleur.');
  const l = x1 - x0 + 1, h = y1 - y0 + 1, r = Math.min(1, 900 / Math.max(l, h));
  const [b, cb] = toile(Math.max(1, Math.round(l * r)), Math.max(1, Math.round(h * r)));
  cb.imageSmoothingQuality = 'high'; cb.drawImage(a, x0, y0, l, h, 0, 0, b.width, b.height);
  const blob = await new Promise(ok => b.toBlob(ok, 'image/jpeg', 0.93));
  return { octets: await blob.arrayBuffer(), l: b.width, h: b.height };
}
export async function apercu(logo) {
  const i = await createImageBitmap(new Blob([logo.octets], { type: 'image/jpeg' })), t = document.createElement('canvas');
  t.width = logo.l; t.height = logo.h; t.getContext('2d').drawImage(i, 0, 0); t.setAttribute('role', 'img'); t.setAttribute('aria-label', 'Votre logo');
  return t;
}
