import Elysia from "elysia";
import signAdmin from "./controllers/signAdmin";
import createAdmin from "./controllers/createAdmin";
import analytics from "./controllers/analytics";
import userDetails from "./controllers/userDetails";
import tickets from "./controllers/tickets";
import mailHealth from "./controllers/mailHealth";
import adminAccounts from "./controllers/adminAccounts";
import today from "./controllers/today";

const admin = new Elysia({
    prefix: "/admin"
})
    .use(signAdmin)
    .use(mailHealth)
    .use(adminAccounts)
    .use(today)
    .use(createAdmin)
    .use(analytics)
    .use(userDetails)
    .use(tickets)


export default admin