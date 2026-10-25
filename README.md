# DPI-Auto-Desync 🛡️

> **Zero-Config TSPU / DPI Bypass Standalone Engine** for Mobile (Android, iOS) & Desktop (Windows, macOS, Linux).  
> Автоматический обход блокировок ТСПУ (РКН) для Discord, YouTube, Instagram и торрент-трекеров на полной скорости провайдера без внешних VPN-серверов.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js Version](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)
[![TSPU Evasion](https://img.shields.io/badge/TSPU-Auto--Bypass-success.svg)](https://github.com/markankamaransheogarat-sys/dpi-auto-desync)

---

## 🎯 Проблема (Pain Point)
- **GoodbyeDPI** работает только на Windows с драйвером WinDivert (требует прав администратора и не работает на смартфонах).
- **ByeDPI** для Android требует ручной настройки огромного количества неочевидных параметров (размеры сплитов, смещения, комбинации `-s 1 -q 1 -e 2 -o 1+s`), в которых 95% обычных пользователей не могут разобраться.
- Блокировки операторов (МТС, Билайн, Ростелеком, Мегафон, Дом.ру, Теле2) различаются по типу установленных фильтров ТСПУ.

## 💡 Решение (Solution)
**DPI-Auto-Desync** автоматизирует весь процесс в **1 кнопку**:
1. **Автокалибровка (Auto-Probe)**: Утилита тестирует блокировки конкретно вашего провайдера серией калибровочных пакетов (Discord, YouTube googlevideo, Instagram).
2. **Подбор победной стратегии**: Автоматически выбирает эффективную комбинацию (SNI 2-byte split, Mid-SNI split, Fake SNI с Hop-Limit=3, TCP Multidisorder).
3. **Локальный SOCKS5 прокси**: Трафик обрабатывается локально на вашем устройстве или в домашней сети.
4. **100% Скорость**: Никаких удаленных серверов и VPN-шлюзов. Видео на YouTube в 4K и войс Discord работают на максимальной скорости вашего тарифа без пинга.
5. **Мобильная поддержка**: Встроенный Web UI оптимизирован под смартфоны (Android/iPhone).

---

## 🛠 Реализованные стратегии обхода

| Стратегия | Описание | Эффективность |
|---|---|---|
| `split-sni-2` | Сплит заголовка TLS ClientHello на 2 байта | ⭐⭐⭐⭐⭐ (Ростелеком, Дом.ру) |
| `split-sni-midsni` | Разрыв TCP-пакета прямо внутри расширения ServerName | ⭐⭐⭐⭐ (МТС, Билайн) |
| `fake-sni-hoplimit` | Внедрение мусорного SNI с низким TTL=3 (умирает на ТСПУ) | ⭐⭐⭐⭐⭐ (Мегафон, Теле2) |
| `multidisorder` | Отправка пакетов с перемешанной последовательностью SEQ | ⭐⭐⭐⭐ (Строгие фильтры) |
| `case-reverse-http` | Модификация регистра заголовков HTTP (`hOsT:`) | ⭐⭐⭐⭐ (HTTP блокировки) |

---

## 🚀 Быстрый старт (Quickstart)

### 1. Установка
```bash
git clone https://github.com/markankamaransheogarat-sys/dpi-auto-desync.git
cd dpi-auto-desync
npm install
```

### 2. Запуск в 1 клик
```bash
npm start
```
- **Web UI панели управления**: [http://localhost:8089](http://localhost:8089)
- **Локальный SOCKS5 порт**: `127.0.0.1:10801`

### 3. Автоматическая калибровка из консоли
```bash
node bin/cli.js --probe
```

---

## 📱 Подключение смартфона (Android / iOS)

1. Убедитесь, что телефон и компьютер подключены к одной Wi-Fi сети.
2. В настройках Wi-Fi на смартфоне выберите **Прокси → Вручную**.
3. Укажите IP-адрес компьютера (например `192.168.1.55`) и порт `10801`.
4. Готово! Все заблокированные приложения (YouTube, Discord) работают без VPN.

---

## 👤 Автор
**markankamaransheogarat-sys**  
GitHub: [@markankamaransheogarat-sys](https://github.com/markankamaransheogarat-sys)

## 📄 Лицензия
MIT License.
