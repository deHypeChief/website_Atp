import Elysia from "elysia";
import Tournament from "../model";
import { isAdmin_Authenticated } from "../../../middleware/isAdminAuth";
import { getPerks } from "../../../lib/memberPerks";

const createTour = new Elysia()
    .use(isAdmin_Authenticated)
    .post("/createTour", async ({ set, body }) => {
        const {
            name,
            category,
            location,
            date,
            time,
            tournamentImgURL,
            price
        } = body as { name?: string; category?: string; location?: string; date?: string; time?: string; tournamentImgURL?: string; price?: number };
        const nameCheck = await Tournament.findOne({name})
        if(nameCheck){
            set.status = 400
            return { 
                message: 'A tournament with that name already exists. Choose another name.' 
            };
        }

        try {
            // Create a new video document
            // Members-first: Premium members can register straight away, everyone else after the head start.
            const { earlyAccessHours } = await getPerks();
            const newTour = new Tournament({
                publicRegistrationAt: earlyAccessHours > 0 ? new Date(Date.now() + earlyAccessHours * 3600_000) : null,
                name,
                category,
                location,
                date,
                time,
                tournamentImgURL,
                price
            });

            // Save the video metadata in MongoDB
            const tour = await newTour.save();
            set.status = 200
            return {
                message: 'Tournament uploaded and saved successfully',
                tour
            };
        } catch (error) {
            console.error(error);
            set.status = 500
            return {
                status: 500,
                message: 'An error occurred while uploading the tournament.'
            };
        }
    })

export default createTour


// levels
// kids amatuer
// Kids Mid-level
// kids Professional 
// adult Amateur
// adult Mid-level
// adult Professional 