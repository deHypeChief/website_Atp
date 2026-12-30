/**
 * Every piece of editable website copy is declared here once. The admin form is generated
 * from this list and the client reads resolved values by key, so adding a new editable
 * string means adding one entry — no schema change, no admin form change.
 *
 * `default` is the copy the site ships with; it renders until an admin overrides it.
 * `legacy` points at the old flat `pages.*` field so values entered before this registry
 * existed keep showing up.
 *
 * Line breaks: use \n where the design renders a hard break (the client converts them).
 */

export type CopyFieldType = "heading" | "text";

export interface CopyField {
    key: string;
    label: string;
    type: CopyFieldType;
    default: string;
    legacy?: string;
}

export interface CopyGroup {
    id: string;
    label: string;
    fields: CopyField[];
}

export const COPY_GROUPS: CopyGroup[] = [
    {
        id: "home",
        label: "Home page",
        fields: [
            { key: "home.hero.eyebrow", label: "Hero eyebrow", type: "heading", default: "Amateur Tennis Pro · Abuja" },
            { key: "home.hero.title", label: "Hero title", type: "heading", default: "Own the court.\nBuild your game.", legacy: "homePageTitle" },
            { key: "home.hero.text", label: "Hero text", type: "text", default: "Training, competition and a tennis community built for every level of ambition." },
            { key: "home.hero.primaryCta", label: "Hero primary button", type: "heading", default: "Join the club" },
            { key: "home.hero.secondaryCta", label: "Hero secondary button", type: "heading", default: "Find training" },

            { key: "home.stats.players.value", label: "Stat 1 value", type: "heading", default: "500+" },
            { key: "home.stats.players.label", label: "Stat 1 label", type: "heading", default: "active players" },
            { key: "home.stats.coaches.value", label: "Stat 2 value", type: "heading", default: "20+" },
            { key: "home.stats.coaches.label", label: "Stat 2 label", type: "heading", default: "ATP coaches" },
            { key: "home.stats.events.value", label: "Stat 3 value", type: "heading", default: "12" },
            { key: "home.stats.events.label", label: "Stat 3 label", type: "heading", default: "annual events" },
            { key: "home.stats.home.value", label: "Stat 4 value", type: "heading", default: "Abuja" },
            { key: "home.stats.home.label", label: "Stat 4 label", type: "heading", default: "home court" },

            { key: "home.intro.eyebrow", label: "Intro eyebrow", type: "heading", default: "Built around the player" },
            { key: "home.intro.title", label: "Intro title", type: "heading", default: "More than a place to hit balls.", legacy: "homePageAboutTitle" },
            { key: "home.intro.text", label: "Intro text", type: "text", default: "ATP combines structured training, real competition and a welcoming club culture so every player has a clear next step.", legacy: "homePageAboutText" },
            { key: "home.intro.cta", label: "Intro button", type: "heading", default: "Meet ATP" },

            { key: "home.programs.performance.eyebrow", label: "Program 1 eyebrow", type: "heading", default: "Performance track" },
            { key: "home.programs.performance.title", label: "Program 1 title", type: "heading", default: "Train with intent" },
            { key: "home.programs.performance.text", label: "Program 1 text", type: "text", default: "Structured sessions for players ready to build technique, movement and match confidence." },
            { key: "home.programs.junior.eyebrow", label: "Program 2 eyebrow", type: "heading", default: "Junior pathway" },
            { key: "home.programs.junior.title", label: "Program 2 title", type: "heading", default: "Start them strong" },
            { key: "home.programs.junior.text", label: "Program 2 text", type: "text", default: "Age-aware coaching that makes every lesson active, safe and genuinely fun." },
            { key: "home.programs.clubhouse.eyebrow", label: "Program 3 eyebrow", type: "heading", default: "The clubhouse" },
            { key: "home.programs.clubhouse.title", label: "Program 3 title", type: "heading", default: "Find your people" },
            { key: "home.programs.clubhouse.text", label: "Program 3 text", type: "text", default: "Talk tennis, challenge your instincts and stay connected beyond the final point." },
            { key: "home.programs.about.eyebrow", label: "Our story card eyebrow (phones)", type: "heading", default: "Our story" },
            { key: "home.programs.about.title", label: "Our story card title (phones)", type: "heading", default: "Opening doors through tennis" },
            { key: "home.programs.about.text", label: "Our story card text (phones)", type: "text", default: "How ATP began, and how the ATP Junior Championship gives children scholarships, educational support and kit." },

            { key: "home.feature.eyebrow", label: "Coaching band eyebrow", type: "heading", default: "PLAY WITH A PLAN" },
            { key: "home.feature.title", label: "Coaching band title", type: "heading", default: "A better game starts with better feedback.", legacy: "homePageCoachTitle" },
            { key: "home.feature.text", label: "Coaching band text", type: "text", default: "Work with coaches who meet you at your level, then build every session around where you want to go.", legacy: "homePageCoachText" },
            { key: "home.feature.cta", label: "Coaching band button", type: "heading", default: "Explore coaching" },
            { key: "home.feature.metricOneValue", label: "Coaching metric 1 value", type: "heading", default: "1:1" },
            { key: "home.feature.metricOneLabel", label: "Coaching metric 1 label", type: "heading", default: "Personal coaching" },
            { key: "home.feature.metricTwoValue", label: "Coaching metric 2 value", type: "heading", default: "All" },
            { key: "home.feature.metricTwoLabel", label: "Coaching metric 2 label", type: "heading", default: "Skill levels" },

            { key: "home.tournaments.eyebrow", label: "Tournaments eyebrow", type: "heading", default: "Competition calendar" },
            { key: "home.tournaments.title", label: "Tournaments title", type: "heading", default: "Put your game in play." },
            { key: "home.tournaments.text", label: "Tournaments text", type: "text", default: "Club tournaments turn training into match experience—competitive, organised and open to ATP players." },
            { key: "home.tournaments.cta", label: "Tournaments button", type: "heading", default: "All tournaments" },
            { key: "home.tournaments.empty", label: "Tournaments empty state", type: "text", default: "No tournament on right now." },

            { key: "home.membership.eyebrow", label: "Membership eyebrow", type: "heading", default: "Membership" },
            { key: "home.membership.title", label: "Membership title", type: "heading", default: "Choose how you play." },
            { key: "home.membership.text", label: "Membership text", type: "text", default: "Start free. Move up when you want more training, access and club benefits." },
            { key: "home.membership.cta", label: "Membership button", type: "heading", default: "See membership plans" },

            { key: "home.youth.eyebrow", label: "Junior band eyebrow", type: "heading", default: "Junior tennis" },
            { key: "home.youth.title", label: "Junior band title", type: "heading", default: "Confidence starts here." },
            { key: "home.youth.text", label: "Junior band text", type: "text", default: "Our junior pathway gives young players the coaching, movement skills and encouragement to enjoy the game for life." },
            // This button opens the picture vault, so the shipped label describes that.
            { key: "home.youth.cta", label: "Junior band button (links to the picture vault)", type: "heading", default: "Open the picture vault" },
            { key: "home.community.previewTag", label: "Community preview badge", type: "heading", default: "Live in the clubhouse" },
            { key: "home.youth.badgeValue", label: "Junior badge value", type: "heading", default: "8–17" },
            { key: "home.youth.badgeLabel", label: "Junior badge label", type: "heading", default: "Age-aware development" },

            { key: "home.community.eyebrow", label: "Community eyebrow", type: "heading", default: "THE ATP CLUBHOUSE" },
            { key: "home.community.title", label: "Community title", type: "heading", default: "Tennis is better\nwith people." },
            { key: "home.community.text", label: "Community text", type: "text", default: "Join the conversation, answer the weekly challenge and keep the match going." },
            { key: "home.community.cta", label: "Community button", type: "heading", default: "Enter community" },

            { key: "home.stories.eyebrow", label: "News eyebrow", type: "heading", default: "Courtside notes" },
            { key: "home.stories.title", label: "News title", type: "heading", default: "Fresh from the baseline." },
            { key: "home.stories.cta", label: "News button", type: "heading", default: "All stories" },

            { key: "home.coaches.eyebrow", label: "Coaches eyebrow", type: "heading", default: "The coaching team" },
            { key: "home.coaches.title", label: "Coaches title", type: "heading", default: "Meet\nyour coach." },
            { key: "home.coaches.text", label: "Coaches text", type: "text", default: "Coaches who meet you at your level and build every session around where you want to go." },
            { key: "home.coaches.cta", label: "Coaches button", type: "heading", default: "All coaches" },

            { key: "home.join.eyebrow", label: "Join eyebrow", type: "heading", default: "The club" },
            { key: "home.join.title", label: "Join title", type: "heading", default: "Join\nthe club." },
            { key: "home.join.text", label: "Join text", type: "text", default: "A free account gets you the dashboard, tournament entry and the clubhouse. Premium adds training discounts and early entry." },
            { key: "home.join.cta", label: "Join button", type: "heading", default: "Create your account" },
            { key: "home.join.secondary", label: "Join second button", type: "heading", default: "See membership" },
            { key: "home.newsletter.label", label: "Newsletter label", type: "text", default: "Tournament news, training notes and club updates." },
        ],
    },
    {
        id: "about",
        label: "About page",
        fields: [
            { key: "aboutPage.hero.eyebrow", label: "Hero eyebrow", type: "heading", default: "About ATP" },
            { key: "aboutPage.hero.title", label: "Hero title", type: "heading", default: "Opening doors\nthrough tennis." },
            { key: "aboutPage.hero.body", label: "Hero text", type: "text", default: "Amateur Tennis Pro is a tennis club from Abuja. We coach players of every level, run junior and senior tournaments, and through the ATP Junior Championship give children scholarships, educational support, sportswear and equipment." },
            { key: "aboutPage.hero.cta", label: "Hero button (downloads the profile)", type: "heading", default: "Read the full story" },
            { key: "aboutPage.hero.cta2", label: "Hero second button", type: "heading", default: "Partner with us" },
            { key: "aboutPage.manifesto.eyebrow", label: "Purpose eyebrow", type: "heading", default: "Why we exist" },
            { key: "aboutPage.manifesto.title", label: "Purpose statement", type: "text", default: "Talent is everywhere. Opportunity is not. We are here to close the gap." },
            { key: "aboutPage.story.eyebrow", label: "Story eyebrow", type: "heading", default: "Our story" },
            { key: "aboutPage.story.title", label: "Story heading", type: "heading", default: "It started with one simple idea." },
            { key: "aboutPage.story.body", label: "Story text", type: "text", default: "ATP began in Abuja in 2023 with one belief: anyone who loves tennis should have somewhere to learn, to compete and to belong. Not only members of private clubs. Anyone. It started with a single tournament for amateur players." },
            { key: "aboutPage.story.textSecondary", label: "Story second paragraph", type: "text", default: "From that idea grew a club of players, coaches and families, a calendar of tournaments, our own clothing brand and the app that ties it all together. At the heart of it is the ATP Junior Championship." },
            { key: "aboutPage.story.badgeValue", label: "Story figure", type: "heading", default: "80+" },
            { key: "aboutPage.story.badgeLabel", label: "Story figure label", type: "heading", default: "children reached through the Junior Championship" },
            { key: "aboutPage.championship.eyebrow", label: "Championship eyebrow", type: "heading", default: "Our flagship" },
            { key: "aboutPage.championship.title", label: "Championship heading", type: "heading", default: "The ATP Junior Championship" },
            { key: "aboutPage.championship.body", label: "Championship text", type: "text", default: "Far more than a tournament. Coaching, equipment and competition cost more than many families can afford, and school has to come first. The championship removes those barriers, so a child’s future in tennis depends on their ability and effort, not their circumstances. Two editions so far, the latest in August 2026, and every child who takes part goes home with something." },
            { key: "aboutPage.pillar1.title", label: "First pillar heading", type: "heading", default: "Scholarships" },
            { key: "aboutPage.pillar1.detail", label: "First pillar text", type: "text", default: "More than four children so far have had a full year of school fees paid, so the most promising juniors stay in school while their tennis grows." },
            { key: "aboutPage.pillar2.title", label: "Second pillar heading", type: "heading", default: "Educational support" },
            { key: "aboutPage.pillar2.detail", label: "Second pillar text", type: "text", default: "School bags, notebooks, writing materials and other supplies, because champions are built in classrooms too." },
            { key: "aboutPage.pillar3.title", label: "Third pillar heading", type: "heading", default: "Sportswear and equipment" },
            { key: "aboutPage.pillar3.detail", label: "Third pillar text", type: "text", default: "Tennis caps, rackets and accessories, so no child is held back by what their family can’t afford." },
            { key: "aboutPage.pillar4.title", label: "Fourth pillar heading", type: "heading", default: "Recognition and confidence" },
            { key: "aboutPage.pillar4.text", label: "Fourth pillar text", type: "text", default: "Medals, trophies and a stage to shine. For many children it is the first time their talent is celebrated in public." },
            { key: "aboutPage.partner.title", label: "Partner box heading", type: "heading", default: "Help us reach more children." },
            { key: "aboutPage.partner.body", label: "Partner box text", type: "text", default: "For the next edition we want to reach 400 children, with a budget of ₦7 million. Sponsor a child, fund a scholarship, back the edition or support education. Partners receive an impact report after every edition." },
            { key: "aboutPage.partner.cta", label: "Partner box button", type: "heading", default: "Partner with us" },
            { key: "aboutPage.work.eyebrow", label: "What we do eyebrow", type: "heading", default: "What we do" },
            { key: "aboutPage.work.title", label: "What we do heading", type: "heading", default: "One club, every part of the game." },
            { key: "aboutPage.team.eyebrow", label: "Team eyebrow", type: "heading", default: "The team" },
            { key: "aboutPage.team.title", label: "Team heading", type: "heading", default: "The people behind ATP." },
            { key: "aboutPage.team.text", label: "Team text", type: "text", default: "ATP was founded in 2023 by Ikenna George Ononiwu, a tennis enthusiast and sports entrepreneur who wanted to make the game more accessible, more competitive and better organised in Nigeria. Today a small team runs the club, its events, the store and the technology." },
            { key: "aboutPage.coaches.eyebrow", label: "Coaches eyebrow", type: "heading", default: "Our coaches" },
            { key: "aboutPage.coaches.title", label: "Coaches heading", type: "heading", default: "Certified, experienced, and at home with every level." },
            { key: "aboutPage.coaches.cta", label: "Coaches button", type: "heading", default: "Meet every coach" },
            { key: "aboutPage.vision.eyebrow", label: "Vision eyebrow", type: "heading", default: "Our vision" },
            { key: "aboutPage.vision.title", label: "Vision heading", type: "heading", default: "Tennis within reach." },
            { key: "aboutPage.vision.body", label: "Vision text", type: "text", default: "To grow ATP into a leading African sports platform that inspires participation, discovers talent and creates opportunities through tennis." },
            { key: "aboutPage.mission.eyebrow", label: "Mission eyebrow", type: "heading", default: "Our mission" },
            { key: "aboutPage.mission.title", label: "Mission heading", type: "heading", default: "Progress with purpose." },
            { key: "aboutPage.mission.text", label: "Mission text", type: "text", default: "Build confident players through excellent coaching, meaningful competition and real support for the children who need it most." },
            { key: "aboutPage.download.eyebrow", label: "Download eyebrow", type: "heading", default: "See the full story" },
            { key: "aboutPage.download.title", label: "Download heading", type: "heading", default: "About ATP, in full." },
            { key: "aboutPage.download.text", label: "Download text", type: "text", default: "Our story, the ATP Junior Championship and what it gives children, our coaches, how our tournaments work, the ATP community, ATP ROYALE and how to partner with us, with photographs from our courts." },
            { key: "aboutPage.download.cta", label: "Download button", type: "heading", default: "Download About ATP" },
        ],
    },
    {
        id: "coaching",
        label: "Coaching page",
        fields: [
            { key: "coaching.hero.eyebrow", label: "Hero eyebrow", type: "heading", default: "ATP coaching" },
            { key: "coaching.hero.title", label: "Hero title", type: "heading", default: "Train with\na clear plan." },
            { key: "coaching.hero.text", label: "Hero text", type: "text", default: "Find a coach who understands your level, your ambition and the work between the two." },
            { key: "coaching.hero.cta", label: "Hero button", type: "heading", default: "Start training" },
            { key: "coaching.method.eyebrow", label: "Method eyebrow", type: "heading", default: "The ATP method" },
            { key: "coaching.method.title", label: "Method title", type: "heading", default: "Feedback you can use." },
            { key: "coaching.method.text", label: "Method text", type: "text", default: "Every programme connects technique, movement and match decisions—so improvement carries from the training court into competition." },
            { key: "coaching.method.stepOneTitle", label: "Step 1 title", type: "heading", default: "Assess" },
            { key: "coaching.method.stepOneText", label: "Step 1 text", type: "text", default: "Start with the player you are today." },
            { key: "coaching.method.stepTwoTitle", label: "Step 2 title", type: "heading", default: "Build" },
            { key: "coaching.method.stepTwoText", label: "Step 2 text", type: "text", default: "Train the details that unlock your game." },
            { key: "coaching.method.stepThreeTitle", label: "Step 3 title", type: "heading", default: "Compete" },
            { key: "coaching.method.stepThreeText", label: "Step 3 text", type: "text", default: "Turn practice into confident decisions." },
            { key: "coaching.roster.eyebrow", label: "Roster eyebrow", type: "heading", default: "Meet the team" },
            { key: "coaching.roster.title", label: "Roster title", type: "heading", default: "Coaches behind the progress." },
            { key: "coaching.roster.text", label: "Roster text", type: "text", default: "Choose a profile to learn more about their experience and coaching focus." },
            { key: "coaching.roster.loading", label: "Roster loading state", type: "text", default: "Preparing the coaching team…" },
            { key: "coaching.roster.empty", label: "Roster empty state", type: "text", default: "Coach profiles are being prepared." },
        ],
    },
    {
        id: "membership",
        label: "Membership pages",
        fields: [
            { key: "membership.hero.text", label: "Hero text (all plans)", type: "text", default: "Choose a plan, pair with a coach and build a routine that keeps your game moving." },
            { key: "membership.children.title", label: "Junior hero title", type: "heading", default: "A strong start\nfor young players." },
            { key: "membership.adult.title", label: "Adult hero title", type: "heading", default: "Make tennis\npart of your week." },
            { key: "membership.combo.title", label: "Combo hero title", type: "heading", default: "Train together.\nGrow together." },
            { key: "membership.step.plan.title", label: "Step 1 title", type: "heading", default: "Choose how you want to play." },
            { key: "membership.step.plan.text", label: "Step 1 text", type: "text", default: "Every plan connects you to the ATP community. Select the level of coaching and access that fits your goals." },
            { key: "membership.step.coach.eyebrow", label: "Step 2 eyebrow", type: "heading", default: "PERSONAL SUPPORT" },
            { key: "membership.step.coach.title", label: "Step 2 title", type: "heading", default: "Pick your coach." },
            { key: "membership.step.coach.text", label: "Step 2 text", type: "text", default: "Choose the coaching profile that best matches your plan and the way you want to develop." },
            { key: "membership.step.duration.eyebrow", label: "Step 3 eyebrow", type: "heading", default: "COMMITMENT" },
            { key: "membership.step.duration.title", label: "Step 3 title", type: "heading", default: "Set your training rhythm." },
            { key: "membership.step.duration.text", label: "Step 3 text", type: "text", default: "Longer plans reward consistency with better value." },
            { key: "membership.special.title", label: "Special plans heading", type: "heading", default: "Special plans" },
            { key: "membership.special.text", label: "Special plans text", type: "text", default: "Built for more than one player — families and couples train on a single plan." },
            { key: "membership.empty.plans", label: "No plans message", type: "text", default: "Membership plans are being prepared." },
            { key: "membership.empty.coaches", label: "No coaches message", type: "text", default: "No matching coaches are available yet." },
        ],
    },
    {
        id: "tournaments",
        label: "Tournaments page",
        fields: [
            { key: "tournaments.hero.eyebrow", label: "Hero eyebrow", type: "heading", default: "ATP competition" },
            { key: "tournaments.hero.title", label: "Hero title", type: "heading", default: "Put your game\non the line." },
            { key: "tournaments.hero.text", label: "Hero text", type: "text", default: "Organised match play for juniors and adults who want the focus, energy and growth that only competition brings." },
            { key: "tournaments.hero.cta", label: "Hero button", type: "heading", default: "Enter a tournament" },
            { key: "tournaments.calendar.eyebrow", label: "Calendar eyebrow", type: "heading", default: "Competition calendar" },
            { key: "tournaments.calendar.title", label: "Calendar title", type: "heading", default: "Your next match starts here." },
            { key: "tournaments.calendar.text", label: "Calendar text", type: "text", default: "Choose an event that fits your level. ATP members can register from their player dashboard." },
            { key: "tournaments.calendar.empty", label: "No tournaments message", type: "text", default: "No tournament on right now." },
            { key: "tournaments.archive.eyebrow", label: "Archive eyebrow", type: "heading", default: "Championship archive" },
            { key: "tournaments.archive.title", label: "Archive title", type: "heading", default: "Earned on court." },
            { key: "tournaments.archive.text", label: "Archive text", type: "text", default: "Every draw leaves a record. Meet the champions and finalists who raised the standard." },
            { key: "tournaments.pastDraws.eyebrow", label: "Past tournament draws eyebrow", type: "heading", default: "Past tournament draws" },
            { key: "tournaments.pastDraws.title", label: "Past tournament draws title", type: "heading", default: "Every draw, round by round." },
            { key: "tournaments.pastDraws.text", label: "Past tournament draws text", type: "text", default: "See how each tournament unfolded, from the first round to the final. Champions and finalists are in the championship archive." },
            { key: "tournaments.entry.eyebrow", label: "How to enter eyebrow", type: "heading", default: "How to enter" },
            { key: "tournaments.entry.title", label: "How to enter title", type: "heading", default: "Four steps to match day." },
            { key: "tournaments.entry.stepOne", label: "Entry step 1", type: "heading", default: "Create your account" },
            { key: "tournaments.entry.stepTwo", label: "Entry step 2", type: "heading", default: "Choose membership" },
            { key: "tournaments.entry.stepThree", label: "Entry step 3", type: "heading", default: "Book your tournament" },
            { key: "tournaments.entry.stepFour", label: "Entry step 4", type: "heading", default: "Show up ready" },
        ],
    },
    {
        id: "contact",
        label: "Contact page",
        fields: [
            { key: "contact.hero.eyebrow", label: "Hero eyebrow", type: "heading", default: "TALK TO ATP" },
            { key: "contact.hero.title", label: "Hero title", type: "heading", default: "Let’s get you\non court." },
            { key: "contact.hero.location", label: "Location line", type: "heading", default: "Abuja, Nigeria" },
            { key: "contact.hero.email", label: "Contact email", type: "heading", default: "admin@atpinternational.org" },
            { key: "contact.form.eyebrow", label: "Form eyebrow", type: "heading", default: "START HERE" },
            { key: "contact.form.title", label: "Form title", type: "heading", default: "What can we help with?" },
            { key: "contact.intent.play.title", label: "Option 1 title", type: "heading", default: "I want to play" },
            { key: "contact.intent.play.text", label: "Option 1 text", type: "text", default: "Training, membership or tournaments" },
            { key: "contact.intent.coach.title", label: "Option 2 title", type: "heading", default: "I want to coach" },
            { key: "contact.intent.coach.text", label: "Option 2 text", type: "text", default: "Join the ATP coaching team" },
            { key: "contact.intent.support.title", label: "Option 3 title", type: "heading", default: "I need support" },
            { key: "contact.intent.support.text", label: "Option 3 text", type: "text", default: "Help with my account or booking" },
            { key: "contact.form.submit", label: "Submit button", type: "heading", default: "Open email" },
            { key: "contact.form.note", label: "Form note", type: "text", default: "This opens your email app with the enquiry prepared." },
        ],
    },
    {
        id: "tutorials",
        label: "Coach tutorials page",
        fields: [
            { key: "tutorials.hero.eyebrow", label: "Hero eyebrow", type: "heading", default: "Picture vault" },
            { key: "tutorials.hero.title", label: "Hero title", type: "heading", default: "Free lessons from our coaches." },
            { key: "tutorials.hero.text", label: "Hero text", type: "text", default: "Every week our coaches film a short lesson on one part of the game. Watch, take one cue to court, and come back next week for another." },
        ],
    },
    {
        id: "leaderboard",
        label: "Leaderboard",
        fields: [
            { key: "leaderboard.hero.eyebrow", label: "Hero eyebrow", type: "heading", default: "ATP standings" },
            { key: "leaderboard.hero.title", label: "Hero title", type: "heading", default: "The leaderboard." },
            { key: "leaderboard.hero.text", label: "Hero text", type: "text", default: "Every ATP player ranked on the points they have won. Medals go to the top three." },
            { key: "leaderboard.note", label: "Ranking note", type: "text", default: "Points come from how far you go. A tournament match won earns 10 in the Round of 16, 20 in a quarter-final, 35 in a semi-final and 50 in the final, plus 25 for the champion. A friendly won earns 5. Players level on points are split by wins, then game difference (games won minus games lost)." },
        ],
    },
    {
        id: "vault",
        label: "Picture vault",
        fields: [
            { key: "vault.hero.eyebrow", label: "Hero eyebrow", type: "heading", default: "Picture vault" },
            { key: "vault.hero.title", label: "Hero title", type: "heading", default: "Every match, every medal, every smile." },
            { key: "vault.hero.text", label: "Hero text", type: "text", default: "Photographs from ATP tournaments, junior championships, training and club life, album by album." },
            { key: "vault.empty", label: "Empty state text", type: "text", default: "Photographs from this season are being sorted into albums. Check back shortly." },
        ],
    },
];

export const COPY_FIELDS: CopyField[] = COPY_GROUPS.flatMap(group => group.fields);
export const COPY_KEYS = new Set(COPY_FIELDS.map(field => field.key));
export const COPY_DEFAULTS: Record<string, string> = Object.fromEntries(
    COPY_FIELDS.map(field => [field.key, field.default]),
);

// Placeholder copy left over from the original template should never win over a real default.
const isUsable = (value?: unknown): value is string =>
    typeof value === "string" && value.trim().length > 0 && !/lorem ipsum|cras tincidunt/i.test(value);

/**
 * Resolves every registered key to the value the site should render:
 * admin override, then the legacy flat `pages.*` value, then the shipped default.
 */
export const resolveCopy = (
    overrides: Record<string, unknown> = {},
    legacyPages: Record<string, unknown> = {},
): Record<string, string> => {
    const resolved: Record<string, string> = {};
    for (const field of COPY_FIELDS) {
        const override = overrides[field.key];
        if (isUsable(override)) { resolved[field.key] = override; continue; }
        const legacy = field.legacy ? legacyPages[field.legacy] : undefined;
        resolved[field.key] = isUsable(legacy) ? legacy : field.default;
    }
    return resolved;
};
