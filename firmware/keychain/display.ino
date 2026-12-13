// Backlight, QR screen and saved-image drawing.

void setBacklight(int pct) {
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  shownLevel = pct;
  uint32_t duty = (uint32_t)(pct * pct * 255 + 5000) / 10000;
  if (pct > 0 && duty == 0) duty = 1;
  ledcWrite(TFT_BLK, duty);
}

void fadeBacklight(int to, int ms) {
  int from = shownLevel;
  const int steps = 20;
  for (int i = 1; i <= steps; i++) {
    setBacklight(from + (to - from) * i / steps);
    delay(ms / steps);
  }
}

int qrLevel() { return brightness < QR_MIN_BRIGHTNESS ? QR_MIN_BRIGHTNESS : brightness; }

String qrEsc(const String& s) {
  String o;
  for (size_t i = 0; i < s.length(); i++) {
    char c = s[i];
    if (c == '\\' || c == ';' || c == ',' || c == ':' || c == '"') o += '\\';
    o += c;
  }
  return o;
}

void centerText(const String& s, int y, int size, uint16_t color) {
  tft.setTextSize(size);
  tft.setTextColor(color);
  int w = (int)s.length() * 6 * size;
  int x = (240 - w) / 2;
  if (x < 0) x = 0;
  tft.setCursor(x, y);
  tft.print(s);
}

void drawQRScreen() {
  showingQR = true;
  tft.fillScreen(ST77XX_BLACK);
  centerText("Scan to connect", 6, 2, ST77XX_WHITE);
  String payload = "WIFI:T:WPA;S:" + qrEsc(ssid) + ";P:" + qrEsc(password) + ";;";
  int n = qrEncode(payload.c_str());
  int y = 28;
  if (n > 0) {
    const int quiet = 3;
    int scale = 150 / (n + 2 * quiet);
    if (scale > 5) scale = 5;
    int box = (n + 2 * quiet) * scale;
    int x0 = (240 - box) / 2;
    tft.fillRect(x0, y, box, box, ST77XX_WHITE);
    for (int qy = 0; qy < n; qy++)
      for (int qx = 0; qx < n; qx++)
        if (qrGet(qx, qy)) tft.fillRect(x0 + (qx + quiet) * scale, y + (qy + quiet) * scale, scale, scale, ST77XX_BLACK);
    y += box + 6;
  } else {
    logln("ERROR: QR code could not be made, showing text only");
    centerText("QR unavailable", 90, 2, ST77XX_RED);
    y = 160;
  }
  centerText(ssid, y, ssid.length() <= 19 ? 2 : 1, ST77XX_CYAN);
  centerText("Password " + password, y + 20, 2, ST77XX_WHITE);
  centerText("Then open 192.168.4.1", y + 40, 1, 0x8410);
}

bool imageValid() {
  if (!LittleFS.exists(IMG_PATH)) return false;
  File f = LittleFS.open(IMG_PATH, "r");
  if (!f) return false;
  bool ok = f.size() == IMG_BYTES;
  f.close();
  if (!ok) logln("WARNING: saved image is the wrong size, ignoring it");
  return ok;
}

bool showImage() {
  File f = LittleFS.open(IMG_PATH, "r");
  if (!f) return false;
  if (f.size() != IMG_BYTES) {
    f.close();
    logln("WARNING: saved image is damaged");
    return false;
  }
  for (int y = 0; y < 240; y += 8) {
    if (f.read((uint8_t*)imgRows, sizeof(imgRows)) != sizeof(imgRows)) {
      f.close();
      logln("WARNING: saved image could not be read completely, showing the QR screen instead");
      return false;
    }
    tft.drawRGBBitmap(0, y, imgRows, 240, 8);
  }
  f.close();
  showingQR = false;
  return true;
}

void fadeToImage() {
  fadeBacklight(0, 120);
  if (showImage()) {
    fadeBacklight(brightness, 220);
  } else {
    hasImage = false;
    drawQRScreen();
    fadeBacklight(qrLevel(), 250);
  }
}
