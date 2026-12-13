# ESP32 Photo Keychain

A keychain with a 1.54" color screen that shows one photo. The keychain makes its own Wi-Fi network, and a phone joins it to edit and send a new picture from the browser. No app or internet needed. Enclosure is still a WIP.

<!-- ![Demo](docs/media/demo.gif) TODO: add the hero GIF (see docs/media/README.md) -->

## Overview
- **Own Wi-Fi network**: each keychain gets a unique name and password from its MAC address, shown as a QR code on the screen.
- **Phone editor**: crop, rotate, flip, adjust (brightness, contrast, shadows, highlights, saturation, warmth), draw (brush, eraser, fill) and add text, with undo/redo and pinch zoom.
- **Load from keychain**: pull the saved picture back to the phone to keep editing.
- **Settings from the phone**: screen brightness, Wi-Fi name, factory reset.
- **Battery saving**: Wi-Fi turns off after 3 minutes with no phone or 10 minutes idle. The photo stays on.
- **Safe saving**: a failed or interrupted upload keeps the previous photo.
- **Browser flasher**: install the firmware and rename the Wi-Fi from Chrome or Edge, no Arduino IDE needed.

![How it works](docs/architecture.svg)

## Hardware
| Part | Notes |
|---|---|
| ESP32-C3 SuperMini | 4 MB flash, native USB |
| 1.54" ST7789 TFT, 240 x 240 | SPI, 8-pin header (GND, VCC, SCL, SDA, RES, DC, CS, BLK) |
| Battery | <!-- TODO: battery and charging setup --> |

| SuperMini | Display |
|---|---|
| GND | GND |
| 3V3 | VCC |
| GPIO4 | SCL |
| GPIO6 | SDA |
| GPIO10 | RES |
| GPIO5 | DC |
| GPIO7 | CS |
| GPIO3 | BLK (PWM backlight) |

![Wiring diagram](docs/wiring.svg)

## Built With
Arduino IDE · C++ · HTML/CSS/JavaScript · Arduino-ESP32 · Adafruit GFX · Adafruit ST7735 and ST7789 · ESP Web Tools · ESP32-C3 SuperMini

## Getting Started

### Option A: Browser flasher
1. Open the flasher page in Chrome or Edge on a computer (see [Publishing the flasher](#publishing-the-flasher)).
2. Plug in the keychain and click **Install**.
3. Optional: close the installer, click **Connect** and set a Wi-Fi name.

<!-- ![Flasher](docs/media/flasher.png) TODO: add screenshot -->

### Option B: Arduino IDE
1. Install the **esp32** board package by Espressif and the **Adafruit ST7735 and ST7789 Library** (it pulls in Adafruit GFX).
2. Copy `firmware/keychain/secrets.example.h` to `secrets.h` in the same folder and change the salt.
3. Open `firmware/keychain/keychain.ino`.
4. Select these board settings and upload:

| Setting | Value |
|---|---|
| Board | ESP32C3 Dev Module |
| USB CDC On Boot | Enabled |
| Partition Scheme | Default 4MB with spiffs |

`firmware/keychain_single/keychain_single.ino` is the same firmware in one file, for pasting into a new sketch. Put a `secrets.h` next to it too.

### Editing the phone page
The page lives in `web/` as normal HTML, CSS and JS. After changing it, rebuild the firmware files:
```bash
python tools/build.py
```
This regenerates `firmware/keychain/page_gz.h` and `firmware/keychain_single/keychain_single.ino`. Opening `web/index.html` directly in a browser works for layout work, but sending and settings need a keychain.

### Working in VS Code
Open the repo folder in VS Code. The tasks in `.vscode/tasks.json` run from **Terminal > Run Task**:

| Task | What it does |
|---|---|
| Build phone page into firmware | Runs `tools/build.py` (also the default build task, `Ctrl+Shift+B`) |
| Update flasher from Arduino build | Copies a fresh Arduino export into `flasher/firmware/` |
| Serve flasher locally | Serves the repo at `http://localhost:8000` for testing the flasher |

Python 3 is the only requirement for the tasks. Compiling and uploading the firmware still happens in Arduino IDE.

## Usage
1. Power the keychain. It shows a QR code with its Wi-Fi name and password.

![QR screen](docs/media/qr-screen.png)

2. Scan the QR code with the phone camera to join the network. The editor opens by itself (or go to `http://192.168.4.1`).
3. Pick a photo, edit it and tap **Send**. The keychain fades to the new picture.

![Phone editor](docs/media/editor.PNG)
4. After a restart it shows the QR code for 5 seconds, then the saved picture.
5. To edit again after Wi-Fi turned off, press **RESET** on the board.

Serial Monitor (115200 baud) accepts `help`, `info`, `name <new name>` and `restart`.

## Options

| Setting | Default | What it changes |
|---|---|---|
| `PASSWORD_SALT` (`secrets.h`) | `change-me` | Mixed into every Wi-Fi password |
| `NO_PHONE_MS` | 3 min | Wi-Fi off when no phone is connected |
| `IDLE_MS` | 10 min | Wi-Fi off with no page activity |
| `STARTUP_QR_MS` | 5 s | How long the QR code shows at startup |
| `MAX_PHONES` | 2 | Phones allowed on the network at once |
| `QR_MIN_BRIGHTNESS` | 40 % | Minimum backlight for the QR screen so it scans |
| Brightness (phone settings) | 100 % | Backlight level, kept while Wi-Fi is off |
| Wi-Fi name (phone or flasher) | `Keychain` | Prefix of the network name; the 4-character code is added |

Details on routes, image format and serial commands are in [docs/protocol.md](docs/protocol.md).

## Repository Layout
```
firmware/keychain/          multi-file Arduino sketch (open keychain.ino)
firmware/keychain_single/   same firmware as one .ino, generated
web/                        phone editor page (index.html, style.css, app.js)
flasher/                    browser flasher page and ESP Web Tools manifest
flasher/firmware/           compiled firmware parts the flasher installs
tools/build.py              gzips web/ into page_gz.h and builds the single-file sketch
tools/update_flasher.py     copies an Arduino export into flasher/firmware/
.vscode/                    VS Code tasks
docs/                       diagrams and protocol notes
```

## Publishing the flasher
`flasher/firmware/` already holds a build of the current firmware. To update it after changing the code:

1. In Arduino IDE, use **Sketch > Export Compiled Binary**. It writes the files to `build/<board>/` inside the sketch folder.
2. Copy them into the flasher (or run the **Update flasher from Arduino build** task):
```bash
python tools/update_flasher.py firmware/keychain/build/esp32.esp32.esp32c3
```
3. Commit and push, then turn on **Settings > Pages** once (deploy from the `main` branch, root folder).
4. The flasher is at `https://altrandoms.github.io/esp32-photo-keychain/flasher/`.

The flasher installs four parts (bootloader at `0x0`, partition table at `0x8000`, `boot_app0` at `0xe000`, app at `0x10000`) instead of the 4 MB merged file. That is about a quarter of the download, and reinstalling keeps the saved photo and Wi-Fi name unless you tick the erase option.

Web Serial needs https, so the page does not work when opened as a local file. For local testing run `python -m http.server` in the repo folder and open `http://localhost:8000/flasher/`.

## Notes
- **Passwords are only as private as the salt.** Anyone with the salt can work out a keychain's password from its MAC address. A published `.bin` contains the salt, so treat it as public once the flasher is online. This is fine for a photo keychain, not for anything sensitive.
- `secrets.h` is ignored by git. Without it the firmware builds with the example salt and prints a warning at startup.
- The flasher's install step uses ESP Web Tools. Its Wi-Fi name step talks to the same serial commands as Serial Monitor, so it needs this firmware already installed.
- `flasher/firmware/` is a prebuilt copy of the firmware. Rebuild and copy it again whenever the code or the salt changes.
- Tested on: ESP32-C3 SuperMini, Arduino-ESP32 core 3.3.11.

## Background
Started as a test of a single color-image upload over the keychain's own Wi-Fi. It grew into a Picsart-style editor with a sliding bottom sheet, then gained settings, Wi-Fi power saving, crash-safe saving and the browser flasher. Filters, GIFs, stickers and a battery indicator were left out on purpose to keep it simple.

## Acknowledgements
- [Arduino-ESP32](https://github.com/espressif/arduino-esp32) core by Espressif.
- [Adafruit-ST7735-Library](https://github.com/adafruit/Adafruit-ST7735-Library) and [Adafruit-GFX-Library](https://github.com/adafruit/Adafruit-GFX-Library).
- [ESP Web Tools](https://github.com/esphome/esp-web-tools) by ESPHome for the browser installer.
- [Project Nayuki QR Code generator](https://www.nayuki.io/page/qr-code-generator-library), the approach behind the built-in QR encoder.
- [Interfacing ST7789 TFT screen with an ESP32](https://www.instructables.com/Interfacing-ST7789-320x240-TFT-Screen-With-an-ESP3/) on Instructables.
- [ESP32-C3 Super Mini wireless display with ST7789](https://www.hackster.io/sherwinchiu89/esp32-c3-super-mini-wireless-display-w-tft-st7789-2-0-lcd-e7f5f1) on Hackster.

## License
MIT. See [LICENSE](LICENSE).
