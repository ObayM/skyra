qt_add_executable(skyra-figure figure.cpp)

set_target_properties(skyra-figure PROPERTIES RUNTIME_OUTPUT_DIRECTORY $<TARGET_FILE_DIR:skyra>)
target_compile_options(skyra-figure PRIVATE "$<$<NOT:$<CXX_COMPILER_ID:MSVC>>:-Wall;-Wextra;-Wpedantic>")
target_link_libraries(skyra-figure PRIVATE Qt6::Gui Qt6::Pdf)
