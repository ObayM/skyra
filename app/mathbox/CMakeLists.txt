find_package(Qt6 REQUIRED COMPONENTS GuiPrivate)

qt_add_library(mathbox STATIC)

qt_add_qml_module(mathbox
    URI MathBox
    OUTPUT_DIRECTORY ${CMAKE_CURRENT_BINARY_DIR}/MathBox
    DEPENDENCIES Limn Pad
    QML_FILES
        MathBox.qml
        MathLine.qml
        notation.mjs
    SOURCES
        typesetter.h typesetter.cpp
)

target_compile_options(mathbox PRIVATE "$<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-Wall;-Wextra;-Wpedantic>")
target_link_libraries(mathbox PRIVATE Qt6::Quick limn)

qt_add_executable(mathview viewer.cpp)

qt_add_qml_module(mathview
    URI MathViewer
    QML_FILES Viewer.qml
)

qt_add_resources(mathview "fonts"
    PREFIX "/fonts"
    BASE ../fonts
    FILES
        ../fonts/Inter-Regular.ttf
        ../fonts/Inter-Medium.ttf
        ../fonts/Inter-SemiBold.ttf
        ../fonts/IBMPlexSansArabic-Regular.ttf
)

target_compile_options(mathview PRIVATE "$<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-Wall;-Wextra;-Wpedantic>")
target_link_libraries(mathview PRIVATE Qt6::Quick mathboxplugin limnplugin padplugin)
