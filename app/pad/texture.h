#pragma once

#include <QImage>
#include <QList>
#include <QSGTexture>

namespace pad {

class InkTexture : public QSGTexture {
public:
    explicit InkTexture(QSize size);
    ~InkTexture() override;

    void upload(QPoint at, const QImage &piece);

    qint64 comparisonKey() const override;
    QRhiTexture *rhiTexture() const override;
    QSize textureSize() const override;
    bool hasAlphaChannel() const override;
    bool hasMipmaps() const override;
    void commitTextureOperations(QRhi *rhi, QRhiResourceUpdateBatch *batch) override;

private:
    QSize size;
    QRhiTexture *texture = nullptr;
    QList<std::pair<QPoint, QImage>> pending;
};

}
