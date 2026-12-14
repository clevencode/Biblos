/**
 * Verificação headless da UX de geração com rede lenta/instável (chat IA).
 * Cenários: 1.º byte lento, pausa a meio, queda a meio, falha e nova
 * tentativa, servidor inalcançável, aparelho offline (fila até a rede
 * voltar), ocupado com Retry-After, limite com Retry-After longo, parar.
 * Não entra no portão (precisa do servidor de dev); correr à mão:
 *   VITE_AI_STUDY=cloud npx vite --port 5173   (noutro terminal)
 *   node scripts/e2e-ai-slow-network.cjs [pasta-dos-prints] [cenário]
 * O fetch de /api/bible-study é trocado por um stream NDJSON com tempos
 * controlados; o cliente real (streaming, timers, nova tentativa) corre
 * inteiro. Imprime a linha do tempo dos estados de cada cenário.
 */
const { chromium } = require('playwright');
const S = process.argv[2] || require('node:os').tmpdir();
const only = process.argv[3];
/* Cenários de rede: o fetch de /api/bible-study é trocado por um stream
   NDJSON controlado (o cliente real corre inteiro). */
const scenarios = {
  // 1.º byte só aos 11 s, depois texto normal
  slowFirstByte: { steps: [['wait', 11000], ['delta', 'Le pardon selon Matthieu 6.14 : '], ['wait', 600], ['delta', 'Dieu pardonne à celui qui pardonne.'], ['done']] },
  // texto começa, depois a ligação pára 10 s, depois continua
  stallMidStream: { steps: [['wait', 800], ['delta', 'Première partie de la réponse, '], ['wait', 10000], ['delta', 'puis la suite arrive.'], ['done']] },
  // texto começa e a ligação cai
  dropMidStream: { steps: [['wait', 800], ['delta', 'Texte déjà reçu avant la coupure. '], ['wait', 1500], ['drop']] },
  // falha de rede antes do 1.º byte na 1.ª tentativa; a 2.ª funciona
  failThenRetry: { attempts: [{ steps: [['wait', 1500], ['reject']] }, { steps: [['wait', 700], ['delta', 'Réponse après nouvelle tentative.'], ['done']] }] },
  // servidor responde mas a rede some: todas as tentativas falham (onLine continua true)
  serverUnreachable: { attempts: [{ steps: [['wait', 1200], ['reject']] }] },
  // aparelho offline (navigator.onLine = false) ao perguntar; rede volta aos 5 s
  deviceOffline: { offlineFor: 5000, steps: [['wait', 500], ['delta', 'Réponse envoyée au retour du réseau.'], ['done']] },
  // xAI ocupado: 503 + Retry-After 2 s, depois responde
  busyRetryAfter: { attempts: [{ steps: [['http', 503, '2']] }, { steps: [['wait', 300], ['delta', 'Réponse après la surcharge.'], ['done']] }] },
  // limite: 429 + Retry-After 95 s → erro com o tempo, sem esperar sozinho
  rateLimitedLong: { attempts: [{ steps: [['http', 429, '95']] }] },
  // espera longa e o leitor carrega em « parar » aos 4 s
  stopWhileWaiting: { stopAt: 4000, steps: [['wait', 20000], ['delta', 'trop tard'], ['done']] },
  // texto a meio e « parar »
  stopMidStream: { stopAt: 3000, steps: [['wait', 800], ['delta', 'Texte partiel gardé. '], ['wait', 20000], ['done']] },
};
const init = (scenario) => {
  const realFetch = window.fetch.bind(window);
  let attempt = 0;
  window.__attempts = 0;
  window.fetch = (input, initArg) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.includes('/api/bible-study')) return realFetch(input, initArg);
    const body = JSON.parse(initArg.body);
    if (body.mode === 'summarize') return Promise.resolve(new Response(JSON.stringify({ ok: true, summary: 'résumé' }), { headers: { 'content-type': 'application/json' } }));
    const plan = scenario.attempts ? scenario.attempts[Math.min(attempt, scenario.attempts.length - 1)] : scenario;
    attempt += 1; window.__attempts = attempt;
    const signal = initArg.signal;
    const sleep = (ms) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('aborted', 'AbortError')); }, { once: true }); });
    const enc = new TextEncoder();
    return (async () => {
      // antes do 1.º byte: esperas e falhas acontecem antes da Response
      let i = 0;
      if (!navigator.onLine) throw new TypeError('Failed to fetch');
      for (; i < plan.steps.length; i++) {
        const [kind, arg, extra] = plan.steps[i];
        if (kind === 'wait') await sleep(arg);
        else if (kind === 'reject') throw new TypeError('Failed to fetch');
        else if (kind === 'http') return new Response(JSON.stringify({ ok: false, error: 'x' }), { status: arg, headers: { 'content-type': 'application/json', 'retry-after': extra } });
        else break;
      }
      const rest = plan.steps.slice(i);
      const stream = new ReadableStream({
        async start(ctrl) {
          try {
            for (const [kind, arg] of rest) {
              if (kind === 'wait') await sleep(arg);
              else if (kind === 'delta') ctrl.enqueue(enc.encode(JSON.stringify({ type: 'delta', text: arg }) + '\n'));
              else if (kind === 'done') { ctrl.enqueue(enc.encode(JSON.stringify({ type: 'done', finish: 'stop' }) + '\n')); ctrl.close(); return; }
              else if (kind === 'drop') { ctrl.error(new TypeError('network error')); return; }
            }
          } catch (e) { try { ctrl.error(e); } catch {} }
        },
      });
      return new Response(stream, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
    })();
  };
};
const snap = () => {
  const last = [...document.querySelectorAll('.ai-chat .ai-study-exchange')].at(-1);
  const txt = (sel) => last?.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 90) ?? null;
  return {
    online: navigator.onLine,
    loading: txt('.ai-study-loading'),
    status: txt('.ai-study-status'),
    answer: txt('.ai-study-answer'),
    error: txt('.ai-study-error'),
    retryBtn: !!last?.querySelector('.ai-study-error button'),
    cls: last?.className.replace('ai-study-exchange', '').trim(),
    stopBtn: !!document.querySelector('.ai-chat .ai-study-send.is-stop'),
    input: document.querySelector('.ai-chat-main input')?.value ?? null,
    attempts: window.__attempts,
  };
};
(async () => {
  const b = await chromium.launch();
  for (const [name, scenario] of Object.entries(scenarios)) {
    if (only && name !== only) continue;
    const p = await b.newPage({ viewport: { width: 360, height: 760 } });
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
    await p.addInitScript(init, scenario);
    await p.goto('http://localhost:5173');
    await p.waitForTimeout(2200);
    await p.click('.mode-tabs-hub').catch(() => {});
    await p.waitForTimeout(300);
    await p.click('.mode-tabs-item[aria-label="IA"]');
    await p.waitForTimeout(600);
    await p.fill('.ai-chat-main input', 'Que dit Jésus sur le pardon ?');
    if (scenario.offlineFor) await p.context().setOffline(true);
    await p.keyboard.press('Enter');
    const t0 = Date.now();
    if (scenario.offlineFor) setTimeout(() => p.context().setOffline(false).catch(() => {}), scenario.offlineFor);
    const log = [];
    let last = '';
    let shot = 0;
    let stopped = false;
    while (Date.now() - t0 < 16000) {
      if (scenario.stopAt && !stopped && Date.now() - t0 >= scenario.stopAt) { stopped = true; await p.click('.ai-chat .ai-study-send.is-stop').catch((e) => log.push('stop-fail ' + e.message.slice(0, 60))); log.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ⏹ parar`); }
      const s = JSON.stringify(await p.evaluate(snap));
      if (s !== last) { log.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`); last = s; if (shot < 3) await p.screenshot({ path: `${S}/slow-${name}-${shot++}.png` }); }
      await p.waitForTimeout(250);
    }
    await p.screenshot({ path: `${S}/slow-${name}-end.png` });
    const stored = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('biblos-ai-conversations-v1') || '{}')).map((c) => c.exchanges.map((e) => ({ st: e.status ?? 'done', a: e.answer?.text?.slice(0, 40) ?? null }))));
    console.log(`\n=== ${name}\n` + log.join('\n') + `\nstored: ${JSON.stringify(stored)}\nerrors: ${JSON.stringify(errs)}`);
    await p.close();
  }
  await b.close();
})();
