// Emscripten's string.h declares these with a different return type than k2pdfopt's own versions.
#pragma once
#include <string.h>
#define strlwr k2pdfopt_strlwr
#define strupr k2pdfopt_strupr
