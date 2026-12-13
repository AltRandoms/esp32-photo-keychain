// USB serial commands: help, info, name <new name>, restart. Used by the browser flasher too.

void printInfo() {
  logln("Wi-Fi name: " + ssid);
  if (pendingName.length()) logln("New name after restart: " + pendingName + "-" + code);
  logln("Password: " + password);
  logln("Brightness: " + String(brightness) + "%");
  logln(hasImage ? "Saved image: yes" : "Saved image: no (QR screen stays on)");
  if (sleeping) logln("Wi-Fi: off (low-power mode)");
  else logln("Wi-Fi: on, phones connected: " + String(WiFi.softAPgetStationNum()) + " of " + String(MAX_PHONES));
}

void runCommand(String cmd) {
  cmd.trim();
  if (!cmd.length()) return;
  markActivity();
  String lower = cmd;
  lower.toLowerCase();
  if (lower == "help") {
    logln("Commands: info | name <new name> | restart | help");
  } else if (lower == "info") {
    printInfo();
  } else if (lower == "restart") {
    logln("Restarting");
    delay(200);
    ESP.restart();
  } else if (lower.startsWith("name")) {
    String n = cmd.substring(4);
    n.trim();
    if (!validName(n)) logln("Name must be 1-20 letters, numbers, spaces, - or _   Example: name MyKeychain");
    else if (!saveName(n)) logln("ERROR: could not save the name");
    else {
      pendingName = (n == namePrefix) ? String("") : n;
      logln("Saved. Wi-Fi name after restart: " + n + "-" + code + "  (type restart or press RESET)");
    }
  } else {
    logln("Unknown command: " + cmd + "   (type help)");
  }
}

void handleSerial() {
  while (Serial.available()) {
    char c = Serial.read();
    lastSerialChar = millis();
    if (c == '\r' || c == '\n') {
      if (serialLine.length()) runCommand(serialLine);
      serialLine = "";
    } else if (serialLine.length() < 64) {
      serialLine += c;
    }
  }
  if (serialLine.length() && millis() - lastSerialChar > 400) {
    runCommand(serialLine);
    serialLine = "";
  }
}
