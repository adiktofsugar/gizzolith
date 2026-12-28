# KOReader's engine for HTML and EPUB, with the versions and patches KOReader builds it with.

include(ExternalProject)
include(FetchContent)

# Projects whose own build isn't used point SOURCE_SUBDIR at a folder that doesn't exist.
FetchContent_Declare(crengine
    URL https://github.com/koreader/crengine/archive/5c7c6e026938a4bc87d0b54bceeee47363e75bbe.tar.gz
    URL_HASH SHA256=26e7ccaf7daee992b66ffb49180ebe683f100d0ce54360bd7c61d8f4d004a294
    SOURCE_SUBDIR sources-only
)
FetchContent_Declare(koreader_base
    URL https://github.com/koreader/koreader-base/archive/c4c7bb82cf73f586cc81c78812cf9aa5cb9dbb2e.tar.gz
    URL_HASH SHA256=84d88a3a5ac3441fcd83248fd198b3ccf34f53726b244fa7484ba77f1abe049b
    SOURCE_SUBDIR sources-only
)
FetchContent_Declare(koreader_fonts
    URL https://github.com/koreader/koreader-fonts/archive/046976988aa33639d60d6ffd25c7a0ff50b72ac0.tar.gz
    URL_HASH SHA256=33d5b394e92f87c123ce5c697fbd80d64619db4def7a718e8e0d185e1c0178b5
    SOURCE_SUBDIR sources-only
)
# The other declarations take their patches from here.
FetchContent_MakeAvailable(koreader_base)
set(KOREADER_PATCHES ${koreader_base_SOURCE_DIR}/thirdparty)

FetchContent_Declare(freetype
    URL https://github.com/freetype/freetype/archive/refs/tags/VER-2-15-0.tar.gz
    URL_HASH SHA256=87c7f1f8699b91e89f773f7dcfa505b044e1dae67f62a55d4e29c3afdcac4fb8
)
FetchContent_Declare(harfbuzz
    URL https://github.com/harfbuzz/harfbuzz/releases/download/15.2.0/harfbuzz-15.2.0.tar.xz
    URL_HASH SHA256=e2ec49090744383cdbe7df808c1cedaafba06a97be8dc4211fe546ba585f12cb
    SOURCE_SUBDIR sources-only
)
FetchContent_Declare(fribidi
    URL https://github.com/fribidi/fribidi/releases/download/v1.0.18/fribidi-1.0.18.tar.xz
    URL_HASH SHA256=1de5e8073d035388b71d0b2d452b1da1f8caeea8a7702997b401fe1b6250727f
    SOURCE_SUBDIR sources-only
)
FetchContent_Declare(libunibreak
    URL https://github.com/adah1972/libunibreak/releases/download/libunibreak_7_0/libunibreak-7.0.tar.gz
    URL_HASH SHA256=8c9a6e121736cd0d5c890ae3ae96f3f4010a19aa040f1dbded833a62a87717d3
    SOURCE_SUBDIR sources-only
)
FetchContent_Declare(utf8proc
    URL https://github.com/JuliaStrings/utf8proc/archive/refs/tags/v2.12.0.tar.gz
    URL_HASH SHA256=f564011d38b2888d583d510b08e69ffa15aa117155db1b9b49ef1dfe1fa25111
)
FetchContent_Declare(xxhash
    URL https://github.com/Cyan4973/xxHash/archive/refs/tags/v0.8.4.tar.gz
    URL_HASH SHA256=5738270935e7c3d38a79b3adf7c9692566ce7895a25f67de43ad52ab504acd32
    SOURCE_SUBDIR sources-only
)
FetchContent_Declare(libwebp
    URL https://storage.googleapis.com/downloads.webmproject.org/releases/webp/libwebp-1.6.0.tar.gz
    URL_HASH SHA256=e4ab7009bf0629fd11982d4c2aa83964cf244cffba7347ecd39019a9e38c4564
)
FetchContent_Declare(lunasvg
    URL https://github.com/sammycage/lunasvg/archive/refs/tags/v2.3.9.tar.gz
    URL_HASH SHA256=088bc9fd1191a004552c65bdcc260989b83da441b0bdaa965e79d984feba88fa
    PATCH_COMMAND patch -p1 -i ${KOREADER_PATCHES}/lunasvg/cmake_tweaks.patch
    COMMAND patch -p1 -i ${KOREADER_PATCHES}/lunasvg/extended.patch
    COMMAND patch -p1 -i ${KOREADER_PATCHES}/lunasvg/plutovg_avoid_crash.patch
)

foreach(dependency ZLIB BZIP2 PNG HARFBUZZ BROTLI)
    set(FT_DISABLE_${dependency} ON CACHE BOOL "" FORCE)
endforeach()
foreach(tool ANIM_UTILS CWEBP DWEBP GIF2WEBP IMG2WEBP VWEBP WEBPINFO WEBPMUX EXTRAS)
    set(WEBP_BUILD_${tool} OFF CACHE BOOL "" FORCE)
endforeach()
# How KOReader adds text to LunaSVG.
set(XTENDED_DIR ${KOREADER_PATCHES}/lunasvg/xtended)
FetchContent_MakeAvailable(
    crengine koreader_fonts freetype harfbuzz fribidi libunibreak utf8proc xxhash libwebp lunasvg)

set(IMAGE_PORTS -sUSE_ZLIB=1 -sUSE_LIBPNG=1)

# CREngine needs libjpeg-turbo's extra pixel formats, which Emscripten's own libjpeg lacks. libjpeg-turbo refuses to
# be built as part of another project.
set(JPEG_FOLDER ${CMAKE_BINARY_DIR}/libjpeg-turbo)
ExternalProject_Add(libjpeg_turbo
    URL https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/3.2.2/libjpeg-turbo-3.2.2.tar.gz
    URL_HASH SHA256=6d47c2b56790451c118a7a5d6a905c7a0f0ca51ba7adeaf5321f576d95ed385a
    PREFIX ${JPEG_FOLDER}
    CMAKE_ARGS
        -DCMAKE_TOOLCHAIN_FILE=${CMAKE_TOOLCHAIN_FILE}
        -DCMAKE_BUILD_TYPE=${CMAKE_BUILD_TYPE}
        -DCMAKE_INSTALL_PREFIX=${JPEG_FOLDER}
        -DCMAKE_INSTALL_LIBDIR=lib
        -DENABLE_SHARED=OFF
        -DWITH_SIMD=OFF
        -DWITH_TURBOJPEG=OFF
        -DWITH_TOOLS=OFF
        -DWITH_TESTS=OFF
    BUILD_BYPRODUCTS ${JPEG_FOLDER}/lib/libjpeg.a
)
file(MAKE_DIRECTORY ${JPEG_FOLDER}/include)
add_library(crengine_jpeg STATIC IMPORTED)
set_target_properties(crengine_jpeg PROPERTIES
    IMPORTED_LOCATION ${JPEG_FOLDER}/lib/libjpeg.a
    INTERFACE_INCLUDE_DIRECTORIES ${JPEG_FOLDER}/include)
add_dependencies(crengine_jpeg libjpeg_turbo)

add_library(crengine_harfbuzz STATIC ${harfbuzz_SOURCE_DIR}/src/harfbuzz.cc)
target_compile_definitions(crengine_harfbuzz PRIVATE HAVE_FREETYPE=1 HB_NO_MT)
target_include_directories(crengine_harfbuzz PUBLIC ${harfbuzz_SOURCE_DIR}/src)
target_link_libraries(crengine_harfbuzz PUBLIC freetype)

set(PACKAGE fribidi)
set(PACKAGE_NAME "GNU FriBidi")
set(FRIBIDI_VERSION 1.0.18)
set(FRIBIDI_MAJOR_VERSION 1)
set(FRIBIDI_MINOR_VERSION 0)
set(FRIBIDI_MICRO_VERSION 18)
set(FRIBIDI_INTERFACE_VERSION 4)
set(SIZEOF_INT 4)
configure_file(${fribidi_SOURCE_DIR}/lib/fribidi-config.h.in ${CMAKE_BINARY_DIR}/fribidi/fribidi-config.h @ONLY)
file(GLOB FRIBIDI_SOURCES ${fribidi_SOURCE_DIR}/lib/*.c)
add_library(crengine_fribidi STATIC ${FRIBIDI_SOURCES})
target_compile_definitions(crengine_fribidi PUBLIC FRIBIDI_LIB_STATIC PRIVATE HAVE_STDLIB_H=1 HAVE_STRING_H=1 HAVE_MEMSET=1 HAVE_MEMMOVE=1 HAVE_STRDUP=1 HAVE_STRINGIZE=1 STDC_HEADERS=1)
target_include_directories(crengine_fribidi PUBLIC ${fribidi_SOURCE_DIR}/lib ${CMAKE_BINARY_DIR}/fribidi)

file(GLOB UNIBREAK_SOURCES ${libunibreak_SOURCE_DIR}/src/*.c)
# These are included by other sources rather than compiled alone, or hold the library's tests.
list(FILTER UNIBREAK_SOURCES EXCLUDE REGEX "/(tests|[a-z]*data)\\.c$")
list(APPEND UNIBREAK_SOURCES ${libunibreak_SOURCE_DIR}/src/linebreakdata.c)
add_library(crengine_unibreak STATIC ${UNIBREAK_SOURCES})
target_include_directories(crengine_unibreak PUBLIC ${libunibreak_SOURCE_DIR}/src)

add_library(crengine_xxhash STATIC ${xxhash_SOURCE_DIR}/xxhash.c)
target_include_directories(crengine_xxhash PUBLIC ${xxhash_SOURCE_DIR})

# Left out: old Word files, CHM, Markdown, and compression for a disk cache that isn't used.
foreach(feature ZSTD CHMLIB ANTIWORD MD4C NANOSVG STB_IMAGE SRELL FONTCONFIG OWN_MEM_MAN)
    set(USE_${feature} 0)
endforeach()
foreach(feature ZLIB GIF LIBJPEG LIBPNG LIBWEBP LUNASVG MATHML FREETYPE FRIBIDI HARFBUZZ LIBUNIBREAK UTF8PROC)
    set(USE_${feature} 1)
endforeach()
set(CRE ${crengine_SOURCE_DIR}/crengine)
configure_file(${CRE}/include/crsetup.h.cmake ${CMAKE_BINARY_DIR}/crengine/crsetup.h @ONLY)

add_library(crengine STATIC
    ${CRE}/qimagescale/qimagescale.cpp
    ${CRE}/src/chmfmt.cpp
    ${CRE}/src/cp_stats.cpp
    ${CRE}/src/crtxtenc.cpp
    ${CRE}/src/docxfmt.cpp
    ${CRE}/src/drawutil.cpp
    ${CRE}/src/epubfmt.cpp
    ${CRE}/src/fb3fmt.cpp
    ${CRE}/src/hist.cpp
    ${CRE}/src/hyphman.cpp
    ${CRE}/src/lstridmap.cpp
    ${CRE}/src/lvdocview.cpp
    ${CRE}/src/lvdrawbuf.cpp
    ${CRE}/src/lvfnt.cpp
    ${CRE}/src/lvfntman.cpp
    ${CRE}/src/lvimg.cpp
    ${CRE}/src/lvmemman.cpp
    ${CRE}/src/lvopc.cpp
    ${CRE}/src/lvpagesplitter.cpp
    ${CRE}/src/lvrend.cpp
    ${CRE}/src/lvstream.cpp
    ${CRE}/src/lvstring.cpp
    ${CRE}/src/lvstsheet.cpp
    ${CRE}/src/lvstyles.cpp
    ${CRE}/src/lvtextfm.cpp
    ${CRE}/src/lvtinydom.cpp
    ${CRE}/src/lvxml.cpp
    ${CRE}/src/mathml.cpp
    ${CRE}/src/mdfmt.cpp
    ${CRE}/src/odtfmt.cpp
    ${CRE}/src/odxutil.cpp
    ${CRE}/src/pdbfmt.cpp
    ${CRE}/src/props.cpp
    ${CRE}/src/renderutil.cpp
    ${CRE}/src/rtfimp.cpp
    ${CRE}/src/textlang.cpp
    ${CRE}/src/txtselector.cpp
    ${CRE}/src/wordfmt.cpp
)
target_compile_features(crengine PUBLIC cxx_std_17)
target_compile_options(crengine PRIVATE -w PUBLIC ${IMAGE_PORTS})
target_include_directories(crengine PUBLIC ${CMAKE_BINARY_DIR}/crengine ${CRE}/include)
target_include_directories(crengine PRIVATE ${XTENDED_DIR} ${libwebp_SOURCE_DIR}/src)
target_link_libraries(crengine PUBLIC
    crengine_harfbuzz crengine_fribidi crengine_unibreak crengine_xxhash
    crengine_jpeg freetype utf8proc webpdecoder webpdemux lunasvg)

set(CRE_DATA ${crengine_SOURCE_DIR}/cr3gui/data)
set(FONTS ${koreader_fonts_SOURCE_DIR})
set(EMBEDDED_FILES
    ${CRE_DATA}/epub.css@/data/epub.css
    ${CRE_DATA}/html5.css@/data/html5.css
    ${CRE_DATA}/hyph/languages.json@/data/hyph/languages.json
    ${CRE_DATA}/hyph/English_US.pattern@/data/hyph/English_US.pattern
    ${FONTS}/noto/NotoSerif-Regular.ttf@/fonts/NotoSerif-Regular.ttf
    ${FONTS}/noto/NotoSerif-Bold.ttf@/fonts/NotoSerif-Bold.ttf
    ${FONTS}/noto/NotoSerif-Italic.ttf@/fonts/NotoSerif-Italic.ttf
    ${FONTS}/noto/NotoSerif-BoldItalic.ttf@/fonts/NotoSerif-BoldItalic.ttf
    ${FONTS}/droid/DroidSansMono.ttf@/fonts/DroidSansMono.ttf
    ${FONTS}/freefont/FreeSerif.ttf@/fonts/FreeSerif.ttf
)
list(TRANSFORM EMBEDDED_FILES PREPEND "SHELL:--embed-file " OUTPUT_VARIABLE EMBED_OPTIONS)

add_executable(book native/book.cpp)
target_link_libraries(book PRIVATE crengine)
target_link_options(book PRIVATE
    --bind
    --emit-tsd book.d.mts
    --no-entry
    ${IMAGE_PORTS}
    ${EMBED_OPTIONS}
    -sMODULARIZE
    -sEXPORT_ES6
    -sENVIRONMENT=web,worker,node
    -sALLOW_MEMORY_GROWTH
    -sSTACK_SIZE=4MB
    -sFORCE_FILESYSTEM
)
set_target_properties(book PROPERTIES
    SUFFIX .mjs
    RUNTIME_OUTPUT_DIRECTORY ${CMAKE_SOURCE_DIR}/dist
)

# The native view uses the same font, so the two views differ only in layout.
foreach(style Regular Bold Italic BoldItalic)
    configure_file(${FONTS}/noto/NotoSerif-${style}.ttf ${CMAKE_SOURCE_DIR}/dist/fonts/NotoSerif-${style}.ttf COPYONLY)
endforeach()
