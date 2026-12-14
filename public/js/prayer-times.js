(function () {
    'use strict';

    // Проверка, что библиотека загрузилась
    if (typeof adhan === 'undefined') {
        console.error('adhan не загружен. Проверьте js/adhan.umd.min.js');
        return;
    }

    // Координаты Верхней Террасы (Ульяновск)
    const LAT = 54.3178;
    const LNG = 48.4021;
    const TIMEZONE = 'Europe/Ulyanovsk';

    function updatePrayerTimes() {
        try {
            const coordinates = new adhan.Coordinates(LAT, LNG);
            const params = adhan.CalculationMethod.MuslimWorldLeague();
            params.madhab = adhan.Madhab.Hanafi;

            const prayerTimes = new adhan.PrayerTimes(coordinates, new Date(), params);

            const fmt = (d) =>
                d.toLocaleTimeString('ru-RU', {
                    timeZone: TIMEZONE,
                    hour: '2-digit',
                    minute: '2-digit',
                });

            const times = {
                fajr:    fmt(prayerTimes.fajr),
                dhuhr:    fmt(prayerTimes.dhuhr),
                asr:     fmt(prayerTimes.asr),
                maghrib: fmt(prayerTimes.maghrib),
                isha:    fmt(prayerTimes.isha),
            };

            Object.keys(times).forEach((id) => {
                const el = document.getElementById(id);
                if (el) el.textContent = times[id];
            });

            console.log('Время намаза:', times);
        } catch (err) {
            console.error('Ошибка расчёта времени намаза:', err);
        }
    }

    updatePrayerTimes();
    // Пересчёт каждые 12 часов (на смену даты)
    setInterval(updatePrayerTimes, 12 * 60 * 60 * 1000);
    // Пересчёт при возврате на вкладку
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) updatePrayerTimes();
    });
})();
