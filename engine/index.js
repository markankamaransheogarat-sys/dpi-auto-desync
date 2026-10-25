const http = require('http');
const { DesyncEngine, STRATEGIES } = require('./desync');
const { AutoProber, TEST_TARGETS } = require('./probe');
const { Socks5Proxy } = require('./proxy');

const WEB_PORT = process.env.WEB_PORT || 8089;
const SOCKS_PORT = process.env.SOCKS_PORT || 10801;

const engine = new DesyncEngine('split-sni-2');
const proxy = new Socks5Proxy(SOCKS_PORT, '0.0.0.0', engine);
const prober = new AutoProber(3500);

let lastProbeResult = null;
let isProbing = false;

// HTML Dashboard for Mobile / PC
function renderDashboard() {
  const currentStrategy = engine.getStrategy();
  const strategiesList = STRATEGIES.map((s) => `
    <option value="${s.id}" ${s.id === currentStrategy.id ? 'selected' : ''}>
      ${s.name} (${s.splitOffset}B split${s.fakePacket ? ', Fake TTL' : ''}${s.disorder ? ', Reorder' : ''})
    </option>
  `).join('');

  const probeStatus = lastProbeResult
    ? `
      <div class="card result-card">
        <h3>🎯 Результат калибровки:</h3>
        <p><strong>Оптимальный профиль:</strong> <span class="badge success">${lastProbeResult.winner.name}</span></p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Стратегия</th>
                <th>Успешных тестов</th>
                <th>Средний пинг</th>
              </tr>
            </thead>
            <tbody>
              ${lastProbeResult.rankings.map(r => `
                <tr class="${r.strategy.id === lastProbeResult.winner.id ? 'highlight-row' : ''}">
                  <td>${r.strategy.name}</td>
                  <td>${r.passCount} / ${TEST_TARGETS.length}</td>
                  <td>${r.passCount > 0 ? Math.round(r.totalLatency / r.passCount) + ' мс' : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `
    : `
      <div class="card empty-card">
        <p>Калибровка еще не проводилась. Нажмите кнопку <strong>«Автокалибровка DPI»</strong> для анализа вашего провайдера (МТС, Билайн, Ростелеком, Мегафон, Дом.ру).</p>
      </div>
    `;

  return `
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>DPI Auto-Desync | 1-Click TSPU Bypass</title>
  <style>
    :root {
      --bg: #0f1117;
      --card-bg: #1a1d27;
      --accent: #10b981;
      --accent-hover: #059669;
      --text: #f3f4f6;
      --text-muted: #9ca3af;
      --border: #2e3446;
      --danger: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background: var(--bg); color: var(--text); padding: 20px 16px; min-height: 100vh; }
    .container { max-width: 680px; margin: 0 auto; }
    header { text-align: center; margin-bottom: 24px; }
    .logo-badge { display: inline-flex; align-items: center; gap: 8px; background: rgba(16, 185, 129, 0.15); color: var(--accent); padding: 6px 14px; border-radius: 9999px; font-size: 13px; font-weight: 600; margin-bottom: 12px; }
    h1 { font-size: 26px; font-weight: 800; letter-spacing: -0.5px; margin-bottom: 6px; }
    p.sub { color: var(--text-muted); font-size: 14px; line-height: 1.4; }
    .card { background: var(--card-bg); border: 1px solid var(--border); border-radius: 14px; padding: 18px; margin-bottom: 16px; }
    .btn { display: inline-flex; justify-content: center; align-items: center; width: 100%; padding: 14px; font-size: 16px; font-weight: 700; border-radius: 10px; border: none; cursor: pointer; transition: all 0.2s ease; }
    .btn-primary { background: var(--accent); color: #000; }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .config-box { margin-top: 14px; display: flex; flex-direction: column; gap: 8px; }
    label { font-size: 13px; color: var(--text-muted); }
    select { background: #12141c; color: #fff; border: 1px solid var(--border); padding: 12px; border-radius: 8px; font-size: 14px; width: 100%; outline: none; }
    .status-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.05); }
    .status-row:last-child { border-bottom: none; }
    .badge { padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; }
    .badge.success { background: rgba(16, 185, 129, 0.2); color: var(--accent); }
    .badge.info { background: rgba(59, 130, 246, 0.2); color: #60a5fa; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th, td { text-align: left; padding: 10px; border-bottom: 1px solid var(--border); }
    th { color: var(--text-muted); font-weight: 600; }
    .highlight-row { background: rgba(16, 185, 129, 0.1); font-weight: 600; }
    .guide-box { font-size: 13px; color: var(--text-muted); line-height: 1.6; }
    .guide-box code { background: #12141c; padding: 2px 6px; border-radius: 4px; color: var(--accent); font-family: monospace; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="logo-badge">🛡️ DPI-Auto-Desync Standalone Engine</div>
      <h1>Универсальный обход ТСПУ</h1>
      <p class="sub">Локальный спуфинг пакетов и TCP-фрагментация в 1 кнопку без сторонних VPN-серверов</p>
    </header>

    <div class="card">
      <div class="status-row">
        <span>Статус локального прокси:</span>
        <span class="badge success">● Работает на 0.0.0.0:${SOCKS_PORT}</span>
      </div>
      <div class="status-row">
        <span>Текущий профиль спуфинга:</span>
        <span class="badge info">${currentStrategy.name}</span>
      </div>
      <div class="status-row">
        <span>Обработано соединений:</span>
        <span>${proxy.connectionsCount}</span>
      </div>
      <div class="status-row">
        <span>Трафик без замедлений:</span>
        <span>${(proxy.bytesBypassed / 1024 / 1024).toFixed(2)} MB</span>
      </div>

      <div style="margin-top: 16px;">
        <button id="probeBtn" class="btn btn-primary" onclick="startCalibration()" ${isProbing ? 'disabled' : ''}>
          ${isProbing ? '⏳ Анализ DPI и подбор параметров...' : '⚡ Запустить автокалибровку DPI'}
        </button>
      </div>

      <form action="/api/strategy" method="POST" class="config-box">
        <label for="stratSelect">Выбрать метод вручную:</label>
        <select id="stratSelect" name="strategyId" onchange="this.form.submit()">
          ${strategiesList}
        </select>
      </form>
    </div>

    ${probeStatus}

    <div class="card">
      <h3 style="margin-bottom: 10px;">📱 Как подключить телефон (Android / iOS):</h3>
      <div class="guide-box">
        <p>1. В настройках Wi-Fi на телефоне откройте <strong>Прокси-сервер → Вручную</strong>.</p>
        <p>2. Укажите IP компьютера (например, <code>192.168.1.X</code>) и порт <code>${SOCKS_PORT}</code> (SOCKS5).</p>
        <p>3. Либо в клиентах <strong>v2rayNG / Nekobox / ByeDPI</strong> укажите локальный SOCKS5 прокси.</p>
        <p>4. Discord, YouTube и заблокированные сайты сразу заработают на полной скорости вашего интернета.</p>
      </div>
    </div>
  </div>

  <script>
    async function startCalibration() {
      const btn = document.getElementById('probeBtn');
      btn.disabled = true;
      btn.innerText = '⏳ Тестирование ТСПУ (10-15 сек)...';
      try {
        const res = await fetch('/api/calibrate', { method: 'POST' });
        if (res.ok) {
          window.location.reload();
        } else {
          alert('Ошибка при тестировании');
          btn.disabled = false;
        }
      } catch (e) {
        alert('Сетевая ошибка: ' + e.message);
        btn.disabled = false;
      }
    }
  </script>
</body>
</html>
  `;
}

// Start Web Dashboard Server
const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderDashboard());
    return;
  }

  if (req.method === 'POST' && req.url === '/api/calibrate') {
    if (isProbing) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Probing in progress' }));
    }

    isProbing = true;
    try {
      const probeRes = await prober.runAutoCalibration();
      lastProbeResult = probeRes;
      engine.setStrategy(probeRes.winner.id);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, winner: probeRes.winner.name }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    } finally {
      isProbing = false;
    }
    return;
  }

  if (req.method === 'POST' && req.url === '/api/strategy') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const strategyId = params.get('strategyId');
      if (strategyId) {
        try {
          engine.setStrategy(strategyId);
        } catch (e) {
          console.error(e);
        }
      }
      res.writeHead(302, { Location: '/' });
      res.end();
    });
    return;
  }

  if (req.method === 'GET' && req.url === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      activeStrategy: engine.getStrategy(),
      connectionsCount: proxy.connectionsCount,
      bytesBypassed: proxy.bytesBypassed,
      socksPort: SOCKS_PORT
    }));
    return;
  }

  res.writeHead(404);
  res.end('Not Found');
});

async function main() {
  await proxy.start();
  server.listen(WEB_PORT, '0.0.0.0', () => {
    console.log(`[DPI-Auto-Desync] Web Management UI running on http://localhost:${WEB_PORT}`);
  });
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Fatal engine error:', err);
    process.exit(1);
  });
}

module.exports = {
  engine,
  proxy,
  prober
};
