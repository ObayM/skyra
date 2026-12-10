#include "books.h"

#include <QCollator>
#include <QDir>
#include <QDirIterator>
#include <QRegularExpression>
#include <QtConcurrentRun>
#include <poppler-qt6.h>

static QString titleFrom(const QFileInfo &file)
{
    static const QRegularExpression wordDash(QStringLiteral("(?<!\\d)-|-(?!\\d)"));
    QString title = file.completeBaseName().replace(u'_', u' ').replace(wordDash, QStringLiteral(" ")).simplified();
    if (!title.isEmpty())
        title[0] = title[0].toUpper();
    return title;
}

static QString nearestFolder(QString path)
{
    while (!QFileInfo(path).isDir()) {
        const QString up = QFileInfo(path).absolutePath();
        if (up == path)
            return {};
        path = up;
    }
    return path;
}

static QVariantMap bookAt(const QString &path)
{
    const std::unique_ptr<Poppler::Document> document = Poppler::Document::load(path);
    const int pages = document ? document->numPages() : 0;
    if (pages <= 0)
        return {};
    const QFileInfo file(path);
    return {{"path", file.absoluteFilePath()}, {"title", titleFrom(file)}, {"pages", pages}, {"dir", file.absolutePath()}};
}

Books::Books(QObject *parent)
    : QObject(parent)
{
    m_settle.setSingleShot(true);
    m_settle.setInterval(300);
    connect(&m_settle, &QTimer::timeout, this, &Books::rescan);
    connect(&m_watcher, &QFileSystemWatcher::directoryChanged, &m_settle, qOverload<>(&QTimer::start));
    connect(&m_scan, &QFutureWatcher<Scan>::finished, this, &Books::finished);
}

QString Books::folder() const
{
    return m_folder;
}

void Books::setFolder(const QString &folder)
{
    const QString cleaned = folder.isEmpty() ? QString() : QDir::cleanPath(folder);
    if (cleaned == m_folder)
        return;
    m_folder = cleaned;
    emit folderChanged();
    emit booksChanged();
    rescan();
}

QVariantList Books::books() const
{
    return scanned() ? m_result.books : QVariantList();
}

bool Books::missing() const
{
    return scanned() && m_result.missing;
}

bool Books::unreadable() const
{
    return scanned() && m_result.unreadable;
}

bool Books::scanned() const
{
    return m_result.folder == m_folder;
}

QString Books::label(const QString &path) const
{
    const QString home = QDir::homePath();
    if (path == home)
        return QStringLiteral("~");
    if (path.startsWith(home + u'/'))
        return u'~' + path.mid(home.size());
    return path;
}

QVariantMap Books::book(const QString &path) const
{
    return bookAt(path);
}

QString Books::localPath(const QUrl &url) const
{
    return url.toLocalFile();
}

Books::Scan Books::scan(const QString &folder)
{
    const QFileInfo info(folder);
    Scan result{folder, {}, {}, !info.isDir(), info.isDir() && !(info.isReadable() && info.isExecutable())};
    if (folder.isEmpty())
        return result;
    if (result.missing || result.unreadable) {
        if (const QString above = nearestFolder(info.absolutePath()); !above.isEmpty())
            result.dirs.append(above);
        return result;
    }
    result.dirs.append(folder);
    QStringList paths;
    QDirIterator it(folder, QDir::Files | QDir::Dirs | QDir::NoDotAndDotDot, QDirIterator::Subdirectories);
    while (it.hasNext()) {
        const QFileInfo entry = it.nextFileInfo();
        if (entry.isDir())
            result.dirs.append(entry.absoluteFilePath());
        else if (entry.suffix().compare(QLatin1String("pdf"), Qt::CaseInsensitive) == 0)
            paths.append(entry.absoluteFilePath());
    }
    QCollator collator;
    collator.setNumericMode(true);
    std::sort(paths.begin(), paths.end(), collator);
    for (const QString &path : paths) {
        if (const QVariantMap found = bookAt(path); !found.isEmpty())
            result.books.append(found);
    }
    return result;
}

void Books::rescan()
{
    if (m_scan.isRunning()) {
        m_again = true;
        return;
    }
    m_scan.setFuture(QtConcurrent::run(&Books::scan, m_folder));
}

void Books::finished()
{
    if (std::exchange(m_again, false))
        return rescan();
    m_result = m_scan.result();
    if (!m_watcher.directories().isEmpty())
        m_watcher.removePaths(m_watcher.directories());
    if (!m_result.dirs.isEmpty())
        m_watcher.addPaths(m_result.dirs);
    emit booksChanged();
}
