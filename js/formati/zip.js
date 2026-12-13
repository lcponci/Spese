// Crea un file .zip (senza compressione) da file di testo: serve per l'Excel (.xlsx) e per scaricare tutti i dati.

const TABELLA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABELLA[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

// files: [{ nome, testo }] → Uint8Array
export function creaZipByte(files) {
  const enc = new TextEncoder();
  const parti = [], centrale = [];
  let offset = 0;
  const d = new Date();
  const ora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const data = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const nome = enc.encode(f.nome), dati = typeof f.testo === 'string' ? enc.encode(f.testo) : f.testo, crc = crc32(dati);
    const loc = new DataView(new ArrayBuffer(30));
    loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true); loc.setUint16(8, 0, true);
    loc.setUint16(10, ora, true); loc.setUint16(12, data, true); loc.setUint32(14, crc, true);
    loc.setUint32(18, dati.length, true); loc.setUint32(22, dati.length, true); loc.setUint16(26, nome.length, true); loc.setUint16(28, 0, true);
    parti.push(new Uint8Array(loc.buffer), nome, dati);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true);
    cen.setUint16(12, ora, true); cen.setUint16(14, data, true); cen.setUint32(16, crc, true); cen.setUint32(20, dati.length, true); cen.setUint32(24, dati.length, true);
    cen.setUint16(28, nome.length, true); cen.setUint32(42, offset, true);
    centrale.push(new Uint8Array(cen.buffer), nome);
    offset += 30 + nome.length + dati.length;
  }
  const dimC = centrale.reduce((s, x) => s + x.length, 0);
  const fine = new DataView(new ArrayBuffer(22));
  fine.setUint32(0, 0x06054b50, true); fine.setUint16(8, files.length, true); fine.setUint16(10, files.length, true);
  fine.setUint32(12, dimC, true); fine.setUint32(16, offset, true);
  const tutti = [...parti, ...centrale, new Uint8Array(fine.buffer)];
  const out = new Uint8Array(tutti.reduce((s, x) => s + x.length, 0));
  let p = 0;
  for (const x of tutti) { out.set(x, p); p += x.length; }
  return out;
}

export const creaZipBinario = (files, tipo = 'application/zip') => new Blob([creaZipByte(files)], { type: tipo });

export function scarica(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
