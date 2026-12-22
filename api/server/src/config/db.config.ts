import mongoose from "mongoose";

/** The database address with any password hidden, safe to print in logs. */
export function redactUri(uri = "") {
    return uri.replace(/\/\/([^:@/]+):([^@/]+)@/, "//$1:****@");
}

export function connectDb(): void {
    const uri = Bun.env.MONGO_URI;
    if (!uri) {
        console.error("MONGO_URI is not set.");
        process.exit(1);
    }
    mongoose
        .connect(uri, { serverSelectionTimeoutMS: 15000 })
        .then(() => console.log(`MongoDB connected (${redactUri(uri).replace(/\?.*$/, "")})`))
        .catch((err) => {
            // The driver's message can include the address; print it with the password hidden.
            console.error("Could not connect to MongoDB:", redactUri(String(err?.message || err)));
            process.exit(1);
        });
}
