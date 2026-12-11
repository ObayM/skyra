export function sessionsOf(data) {
    return Object.assign({}, data.sessions, data.session ? { [data.provider ?? "claude"]: data.session } : {})
}
