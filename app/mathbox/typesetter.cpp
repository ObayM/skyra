#include "typesetter.h"

#include "formula.h"

bool Typesetter::typesets(const QString &tex) const
{
    return limn::Formula::parsesStrictly(tex);
}
