#pragma once
#include <stdint.h>

// Encodes text as a QR code. Returns the side length in modules, or 0 if the text is too long.
int qrEncode(const char* text);

// True if module (x, y) of the last encoded QR code is dark.
bool qrGet(int x, int y);
