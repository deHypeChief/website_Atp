/**
 * Seed scripts create demo data with known passwords. They refuse to run against a database that
 * isn't on this machine, unless SEED_ALLOW_REMOTE=yes is set on purpose.
 */
export function assertLocalDatabase(uri = Bun.env.MONGO_URI || "") {
    const local = /^mongodb:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\//.test(uri);
    if (!local && Bun.env.SEED_ALLOW_REMOTE !== "yes") {
        console.error("Refusing to seed a database that isn't on this machine. Point MONGO_URI at a local database.");
        process.exit(1);
    }
}
