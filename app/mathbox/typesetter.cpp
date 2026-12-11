#include "typesetter.h"

#include "formula.h"

bool Typesetter::typesets(const QString &tex, bool arabic) const
{
    return limn::Formula::parsesStrictly(tex, arabic);
}
