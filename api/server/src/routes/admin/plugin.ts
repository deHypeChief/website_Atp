import Elysia from "elysia";
import signAdmin from "./controllers/signAdmin";
import createAdmin from "./controllers/createAdmin";
import analytics from "./controllers/analytics";
import userDetails from "./controllers/userDetails";

const admin = new Elysia({
    prefix: "/admin"
})
    .use(signAdmin)
    .use(createAdmin)
    .use(analytics)
    .use(userDetails)


export default admin