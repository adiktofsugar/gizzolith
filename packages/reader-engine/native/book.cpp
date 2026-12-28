// Exposes KOReader's HTML and EPUB engine to JavaScript. Setup follows KOReader's cre.cpp and credocument.lua.

#include <emscripten/bind.h>
#include <emscripten/val.h>

#include <cstdint>
#include <cstdio>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

#include "crsetup.h"
#include "lvdocview.h"
#include "lvdocviewprops.h"
#include "lvfntman.h"
#include "hyphman.h"
#include "lvstsheet.h"

using emscripten::val;

namespace {

// Named so the generated TypeScript has real types instead of `any`.
EMSCRIPTEN_DECLARE_VAL_TYPE(ArchiveBytes);
EMSCRIPTEN_DECLARE_VAL_TYPE(BookPixels);

struct BookLayout {
    int width;
    int height;
    int dpi;
    int fontSize;
    int margin;
    // Percent of the font's own line height.
    int lineSpacing;
};

constexpr const char* DOCUMENT_PATH = "/document.zip";
constexpr const char* MAIN_FONT = "Noto Serif";
constexpr const char* FALLBACK_FONT = "FreeSerif";
// One font per CSS family, in the order of css_font_family_t. The empty ones use the main font.
constexpr const char* FAMILY_FONTS = "|||||Droid Sans Mono|||";
constexpr const char* FONT_PATHS[] = {
    "/fonts/NotoSerif-Regular.ttf",    "/fonts/NotoSerif-Bold.ttf",     "/fonts/NotoSerif-Italic.ttf",
    "/fonts/NotoSerif-BoldItalic.ttf", "/fonts/DroidSansMono.ttf", "/fonts/FreeSerif.ttf",
};

void startEngine() {
    static bool isStarted = false;
    if (isStarted) return;
    isStarted = true;

    InitFontManager(lString8());
    HyphMan::initDictionaries(lString32("/data/hyph/"));
    for (const char* path : FONT_PATHS) {
        if (!fontMan->RegisterFont(lString8(path))) throw std::runtime_error(std::string("Can't load font ") + path);
    }
    fontMan->SetAsPreferredFontWithBias(lString8(MAIN_FONT), 1 + 128 * 5 + 256 * 5);
}

void writeDocument(const ArchiveBytes& contents) {
    const std::vector<uint8_t> bytes = emscripten::convertJSArrayToNumberVector<uint8_t>(contents);
    FILE* file = fopen(DOCUMENT_PATH, "wb");
    if (!file) throw std::runtime_error("Can't store the document");
    const size_t written = fwrite(bytes.data(), 1, bytes.size(), file);
    fclose(file);
    if (written != bytes.size()) throw std::runtime_error("Can't store the document");
}

class Book {
public:
    explicit Book(const ArchiveBytes& contents) {
        startEngine();
        view = std::make_unique<LVDocView>(-1, true);
        view->setViewMode(DVM_PAGES, -1);
        view->setPageHeaderInfo(0);
        view->setMinFontSize(8);
        view->setMaxFontSize(340);

        CRPropRef props = LVCreatePropsContainer();
        props->setString(PROP_FONT_FACE, MAIN_FONT);
        props->setString(PROP_FALLBACK_FONT_FACES, FALLBACK_FONT);
        props->setString(PROP_FONT_FAMILY_FACES, FAMILY_FONTS);
        props->setString(PROP_HYPHENATION_DICT, "English_US.pattern");
        props->setInt(PROP_FONT_HINTING, 2);
        props->setInt(PROP_FONT_KERNING, 3);
        for (const char* direction : {"zoomin", "zoomout"}) {
            for (const char* placement : {"inline", "block"}) {
                const std::string prefix = std::string("crengine.image.scaling.") + direction + "." + placement;
                props->setInt((prefix + ".mode").c_str(), 0);
                props->setInt((prefix + ".scale").c_str(), 1);
            }
        }
        view->propsApply(props);

        lString8 css;
        LVLoadStylesheetFile(lString32("/data/epub.css"), css);
        view->setStyleSheet(css, false);

        writeDocument(contents);
        if (!view->LoadDocument(DOCUMENT_PATH)) throw std::runtime_error("The engine can't read this document");
    }

    ~Book() {
        view.reset();
        remove(DOCUMENT_PATH);
    }

    /** Stays at the same place in the text, whichever page that ends up on. */
    void setLayout(const BookLayout& layout) {
        ldomXPointer place;
        if (isLaidOut) place = view->getBookmark();

        CRPropRef props = LVCreatePropsContainer();
        props->setInt(PROP_RENDER_DPI, layout.dpi);
        // The font size is already in physical pixels.
        props->setInt(PROP_RENDER_SCALE_FONT_WITH_DPI, 0);
        view->propsApply(props);
        view->setPageMargins(lvRect(layout.margin, layout.margin, layout.margin, layout.margin));
        view->setFontSize(layout.fontSize);
        view->setDefaultInterlineSpace(layout.lineSpacing);
        view->Resize(layout.width, layout.height);
        view->Render();
        width = layout.width;
        height = layout.height;
        isLaidOut = true;

        if (!place.isNull()) view->goToBookmark(place);
        view->checkPos();
    }

    int pageCount() { return view->getPageCount(); }

    int pageIndex() { return view->getCurPage(); }

    void goToPage(int index) { view->goToPage(index, false, true, false); }

    /** RGBA, ready for ImageData. */
    BookPixels draw() {
        std::vector<uint8_t> pixels(static_cast<size_t>(width) * height * 4);
        LVColorDrawBuf buffer(width, height, pixels.data(), 32);
        buffer.setSmoothScalingImages(true);
        view->Draw(buffer, false);
        // The engine writes BGRA with inverted alpha.
        for (size_t start = 0; start < pixels.size(); start += 4) {
            std::swap(pixels[start], pixels[start + 2]);
            pixels[start + 3] = 0xFF;
        }
        val copy = val::global("Uint8ClampedArray").new_(pixels.size());
        copy.call<void>("set", val(emscripten::typed_memory_view(pixels.size(), pixels.data())));
        return BookPixels(copy);
    }

    /** The address of the link at a point on the current page, or an empty string. */
    std::string linkAt(int x, int y) {
        ldomXPointer link;
        const ldomXPointer place = view->getNodeByPoint(lvPoint(x, y), true);
        if (place.isNull()) return "";
        return UnicodeToUtf8(ldomXPointer(place).getHRef(link)).c_str();
    }

    /** Follows a link within the document. */
    bool followLink(const std::string& address) {
        return view->goLink(Utf8ToUnicode(address.c_str()), false);
    }

private:
    std::unique_ptr<LVDocView> view;
    int width = 0;
    int height = 0;
    bool isLaidOut = false;
};

}  // namespace

EMSCRIPTEN_BINDINGS(book) {
    emscripten::register_type<ArchiveBytes>("Uint8Array");
    emscripten::register_type<BookPixels>("Uint8ClampedArray<ArrayBuffer>");
    emscripten::value_object<BookLayout>("BookLayout")
        .field("width", &BookLayout::width)
        .field("height", &BookLayout::height)
        .field("dpi", &BookLayout::dpi)
        .field("fontSize", &BookLayout::fontSize)
        .field("margin", &BookLayout::margin)
        .field("lineSpacing", &BookLayout::lineSpacing);
    emscripten::class_<Book>("Book")
        .constructor<const ArchiveBytes&>()
        .function("setLayout", &Book::setLayout)
        .function("pageCount", &Book::pageCount)
        .function("pageIndex", &Book::pageIndex)
        .function("goToPage", &Book::goToPage)
        .function("draw", &Book::draw)
        .function("linkAt", &Book::linkAt)
        .function("followLink", &Book::followLink);
}
