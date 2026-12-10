find_package(Qt6 REQUIRED COMPONENTS Concurrent GuiPrivate)
find_package(PkgConfig REQUIRED)
pkg_check_modules(Poppler REQUIRED IMPORTED_TARGET poppler-qt6)

qt_add_executable(skyra main.cpp)

set_source_files_properties(Theme.qml Sky.qml PROPERTIES QT_QML_SINGLETON_TYPE TRUE)

qt_add_qml_module(skyra
    URI Skyra
    QML_FILES
        Main.qml
        Theme.qml
        Library.qml
        Chat.qml
        Sidebar.qml
        SidebarRow.qml
        SubjectDialog.qml
        SubjectChip.qml
        SkyStrip.qml
        Constellation.qml
        TopBar.qml
        EdgeLight.qml
        Home.qml
        ContinueCard.qml
        ChatView.qml
        Message.qml
        Bubble.qml
        Reply.qml
        ErrorNote.qml
        Thinking.qml
        Composer.qml
        ScrollThumb.qml
        SendButton.qml
        Button.qml
        Pressable.qml
        KeyHint.qml
        Icon.qml
        Star.qml
        StarField.qml
        FirstRun.qml
        SetupRow.qml
        BookRow.qml
        Sky.qml
        Exercise.qml
        Chip.qml
        StarFlight.qml
        PadPanel.qml
        PadToggle.qml
        PadReference.qml
        SettingsView.qml
        SettingsRow.qml
        Switch.qml
        Select.qml
        AgentLogo.qml
        AgentChip.qml
        ModelPicker.qml
        ProviderCard.qml
        answers.mjs
    SOURCES
        agent.h agent.cpp
        app.h app.cpp
        books.h books.cpp
        chatstore.h chatstore.cpp
        prose.h prose.cpp
    RESOURCES
        fonts/Inter-Regular.ttf
        fonts/Inter-Medium.ttf
        fonts/Inter-SemiBold.ttf
        fonts/Inter-Bold.ttf
        fonts/IBMPlexSansArabic-Regular.ttf
        fonts/IBMPlexSansArabic-Medium.ttf
        fonts/IBMPlexSansArabic-SemiBold.ttf
        fonts/IBMPlexSansArabic-Bold.ttf
        logos/claude.svg
        logos/codex.svg
        logos/gemini.png
)

target_compile_definitions(skyra PRIVATE SKYRA_HELPER_DIR="${PROJECT_SOURCE_DIR}/helper")
target_compile_options(skyra PRIVATE -Wall -Wextra -Wpedantic)
target_include_directories(skyra PRIVATE limn)
target_link_libraries(skyra PRIVATE Qt6::Quick Qt6::GuiPrivate Qt6::Concurrent PkgConfig::Poppler limn limnplugin padplugin padprobe mathboxplugin)
