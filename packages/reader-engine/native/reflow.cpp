// Exposes KOReader's page-at-a-time reflow to JavaScript.

#include <emscripten/bind.h>
#include <emscripten/val.h>

#include <algorithm>
#include <cstring>
#include <stdexcept>
#include <vector>

extern "C" {
#include "koptreflow.h"
}

using emscripten::val;

namespace {

// Named so the generated TypeScript has real types instead of `any`.
EMSCRIPTEN_DECLARE_VAL_TYPE(SourcePixels);
EMSCRIPTEN_DECLARE_VAL_TYPE(RgbaPixels);
EMSCRIPTEN_DECLARE_VAL_TYPE(PieceNumbers);

struct ReflowSettings {
    int deviceWidth;
    int deviceHeight;
    int deviceDpi;
    int wrap;
    int columns;
    int justification;
    int indent;
    int straighten;
    int whiteThreshold;
    int writingDirection;
    double margin;
    double quality;
    double contrast;
    double defectSize;
    double lineSpacing;
    double wordSpacing;
};

struct SourcePage {
    SourcePixels pixels{val::undefined()};
    int width;
    int height;
    // 1 for grayscale, 3 for RGB.
    int channels;
    // Pixels per PDF point, and the point at the image's top left corner.
    double zoom;
    double originX;
    double originY;
};

struct ReflowedPage {
    int width;
    int height;
    // RGBA, ready for ImageData.
    RgbaPixels pixels{val::undefined()};
    // Eight numbers per piece of the page: x, y, width, height in the reflowed image, then in PDF points.
    PieceNumbers pieces{val::undefined()};
};

constexpr int NO_WHITE_THRESHOLD = 255;

void loadSource(WILLUSBITMAP& bitmap, const SourcePage& page) {
    const size_t expectedSize = static_cast<size_t>(page.width) * page.height * page.channels;
    if (page.pixels["length"].as<size_t>() != expectedSize) {
        throw std::invalid_argument("pixels doesn't match the page's width, height and channels");
    }
    bmp_init(&bitmap);
    bitmap.width = page.width;
    bitmap.height = page.height;
    bitmap.bpp = page.channels * 8;
    bmp_alloc(&bitmap);
    for (int level = 0; level < 256; level++) {
        bitmap.red[level] = bitmap.green[level] = bitmap.blue[level] = level;
    }
    val(emscripten::typed_memory_view(expectedSize, bitmap.data)).call<void>("set", page.pixels);
}

struct RowRange {
    int start;
    int end;
};

bool isBlankRow(WILLUSBITMAP& bitmap, int row) {
    const unsigned char* start = bmp_rowptr_from_top(&bitmap, row);
    const unsigned char* end = start + static_cast<size_t>(bitmap.width) * (bitmap.bpp / 8);
    return std::all_of(start, end, [](unsigned char level) { return level == 255; });
}

// k2pdfopt adds space above and below even with no margin, which would leave gaps between pages in a scroll.
RowRange findContentRows(WILLUSBITMAP& bitmap) {
    int start = 0;
    int end = bitmap.height;
    while (start < end && isBlankRow(bitmap, start)) start++;
    while (end > start && isBlankRow(bitmap, end - 1)) end--;
    return {start, end};
}

RgbaPixels copyAsRgba(WILLUSBITMAP& bitmap, RowRange rows) {
    const int height = rows.end - rows.start;
    std::vector<unsigned char> rgba(static_cast<size_t>(bitmap.width) * height * 4);
    unsigned char* target = rgba.data();
    const int channels = bitmap.bpp / 8;
    for (int row = rows.start; row < rows.end; row++) {
        const unsigned char* source = bmp_rowptr_from_top(&bitmap, row);
        for (int column = 0; column < bitmap.width; column++, source += channels, target += 4) {
            target[0] = source[0];
            target[1] = source[channels == 3 ? 1 : 0];
            target[2] = source[channels == 3 ? 2 : 0];
            target[3] = 255;
        }
    }
    // A view into WASM memory goes stale when memory grows, so JavaScript gets its own copy.
    return RgbaPixels(val::global("Uint8ClampedArray").new_(emscripten::typed_memory_view(rgba.size(), rgba.data())));
}

PieceNumbers copyPieces(const KOPTContext& context, const SourcePage& page, RowRange rows) {
    std::vector<float> numbers;
    numbers.reserve(static_cast<size_t>(context.rectmaps.n) * 8);
    const double sourceDpi = context.dev_dpi * context.quality;
    for (int index = 0; index < context.rectmaps.n; index++) {
        const WRECTMAP& piece = context.rectmaps.wrectmap[index];
        const double pointsPerPixelX = sourceDpi / piece.srcdpiw / page.zoom;
        const double pointsPerPixelY = sourceDpi / piece.srcdpih / page.zoom;
        numbers.insert(numbers.end(), {
            static_cast<float>(piece.coords[1].x),
            static_cast<float>(piece.coords[1].y - rows.start),
            static_cast<float>(piece.coords[2].x),
            static_cast<float>(piece.coords[2].y),
            static_cast<float>(piece.coords[0].x * pointsPerPixelX + page.originX),
            static_cast<float>(piece.coords[0].y * pointsPerPixelY + page.originY),
            static_cast<float>(piece.coords[2].x * pointsPerPixelX),
            static_cast<float>(piece.coords[2].y * pointsPerPixelY),
        });
    }
    return PieceNumbers(val::global("Float32Array").new_(emscripten::typed_memory_view(numbers.size(), numbers.data())));
}

ReflowedPage reflow(const SourcePage& page, const ReflowSettings& settings) {
    KOPTContext context;
    std::memset(&context, 0, sizeof context);
    wrectmaps_init(&context.rectmaps);
    bmp_init(&context.dst);
    loadSource(context.src, page);

    context.dev_width = settings.deviceWidth;
    context.dev_height = settings.deviceHeight;
    context.dev_dpi = settings.deviceDpi;
    context.trim = 1;
    context.wrap = settings.wrap;
    context.columns = settings.columns;
    context.justification = settings.justification;
    context.indent = settings.indent;
    context.straighten = settings.straighten;
    context.writing_direction = settings.writingDirection;
    context.margin = settings.margin;
    context.quality = settings.quality;
    context.contrast = settings.contrast;
    context.defect_size = settings.defectSize;
    context.line_spacing = settings.lineSpacing;
    context.word_spacing = settings.wordSpacing;
    context.zoom = page.zoom;
    const bool hasWhiteThreshold = settings.whiteThreshold != NO_WHITE_THRESHOLD;
    context.white_threshold = hasWhiteThreshold ? settings.whiteThreshold : -1;
    context.paint_white_threshold = hasWhiteThreshold ? 1 : 0;

    k2pdfopt_reflow_bmp(&context);

    const RowRange rows = findContentRows(context.dst);
    ReflowedPage result{
        context.dst.width,
        rows.end - rows.start,
        copyAsRgba(context.dst, rows),
        copyPieces(context, page, rows),
    };
    bmp_free(&context.dst);
    wrectmaps_free(&context.rectmaps);
    boxaDestroy(&context.rboxa);
    boxaDestroy(&context.nboxa);
    numaDestroy(&context.rnai);
    numaDestroy(&context.nnai);
    return result;
}

}  // namespace

EMSCRIPTEN_BINDINGS(reflow) {
    emscripten::register_type<SourcePixels>("Uint8Array | Uint8ClampedArray");
    emscripten::register_type<RgbaPixels>("Uint8ClampedArray<ArrayBuffer>");
    emscripten::register_type<PieceNumbers>("Float32Array<ArrayBuffer>");
    emscripten::value_object<ReflowSettings>("ReflowSettings")
        .field("deviceWidth", &ReflowSettings::deviceWidth)
        .field("deviceHeight", &ReflowSettings::deviceHeight)
        .field("deviceDpi", &ReflowSettings::deviceDpi)
        .field("wrap", &ReflowSettings::wrap)
        .field("columns", &ReflowSettings::columns)
        .field("justification", &ReflowSettings::justification)
        .field("indent", &ReflowSettings::indent)
        .field("straighten", &ReflowSettings::straighten)
        .field("whiteThreshold", &ReflowSettings::whiteThreshold)
        .field("writingDirection", &ReflowSettings::writingDirection)
        .field("margin", &ReflowSettings::margin)
        .field("quality", &ReflowSettings::quality)
        .field("contrast", &ReflowSettings::contrast)
        .field("defectSize", &ReflowSettings::defectSize)
        .field("lineSpacing", &ReflowSettings::lineSpacing)
        .field("wordSpacing", &ReflowSettings::wordSpacing);
    emscripten::value_object<SourcePage>("SourcePage")
        .field("pixels", &SourcePage::pixels)
        .field("width", &SourcePage::width)
        .field("height", &SourcePage::height)
        .field("channels", &SourcePage::channels)
        .field("zoom", &SourcePage::zoom)
        .field("originX", &SourcePage::originX)
        .field("originY", &SourcePage::originY);
    emscripten::value_object<ReflowedPage>("ReflowedPage")
        .field("width", &ReflowedPage::width)
        .field("height", &ReflowedPage::height)
        .field("pixels", &ReflowedPage::pixels)
        .field("pieces", &ReflowedPage::pieces);
    emscripten::function("reflow", &reflow);
}
