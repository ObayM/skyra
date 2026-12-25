find_package(Qt6 REQUIRED COMPONENTS GuiPrivate Network)

qt_add_executable(skyra main.cpp)

set_source_files_properties(Theme.qml Sky.qml Exam.qml Reviews.qml PROPERTIES QT_QML_SINGLETON_TYPE TRUE)

qt_add_qml_module(skyra
    URI Skyra
    QML_FILES
        Main.qml
        Theme.qml
        Library.qml
        CoursesPage.qml
        Trail.qml
        Chat.qml
        PhoneSettings.qml
        Sidebar.qml
        SidebarRow.qml
        SubjectDialog.qml
        RemoveSubjectDialog.qml
        SubjectChip.qml
        SkyStrip.qml
        Constellation.qml
        TopBar.qml
        EdgeLight.qml
        Home.qml
        AtlasBar.qml
        LessonPath.qml
        Personalize.qml
        ContinueCard.qml
        SkyHome.qml
        SubjectPage.qml
        SkyLesson.qml
        OpenSky.qml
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
        Sky.qml
        Exercise.qml
        Slot.qml
        MatchBoard.qml
        OrderBoard.qml
        SortBoard.qml
        TableBoard.qml
        BuildBoard.qml
        MarkBoard.qml
        MovesBoard.qml
        WorkedBoard.qml
        PlaceBoard.qml
        PlanCard.qml
        NextCard.qml
        CardProposal.qml
        Reviews.qml
        ReviewSession.qml
        ReviewsPage.qml
        DecksTab.qml
        CardsTab.qml
        StatsTab.qml
        CardEditor.qml
        CardPreview.qml
        CardPanel.qml
        CardRewrite.qml
        TextBox.qml
        CardSide.qml
        IconButton.qml
        ActionMenu.qml
        Exam.qml
        ExamDialog.qml
        ExamBar.qml
        ExamMark.qml
        ExamSummary.qml
        Chip.qml
        StarFlight.qml
        PadPanel.qml
        PadToggle.qml
        PadReference.qml
        PhotoView.qml
        SettingsView.qml
        SettingsRow.qml
        Switch.qml
        Select.qml
        AgentLogo.qml
        AgentChip.qml
        ModelPicker.qml
        ProviderCard.qml
        ApiCard.qml
        AccountSettings.qml
        AccountFlow.qml
        AccountDialog.qml
        answers.mjs
        lesson.mjs
        handoff.mjs
        fsrs.mjs
        reviews.mjs
        recall.mjs
        trail.mjs
    SOURCES
        account.h account.cpp
        agent.h agent.cpp
        app.h app.cpp
        chatstore.h chatstore.cpp
        crash.h crash.cpp
        language.h language.cpp
        penarea.h penarea.cpp
        prose.h prose.cpp
        sync.h sync.cpp
        updater.h updater.cpp
    RESOURCES
        art/twilight.jpg
        art/aurora.jpg
        art/ember.jpg
        art/twilight-day.jpg
        art/aurora-day.jpg
        art/ember-day.jpg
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
        logos/codex-ink.svg
        logos/gemini.png
)

set_target_properties(skyra PROPERTIES WIN32_EXECUTABLE TRUE MACOSX_BUNDLE TRUE
    MACOSX_BUNDLE_BUNDLE_NAME Skyra
    MACOSX_BUNDLE_GUI_IDENTIFIER dev.obayy.skyra
    MACOSX_BUNDLE_ICON_FILE skyra.icns
    MACOSX_BUNDLE_SHORT_VERSION_STRING ${PROJECT_VERSION}
    MACOSX_BUNDLE_BUNDLE_VERSION ${PROJECT_VERSION})
if(WIN32)
    target_sources(skyra PRIVATE skyra.rc)
endif()
target_compile_definitions(skyra PRIVATE SKYRA_HELPER_DIR="${PROJECT_SOURCE_DIR}/helper" SKYRA_VERSION="${PROJECT_VERSION}")
target_compile_options(skyra PRIVATE "$<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-Wall;-Wextra;-Wpedantic>")
target_link_libraries(skyra PRIVATE Qt6::Quick Qt6::GuiPrivate Qt6::Network limn limnplugin padplugin padprobe mathboxplugin)
