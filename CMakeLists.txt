cmake_minimum_required(VERSION 3.21)
project(skyra VERSION 0.2.1 LANGUAGES CXX)

if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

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
    RESOURCE_PREFIX /i18n
    LUPDATE_OPTIONS -no-obsolete -locations none)
