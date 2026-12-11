find_package(Qt6 REQUIRED COMPONENTS GuiPrivate)

qt_add_library(pad STATIC)

set_source_files_properties(PadTheme.qml PROPERTIES QT_QML_SINGLETON_TYPE TRUE)

qt_add_qml_module(pad
    URI Pad
    OUTPUT_DIRECTORY ${CMAKE_CURRENT_BINARY_DIR}/Pad
    QML_FILES
        PadTheme.qml
        Pad.qml
        PadIcon.qml
        PadTool.qml
        PadButton.qml
        PadArt.qml
        PadLineMark.qml
    SOURCES
        stroke.h stroke.cpp
        lines.h lines.cpp
        texture.h texture.cpp
        ink.h ink.cpp
        sheet.h sheet.cpp
)

target_compile_options(pad PRIVATE "$<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-Wall;-Wextra;-Wpedantic>")
target_link_libraries(pad PRIVATE Qt6::Quick Qt6::GuiPrivate)

add_library(padprobe STATIC input.h input.cpp latency.h latency.cpp)
target_include_directories(padprobe PUBLIC ${CMAKE_CURRENT_SOURCE_DIR})
target_compile_options(padprobe PRIVATE "$<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-Wall;-Wextra;-Wpedantic>")
target_link_libraries(padprobe PUBLIC Qt6::Quick pad)

qt_add_executable(padview viewer.cpp)

qt_add_qml_module(padview
    URI PadViewer
    QML_FILES Viewer.qml
)

qt_add_resources(padview "inter"
    PREFIX "/fonts"
    BASE ../fonts
    FILES
        ../fonts/Inter-Regular.ttf
        ../fonts/Inter-Medium.ttf
        ../fonts/Inter-SemiBold.ttf
)

target_compile_options(padview PRIVATE "$<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-Wall;-Wextra;-Wpedantic>")
target_link_libraries(padview PRIVATE Qt6::Quick padplugin padprobe)
