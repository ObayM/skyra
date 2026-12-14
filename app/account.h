#pragma once

#include <QDateTime>
#include <QQmlEngine>

class AccountBackend : public QObject
{
    Q_OBJECT

public:
    using QObject::QObject;

    virtual void sendCode(const QString &email) = 0;
    virtual void verify(const QString &email, const QString &code, const QString &device) = 0;
    virtual void signOut(const QString &token) = 0;
    virtual void google(const QString &device) = 0;
    virtual void stopGoogle() {}
    virtual void me(const QString &token) = 0;
    virtual void saveProfile(const QString &token, const QString &name, bool on) = 0;
    virtual void deleteAccount(const QString &token) = 0;

signals:
    void reached();
    void profiled(const QString &name, bool on);
    void profileFailed(const QString &problem);
    void deleted();
    void codeSent();
    void verified(const QString &token, const QString &email);
    void googleOffered();
    void failed(const QString &problem);
};

class Account : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON
    Q_PROPERTY(bool available READ available NOTIFY changed)
    Q_PROPERTY(QString state READ state NOTIFY changed)
    Q_PROPERTY(QString email READ email NOTIFY changed)
    Q_PROPERTY(QString device READ device CONSTANT)
    Q_PROPERTY(QString lastSynced READ lastSynced NOTIFY changed)
    Q_PROPERTY(bool busy READ busy NOTIFY changed)
    Q_PROPERTY(QString problem READ problem NOTIFY changed)
    Q_PROPERTY(bool google READ google NOTIFY changed)
    Q_PROPERTY(QString publicName READ publicName NOTIFY profileChanged)
    Q_PROPERTY(bool publicOn READ publicOn NOTIFY profileChanged)
    Q_PROPERTY(QString publicLink READ publicLink NOTIFY profileChanged)
    Q_PROPERTY(bool profileBusy READ profileBusy NOTIFY profileChanged)
    Q_PROPERTY(QString profileProblem READ profileProblem NOTIFY profileChanged)
    Q_PROPERTY(QVariantMap books READ books NOTIFY booksChanged)
    Q_PROPERTY(bool booksOnMetered READ booksOnMetered WRITE setBooksOnMetered NOTIFY booksChanged)

public:
    explicit Account(QObject *parent = nullptr);

    bool available() const;
    QString state() const;
    QString email() const;
    QString device() const;
    QString lastSynced() const;
    bool busy() const;
    QString problem() const;
    bool google() const;
    QString publicName() const;
    bool publicOn() const;
    QString publicLink() const;
    bool profileBusy() const;
    QString profileProblem() const;
    QVariantMap books() const;
    bool booksOnMetered() const;
    void setBooksOnMetered(bool on);

    Q_INVOKABLE void signIn(const QString &email);
    Q_INVOKABLE void verify(const QString &code);
    Q_INVOKABLE void signInWithGoogle();
    Q_INVOKABLE void cancel();
    Q_INVOKABLE void signOut();
    Q_INVOKABLE void setPublicSky(const QString &name, bool on);
    Q_INVOKABLE void deleteAccount();

signals:
    void changed();
    void profileChanged();
    void booksChanged();

private:
    void settle(const QString &state);
    void save() const;
    void startSync();
    void forget();

    AccountBackend *m_backend;
    QString m_state = QStringLiteral("signed_out");
    QString m_email;
    QString m_token;
    QString m_lastSynced;
    bool m_busy = false;
    QString m_problem;
    bool m_google = false;
    bool m_reached = false;
    QString m_publicName;
    bool m_publicOn = false;
    bool m_profileBusy = false;
    QString m_profileProblem;
};
