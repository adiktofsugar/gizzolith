cmake_minimum_required(VERSION 3.22)
project(reader_engine LANGUAGES C CXX)

if(NOT EMSCRIPTEN)
    message(FATAL_ERROR "Configure with the Emscripten toolchain (see build.sh)")
endif()
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

include(FetchContent)
# Gives extracted files the current time, so changing a version rebuilds what uses it.
cmake_policy(SET CMP0135 NEW)

# Both versions match what KOReader builds against, since its reflow code depends on Leptonica's behavior.
FetchContent_Declare(leptonica
    URL https://github.com/DanBloomberg/leptonica/archive/refs/tags/1.87.0.tar.gz
    URL_HASH SHA256=fa2b40c5caea96d1bb93a97486262aed8731b69ce25a84a6bf5d25323e33f631
)
FetchContent_Declare(libk2pdfopt
    GIT_REPOSITORY https://github.com/koreader/libk2pdfopt.git
    GIT_TAG 64aa9ccfcd55921c596458cb8a7197339d5f32c3
    # Its CMake project requires Tesseract, so only the sources are used.
    SOURCE_SUBDIR sources-only
)

# Pages arrive as raw pixels, so Leptonica never reads or writes an image file.
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(BUILD_PROG OFF CACHE BOOL "" FORCE)
foreach(image_library ZLIB PNG GIF JPEG TIFF WEBP OPENJPEG)
    set(ENABLE_${image_library} OFF CACHE BOOL "" FORCE)
endforeach()
FetchContent_MakeAvailable(leptonica libk2pdfopt)

set(K2 ${libk2pdfopt_SOURCE_DIR})
add_library(k2pdfopt STATIC
    ${K2}/lib/koptcrop.c
    ${K2}/lib/koptreflow.c
    ${K2}/lib/setting.c
    ${K2}/k2pdfoptlib/bmpregion.c
    ${K2}/k2pdfoptlib/devprofile.c
    ${K2}/k2pdfoptlib/k2bmp.c
    ${K2}/k2pdfoptlib/k2file.c
    ${K2}/k2pdfoptlib/k2master.c
    ${K2}/k2pdfoptlib/k2mem.c
    ${K2}/k2pdfoptlib/k2ocr.c
    ${K2}/k2pdfoptlib/k2proc.c
    ${K2}/k2pdfoptlib/k2settings.c
    ${K2}/k2pdfoptlib/k2sys.c
    ${K2}/k2pdfoptlib/k2version.c
    ${K2}/k2pdfoptlib/pagelist.c
    ${K2}/k2pdfoptlib/pageregions.c
    ${K2}/k2pdfoptlib/textrows.c
    ${K2}/k2pdfoptlib/textwords.c
    ${K2}/k2pdfoptlib/wrapbmp.c
    ${K2}/willuslib/ansi.c
    ${K2}/willuslib/array.c
    ${K2}/willuslib/bmp.c
    ${K2}/willuslib/filelist.c
    ${K2}/willuslib/gslpolyfit.c
    ${K2}/willuslib/linux.c
    ${K2}/willuslib/math.c
    ${K2}/willuslib/mem.c
    ${K2}/willuslib/ocr.c
    ${K2}/willuslib/ocrwords.c
    ${K2}/willuslib/strbuf.c
    ${K2}/willuslib/string.c
    ${K2}/willuslib/token.c
    ${K2}/willuslib/wfile.c
    ${K2}/willuslib/willusversion.c
    ${K2}/willuslib/wleptonica.c
    ${K2}/willuslib/wsys.c
)
target_compile_definitions(k2pdfopt PRIVATE NO_FILELIST)
target_compile_options(k2pdfopt PRIVATE -w PUBLIC -include ${CMAKE_SOURCE_DIR}/native/k2pdfopt-compat.h)
target_include_directories(k2pdfopt PUBLIC ${K2}/lib ${K2}/k2pdfoptlib ${K2}/willuslib
    ${leptonica_SOURCE_DIR}/src ${leptonica_BINARY_DIR}/src)
target_link_libraries(k2pdfopt PUBLIC leptonica)

add_executable(reflow native/reflow.cpp)
target_compile_features(reflow PRIVATE cxx_std_20)
target_link_libraries(reflow PRIVATE k2pdfopt)
target_link_options(reflow PRIVATE
    --bind
    --emit-tsd reflow.d.mts
    --no-entry
    -sMODULARIZE
    -sEXPORT_ES6
    -sENVIRONMENT=web,worker,node
    -sALLOW_MEMORY_GROWTH
    -sSTACK_SIZE=4MB
    -sFILESYSTEM=0
)
set_target_properties(reflow PROPERTIES
    SUFFIX .mjs
    RUNTIME_OUTPUT_DIRECTORY ${CMAKE_SOURCE_DIR}/dist
)

include(cmake/crengine.cmake)
