// LS2 для Lampa 3.5.8. Подключать вместо ls.js, затем перезапустить Lampa.
(function () {
    'use strict';

    var app = window.Lampa;
    var events = app && app.Player && app.Player.listener;
    if (!events || document.getElementById('ls2-styles')) return;

    // Устанавливаем стили до первого кадра. .ad-server нужен для входа в CUB.
    var style = document.createElement('style');
    style.id = 'ls2-styles';
    style.textContent = '.ad-preroll, .ad-countdown, .ad-video-block, .ad-bot { display: none !important; }';
    document.head.appendChild(style);

    // Preroll.show записывает ad_region непосредственно перед проверкой типа
    // потока. Только на время этой проверки используем режим без преролла.
    function skipPreroll(data) {
        var original = Object.getOwnPropertyDescriptor(data, 'iptv');
        if (data.iptv || (original && (!original.configurable || !original.writable))) return;

        // Android передаёт JSON во внешний плеер ещё до события external.
        Object.defineProperty(data, 'iptv', {
            configurable: true, enumerable: false, writable: true, value: true
        });
        // Вернуть тип фильма до первого обработчика start, даже когда
        // другие плагины подписались раньше. Проверка преролла синхронна.
        var send = events.send;
        var restored = false;
        function restore() {
            if (restored) return;
            restored = true;
            if (events.send === beforePlayback) events.send = send;
            if (original) Object.defineProperty(data, 'iptv', original);
            else delete data.iptv;
        }
        function beforePlayback(type) {
            if (type === 'start' || type === 'external' || type === 'destroy') restore();
            return send.apply(this, arguments);
        }
        events.send = beforePlayback;
        // На случай ошибки в плеере до отправки события.
        setTimeout(restore, 0);
    }

    events.follow('create', function (event) {
        var data = event && event.data;
        if (!data || data.iptv || !Object.isExtensible(data)) return;
        var region = Object.getOwnPropertyDescriptor(data, 'ad_region');
        if (region && (!region.configurable || !region.writable)) return;

        // До выбора плеера и при отмене запуска тип видео остаётся исходным.
        Object.defineProperty(data, 'ad_region', {
            configurable: true,
            enumerable: region ? region.enumerable : false,
            get: function () { return region && region.value; },
            set: function (value) {
                Object.defineProperty(this, 'ad_region', {
                    configurable: true, enumerable: !region || region.enumerable, writable: true, value: value
                });
                skipPreroll(this);
            }
        });
    });

    // Баннер поверх фильма Lampa проверяет отдельным минутным таймером.
    // Фильтруем только его регистрацию во время запуска приложения.
    if (!window.appready && app.Timer && app.Listener) {
        var add = app.Timer.add;
        var addTimer = function (interval, callback) {
            if (interval === 60000 && typeof callback === 'function') {
                var source = Function.prototype.toString.call(callback);
                if (source.indexOf('.vast_banner') !== -1 && source.indexOf('.playdata(') !== -1) return;
            }
            return add.apply(this, arguments);
        };
        app.Timer.add = addTimer;
        app.Listener.follow('app', function (event) {
            if (event.type === 'ready' && app.Timer.add === addTimer) app.Timer.add = add;
        });
    }
})();
