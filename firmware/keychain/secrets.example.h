#pragma once

// Copy this file to secrets.h (same folder) and change the salt.
// Anyone who knows the salt can work out a keychain's Wi-Fi password from its broadcast MAC address.
#define USING_EXAMPLE_SECRETS 1
static const char PASSWORD_SALT[] = "change-me";
