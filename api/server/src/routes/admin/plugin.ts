import Elysia from "elysia";
import signAdmin from "./controllers/signAdmin";
import createAdmin from "./controllers/createAdmin";
import analytics from "./controllers/analytics";
import userDetails from "./controllers/userDetails";
import tickets from "./controllers/tickets";
import mailHealth from "./controllers/mailHealth";
import security from "./controllers/security";
import adminAccounts from "./controllers/adminAccounts";
import today from "./controllers/today";
import plans from "./controllers/plans";
import tournaments from "./controllers/tournaments";
import payments from "./controllers/payments";

const admin = new Elysia({
    prefix: "/admin"
})
    .use(signAdmin)
    .use(mailHealth)
    .use(adminAccounts)
    .use(security)
    .use(today)
    .use(plans)
    .use(tournaments)
    .use(payments)
    .use(createAdmin)
    .use(analytics)
    .use(userDetails)
    .use(tickets)


export default admin