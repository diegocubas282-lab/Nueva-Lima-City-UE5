import 'dotenv/config';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = process.cwd();
const sourcePath = path.join(root, 'src/game/missions.ts');
const outputDir = path.join(root, 'public/audio/voices');
const manifestPath = path.join(outputDir, 'manifest.json');
const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts';
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey || ''}`;

if (!apiKey) {
  console.error('Falta GEMINI_API_KEY. Configura la clave en tu entorno local; nunca la guardes en el repositorio.');
  process.exit(1);
}

const profiles = {
  DIEGO: { voice: 'Charon', style: 'Voz masculina joven-adulta, español peruano urbano de Lima, natural, sereno y decidido; actuación cinematográfica realista.' },
  DON-LUCHO: { voice: 'Orus', style: 'Voz masculina madura, español peruano limeño, cálida, cercana y de comerciante de barrio.' },
  MATEO: { voice: 'Puck', style: 'Voz masculina joven, español peruano limeño, ágil, inteligente, algo nerviosa pero natural.' },
  CHACAL: { voice: 'Fenrir', style: 'Voz masculina grave, español peruano urbano, firme y contenida, sin exagerar.' },
  VALERIA: { voice: 'Aoede', style: 'Voz femenina adulta joven, español peruano urbano, clara, segura y natural.' },
  MECANICO: { voice: 'Orus', style: 'Voz masculina adulta, español peruano limeño, tono práctico de mecánico de taller.' },
  TALLERISTA: { voice: 'Orus', style: 'Voz masculina adulta, español peruano urbano, tono trabajador y directo.' },
  VECINO: { voice: 'Puck', style: 'Voz masculina cotidiana, español peruano limeño, conversacional.' },
  VECINA: { voice: 'Aoede', style: 'Voz femenina cotidiana, español peruano limeño, conversacional.' },
  PASAJERO: { voice: 'Fenrir', style: 'Voz masculina adulta, español peruano limeño, discreta y algo preocupada.' },
  'VOZ-DEL-PILOTO': { voice: 'Charon', style: 'Voz masculina de piloto, español latino claro, tono profesional de megafonía.' },
};
const fallback = { voice: 'Zephyr', style: 'Español peruano natural, conversacional y realista, sin caricaturizar el acento.' };

const normalize = (value) => value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase().trim().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
const hashText = (value) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) { hash ^= value.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
  return (hash >>> 0).toString(16).padStart(8, '0');
};
const makeKey = (speaker, text) => `${normalize(speaker)}-${hashText(text)}`;
const makeWav = (pcm) => {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22); header.writeUInt32LE(24000, 24); header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
};
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

await mkdir(outputDir, { recursive: true });
let manifest = {};
try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')); } catch { /* primer lote */ }
const source = await readFile(sourcePath, 'utf8');
const matches = [...source.matchAll(/([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ]+):\\s*«([^»]+)»/g)];
const unique = new Map();
for (const match of matches) {
  const speaker = match[1].trim();
  const text = match[2].trim();
  const key = makeKey(speaker, text);
  if (!unique.has(key)) unique.set(key, { speaker, text, key });
}
const args = process.argv.slice(2);
const all = args.includes('--all');
const limitArg = args.find((arg) => arg.startsWith('--limit='));
const limit = all ? unique.size : Math.max(1, Number(limitArg?.split('=')[1] || 24));
const lines = [...unique.values()].slice(0, limit);
let created = 0;
for (const line of lines) {
  const fileName = `${line.key}.wav`;
  const filePath = path.join(outputDir, fileName);
  if (manifest[line.key]) continue;
  try { await access(filePath); manifest[line.key] = `/audio/voices/${fileName}`; continue; } catch { /* generar */ }
  const profile = profiles[normalize(line.speaker)] || fallback;
  const payload = {
    contents: [{ role: 'user', parts: [{ text: line.text, speechMetadata: { style: profile.style } }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        languageCode: 'es-US',
        voiceConfig: { prebuiltVoiceConfig: { voiceName: profile.voice } },
      },
    },
  };
  const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const data = await response.json();
  if (!response.ok) throw new Error(`TTS ${response.status}: ${JSON.stringify(data).slice(0, 1200)}`);
  const audioPart = data.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data);
  if (!audioPart) throw new Error(`La API no devolvió audio para: ${line.speaker} — ${line.text}`);
  const bytes = Buffer.from(audioPart.inlineData.data, 'base64');
  const wav = bytes.subarray(0, 4).toString() === 'RIFF' ? bytes : makeWav(bytes);
  await writeFile(filePath, wav);
  manifest[line.key] = `/audio/voices/${fileName}`;
  created++;
  console.log(`Generada: ${line.speaker} · ${line.text.slice(0, 72)}`);
  await delay(250);
}
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\\n');
console.log(`Lote terminado: ${created} voces nuevas; ${Object.keys(manifest).length} líneas en el manifiesto.`);
