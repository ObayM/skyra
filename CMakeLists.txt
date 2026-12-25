cmake_minimum_required(VERSION 3.21)
project(skyra VERSION 0.1.7 LANGUAGES CXX)

if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(MSVC)
    add_link_options("$<$<CONFIG:Release>:/OPT:REF;/OPT:ICF>")
else()
    add_compile_options("$<$<CONFIG:Release>:-ffunction-sections;-fdata-sections>")
    if(APPLE)
        add_link_options("$<$<CONFIG:Release>:-Wl,-dead_strip>")
    else()
        add_link_options("$<$<CONFIG:Release>:-Wl,--gc-sections>")
    endif()
endif()

find_package(Qt6 6.11 REQUIRED COMPONENTS Quick LinguistTools)
qt_standard_project_setup(REQUIRES 6.11)

add_subdirectory(app)
set(LIMN_DIR ${CMAKE_SOURCE_DIR}/../limn CACHE PATH "Limn checkout")
add_subdirectory(${LIMN_DIR}/render-qt limn)
add_subdirectory(app/pad)
add_subdirectory(app/mathbox)
find_package(Qt6 QUIET COMPONENTS Pdf)
if(Qt6Pdf_FOUND)
    add_subdirectory(app/figure)
endif()

qt_add_translations(skyra
    SOURCE_TARGETS skyra limn pad mathbox
    TS_FILES i18n/skyra_ar.ts
    PLURALS_TS_FILE i18n/skyra_en.ts
    RESOURCE_PREFIX /i18n
    LUPDATE_OPTIONS -no-obsolete -locations none)
