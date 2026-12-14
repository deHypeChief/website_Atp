import Elysia from "elysia";
import coachAuth from "./auth";
import portal from "./portal";
import coachPortalAdmin from "./admin";
import playerTraining from "./player";

const coachPortalPlugin = new Elysia().use(coachAuth).use(portal).use(coachPortalAdmin).use(playerTraining);
export default coachPortalPlugin;
