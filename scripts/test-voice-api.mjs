/**
 * Proxy /api/voice (sem rede: xAI falso): validação, STT e TTS, limites,
 * erros genéricos. Uso: `npm run test:voice-api`.
 */
import assert from "node:assert/strict";
import {
  VOICE_LIMITS,
  VoiceInputError,
  baseMime,
  parseSttInput,
  parseTtsInput,
  sttText,
  voiceId,
  voiceList,
} from "../api/_lib/voice-core.mjs";
import { handleVoice, resetVoicesCache } from "../api/voice.mjs";

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

const audio = Buffer.alloc(4000, 7).toString("base64");
const env = { XAI_API_KEY: "test-key" };

function call(body, fetchImpl, headers = {}) {
  const req = {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:5173", ...headers },
    body,
    socket: { remoteAddress: `ip-${Math.random()}` },
  };
  return new Promise((resolve) => {
    const res = {
      statusCode: 0,
      headers: {},
      headersSent: false,
      writableEnded: false,
      setHeader(k, v) {
        this.headers[k.toLowerCase()] = v;
      },
      on() {},
      end(payload) {
        this.headersSent = true;
        this.writableEnded = true;
        resolve({ status: this.statusCode, headers: this.headers, payload });
      },
    };
    void handleVoice(req, res, { env, devAuthBypass: true, fetchImpl });
  });
}

await check("STT: valida áudio, formato e língua", () => {
  const input = parseSttInput({ audio, mime: "audio/webm;codecs=opus", language: "fr" });
  assert.equal(input.mime, "audio/webm");
  assert.equal(input.filename, "dictee.webm");
  assert.equal(input.audio.length, 4000);
  assert.throws(() => parseSttInput({ audio: "", mime: "audio/webm" }), VoiceInputError);
  assert.throws(() => parseSttInput({ audio: "%%%", mime: "audio/webm" }), VoiceInputError);
  assert.throws(() => parseSttInput({ audio, mime: "video/x-evil" }), VoiceInputError);
  assert.throws(() => parseSttInput({ audio, mime: "audio/webm", language: "ht" }), VoiceInputError);
  assert.throws(() => parseSttInput({ audio: Buffer.alloc(50).toString("base64"), mime: "audio/webm" }), VoiceInputError);
  const big = Buffer.alloc(VOICE_LIMITS.audioBytesMax + 1).toString("base64");
  assert.throws(() => parseSttInput({ audio: big, mime: "audio/webm" }), VoiceInputError);
  assert.equal(baseMime("audio/mp4"), "audio/mp4");
});

await check("TTS: texto limpo, com teto; língua por omissão auto", () => {
  assert.deepEqual(parseTtsInput({ text: "  Bonjour\n\n le  monde " }), {
    text: "Bonjour le monde",
    language: "auto",
    voice: null,
  });
  assert.throws(() => parseTtsInput({ text: "   " }), VoiceInputError);
  assert.throws(() => parseTtsInput({ text: "a".repeat(VOICE_LIMITS.ttsTextMax + 1) }), VoiceInputError);
  assert.equal(sttText({ text: "  Qui est   Jean ? " }), "Qui est Jean ?");
  assert.equal(sttText(null), "");
});

await check("STT: multipart com modelo e língua antes do ficheiro; devolve o texto", async () => {
  let sent;
  const r = await call({ mode: "stt", audio, mime: "audio/webm", language: "fr" }, async (url, init) => {
    sent = { url, init };
    return new Response(JSON.stringify({ text: "Qui est Jean ?", language: "fr", duration: 2.1 }), {
      status: 200,
    });
  });
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.payload), { ok: true, text: "Qui est Jean ?", language: "fr", duration: 2.1 });
  assert.equal(sent.url, "https://api.x.ai/v1/stt");
  assert.equal(sent.init.headers.Authorization, "Bearer test-key");
  const keys = [...sent.init.body.keys()];
  assert.deepEqual(keys, ["model", "language", "format", "file"]);
  assert.equal(sent.init.body.get("model"), "grok-voice-transcribe-2.0");
});

await check("TTS: pede mp3 à voz por omissão e devolve audio/mpeg", async () => {
  let sent;
  const r = await call({ mode: "tts", text: "Bonjour", language: "fr" }, async (url, init) => {
    sent = { url, body: JSON.parse(init.body) };
    return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers["content-type"], "audio/mpeg");
  assert.equal(r.payload.length, 3);
  assert.equal(sent.url, "https://api.x.ai/v1/tts");
  assert.equal(sent.body.voice_id, "eve");
  assert.equal(sent.body.language, "fr");
  assert.equal(sent.body.output_format.codec, "mp3");
});

await check("erros: modo inválido, origem estranha, xAI ocupado ou em erro (sem detalhes)", async () => {
  const never = async () => {
    throw new Error("não devia chamar o xAI");
  };
  assert.equal((await call({ mode: "chat" }, never)).status, 400);
  assert.equal((await call({ mode: "tts", text: "x" }, never, { origin: "https://evil.example" })).status, 403);
  const busy = await call({ mode: "tts", text: "Bonjour" }, async () => new Response("slow down", { status: 429 }));
  assert.equal(busy.status, 503);
  assert.equal(busy.headers["retry-after"], "3");
  const broken = await call({ mode: "tts", text: "Bonjour" }, async () => new Response("secret detail", { status: 500 }));
  assert.equal(broken.status, 502);
  assert.ok(!String(broken.payload).includes("secret"));
});

await check("voz escolhida: id validado; ausente → a do servidor", async () => {
  assert.equal(voiceId("Ara"), "ara");
  assert.equal(voiceId(undefined), null);
  assert.equal(voiceId(""), null);
  assert.throws(() => voiceId("../etc"), VoiceInputError);
  assert.throws(() => voiceId(42), VoiceInputError);
  let sent;
  const r = await call({ mode: "tts", text: "Bonjour", voice: "Rex" }, async (url, init) => {
    sent = JSON.parse(init.body);
    return new Response(new Uint8Array([1]), { status: 200 });
  });
  assert.equal(r.status, 200);
  assert.equal(sent.voice_id, "rex");
  const bad = await call({ mode: "tts", text: "Bonjour", voice: "a b" }, async () => {
    throw new Error("não devia chamar o xAI");
  });
  assert.equal(bad.status, 400);
});

await check("vozes: lista normalizada (formatos tolerados), sem repetidos, em cache", async () => {
  assert.deepEqual(
    voiceList({ voices: [{ voice_id: "Eve", name: "Eve", language: "en" }, { id: "ara" }, "eve", { id: "x y" }] }),
    [
      { id: "ara", name: "ara", language: null },
      { id: "eve", name: "Eve", language: "en" },
    ],
  );
  assert.deepEqual(voiceList(null), []);
  resetVoicesCache();
  let calls = 0;
  const upstream = async (url) => {
    calls += 1;
    assert.equal(url, "https://api.x.ai/v1/tts/voices");
    return new Response(JSON.stringify({ voices: [{ voice_id: "rex", name: "Rex" }] }), { status: 200 });
  };
  const first = await call({ mode: "voices" }, upstream);
  const second = await call({ mode: "voices" }, upstream);
  assert.deepEqual(JSON.parse(first.payload).voices, [{ id: "rex", name: "Rex", language: null }]);
  assert.deepEqual(JSON.parse(second.payload), JSON.parse(first.payload));
  assert.equal(calls, 1);
});

console.log(`TODOS OK (${passed})`);
