// HTTP routes served to the phone. See docs/protocol.md.

String jsonStr(const String& s) {
  String o = "\"";
  for (size_t i = 0; i < s.length(); i++) {
    char c = s[i];
    if (c == '"' || c == '\\') o += '\\';
    o += c;
  }
  o += "\"";
  return o;
}

void handleRoot() {
  markActivity();
  server.sendHeader("Content-Encoding", "gzip");
  server.send_P(200, "text/html", (const char*)PAGE_GZ, PAGE_GZ_LEN);
}

void handlePing() {
  markActivity();
  server.send(204);
}

void handleStatus() {
  server.sendHeader("Cache-Control", "no-store");
  server.send(204);
}

void handleCurrent() {
  markActivity();
  if (!hasImage || !LittleFS.exists(IMG_PATH)) {
    server.send(404, "text/plain", "No image saved yet");
    return;
  }
  File f = LittleFS.open(IMG_PATH, "r");
  if (!f || f.size() != IMG_BYTES) {
    if (f) f.close();
    server.send(404, "text/plain", "No image saved yet");
    return;
  }
  server.sendHeader("Cache-Control", "no-store");
  server.streamFile(f, "application/octet-stream");
  f.close();
}

void handleSettings() {
  markActivity();
  String j = "{\"name\":" + jsonStr(namePrefix);
  j += ",\"pending\":" + jsonStr(pendingName);
  j += ",\"code\":" + jsonStr(code);
  j += ",\"ssid\":" + jsonStr(ssid);
  j += ",\"password\":" + jsonStr(password);
  j += ",\"brightness\":" + String(brightness);
  j += ",\"maxName\":" + String(WIFI_NAME_MAX) + "}";
  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "application/json", j);
}

void handleBrightness() {
  markActivity();
  if (!server.hasArg("v")) {
    server.send(400, "text/plain", "Missing brightness value");
    return;
  }
  int v = server.arg("v").toInt();
  if (v < 0 || v > 100) {
    server.send(400, "text/plain", "Brightness must be 0-100");
    return;
  }
  brightness = v;
  setBacklight(showingQR ? qrLevel() : brightness);
  if (server.hasArg("save")) {
    saveBrightness();
    logln("Brightness saved: " + String(brightness) + "%");
  }
  server.send(200, "text/plain", "OK");
}

void handleName() {
  markActivity();
  String n = server.arg("v");
  n.trim();
  if (!validName(n)) {
    server.send(400, "application/json", "{\"ok\":false,\"error\":\"Use 1-20 letters, numbers, spaces, - or _\"}");
    return;
  }
  if (!saveName(n)) {
    logln("ERROR: could not save the new Wi-Fi name");
    server.send(500, "application/json", "{\"ok\":false,\"error\":\"The keychain could not save the name\"}");
    return;
  }
  pendingName = (n == namePrefix) ? String("") : n;
  logln("New Wi-Fi name saved: " + n + "-" + code + " (applies after restart)");
  server.send(200, "application/json", "{\"ok\":true,\"ssid\":" + jsonStr(n + "-" + code) + "}");
}

void handleRestart() {
  markActivity();
  server.send(200, "text/plain", "Restarting");
  logln("Restart requested from the page");
  delay(500);
  ESP.restart();
}

void handleReset() {
  markActivity();
  if (LittleFS.exists(IMG_PATH)) LittleFS.remove(IMG_PATH);
  if (LittleFS.exists(TMP_PATH)) LittleFS.remove(TMP_PATH);
  if (LittleFS.exists(BAK_PATH)) LittleFS.remove(BAK_PATH);
  if (settingsOk) prefs.clear();
  logln("Reset everything from the page: image and settings erased, restarting");
  server.send(200, "text/plain", "Reset");
  delay(500);
  ESP.restart();
}

void flushUpload() {
  if (!upLen) return;
  if (!upFile || upFile.write(upBuf, upLen) != upLen) writeFailed = true;
  upLen = 0;
}

void handleUpload() {
  HTTPUpload& up = server.upload();
  if (up.status == UPLOAD_FILE_START) {
    markActivity();
    uploadOk = false;
    writeFailed = false;
    upLen = 0;
    upStartMs = millis();
    if (LittleFS.exists(TMP_PATH)) LittleFS.remove(TMP_PATH);
    upFile = LittleFS.open(TMP_PATH, "w");
    if (!upFile) logln("ERROR: could not open storage for the upload");
  } else if (up.status == UPLOAD_FILE_WRITE) {
    const uint8_t* p = up.buf;
    size_t n = up.currentSize;
    while (n) {
      size_t k = sizeof(upBuf) - upLen;
      if (k > n) k = n;
      memcpy(upBuf + upLen, p, k);
      upLen += k;
      p += k;
      n -= k;
      if (upLen == sizeof(upBuf)) flushUpload();
    }
  } else if (up.status == UPLOAD_FILE_END) {
    flushUpload();
    if (upFile) upFile.close();
    uploadOk = (up.totalSize == IMG_BYTES) && !writeFailed;
    upRecvMs = millis() - upStartMs;
    if (writeFailed) logln("ERROR: storage did not accept all of the image (is it full or damaged?)");
    else if (!uploadOk) logln("ERROR: upload incomplete, got " + String((unsigned)up.totalSize) + " of " + String((unsigned)IMG_BYTES) + " bytes");
  } else if (up.status == UPLOAD_FILE_ABORTED) {
    upLen = 0;
    if (upFile) upFile.close();
    if (LittleFS.exists(TMP_PATH)) LittleFS.remove(TMP_PATH);
    uploadOk = false;
    logln("ERROR: upload aborted, the connection dropped");
  }
}

void handleUploadDone() {
  markActivity();
  uint32_t t0 = millis();
  if (!uploadOk) {
    if (LittleFS.exists(TMP_PATH)) LittleFS.remove(TMP_PATH);
    server.send(400, "text/plain", "Upload incomplete, please try again");
    return;
  }
  File t = LittleFS.open(TMP_PATH, "r");
  bool sizeOk = t && t.size() == IMG_BYTES;
  if (t) t.close();
  if (!sizeOk) {
    if (LittleFS.exists(TMP_PATH)) LittleFS.remove(TMP_PATH);
    logln("ERROR: the stored upload is the wrong size, keeping the previous image");
    server.send(500, "text/plain", "The keychain could not save the image, please try again");
    return;
  }
  if (LittleFS.exists(BAK_PATH)) LittleFS.remove(BAK_PATH);
  bool hadOld = LittleFS.exists(IMG_PATH);
  if (hadOld && !LittleFS.rename(IMG_PATH, BAK_PATH)) {
    LittleFS.remove(TMP_PATH);
    logln("ERROR: could not set the previous image aside, keeping it");
    server.send(500, "text/plain", "The keychain could not save the image, please try again");
    return;
  }
  if (!LittleFS.rename(TMP_PATH, IMG_PATH)) {
    if (hadOld) LittleFS.rename(BAK_PATH, IMG_PATH);
    if (LittleFS.exists(TMP_PATH)) LittleFS.remove(TMP_PATH);
    logln("ERROR: could not save the new image, the previous one was restored");
    server.send(500, "text/plain", "The keychain could not save the image, please try again");
    return;
  }
  if (hadOld) LittleFS.remove(BAK_PATH);
  hasImage = true;
  qrUntil = 0;
  noPhoneSince = millis();
  server.send(200, "text/plain", "OK");
  uint32_t saveMs = millis() - t0;
  uint32_t t1 = millis();
  fadeToImage();
  logln("Photo saved and shown (upload " + String(upRecvMs) + " ms, save " + String(saveMs) + " ms, draw " + String(millis() - t1) + " ms)");
}

void handleRedirect() {
  server.sendHeader("Location", "http://192.168.4.1/", true);
  server.send(302, "text/plain", "");
}
