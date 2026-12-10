#pragma once

#include <QFileSystemWatcher>
#include <QFutureWatcher>
#include <QQmlEngine>
#include <QTimer>

class Books : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON
    Q_PROPERTY(QString folder READ folder WRITE setFolder NOTIFY folderChanged)
    Q_PROPERTY(QVariantList books READ books NOTIFY booksChanged)
    Q_PROPERTY(bool missing READ missing NOTIFY booksChanged)
    Q_PROPERTY(bool unreadable READ unreadable NOTIFY booksChanged)
    Q_PROPERTY(bool scanned READ scanned NOTIFY booksChanged)

public:
    explicit Books(QObject *parent = nullptr);

    QString folder() const;
    void setFolder(const QString &folder);
    QVariantList books() const;
    bool missing() const;
    bool unreadable() const;
    bool scanned() const;

    Q_INVOKABLE QString label(const QString &path) const;
    Q_INVOKABLE QVariantMap book(const QString &path) const;
    Q_INVOKABLE QString localPath(const QUrl &url) const;

signals:
    void folderChanged();
    void booksChanged();

private:
    struct Scan
    {
        QString folder;
        QVariantList books;
        QStringList dirs;
        bool missing = false;
        bool unreadable = false;
    };

    static Scan scan(const QString &folder);
    void rescan();
    void finished();

    QString m_folder;
    Scan m_result;
    bool m_again = false;
    QFutureWatcher<Scan> m_scan;
    QFileSystemWatcher m_watcher;
    QTimer m_settle;
};
