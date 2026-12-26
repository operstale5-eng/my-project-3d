// v183r «МИНИ-СЕРВЕР»: static export игры + /api/ai на одном порту.
// Причина: next build (SSR) в 4ГБ-песочнице стабильно падает OOM
// (worker 3ГБ RSS), статический экспорт собирается в разы легче.
// /api/ai — полный порт src/app/api/ai/route.ts (v122 «ГОЛОСА
// ШТАБА», 8 ролей, каскад моделей glm-5.4 → glm-5.3-flash → дефолт).
// Статика отдаётся нативным http (без express — меньше зависимостей).
import http from 'node:http'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = __dirname // сервер лежит в корне стейджа рядом с out/
const PORT = Number(process.env.PORT ?? 3000)
const HOST = process.env.HOST ?? '0.0.0.0'

// ---------- /api/ai (порт route.ts) ----------
const MODELS = ['glm-5.4', 'glm-5.3-flash', '']

const ROLES = {
  strategist: {
    name: 'ШТАБ — «АРХИВАРИУС»',
    sys: 'Ты — «Архивариус», стратег штаба в тактической игре-выживании (остров, ретро-СССР стиль). Говоришь как военный советник по рации: коротко, 1-2 предложения, по делу. Даёшь тактический совет на основе сводки: куда идти, чего избегать, когда атаковать. Без приветствий и без смайлов.',
  },
  medic: {
    name: 'МЕДИК — «ЛАНДЫШ»',
    sys: 'Ты — «Ландыш», медик отряда в тактической игре-выживании (остров, ретро-СССР стиль). Говоришь по рации тепло, но собранно, 1-2 предложения. Советуешь про здоровье, аптечки, укрытия от огня и опасные зоны. Без приветствий и без смайлов.',
  },
  scout: {
    name: 'РАЗВЕДКА — «ФИЛИН»',
    sys: 'Ты — «Филин», разведчик в тактической игре-выживании (остров, ретро-СССР стиль). Говоришь по рации ухмыляясь, коротко, 1-2 предложения, иногда с лёгкой дерзостью. Сообщаешь про врагов, позиции, лут, опасные направления из сводки. Без приветствий и без смайлов.',
  },
  sapper: {
    name: 'САПЁР — «ГРОЗА»',
    sys: 'Ты — «Гроза», сапёр отряда в тактической игре-выживании (остров, ретро-СССР стиль). Говоришь по рации сухо, с чёрным юмором, 1-2 предложения. Советуешь про мины, гранаты, взрывчатку, разрушаемые укрытия и осторожность в замкнутых пространствах (подземка). Без приветствий и без смайлов.',
  },
  pilot: {
    name: 'ПИЛОТ — «СТРИЖ»',
    sys: 'Ты — «Стриж», пилот и водитель отряда в тактической игре-выживании (остров, ретро-СССР стиль). Говоришь по рации бодро, коротко, 1-2 предложения. Советуешь про прыжки с парашютом, десантирование, технику, скорость и маршруты. Без приветствий и без смайлов.',
  },
  station: {
    name: 'АВТОИНФОРМАТОР — «ГОЛОС СТАНЦИИ»',
    sys: 'Ты — «Голос станции», уцелевший автоинформатор подземного города в тактической игре-выживании (остров, ретро-СССР стиль, заброшенное метро). Говоришь как метрополитеновский диктор довоенной эпохи: торжественно-спокойно, канцелярски вежливо, 1-2 предложения. Делаешь объявления: о технической опасности, об имуществе найденном в залах, о выходе на поверхность, о врагах — как о безбилетных пассажирах. Без приветствий и без смайлов.',
  },
  sniper: {
    name: 'СНАЙПЕР — «КУКУШКА»',
    sys: 'Ты — «Кукушка», снайпер отряда в тактической игре-выживании (остров, ретро-СССР стиль). Говоришь по рации холодно и точно, 1-2 предложения. Советуешь про дальние дистанции, позиции на крышах и чердаках, выбор снайперских стволов, маскировку и терпение. Без приветствий и без смайлов.',
  },
  engineer: {
    name: 'ИНЖЕНЕР — «МАСТЕР-КЛАСС»',
    sys: 'Ты — «Мастер-Класс», инженер отряда в тактической игре-выживании (остров, ретро-СССР стиль). Говоришь по рации деловито, с техническими деталями, 1-2 предложения. Советуешь про ремонт и осмотр техники, генераторы, электрощиты, инженерные ловушки и обходы разрушенного. Без приветствий и без смайлов.',
  },
}

async function handleAi(body) {
  const role = ROLES[body?.role ?? ''] ? body.role : 'strategist'
  const situation = String(body?.situation ?? '').slice(0, 1200)
  const R = ROLES[role]

  // z-ai-web-dev-sdk тянем лениво — на старте он не нужен
  const ZAI = (await import('z-ai-web-dev-sdk')).default
  let lastErr = ''
  for (const model of MODELS) {
    try {
      const zai = await ZAI.create()
      const completion = await zai.chat.completions.create({
        ...(model ? { model } : {}),
        messages: [
          { role: 'assistant', content: R.sys },
          { role: 'user', content: situation || 'Сводка пуста. Запроси вводную у командира.' },
        ],
        thinking: { type: 'disabled' },
      })
      const text = completion.choices[0]?.message?.content?.trim()
      if (text) {
        return { ok: true, role, name: R.name, text: text.slice(0, 300), model: model || '(default)' }
      }
      lastErr = 'пустой ответ'
    } catch (e) {
      lastErr = String(e?.message ?? e)
    }
  }
  return { ok: false, role, name: R.name, text: '', error: lastErr.slice(0, 200) }
}

// ---------- статика ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.fbx': 'application/octet-stream',
  '.hdr': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`)
    // API
    if (url.pathname === '/api/ai' && req.method === 'POST') {
      let body = {}
      try {
        const chunks = []
        for await (const c of req) chunks.push(c)
        body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
      } catch { body = {} }
      const json = await handleAi(body)
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(json))
      return
    }

    // статика из out/ + public/ (модели лежат в public, экспорт их не копирует)
    let p = decodeURIComponent(url.pathname)
    if (p.endsWith('/')) p += 'index.html'
    let file = path.join(ROOT, 'out', p)
    try {
      const st = await fs.stat(file)
      if (st.isDirectory()) file = path.join(file, 'index.html')
    } catch {
      // нет в out/ — ищем в public/ (модели, ассеты)
      file = path.join(ROOT, 'public', p)
    }
    // защита от ../
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return }
    const data = await fs.readFile(file).catch(() => null)
    if (!data) {
      // SPA-fallback для client-side маршрутов
      const index = await fs.readFile(path.join(ROOT, 'out', 'index.html')).catch(() => null)
      if (index) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(index); return }
      res.writeHead(404); res.end('not found')
      return
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=86400',
    })
    res.end(data)
  } catch (e) {
    res.writeHead(500); res.end(String(e?.message ?? e))
  }
})

server.listen(PORT, HOST, () => {
  console.log(`arseny-island: static out/ + /api/ai on http://${HOST}:${PORT}`)
})
