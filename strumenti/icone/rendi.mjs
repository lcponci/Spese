// Crea le icone PNG dalle SVG: Edge senza finestra le disegna a 512 px, poi Windows (System.Drawing) le rimpicciolisce.
// Uso: node strumenti/icone/rendi.mjs
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const qui = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(qui, '../../icone');
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const grandi = [['monete.svg', 'icona-512.png'], ['maschera.svg', 'icona-maskable-512.png'], ['nuova.svg', 'nuova-512.png']];
for (const [svg, png] of grandi) {
  const url = 'file:///' + path.join(qui, svg).replace(/\\/g, '/');
  execFileSync(edge, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--screenshot=${path.join(out, png)}`, '--window-size=512,512', url], { stdio: 'ignore' });
  console.log(png);
}
const piccole = [['icona-512.png', 'icona-180.png', 180], ['icona-512.png', 'icona-192.png', 192], ['icona-512.png', 'icona-32.png', 32], ['nuova-512.png', 'nuova-180.png', 180], ['nuova-512.png', 'nuova-192.png', 192]];
const ps = piccole.map(([da, a, n]) => `$s=[System.Drawing.Image]::FromFile('${path.join(out, da)}'); $b=New-Object System.Drawing.Bitmap ${n},${n}; $g=[System.Drawing.Graphics]::FromImage($b); $g.InterpolationMode='HighQualityBicubic'; $g.PixelOffsetMode='HighQuality'; $g.SmoothingMode='HighQuality'; $g.DrawImage($s,0,0,${n},${n}); $b.Save('${path.join(out, a)}',[System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $b.Dispose(); $s.Dispose(); '${a}'`).join('; ');
console.log(execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Add-Type -AssemblyName System.Drawing; ' + ps]).toString().trim());
