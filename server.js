// 1. Подключаем библиотеки
const adhan = require('adhan');
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

// 2. Создаем приложение Express
const app = express();
const PORT = process.env.PORT || 3001;

// 3. Middleware
app.use(cors());
app.use(express.json());

// ─── Логгер ──────────────────────────────────────────────────────────
app.use((req, res, next) => {
    res.on('finish', () => {
        console.log(
            `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} → ${res.statusCode}`
        );
    });
    next();
});
// ─────────────────────────────────────────────────────────────────────

// ─── АВТОРИЗАЦИЯ ДЛЯ АДМИНКИ (HTTP Basic) ───────────────────────────
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';

if (!ADMIN_PASSWORD) {
    console.warn('⚠️  ADMIN_PASSWORD не задан. Админка отключена. Добавьте в .env:');
    console.warn('    ADMIN_USER=admin');
    console.warn('    ADMIN_PASSWORD=ваш_сложный_пароль');
}

function requireAuth(req, res, next) {
    if (!ADMIN_PASSWORD) {
        return res.status(503).type('text').send('Админка отключена: задайте ADMIN_PASSWORD в .env');
    }
    const header = req.headers.authorization || '';
    if (!header.startsWith('Basic ')) {
        res.set('WWW-Authenticate', 'Basic realm="Mosque Admin"');
        return res.status(401).type('text').send('Требуется авторизация');
    }
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const idx = decoded.indexOf(':');
    const user = idx >= 0 ? decoded.slice(0, idx) : '';
    const pass = idx >= 0 ? decoded.slice(idx + 1) : '';
    if (user === ADMIN_USER && pass === ADMIN_PASSWORD) return next();
    res.set('WWW-Authenticate', 'Basic realm="Mosque Admin"');
    return res.status(401).type('text').send('Неверные логин или пароль');
}

// ─── ХРАНИЛИЩЕ (JSON-файлы) ─────────────────────────────────────────
const DATA_DIR = path.join(__dirname, 'data');
const NEWS_FILE = path.join(DATA_DIR, 'news.json');
const HADITHS_FILE = path.join(DATA_DIR, 'hadiths.json');

const SEED_NEWS = [
    { id: 'seed-n1', date: '15 ноября 2026',
      title: 'Пятничная проповедь: о терпении и благодарности',
      text: 'В эту пятницу имам обратился к прихожанам с проповедью о важности сабра (терпения) и шукр (благодарности) в повседневной жизни.' },
    { id: 'seed-n2', date: '8 ноября 2026',
      title: 'Начало курсов по чтению Корана для детей',
      text: 'При мечети открылись бесплатные курсы по изучению арабского алфавита и чтению Корана. Занятия проходят по воскресеньям с 10:00.' },
    { id: 'seed-n3', date: '1 ноября 2026',
      title: 'Благотворительная акция для нуждающихся',
      text: 'Община мечети организовала сбор продуктов и одежды для семей, оказавшихся в трудной жизненной ситуации. Благодарим всех, кто принял участие.' },
];

const SEED_HADITHS = [
    { id: 'seed-h1', text: 'Лучший из вас тот, кто лучше всех относится к своей семье.',
      source: 'Пророк Мухаммад ﷺ (ат-Тирмизи)' },
    { id: 'seed-h2', text: 'Не уверует никто из вас по-настоящему, пока не пожелает брату своему того же, чего желает себе.',
      source: 'Пророк Мухаммад ﷺ (аль-Бухари, Муслим)' },
    { id: 'seed-h3', text: 'Тот, кто не проявляет милосердия, не будет помилован.',
      source: 'Пророк Мухаммад ﷺ (аль-Бухари)' },
];

function ensureData() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(NEWS_FILE)) fs.writeFileSync(NEWS_FILE, JSON.stringify(SEED_NEWS, null, 2));
    if (!fs.existsSync(HADITHS_FILE)) fs.writeFileSync(HADITHS_FILE, JSON.stringify(SEED_HADITHS, null, 2));
}
ensureData();

async function readJson(file) {
    const txt = await fs.promises.readFile(file, 'utf8');
    try { const d = JSON.parse(txt); return Array.isArray(d) ? d : []; } catch { return []; }
}
async function writeJson(file, data) {
    await fs.promises.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
}
function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// 4. Раздача статики
app.use(express.static(path.join(__dirname, 'public')));

// 5. Главный маршрут
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Хелпер форматирования
const fmt = (date) =>
    date.toLocaleTimeString('ru-RU', {
        timeZone: 'Europe/Ulyanovsk',
        hour: '2-digit',
        minute: '2-digit',
    });

// 6. API времени намаза
app.get('/api/prayer-times', (req, res) => {
    try {
        const coordinates = new adhan.Coordinates(54.3178, 48.4021);
        const params = adhan.CalculationMethod.MuslimWorldLeague();
        params.madhab = adhan.Madhab.Hanafi;

        const prayerTimes = new adhan.PrayerTimes(coordinates, new Date(), params);

        res.json({
            fajr:    fmt(prayerTimes.fajr),
            dhuhr:   fmt(prayerTimes.dhuhr),
            asr:     fmt(prayerTimes.asr),
            maghrib: fmt(prayerTimes.maghrib),
            isha:    fmt(prayerTimes.isha),
        });
    } catch (err) {
        console.error('Ошибка расчёта времени намаза:', err);
        res.status(500).json({ error: 'Не удалось рассчитать время намаза' });
    }
});

// ─── API: НОВОСТИ ────────────────────────────────────────────────────
app.get('/api/news', async (req, res) => {
    try {
        const news = await readJson(NEWS_FILE);
        res.json(news);
    } catch (e) {
        console.error('GET /api/news:', e);
        res.status(500).json({ error: 'Ошибка чтения новостей' });
    }
});

app.post('/api/news', requireAuth, async (req, res) => {
    try {
        const { date, title, text } = req.body || {};
        const cleanTitle = String(title || '').trim();
        const cleanText = String(text || '').trim();
        if (!cleanTitle || !cleanText) {
            return res.status(400).json({ error: 'Поля "title" и "text" обязательны' });
        }
        const news = await readJson(NEWS_FILE);
        const item = {
            id: newId(),
            date: String(date || '').trim() || new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }),
            title: cleanTitle.slice(0, 200),
            text: cleanText.slice(0, 2000),
            createdAt: new Date().toISOString(),
        };
        news.unshift(item);
        await writeJson(NEWS_FILE, news);
        res.status(201).json(item);
    } catch (e) {
        console.error('POST /api/news:', e);
        res.status(500).json({ error: 'Ошибка сохранения новости' });
    }
});

app.delete('/api/news/:id', requireAuth, async (req, res) => {
    try {
        const news = await readJson(NEWS_FILE);
        const idx = news.findIndex(n => n.id === req.params.id);
        if (idx === -1) return res.status(404).json({ error: 'Новость не найдена' });
        const [removed] = news.splice(idx, 1);
        await writeJson(NEWS_FILE, news);
        res.json(removed);
    } catch (e) {
        console.error('DELETE /api/news:', e);
        res.status(500).json({ error: 'Ошибка удаления новости' });
    }
});

// ─── API: ХАДИСЫ ─────────────────────────────────────────────────────
app.get('/api/hadiths', async (req, res) => {
    try {
        const hadiths = await readJson(HADITHS_FILE);
        res.json(hadiths);
    } catch (e) {
        console.error('GET /api/hadiths:', e);
        res.status(500).json({ error: 'Ошибка чтения хадисов' });
    }
});

app.post('/api/hadiths', requireAuth, async (req, res) => {
    try {
        const { text, source } = req.body || {};
        const cleanText = String(text || '').trim();
        const cleanSource = String(source || '').trim();
        if (!cleanText || !cleanSource) {
            return res.status(400).json({ error: 'Поля "text" и "source" обязательны' });
        }
        const hadiths = await readJson(HADITHS_FILE);
        const item = {
            id: newId(),
            text: cleanText.slice(0, 1000),
            source: cleanSource.slice(0, 200),
            createdAt: new Date().toISOString(),
        };
        hadiths.unshift(item);
        await writeJson(HADITHS_FILE, hadiths);
        res.status(201).json(item);
    } catch (e) {
        console.error('POST /api/hadiths:', e);
        res.status(500).json({ error: 'Ошибка сохранения хадиса' });
    }
});

app.delete('/api/hadiths/:id', requireAuth, async (req, res) => {
    try {
        const hadiths = await readJson(HADITHS_FILE);
        const idx = hadiths.findIndex(h => h.id === req.params.id);
        if (idx === -1) return res.status(404).json({ error: 'Хадис не найден' });
        const [removed] = hadiths.splice(idx, 1);
        await writeJson(HADITHS_FILE, hadiths);
        res.json(removed);
    } catch (e) {
        console.error('DELETE /api/hadiths:', e);
        res.status(500).json({ error: 'Ошибка удаления хадиса' });
    }
});

// ─── АДМИНКА ────────────────────────────────────────────────────────
app.get('/admin', requireAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'admin.html'));
});

// ─── ЛОВУШКА 404 — ПОСЛЕДНЯЯ ────────────────────────────────────────
app.use((req, res) => {
    console.log(`❌ 404: ${req.method} ${req.originalUrl}`);
    res.status(404).type('text').send('Not found: ' + req.originalUrl);
});

// 7. Запуск
app.listen(PORT, () => {
    console.log('✅ Сервер запущен!');
    console.log(`🌍 Сайт:    http://localhost:${PORT}`);
    console.log(`🔐 Админка:  http://localhost:${PORT}/admin`);
});
