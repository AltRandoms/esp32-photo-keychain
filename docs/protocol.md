# Protocol

How the phone page, the flasher and the keychain talk to each other.

## Wi-Fi access point

| Item | Value |
|---|---|
| Network name (SSID) | `<name>-<code>`, e.g. `Keychain-1A2B`. `<name>` defaults to `Keychain`; `<code>` is the last two MAC bytes in hex |
| Password | 8 digits: FNV-1a hash of the 6 MAC bytes followed by `PASSWORD_SALT`, modulo 100000000 |
| Address | `192.168.4.1` (DNS answers every name with this address, so phones open it as a captive portal) |
| Max phones | 2 |
| QR code on screen | `WIFI:T:WPA;S:<ssid>;P:<password>;;` (`\ ; , : "` escaped with `\`) |

## HTTP routes

| Method | Path | Body / query | Reply | Counts as activity |
|---|---|---|---|---|
| GET | `/` | | Editor page (gzip) | yes |
| GET | `/ping` | | 204 | yes |
| GET | `/status` | | 204, no-store | no (used for the online dot) |
| GET | `/settings` | | JSON: `name`, `pending`, `code`, `ssid`, `password`, `brightness`, `maxName` | yes |
| GET | `/current.bin` | | Saved image (115200 bytes) or 404 | yes |
| POST | `/upload` | multipart field `img`, exactly 115200 bytes | 200 `OK`, 400 incomplete, 500 storage error | yes |
| POST | `/brightness` | `?v=0..100`, add `&save=1` to keep it | 200 `OK` or 400 | yes |
| POST | `/name` | `?v=<name>` (1-20 letters, digits, space, `-`, `_`) | JSON `{"ok":true,"ssid":"..."}` or `{"ok":false,"error":"..."}` | yes |
| POST | `/restart` | | 200, then restarts | yes |
| POST | `/reset` | | 200, erases image and settings, restarts | yes |
| any | other paths | | 302 to `http://192.168.4.1/` | no |

The new name is saved right away but only used after a restart. Until then `/settings` reports it as `pending`.

## Image format

- 240 x 240 pixels, row by row from the top left.
- RGB565, little-endian, 2 bytes per pixel: `((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3)`.
- 115200 bytes total. Stored in LittleFS as `/current.bin`.

Saving is crash-safe: the upload goes to `/upload.tmp`, the old image is renamed to `/backup.bin`, then the new one is moved in. If power is lost in between, the backup is restored on the next boot.

## USB serial commands

115200 baud, one command per line (a line without a newline runs after 400 ms). Replies start with `[keychain] `.

| Command | What it does |
|---|---|
| `help` | Lists the commands |
| `info` | Prints `Wi-Fi name: ...`, `Password: ...`, brightness, image and Wi-Fi state |
| `name <new name>` | Saves a new Wi-Fi name. Reply starts with `Saved. Wi-Fi name after restart:` |
| `restart` | Restarts the keychain |

The flasher's Wi-Fi name step uses `info`, `name` and `restart`. If `info` gets no answer (the keychain is asleep), it pulses RTS once to restart the board and asks again.

## Timers

| Timer | Default | Constant |
|---|---|---|
| QR screen at startup (when an image is saved) | 5 s | `STARTUP_QR_MS` |
| Wi-Fi off with no phone connected | 3 min | `NO_PHONE_MS` |
| Wi-Fi off with no page activity | 10 min | `IDLE_MS` |

Wi-Fi only turns off when an image is saved. While off, the CPU runs at 10 MHz, the image and backlight stay on, and serial commands are not read. Press RESET to edit again.

## Saved settings

Preferences namespace `keychain`: `name` (string) and `bright` (int 0-100).
