const w = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542]
const decay = w[20]
const factor = Math.pow(0.9, -1 / decay) - 1
export const again = 1
export const hard = 2
export const good = 3
export const easy = 4

const clamp = (x, low, high) => Math.min(high, Math.max(low, x))
const startDifficulty = grade => w[4] - Math.exp(w[5] * (grade - 1)) + 1

export function retrievability(days, stability) {
    return Math.pow(1 + factor * days / stability, -decay)
}

export function learned() {
    return { stability: w[good - 1], difficulty: clamp(startDifficulty(good), 1, 10) }
}

export function review(memory, days, grade) {
    const knew = grade > again
    const s = memory.stability
    const d = memory.difficulty
    const shifted = d - w[6] * (grade - 3) * (10 - d) / 9
    const difficulty = clamp(w[7] * startDifficulty(4) + (1 - w[7]) * shifted, 1, 10)
    let stability
    if (days <= 0) {
        const grown = Math.pow(s, -w[19]) * Math.exp(w[17] * (grade - 3 + w[18]))
        stability = s * (knew ? Math.max(grown, 1) : grown)
    } else {
        const r = retrievability(days, s)
        stability = knew ? s * (1 + Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp(w[10] * (1 - r)) - 1) * (grade === hard ? w[15] : grade === easy ? w[16] : 1))
                         : Math.min(w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp(w[14] * (1 - r)), s / Math.exp(w[17] * w[18]))
    }
    return { stability: clamp(stability, 0.001, 36500), difficulty }
}

export function interval(stability, random = Math.random) {
    const days = clamp(Math.round(stability), 1, 36500)
    if (days < 2.5)
        return days
    const spread = [[2.5, 7, 0.15], [7, 20, 0.1], [20, Infinity, 0.05]].reduce((sum, [start, end, part]) => sum + part * Math.max(Math.min(days, end) - start, 0), 0)
    const low = Math.max(2, Math.round(days - spread))
    const high = Math.round(days + spread)
    return low + Math.floor(random() * (high - low + 1))
}
