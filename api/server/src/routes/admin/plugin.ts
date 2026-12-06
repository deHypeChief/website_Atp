import Elysia from "elysia";
import signAdmin from "./controllers/signAdmin";
import createAdmin from "./controllers/createAdmin";
import analytics from "./controllers/analytics";

const admin = new Elysia({
    prefix: "/admin"
})
    .use(signAdmin)
    .use(createAdmin)
    .use(analytics)


export default admin