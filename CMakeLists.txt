cmake_minimum_required(VERSION 3.21)
project(skyra LANGUAGES CXX)

if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(Qt6 6.11 REQUIRED COMPONENTS Quick)
qt_standard_project_setup(REQUIRES 6.11)

add_subdirectory(app)
add_subdirectory(app/limn)
add_subdirectory(app/pad)
add_subdirectory(app/mathbox)
