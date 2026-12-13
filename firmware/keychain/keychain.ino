// ESP32-C3 photo keychain: main sketch.
// Arduino IDE opens every .ino in this folder as a tab and joins them in this order:
// keychain.ino first, then the other tabs alphabetically.
// page_gz.h is generated from ../../web by tools/build.py. Do not edit it by hand.

#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7789.h>

#define TFT_SCLK 4
#define TFT_MOSI 6
#define TFT_CS   7
#define TFT_DC   5
#define TFT_RST  10
#define TFT_BLK  3


#include "qr_code.h"
#include "page_gz.h"

// Wi-Fi passwords are made from the board's MAC address plus this salt.
// Copy secrets.example.h to secrets.h and change the salt (secrets.h is not committed).
#if __has_include("secrets.h")
#include "secrets.h"
#else
#include "secrets.example.h"
#endif

const char* IMG_PATH = "/current.bin";
const char* TMP_PATH = "/upload.tmp";
const char* BAK_PATH = "/backup.bin";
const size_t IMG_BYTES = 240 * 240 * 2;
const uint32_t STARTUP_QR_MS = 5000;
const uint32_t NO_PHONE_MS = 3UL * 60UL * 1000UL;
const uint32_t IDLE_MS = 10UL * 60UL * 1000UL;
const int MAX_PHONES = 2;
const int WIFI_NAME_MAX = 20;
const int QR_MIN_BRIGHTNESS = 40;

Adafruit_ST7789 tft(TFT_CS, TFT_DC, TFT_RST);
WebServer server(80);
DNSServer dns;
Preferences prefs;
IPAddress apIP(192, 168, 4, 1);

String code, password, namePrefix, ssid, pendingName;
int brightness = 100;
int shownLevel = 0;
bool settingsOk = false;
bool hasImage = false;
bool sleeping = false;
bool showingQR = false;
uint32_t qrUntil = 0;
uint32_t noPhoneSince = 0;
uint32_t lastActivity = 0;
int lastStations = 0;
File upFile;
bool uploadOk = false;
bool writeFailed = false;
static uint8_t upBuf[4096];
size_t upLen = 0;
uint32_t upStartMs = 0;
uint32_t upRecvMs = 0;
static uint16_t imgRows[240 * 8];
RTC_NOINIT_ATTR uint32_t wifiRetryMagic;
RTC_NOINIT_ATTR uint32_t wifiRestarts;
String serialLine;
uint32_t lastSerialChar = 0;


void logln(const String& s) {
  Serial.print("[keychain] ");
  Serial.println(s);
}

void markActivity() { lastActivity = millis(); }

bool olderThan(uint32_t since, uint32_t ms) { return (int32_t)(millis() - since) > (int32_t)ms; }

// Turns Wi-Fi off and drops the CPU clock. The image stays on screen until RESET.
void goToSleep(const char* why) {
  logln(String(why) + ": Wi-Fi off, image stays on. Press RESET to edit again. USB serial may disconnect now.");
  Serial.flush();
  delay(100);
  server.stop();
  dns.stop();
  WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_OFF);
  sleeping = true;
  setCpuFrequencyMhz(10);
  setBacklight(brightness);
}

// Starts the access point (retries, then restarts up to 2 times), DNS captive portal and web routes.
void startWifi() {
  if (wifiRetryMagic != 0x4B435752UL) { wifiRetryMagic = 0x4B435752UL; wifiRestarts = 0; }
  WiFi.mode(WIFI_AP);
  makeIdentity();
  WiFi.softAPConfig(apIP, apIP, IPAddress(255, 255, 255, 0));
  bool apOk = WiFi.softAP(ssid.c_str(), password.c_str(), 1, 0, MAX_PHONES);
  for (int tries = 1; !apOk && tries < 3; tries++) {
    logln("WARNING: Wi-Fi did not start, trying again (" + String(tries) + " of 2)");
    WiFi.mode(WIFI_OFF);
    delay(500);
    WiFi.mode(WIFI_AP);
    WiFi.softAPConfig(apIP, apIP, IPAddress(255, 255, 255, 0));
    apOk = WiFi.softAP(ssid.c_str(), password.c_str(), 1, 0, MAX_PHONES);
  }
  if (!apOk) {
    if (wifiRestarts < 2) {
      wifiRestarts++;
      logln("ERROR: Wi-Fi could not start, restarting the keychain (" + String(wifiRestarts) + " of 2)");
      delay(1000);
      ESP.restart();
      return;
    }
    wifiRestarts = 0;
    logln("ERROR: Wi-Fi still could not start after restarting. The image stays on, but editing is unavailable. Check the board and antenna.");
  } else {
    wifiRestarts = 0;
  }
  WiFi.setTxPower(WIFI_POWER_8_5dBm);
  logln("Wi-Fi on: " + ssid + "   password " + password + "   page http://192.168.4.1   (max " + String(MAX_PHONES) + " phones)");

  dns.start(53, "*", apIP);
  server.on("/", HTTP_GET, handleRoot);
  server.on("/ping", HTTP_GET, handlePing);
  server.on("/settings", HTTP_GET, handleSettings);
  server.on("/status", HTTP_GET, handleStatus);
  server.on("/current.bin", HTTP_GET, handleCurrent);
  server.on("/brightness", HTTP_POST, handleBrightness);
  server.on("/name", HTTP_POST, handleName);
  server.on("/restart", HTTP_POST, handleRestart);
  server.on("/reset", HTTP_POST, handleReset);
  server.on("/upload", HTTP_POST, handleUploadDone, handleUpload);
  server.onNotFound(handleRedirect);
  server.begin();
}

void setup() {
  Serial.begin(115200);
  delay(300);
  logln("Starting up");
#ifdef USING_EXAMPLE_SECRETS
  logln("WARNING: using the example password salt. Copy secrets.example.h to secrets.h and change it");
#endif

  if (!ledcAttach(TFT_BLK, 5000, 8)) logln("WARNING: backlight dimming unavailable");
  setBacklight(0);

  SPI.begin(TFT_SCLK, -1, TFT_MOSI, TFT_CS);
  tft.init(240, 240);
  tft.setSPISpeed(40000000);
  tft.setRotation(0);
  tft.fillScreen(ST77XX_BLACK);
  logln("Display ready (if the screen stays black, check VCC, GND, SCL, SDA and BLK)");

  bool fsOk = LittleFS.begin(false);
  if (!fsOk) {
    logln("Storage is new or unreadable: formatting it (any old image could not be read anyway)");
    fsOk = LittleFS.begin(true);
  }
  if (!fsOk) {
    logln("ERROR: storage failed to start. Check the Partition Scheme includes a filesystem (SPIFFS) part");
  } else {
    if (LittleFS.exists(TMP_PATH)) LittleFS.remove(TMP_PATH);
    if (LittleFS.exists(BAK_PATH)) {
      if (!LittleFS.exists(IMG_PATH)) {
        LittleFS.rename(BAK_PATH, IMG_PATH);
        logln("Restored the previous image after an interrupted save");
      } else {
        LittleFS.remove(BAK_PATH);
      }
    }
  }

  loadSettings();
  hasImage = imageValid();
  logln(hasImage ? "Saved image found" : "No saved image yet: QR screen stays on until one is sent");

  startWifi();
  drawQRScreen();
  fadeBacklight(qrLevel(), 300);
  if (hasImage) qrUntil = millis() + STARTUP_QR_MS;
  noPhoneSince = millis();
  lastActivity = millis();
  logln("Type help in Serial Monitor for commands");
}

void loop() {
  if (sleeping) {
    delay(1000);
    return;
  }
  dns.processNextRequest();
  server.handleClient();
  handleSerial();

  uint32_t now = millis();
  if (qrUntil && (int32_t)(now - qrUntil) >= 0) {
    qrUntil = 0;
    fadeToImage();
  }

  int st = WiFi.softAPgetStationNum();
  if (st != lastStations) {
    if (st > lastStations) {
      logln("Phone connected (" + String(st) + " of " + String(MAX_PHONES) + ")");
      markActivity();
    } else {
      logln("Phone left (" + String(st) + " still connected)");
    }
    lastStations = st;
  }
  if (st > 0) noPhoneSince = millis();

  if (hasImage && !qrUntil) {
    if (st == 0 && olderThan(noPhoneSince, NO_PHONE_MS)) goToSleep("No phone for 3 minutes");
    else if (olderThan(lastActivity, IDLE_MS)) goToSleep("No activity for 10 minutes");
  }
}
