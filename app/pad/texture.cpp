#include "texture.h"

#include <rhi/qrhi.h>

namespace pad {

InkTexture::InkTexture(QSize size)
    : size(size)
{
}

InkTexture::~InkTexture()
{
    delete texture;
}

void InkTexture::upload(QPoint at, const QImage &piece)
{
    pending.append({at, piece});
}

qint64 InkTexture::comparisonKey() const
{
    return qint64(reinterpret_cast<quintptr>(this));
}

QRhiTexture *InkTexture::rhiTexture() const
{
    return texture;
}

QSize InkTexture::textureSize() const
{
    return size;
}

bool InkTexture::hasAlphaChannel() const
{
    return true;
}

bool InkTexture::hasMipmaps() const
{
    return false;
}

void InkTexture::commitTextureOperations(QRhi *rhi, QRhiResourceUpdateBatch *batch)
{
    if (!texture) {
        texture = rhi->newTexture(QRhiTexture::RGBA8, size);
        texture->create();
    }
    for (const auto &[at, piece] : std::as_const(pending)) {
        QRhiTextureSubresourceUploadDescription description(piece);
        description.setDestinationTopLeft(at);
        batch->uploadTexture(texture, QRhiTextureUploadDescription(QRhiTextureUploadEntry(0, 0, description)));
    }
    pending.clear();
}

}
