#include "crash.h"

#include <QDateTime>
#include <QDir>
#include <QFile>
#include <QSysInfo>
#include <atomic>
#include <csignal>
#include <cstdint>
#include <cstring>

#ifdef Q_OS_WIN
#include <fcntl.h>
#include <io.h>
#include <sys/stat.h>
#include <windows.h>
#else
#include <execinfo.h>
#include <fcntl.h>
#include <unistd.h>
#endif

static constexpr unsigned keptMessages = 40;
static constexpr unsigned messageSize = 512;
static char messages[keptMessages][messageSize];
static std::atomic<unsigned> messageCount;
static char about[256];
static QtMessageHandler passOn;

#ifdef Q_OS_WIN
static wchar_t logPath[1024];

static int openLog()
{
    return _wopen(logPath, _O_WRONLY | _O_CREAT | _O_TRUNC | _O_BINARY, _S_IREAD | _S_IWRITE);
}

static void put(int fd, const char *text)
{
    _write(fd, text, unsigned(strlen(text)));
}
#else
static char logPath[1024];

static int openLog()
{
    return open(logPath, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
}

static void put(int fd, const char *text)
{
    if (write(fd, text, strlen(text)) < 0)
        return;
}
#endif

static void putHex(int fd, std::uintptr_t value)
{
    char text[2 + 2 * sizeof value + 1] = "0x";
    for (std::size_t i = 0; i < 2 * sizeof value; ++i)
        text[2 + i] = "0123456789abcdef"[(value >> (4 * (2 * sizeof value - 1 - i))) & 0xf];
    put(fd, text);
}

static void finish(int fd)
{
    put(fd, "\n");
    put(fd, about);
#ifndef Q_OS_WIN
    put(fd, "\nBacktrace:\n");
    void *frames[64];
    backtrace_symbols_fd(frames, backtrace(frames, 64), fd);
#endif
    put(fd, "\nLast messages:\n");
    const unsigned count = messageCount.load();
    for (unsigned i = count > keptMessages ? count - keptMessages : 0; i < count; ++i) {
        put(fd, messages[i % keptMessages]);
        put(fd, "\n");
    }
#ifdef Q_OS_WIN
    _close(fd);
#else
    close(fd);
#endif
}

#ifdef Q_OS_WIN
static void putPlace(int fd, void *address)
{
    HMODULE module = nullptr;
    char name[MAX_PATH] = "";
    if (GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, static_cast<LPCSTR>(address), &module))
        GetModuleFileNameA(module, name, MAX_PATH);
    putHex(fd, std::uintptr_t(address));
    put(fd, " in ");
    put(fd, name);
    put(fd, "+");
    putHex(fd, std::uintptr_t(address) - std::uintptr_t(module));
}

static LONG WINAPI onException(EXCEPTION_POINTERS *pointers)
{
    if (const int fd = openLog(); fd >= 0) {
        put(fd, "Skyra crashed: exception ");
        putHex(fd, pointers->ExceptionRecord->ExceptionCode);
        put(fd, " at ");
        putPlace(fd, pointers->ExceptionRecord->ExceptionAddress);
        finish(fd);
    }
    return EXCEPTION_CONTINUE_SEARCH;
}

static void writeCrash(const char *what)
{
    if (const int fd = openLog(); fd >= 0) {
        put(fd, "Skyra crashed: ");
        put(fd, what);
        finish(fd);
    }
}

static void onAbort(int)
{
    writeCrash("abort");
}
#else
static const char *signalName(int signal)
{
    switch (signal) {
    case SIGSEGV:
        return "SIGSEGV";
    case SIGBUS:
        return "SIGBUS";
    case SIGFPE:
        return "SIGFPE";
    case SIGILL:
        return "SIGILL";
    default:
        return "SIGABRT";
    }
}

static void onSignal(int signal, siginfo_t *info, void *)
{
    if (const int fd = openLog(); fd >= 0) {
        put(fd, "Skyra crashed: ");
        put(fd, signalName(signal));
        if (signal != SIGABRT) {
            put(fd, " at ");
            putHex(fd, std::uintptr_t(info->si_addr));
        }
        finish(fd);
    }
    raise(signal);
}
#endif

static void keepMessage(QtMsgType type, const QMessageLogContext &context, const QString &message)
{
    static const char *const levels[] = {"debug", "warning", "critical", "fatal", "info"};
    if (type != QtDebugMsg) {
        const QByteArray line = QTime::currentTime().toString(u"HH:mm:ss.zzz").toUtf8() + ' ' + levels[type] + ": " + message.toUtf8();
        qstrncpy(messages[messageCount.fetch_add(1) % keptMessages], line.constData(), messageSize);
    }
#ifdef Q_OS_WIN
    // Qt ends a qFatal on Windows without abort(), so no handler would see it
    if (type == QtFatalMsg)
        writeCrash("qFatal");
#endif
    passOn(type, context, message);
}

void keepCrashLogs(const QString &folder)
{
    QDir dir(folder);
    dir.mkpath(QStringLiteral("."));
    const QFileInfoList old = dir.entryInfoList({QStringLiteral("crash-*.log")}, QDir::Files, QDir::Time);
    for (qsizetype i = 4; i < old.size(); ++i)
        QFile::remove(old[i].filePath());
    const QString path = dir.filePath(QDateTime::currentDateTime().toString(u"'crash-'yyyyMMdd-HHmmss'.log'"));
    qstrncpy(about, QStringLiteral("Qt %1 on %2\n").arg(QLatin1StringView(qVersion()), QSysInfo::prettyProductName()).toUtf8().constData(), sizeof about);
#ifdef Q_OS_WIN
    logPath[QDir::toNativeSeparators(path).left(1023).toWCharArray(logPath)] = L'\0';
    SetUnhandledExceptionFilter(onException);
    signal(SIGABRT, onAbort);
#else
    qstrncpy(logPath, QFile::encodeName(path).constData(), sizeof logPath);
    static char altStack[1 << 16];
    stack_t stack{};
    stack.ss_sp = altStack;
    stack.ss_size = sizeof altStack;
    sigaltstack(&stack, nullptr);
    void *warmUp[1];
    backtrace(warmUp, 1);
    struct sigaction action{};
    action.sa_sigaction = onSignal;
    action.sa_flags = SA_SIGINFO | SA_ONSTACK | SA_RESETHAND;
    sigemptyset(&action.sa_mask);
    for (const int signal : {SIGSEGV, SIGBUS, SIGFPE, SIGILL, SIGABRT})
        sigaction(signal, &action, nullptr);
#endif
    passOn = qInstallMessageHandler(keepMessage);
}
