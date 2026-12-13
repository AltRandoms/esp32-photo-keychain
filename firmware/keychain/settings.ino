// Saved settings (Wi-Fi name, brightness) and the Wi-Fi name/password derived from the MAC address.

bool validName(const String& n) {
  if (n.length() < 1 || (int)n.length() > WIFI_NAME_MAX) return false;
  bool any = false;
  for (size_t i = 0; i < n.length(); i++) {
    char c = n[i];
    if (isalnum((unsigned char)c) || c == '-' || c == '_') any = true;
    else if (c != ' ') return false;
  }
  return any;
}

void loadSettings() {
  namePrefix = "Keychain";
  brightness = 100;
  pendingName = "";
  settingsOk = prefs.begin("keychain", false);
  if (!settingsOk) {
    logln("WARNING: settings storage did not open, using defaults");
    return;
  }
  if (prefs.isKey("name")) {
    String n = prefs.getString("name", "");
    n.trim();
    if (validName(n)) namePrefix = n;
    else {
      logln("WARNING: saved Wi-Fi name was damaged, using the default");
      prefs.remove("name");
    }
  }
  if (prefs.isKey("bright")) {
    int b = prefs.getInt("bright", 100);
    if (b >= 0 && b <= 100) brightness = b;
    else {
      logln("WARNING: saved brightness was damaged, using 100%");
      prefs.remove("bright");
    }
  }
  logln("Settings loaded: name '" + namePrefix + "', brightness " + String(brightness) + "%");
}

bool saveName(const String& n) {
  if (!settingsOk) return false;
  return prefs.putString("name", n) > 0;
}

void saveBrightness() {
  if (settingsOk) prefs.putInt("bright", brightness);
}

void makeIdentity() {
  uint8_t mac[6];
  WiFi.softAPmacAddress(mac);
  char buf[24];
  snprintf(buf, sizeof(buf), "%02X%02X", mac[4], mac[5]);
  code = buf;
  uint32_t h = 2166136261u;
  for (int i = 0; i < 6; i++) { h ^= mac[i]; h *= 16777619u; }
  for (const char* p = PASSWORD_SALT; *p; p++) { h ^= (uint8_t)*p; h *= 16777619u; }
  snprintf(buf, sizeof(buf), "%08lu", (unsigned long)(h % 100000000UL));
  password = buf;
  ssid = namePrefix + "-" + code;
}
