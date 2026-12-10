#pragma once

#include <QString>
#include <functional>

class PadInk;
class QQuickWindow;

void runLatencyTest(QQuickWindow *window, PadInk *ink, const QString &prefix, std::function<void(int)> done);
