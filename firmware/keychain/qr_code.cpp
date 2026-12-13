// Minimal QR code encoder: byte mode, error correction level M, versions 1-6 (up to 106 bytes).
// Approach follows Project Nayuki's QR Code generator.

#include "qr_code.h"

static uint8_t qrMod[41][41];
static uint8_t qrFn[41][41];
static int qrSize = 0;
static const uint8_t QR_ECC_M[7] = {0, 10, 16, 26, 18, 24, 16};
static const uint8_t QR_BLOCKS_M[7] = {0, 1, 1, 1, 2, 2, 4};

static int qrAbs(int v) { return v < 0 ? -v : v; }
static int qrMax(int a, int b) { return a > b ? a : b; }

static int qrRawModules(int ver) {
  int r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    int na = ver / 7 + 2;
    r -= (25 * na - 10) * na - 55;
  }
  return r;
}

static void qrSetFn(int x, int y, bool dark) {
  qrMod[y][x] = dark ? 1 : 0;
  qrFn[y][x] = 1;
}

static uint8_t qrGfMul(uint8_t x, uint8_t y) {
  int z = 0;
  for (int i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >> 7) * 0x11D);
    z ^= ((y >> i) & 1) * x;
  }
  return (uint8_t)z;
}

static void qrDivisor(int deg, uint8_t* res) {
  if (deg <= 0 || deg > 30) return;
  for (int i = 0; i < deg; i++) res[i] = 0;
  res[deg - 1] = 1;
  uint8_t root = 1;
  for (int i = 0; i < deg; i++) {
    for (int j = 0; j < deg; j++) {
      res[j] = qrGfMul(res[j], root);
      if (j + 1 < deg) res[j] ^= res[j + 1];
    }
    root = qrGfMul(root, 0x02);
  }
}

static void qrRemainder(const uint8_t* data, int len, const uint8_t* div, int deg, uint8_t* out) {
  for (int i = 0; i < deg; i++) out[i] = 0;
  for (int i = 0; i < len; i++) {
    uint8_t f = data[i] ^ out[0];
    for (int j = 0; j < deg - 1; j++) out[j] = out[j + 1];
    out[deg - 1] = 0;
    for (int j = 0; j < deg; j++) out[j] ^= qrGfMul(div[j], f);
  }
}

static void qrFinder(int cx, int cy) {
  for (int dy = -4; dy <= 4; dy++) {
    for (int dx = -4; dx <= 4; dx++) {
      int d = qrMax(qrAbs(dx), qrAbs(dy));
      int x = cx + dx, y = cy + dy;
      if (x >= 0 && x < qrSize && y >= 0 && y < qrSize) qrSetFn(x, y, d != 2 && d != 4);
    }
  }
}

static void qrAlign(int cx, int cy) {
  for (int dy = -2; dy <= 2; dy++)
    for (int dx = -2; dx <= 2; dx++) qrSetFn(cx + dx, cy + dy, qrMax(qrAbs(dx), qrAbs(dy)) != 1);
}

static void qrFormat(int mask) {
  int data = mask;
  int rem = data;
  for (int i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  int bits = ((data << 10) | rem) ^ 0x5412;
  for (int i = 0; i <= 5; i++) qrSetFn(8, i, (bits >> i) & 1);
  qrSetFn(8, 7, (bits >> 6) & 1);
  qrSetFn(8, 8, (bits >> 7) & 1);
  qrSetFn(7, 8, (bits >> 8) & 1);
  for (int i = 9; i < 15; i++) qrSetFn(14 - i, 8, (bits >> i) & 1);
  for (int i = 0; i < 8; i++) qrSetFn(qrSize - 1 - i, 8, (bits >> i) & 1);
  for (int i = 8; i < 15; i++) qrSetFn(8, qrSize - 15 + i, (bits >> i) & 1);
  qrSetFn(8, qrSize - 8, true);
}

static bool qrMaskBit(int m, int x, int y) {
  switch (m) {
    case 0: return (x + y) % 2 == 0;
    case 1: return y % 2 == 0;
    case 2: return x % 3 == 0;
    case 3: return (x + y) % 3 == 0;
    case 4: return (x / 3 + y / 2) % 2 == 0;
    case 5: return x * y % 2 + x * y % 3 == 0;
    case 6: return (x * y % 2 + x * y % 3) % 2 == 0;
    default: return ((x + y) % 2 + x * y % 3) % 2 == 0;
  }
}

static void qrApplyMask(int m) {
  for (int y = 0; y < qrSize; y++)
    for (int x = 0; x < qrSize; x++)
      if (!qrFn[y][x] && qrMaskBit(m, x, y)) qrMod[y][x] ^= 1;
}

static long qrPenalty() {
  long p = 0;
  int n = qrSize;
  for (int y = 0; y < n; y++) {
    int run = 1;
    for (int x = 1; x < n; x++) {
      if (qrMod[y][x] == qrMod[y][x - 1]) { run++; if (run == 5) p += 3; else if (run > 5) p++; }
      else run = 1;
    }
  }
  for (int x = 0; x < n; x++) {
    int run = 1;
    for (int y = 1; y < n; y++) {
      if (qrMod[y][x] == qrMod[y - 1][x]) { run++; if (run == 5) p += 3; else if (run > 5) p++; }
      else run = 1;
    }
  }
  for (int y = 0; y < n - 1; y++)
    for (int x = 0; x < n - 1; x++) {
      uint8_t c = qrMod[y][x];
      if (c == qrMod[y][x + 1] && c == qrMod[y + 1][x] && c == qrMod[y + 1][x + 1]) p += 3;
    }
  int dark = 0;
  for (int y = 0; y < n; y++)
    for (int x = 0; x < n; x++) dark += qrMod[y][x];
  int total = n * n;
  int k = (qrAbs(dark * 20 - total * 10) + total - 1) / total - 1;
  p += (long)k * 10;
  return p;
}

static void qrPut(uint8_t* buf, int* bit, int val, int n) {
  for (int i = n - 1; i >= 0; i--) {
    if ((val >> i) & 1) buf[*bit >> 3] |= 0x80 >> (*bit & 7);
    (*bit)++;
  }
}

int qrEncode(const char* text) {
  int len = 0;
  while (text[len]) len++;
  int ver = 0;
  for (int v = 1; v <= 6; v++) {
    int dataCw = qrRawModules(v) / 8 - QR_ECC_M[v] * QR_BLOCKS_M[v];
    if (12 + len * 8 <= dataCw * 8) { ver = v; break; }
  }
  if (!ver) return 0;
  qrSize = ver * 4 + 17;
  for (int y = 0; y < 41; y++)
    for (int x = 0; x < 41; x++) { qrMod[y][x] = 0; qrFn[y][x] = 0; }

  int total = qrRawModules(ver) / 8;
  int eccLen = QR_ECC_M[ver];
  int nb = QR_BLOCKS_M[ver];
  int dataCw = total - eccLen * nb;

  uint8_t data[120];
  for (int i = 0; i < 120; i++) data[i] = 0;
  int bit = 0;
  qrPut(data, &bit, 0x4, 4);
  qrPut(data, &bit, len, 8);
  for (int i = 0; i < len; i++) qrPut(data, &bit, (uint8_t)text[i], 8);
  int cap = dataCw * 8;
  int term = cap - bit < 4 ? cap - bit : 4;
  bit += term;
  bit = (bit + 7) & ~7;
  for (uint8_t pad = 0xEC; bit < cap; pad ^= (0xEC ^ 0x11)) qrPut(data, &bit, pad, 8);

  int numShort = nb - total % nb;
  int shortData = total / nb - eccLen;
  uint8_t div[30];
  qrDivisor(eccLen, div);
  uint8_t ecc[4][30];
  int start[4], dlen[4];
  int off = 0;
  for (int b = 0; b < nb; b++) {
    dlen[b] = shortData + (b >= numShort ? 1 : 0);
    start[b] = off;
    qrRemainder(data + off, dlen[b], div, eccLen, ecc[b]);
    off += dlen[b];
  }
  uint8_t all[180];
  int idx = 0;
  int maxData = shortData + (numShort < nb ? 1 : 0);
  for (int i = 0; i < maxData; i++)
    for (int b = 0; b < nb; b++)
      if (i < dlen[b]) all[idx++] = data[start[b] + i];
  for (int i = 0; i < eccLen; i++)
    for (int b = 0; b < nb; b++) all[idx++] = ecc[b][i];

  for (int i = 0; i < qrSize; i++) { qrSetFn(6, i, i % 2 == 0); qrSetFn(i, 6, i % 2 == 0); }
  qrFinder(3, 3);
  qrFinder(qrSize - 4, 3);
  qrFinder(3, qrSize - 4);
  if (ver >= 2) qrAlign(qrSize - 7, qrSize - 7);
  qrFormat(0);

  int i = 0, nbits = idx * 8;
  for (int right = qrSize - 1; right >= 1; right -= 2) {
    if (right == 6) right = 5;
    for (int vert = 0; vert < qrSize; vert++) {
      for (int j = 0; j < 2; j++) {
        int x = right - j;
        bool up = ((right + 1) & 2) == 0;
        int y = up ? qrSize - 1 - vert : vert;
        if (!qrFn[y][x] && i < nbits) {
          qrMod[y][x] = (all[i >> 3] >> (7 - (i & 7))) & 1;
          i++;
        }
      }
    }
  }

  int best = 0;
  long bestP = 0x7FFFFFFF;
  for (int m = 0; m < 8; m++) {
    qrApplyMask(m);
    qrFormat(m);
    long p = qrPenalty();
    if (p < bestP) { bestP = p; best = m; }
    qrApplyMask(m);
  }
  qrApplyMask(best);
  qrFormat(best);
  return qrSize;
}

bool qrGet(int x, int y) { return qrMod[y][x] != 0; }
