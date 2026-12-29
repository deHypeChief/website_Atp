/* eslint-disable no-useless-catch */
import api from "@/lib/axios";

// Fetch all users
export const getUsers = async () => {
	try {
		const response = await api.get('/admin/getUsers');
		return response.data.users.reverse();
	} catch (error) {
		//console.error("Error fetching users:", error);
		throw error; // Handle or rethrow error
	}
};

// Fetch all tournaments
export const getTours = async () => {
	try {
		const response = await api.get('/tour/admin/getTournaments');
		return response.data.tours.reverse();
	} catch (error) {
		//console.error("Error fetching tournaments:", error);
		throw error;
	}
};

// Fetch all matches (ensure the endpoint is correct)
export async function getMatches() {
	try {
		const response = await api.get('/match/admin/getMatches');
		return response.data.matches.reverse();
	} catch (error) {
		//console.error("Error fetching matches:", error);
		throw error;
	}
}


export async function verifyToken(payload: {
	token: string
}) {
	try {
		const response = await api.get(`/match/admin/tourCheck/${payload.token}`);
		return response.data;
	} catch (error) {
		//console.error("Error fetching matches:", error);
		throw error;
	}
}


export async function getCoaches() {
	// Every coach with private details and hidden ones too (the website's list leaves those out).
	const response = await api.get(`/coach/admin/all`);
	return response.data.coaches;
}
/** Adds a coach (no id) or saves changes to one. */
export const saveCoach = async (id: string | undefined, payload: Record<string, unknown>) =>
	(id ? await api.put(`/coach/admin/${id}`, payload) : await api.post(`/coach/admin`, payload)).data as { message: string, coach: unknown }

/** Coach portal logins: email an invite code, or switch access on or off. */
export const inviteCoach = async (id: string) => (await api.post(`/coach/admin/${id}/invite`)).data as { message: string }
export const setCoachPassword = async (id: string, password: string) => (await api.post(`/coach/admin/${id}/password`, { password })).data as { message: string }
export const setCoachPortal = async (id: string, access: boolean) => (await api.post(`/coach/admin/${id}/portal`, { access })).data as { message: string }
export type CoachActivity = Record<string, { classes: number, classesDone: number, assessments: number }>
export const getCoachActivity = async () => (await api.get(`/coach/admin/portal-activity`)).data.activity as CoachActivity





export async function delTour(id, force = false) {
	try {
		const response = await api.post(`/tour/admin/delTournament/${id}${force ? "?force=true" : ""}`);
		return response.data;
	} catch (error) {
		//console.error("Error deleting Tout:", error);
		throw error;
	}
}

export const deleteCoach = async (id) => {
  try {
	
	const response = await api.get(`/coach/removeCoach/${id}`);
	alert("Coach Deleted Successfully") 
	window.location.reload()
	return response.data.coach;
  } catch (error) {
	// console.error("Error deleting coach", error);
	throw new Error(error.response.data.message);
  }
}



export async function getPaidUsers() {
	try {
		const response = await api.get(`/billing/pay/all/users/ontraning`);
		return response.data;
	} catch (error) {
		//console.error("Error getting coach:", error);
		throw error;
	}
}

export async function getLinkedPlayers() {
	try {
		const response = await api.get(`/assigncoach/listAssignments`);
		return response.data;
	} catch (error) {
		//console.error("Error getting coach:", error);
		throw error;
	}
}

export async function getSubedPlayers() {
	try {
		const response = await api.get(`/billing/pay/all`);
		return response.data;
	} catch (error) {
		//console.error("Error getting coach:", error);
		throw error;
	}
}


export async function getMatchCustom() {
	try {
		const response = await api.get(`/matchCustom/all`);
		return response.data;
	} catch (error) {
		//console.error("Error getting coach:", error);
		throw error;
	}
}

/** Records the result of a friendly match, or corrects a fixture that has not been played. */
export async function updateMatchCustom(id: string, payload: object) {
	const response = await api.put(`/matchCustom/${id}`, payload);
	return response.data;
}


export async function getNewsAdmin() {
	const response = await api.get('/news/admin');
	return response.data.articles;
}

export async function createNewsArticle(payload) {
	const response = await api.post('/news/admin', payload);
	return response.data;
}

export async function updateNewsArticle(id, payload) {
	const response = await api.put(`/news/admin/${id}`, payload);
	return response.data;
}

export async function deleteNewsArticle(id) {
	const response = await api.delete(`/news/admin/${id}`);
	return response.data;
}

export async function getSiteContentAdmin() {
	const response = await api.get('/site-content');
	// `copy` holds the resolved website text keyed by the copy registry.
	return { ...response.data.content, copy: response.data.copy || {} };
}

/** The list of editable website copy fields, grouped by page. Drives the content editor form. */
export async function getSiteCopySchema() {
	const response = await api.get('/site-content/schema');
	return response.data.groups || [];
}

/** Saves changed website copy. Payload is a flat { "home.hero.title": "..." } map. */
export async function updateSiteCopy(payload) {
	const response = await api.put('/site-content/admin/copy', payload);
	return response.data;
}

export async function updateSiteContent(payload) {
	const response = await api.put('/site-content/admin', payload);
	return response.data.content;
}

export async function createSiteReview(payload) {
	const response = await api.post('/site-content/admin/reviews', payload);
	return response.data.content;
}

export async function deleteSiteReview(id) {
	const response = await api.delete(`/site-content/admin/reviews/${id}`);
	return response.data.content;
}

export const getStoreOverview = async () => (await api.get('/store/admin/overview')).data;
export const createStoreProduct = async (payload:any) => (await api.post('/store/admin/products', payload)).data;
export const updateStoreProduct = async ({id,payload}:{id:string,payload:any}) => (await api.put(`/store/admin/products/${id}`, payload)).data;
export const archiveStoreProduct = async (id:string) => (await api.delete(`/store/admin/products/${id}`)).data;
export const updateStoreOrderStatus = async ({id,status,proof}:{id:string,status:string,proof?:{photo?:string,note?:string}}) => (await api.put(`/store/admin/orders/${id}/status`, {status,proof})).data;
/** ATP has received a vendor's items: they passed the check (vendor now owed), or failed (vendor replaces it, or the buyer is refunded). */
/** ATP acting on a vendor's part: they have it, it's at ATP, a reminder email, or a note of a call. */
export const vendorPartAction = async ({ id, vendorId, action, note }: { id: string, vendorId: string, action: 'have-it' | 'at-atp' | 'remind' | 'note', note?: string }) => (await api.post(`/store/admin/orders/${id}/parts/${vendorId}/${action}`, { note })).data;
export const checkVendorPart = async ({ id, vendorId, ok, note, failAction }: { id: string, vendorId: string, ok: boolean, note?: string, failAction?: 'replace' | 'refund' }) => (await api.post(`/store/admin/orders/${id}/parts/${vendorId}/check`, { ok, note, failAction })).data
export const uploadDeliveryProof = async (file: File) => { const form = new FormData(); form.append('image', file); return (await api.post(`/store/admin/uploads/proof`, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data as { message: string, imageUrl: string } }
export const updateStoreSettings = async (payload:any) => (await api.put('/store/admin/settings', payload)).data;
export const getStoreCustomers = async () => (await api.get('/store/admin/customers')).data.customers || [];

export const getEngagementAdmin = async () => (await api.get('/engagement/admin')).data.items;
export const createEngagement = async (payload:any) => (await api.post('/engagement/admin', payload)).data;
export const updateEngagement = async ({id,payload}:{id:string,payload:any}) => (await api.put(`/engagement/admin/${id}`, payload)).data;
export const deleteEngagement = async (id:string) => (await api.delete(`/engagement/admin/${id}`)).data;
export const getCommunityTopicsAdmin = async () => (await api.get('/community/admin/topics')).data.topics;
export const createCommunityTopic = async (payload:any) => (await api.post('/community/admin/topics', payload)).data;
export const updateCommunityTopic = async ({id,payload}:{id:string,payload:any}) => (await api.put(`/community/admin/topics/${id}`, payload)).data;
export const deleteCommunityTopic = async (id:string) => (await api.delete(`/community/admin/topics/${id}`)).data;
export const getCommunityCommentsAdmin = async () => (await api.get('/community/admin/comments')).data.comments;
export const moderateCommunityComment = async ({id,status}:{id:string,status:string}) => (await api.put(`/community/admin/comments/${id}/status`, {status})).data;

export const getMatchCentreAdmin = async () => (await api.get('/match-centre/admin/')).data;
export const saveMatchCentre = async ({tournamentId,payload}:{tournamentId:string,payload:any}) =>
	(await api.put(`/match-centre/admin/${tournamentId}`, payload)).data;

/** Training packages sold on the player billing page. Managed at /trainingPackages. */
export const getTrainingPackages = async () => (await api.get('/billing/packages/admin')).data.packages;
export const createTrainingPackage = async (payload:any) => (await api.post('/billing/packages/admin', payload)).data;
export const updateTrainingPackage = async ({id,payload}:{id:string,payload:any}) => (await api.put(`/billing/packages/admin/${id}`, payload)).data;
export const deleteTrainingPackage = async (id:string) => (await api.delete(`/billing/packages/admin/${id}`)).data;
/** Removes the product outright. Past orders keep their own copy of it and are unaffected. */
export const deleteStoreProduct = async (id:string) => (await api.delete(`/store/admin/products/${id}/permanent`)).data;

// Admin analytics for a date range (ISO strings). Previous-period comparison comes back too.
export async function getAnalytics({ from, to }: { from: string; to: string }) {
	const response = await api.get('/admin/analytics', { params: { from, to } });
	return response.data;
}

// Everyone registered for one tournament, for the drill-down and CSV export.
export async function getTournamentRegistrants(id: string) {
	const response = await api.get(`/admin/analytics/tournaments/${id}`);
	return response.data;
}

// Everything one user has signed up for: tournaments (paid entries), membership, training, coach, payments.
export const getUserOverview = async (id: string) => {
	const response = await api.get(`/admin/users/${id}/overview`);
	return response.data;
};

// Removes a friendly match (e.g. a demo); its points leave the leaderboard with it.
export const deleteMatchCustom = async (id: string) => (await api.delete(`/matchCustom/${id}`)).data;

// Changes a player's playing level.
export const updateUserLevel = async (id: string, level: string) => (await api.patch(`/admin/users/${id}/level`, { level })).data;
export const updateUserEmail = async (id: string, email: string) => (await api.patch(`/admin/users/${id}/email`, { email })).data as { message: string, email: string };

// Tournaments a match can be filed under, each with its paid entrants, plus the round names.
export const getMatchTournaments = async (): Promise<{ rounds: string[], tournaments: Array<{ id: string, name: string, date: string, entrants: Array<{ _id: string, name: string, username: string }> }> }> =>
	(await api.get(`/matchCustom/tournaments`)).data;

// Registers a player from a Paystack ticket reference (a payment that went through without a ticket).
export const ticketFromReference = async (reference: string, userId?: string) =>
	(await api.post(`/admin/tickets/from-reference`, { reference, userId })).data as { message: string, ticket?: string };

// Everyone who signed up in a date range, with the tournaments they hold a paid entry for.
export async function getSignupList({ from, to }: { from: string; to: string }) {
	const response = await api.get(`/admin/analytics/signups`, { params: { from, to } });
	return response.data as { players: Array<{ name: string; username: string; email: string; phone: string; level: string; signedUpAt: string; entries: Array<{ tournamentId: string; code: string }> }> };
}

// Tournament draw sheet: the lines set by the organisers, and releasing it to players.
export type DrawAdmin = { tournament: { id: string, name: string, date: string, location: string, closedAt?: string | null }, final?: { champion: { id: string, name: string }, finalist: { id: string, name: string } } | null, entrants: Array<{ _id: string, name: string, username?: string, level: string }>, draw: { size: number, slots: Array<string | null>, released: boolean, releasedAt?: string, revealed?: number } | null }
export const getDrawAdmin = async (tournamentId: string): Promise<DrawAdmin> => (await api.get(`/draws/admin/${tournamentId}`)).data;
export const saveDraw = async (tournamentId: string, size: number, slots: Array<string | null>) => (await api.put(`/draws/admin/${tournamentId}`, { size, slots })).data as { message: string };
export const releaseDraw = async (tournamentId: string, released: boolean) => (await api.post(`/draws/admin/${tournamentId}/release`, { released })).data as { message: string };

// Closing a tournament: off the match centre, into past tournaments, champion and finalist into Champions.
export const closeTournament = async (tournamentId: string) => (await api.post(`/draws/admin/${tournamentId}/close`)).data as { message: string, honourId: string }
export const reopenTournament = async (tournamentId: string) => (await api.post(`/draws/admin/${tournamentId}/reopen`)).data as { message: string }

// The championship archive on the website ("Earned on court").
export type Honour = {
  id: string, tournament: string | null, year: string, edition: string, division: string,
  champion: { name: string, photo: string | null }, finalist: { name: string, photo: string | null }, onWebsite: boolean,
}
export const getHonours = async () => ((await api.get('/honours/admin')).data.honours || []) as Honour[]
export const updateHonour = async (id: string, patch: Partial<{ year: string, edition: string, division: string, championName: string, finalistName: string }>) =>
  (await api.patch(`/honours/admin/${id}`, patch)).data as { message: string, honour: Honour }
export const uploadHonourPhoto = async (id: string, role: "champion" | "finalist", file: File) => {
  const form = new FormData(); form.append('image', file)
  return (await api.post(`/honours/admin/${id}/photo/${role}`, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data as { message: string, honour: Honour }
}
export const removeHonourPhoto = async (id: string, role: "champion" | "finalist") => (await api.delete(`/honours/admin/${id}/photo/${role}`)).data as { message: string, honour: Honour }
export const deleteHonour = async (id: string) => (await api.delete(`/honours/admin/${id}`)).data as { message: string }

// Results pasted the way they're posted in the WhatsApp group ("Rilwan Idris 6 4 7" / "Joseph 3 6 5").
export type ResultPreviewItem = {
  written: [string, string]
  sets: [number[], number[]]
  match?: number
  players?: Array<{ id: string, name: string, how: "name" | "opponent" }>
  winner?: string | null
  walkover?: boolean
  already?: string | null
  error?: string | null
}
export type ResultPreview = { round: string, rounds: string[], items: ResultPreviewItem[], leftover: string | null }
export const previewResults = async (tournamentId: string, text: string, round?: string) =>
  (await api.post(`/draws/admin/${tournamentId}/results/preview`, { text, round })).data as ResultPreview
export const saveResults = async (tournamentId: string, round: string, results: Array<{ players: [string, string], sets: [number[], number[]], walkover?: string }>) =>
  (await api.post(`/draws/admin/${tournamentId}/results`, { round, results })).data as { message: string, created: number, updated: number }

// Exception: register a player who has paid but whose Paystack reference can't be traced.
export const manualTicket = async (userId: string, tournamentId: string, note: string) =>
	(await api.post(`/admin/tickets/manual`, { userId, tournamentId, note })).data as { message: string, ticket?: string };

// Membership perks: the numbers the checkout applies and the website shows, and free-session requests.
export type PerkSettings = { trainingDiscount: number, tournamentDiscount: number, storeDiscount: number, earlyAccessHours: number, freeSessions: boolean, freeGroupLink: string, premiumGroupLink: string }
export const getPerkSettings = async () => (await api.get(`/perks/admin`)).data.settings as PerkSettings
export const savePerkSettings = async (settings: PerkSettings) => (await api.put(`/perks/admin`, settings)).data as { message: string, settings: PerkSettings }
export type FreeSessionRow = { _id: string, quarter: string, status: "requested" | "scheduled" | "done" | "cancelled", note: string, reply: string, venue: string, scheduledAt: string | null, createdAt: string, user?: { _id: string, fullName?: string, username?: string, email?: string, phoneNumber?: string }, coach?: { _id: string, coachName: string } | null }
export const getFreeSessions = async () => (await api.get(`/perks/admin/free-sessions`)).data.sessions as FreeSessionRow[]
export const updateFreeSession = async (id: string, payload: Record<string, unknown>) => (await api.patch(`/perks/admin/free-sessions/${id}`, payload)).data as { message: string }
export const openTournamentRegistration = async (id: string) => (await api.patch(`/tour/admin/tournaments/${id}/registration`, { openNow: true })).data as { message: string }

/** Whether the server can send email (password reset codes depend on it), and a test send. */
export type MailStatus = { configured: boolean, sender: string | null, host: string | null, port: number | null, ok: boolean, problem: string | null }
export const getMailStatus = async () => (await api.get(`/admin/mail/status`)).data as MailStatus
export const sendTestMail = async (to: string) => (await api.post(`/admin/mail/test`, { to })).data as { ok: boolean, message: string }

/** Admin accounts: who can sign in here. Adding one needs a signed-in admin. */
export type AdminAccount = { _id: string, name: string, email: string, role: 'owner' | 'finance' | 'staff', twoStep: boolean, createdAt: string, lastLoginAt: string | null }
export const getAdminAccounts = async () => (await api.get(`/admin/admins`)).data.admins as AdminAccount[]
export const addAdminAccount = async (body: { adminName: string, adminEmail: string, pin: string, role?: string }) => (await api.post(`/admin/createAdmin`, body)).data
export const removeAdminAccount = async (id: string) => (await api.delete(`/admin/admins/${id}`)).data as { message: string }

/** The Today page: what needs someone now, and headline numbers. */
export type TodaySummary = {
    alerts?: Array<{ kind: string, title: string, message: string, lastAt: string, count: number }>,
	attention: { waitingForCoach: number, freeSessionRequests: number, ordersToShip: number, problemReports: number, refundsFailed: number, vendorApplications: number, vendorItemsToReview: number, vendorsOwed: number, vendorItemsToCheck?: number, vendorItemsLate?: number, coachApplications?: number, coachesWithoutLogin: number, membershipsEnding: number, trainingEnding: number }
	numbers: { members: number, training: number, signupsThisWeek: number, commentsThisWeek: number }
	tournaments: { _id: string, name: string, date: string, category: string, registered: number, membersOnlyUntil: string | null }[]
}
export const getToday = async () => (await api.get(`/admin/today`)).data as TodaySummary
export const dismissAlert = async (kind: string) => (await api.post(`/admin/alerts/${encodeURIComponent(kind)}/dismiss`)).data

/** Players section: every player with a membership or training plan (from /admin/plans). */
export type PlanRow = {
	_id: string
	player: { _id: string, name: string, email: string, phone: string, picture: string }
	membership: { plan: string | null, state: import('@/features/players/plan-state').PlanState, endDate: string | null, autoRenew: boolean }
	training: { plan: string | null, name: string | null, state: import('@/features/players/plan-state').PlanState, endDate: string | null }
	coach: { name: string | null, status: 'Assigned' | 'Pending' } | null
}
export const getPlans = async () => (await api.get(`/admin/plans`)).data.plans as PlanRow[]

/** Coach assignments: give a player a coach, or change it. The player is told by notification and email. */
export const assignCoach = async (playerId: string, coachId: string) => (await api.get(`/assigncoach/${playerId}/${coachId}`)).data
export const changeCoach = async (playerId: string, coachId: string) => (await api.get(`/assigncoach/update/${playerId}/${coachId}`)).data

/** Tournaments section: each tournament with its stage and counts (from /admin/tournaments). */
export type TournamentSummary = {
	_id: string, name: string, category: string, location: string, date: string, time?: string, price: string, image?: string
	closedAt: string | null, membersOnlyUntil: string | null, stage: 'upcoming' | 'underway' | 'closed'
	registered: number, checkedIn: number, matches: number, results: number
	draw: { size: number, released: boolean } | null
	liveScores: { published: boolean, status: string } | null
}
export const getTournamentSummaries = async () => (await api.get(`/admin/tournaments`)).data.tournaments as TournamentSummary[]
export const getTournamentSummary = async (id: string) => (await api.get(`/admin/tournaments/${id}`)).data.tournament as TournamentSummary
export const createTournament = async (payload: Record<string, unknown>) => (await api.post(`/tour/createTour`, payload)).data
/** Check a player in with the last 6 characters of their ticket. */
export const checkInTicket = async (code: string, tournamentId: string) =>
	(await api.get(`/match/admin/tourCheck/ATP-${code.replace(/^ATP-/i, '').trim()}`, { params: { tournament: tournamentId } })).data as { message: string, player: string, alreadyCheckedIn: boolean }
/** Player rankings worked out from match results (the same list the website shows). */
export const getRankings = async () => (await api.get(`/leader/rankings`)).data.rankings as any[]

/** Money section: every payment, newest first (from /admin/payments). */
export type PaymentRow = {
	id: string, date: string, kind: 'membership' | 'training' | 'renewal' | 'tournament' | 'store', description: string, amount: number,
	status: 'paid' | 'failed' | 'pending', reference: string, player: { _id: string, name: string, email: string } | null, note?: string
}
export const getPayments = async () => (await api.get(`/admin/payments`)).data.payments as PaymentRow[]

/** Premium membership prices (Money → Membership prices). Checkout and auto-renewal charge these. */
export type PlanKey = 'monthly' | 'quarterly' | 'yearly'
export type MembershipPrices = Record<PlanKey, { price: number, dollarPrice: number }>
export const getMembershipPrices = async () => (await api.get(`/perks/admin/prices`)).data.prices as MembershipPrices
export const saveMembershipPrices = async (prices: MembershipPrices) => (await api.put(`/perks/admin/prices`, prices)).data as { message: string, prices: MembershipPrices }

/** Store orders: cancel (refunds a paid order), refund after delivery, and buyers' problem reports. */
export const cancelStoreOrder = async ({ id, reason, restock }: { id: string, reason: string, restock: boolean }) => (await api.post(`/store/admin/orders/${id}/cancel`, { reason, restock })).data
export const refundStoreOrder = async ({ id, reason, restock }: { id: string, reason: string, restock: boolean }) => (await api.post(`/store/admin/orders/${id}/refund`, { reason, restock })).data
// One item (or part of a line) that can't be supplied; the rest of the order goes ahead.
export const refundStoreItem = async ({ id, index, quantity, reason, restock }: { id: string, index: number, quantity: number, reason: string, restock: boolean }) => (await api.post(`/store/admin/orders/${id}/refund-item`, { index, quantity, reason, restock })).data
// Staff record that the buyer has their order and it's right (after calling them). Vendors are owed from then.
export const markStoreOrderReceived = async ({ id, note }: { id: string, note?: string }) => (await api.post(`/store/admin/orders/${id}/received`, { note })).data
export const setSecurityPolicy = async (requireTwoStep: boolean) => (await api.put('/admin/security/policy', { requireTwoStep })).data
export const getStoreComplaints = async () => (await api.get('/store/admin/complaints')).data.complaints as any[]
export const updateStoreComplaint = async ({ id, ...body }: { id: string, status: string, resolution: string, outcome: string }) => (await api.put(`/store/admin/complaints/${id}`, body)).data

/** Admin security: your two-step sign-in, roles, and the activity log. */
export const getMySecurity = async () => (await api.get('/admin/security')).data as { twoStep: boolean, role: 'owner' | 'finance' | 'staff', requireTwoStep?: boolean, mustSetUpTwoStep?: boolean }
export const startTwoStep = async () => (await api.post('/admin/security/two-step/setup')).data as { secret: string, otpauthUrl: string }
export const enableTwoStep = async (code: string) => (await api.post('/admin/security/two-step/enable', { code })).data
export const disableTwoStep = async (code: string) => (await api.post('/admin/security/two-step/disable', { code })).data
export const setAdminRole = async ({ id, role }: { id: string, role: string }) => (await api.put(`/admin/admins/${id}/role`, { role })).data
export const resetAdminTwoStep = async (id: string) => (await api.delete(`/admin/admins/${id}/two-step`)).data
export const getAdminActivity = async () => (await api.get('/admin/activity')).data.activity as Array<{ _id: string, adminName: string, method: string, path: string, status: number, at: string }>

// ---- Vendors (businesses that supply stock to the store) ----
export const getVendors = async () => (await api.get('/store/admin/vendors')).data.vendors as any[]
export const setVendorStatus = async ({ id, status, note }: { id: string, status: 'approved' | 'rejected' | 'suspended', note?: string }) => (await api.put(`/store/admin/vendors/${id}/status`, { status, note })).data
export const confirmVendorBank = async (id: string) => (await api.post(`/store/admin/vendors/${id}/bank-confirmed`)).data
export const getVendorListings = async (status = 'submitted') => (await api.get('/store/admin/listings', { params: { status } })).data.listings as any[]
export const reviewVendorListing = async ({ id, ...body }: { id: string, decision: 'approve' | 'reject', price?: number, compareAtPrice?: number, note?: string, allowBelowCost?: boolean }) => (await api.put(`/store/admin/listings/${id}/review`, body)).data
export const getVendorPayouts = async () => (await api.get('/store/admin/payouts')).data as { vendors: any[], recent: any[] }
export const recordVendorPayout = async (body: { vendorId: string, ids: string[], transferReference: string, note?: string, confirmBank?: boolean }) => (await api.post('/store/admin/payouts/pay', body)).data

/** Independent coaches: the fee they pay, and their applications. */
export type CoachFee = { amount: number, period: 'one_off' | 'yearly', open: boolean, note: string, updatedBy?: string }
export type CoachApplicationRow = {
	_id: string, coachName: string, email: string, phone: string, title: string, bioInfo: string, imageUrl: string, experienceYears: number,
	specialties: string[], certifications: string[], venues: string[], availability: string,
	status: 'awaiting_payment' | 'submitted' | 'approved' | 'rejected', fee?: { amount: number, period: string }, paidAt?: string, paidAmount?: number,
	paymentReference?: string, refund?: { status: string, amount: number }, reviewedBy?: string, reviewedAt?: string, reason?: string, createdAt: string
}
export const getCoachFee = async () => (await api.get(`/coach-apply/admin/settings`)).data.settings as CoachFee
export const saveCoachFee = async (body: CoachFee) => (await api.put(`/coach-apply/admin/settings`, body)).data
export const getCoachApplications = async () => (await api.get(`/coach-apply/admin/applications`)).data.applications as CoachApplicationRow[]
export const approveCoachApplication = async ({ id, level }: { id: string, level: string }) => (await api.post(`/coach-apply/admin/applications/${id}/approve`, { level })).data
export const rejectCoachApplication = async ({ id, reason }: { id: string, reason: string }) => (await api.post(`/coach-apply/admin/applications/${id}/reject`, { reason })).data

// Picture vault (/vault on the website)
export type VaultPhoto = { id: string, url: string, thumbUrl: string, width: number, height: number, caption: string }
export type VaultAlbum = {
  id: string, slug: string, title: string, date: string | null, place: string, story: string, tags: string[],
  published: boolean, count: number, cover: { id: string, url: string, thumbUrl: string } | null, photos?: VaultPhoto[],
}
export type VaultAlbumInput = { title?: string, date?: string | null, place?: string, story?: string, tags?: string[], cover?: string | null, published?: boolean }
export const getVaultAlbums = async () => (await api.get('/vault/admin')).data as { albums: VaultAlbum[], tags: string[] }
export const getVaultAlbum = async (id: string) => (await api.get(`/vault/admin/${id}`)).data.album as VaultAlbum
export const createVaultAlbum = async (input: VaultAlbumInput & { title: string }) => (await api.post('/vault/admin', input)).data as { message: string, album: VaultAlbum }
export const updateVaultAlbum = async (id: string, input: VaultAlbumInput) => (await api.patch(`/vault/admin/${id}`, input)).data as { message: string, album: VaultAlbum }
export const deleteVaultAlbum = async (id: string) => (await api.delete(`/vault/admin/${id}`)).data as { message: string }
export const uploadVaultPhoto = async (id: string, photo: { full: Blob, thumb: Blob, width: number, height: number, name: string }) => {
  const form = new FormData()
  form.append('image', photo.full, photo.name)
  form.append('thumb', photo.thumb, `thumb-${photo.name}`)
  form.append('width', String(photo.width))
  form.append('height', String(photo.height))
  return (await api.post(`/vault/admin/${id}/photos`, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data as { message: string, photo: VaultPhoto, count: number }
}
export const captionVaultPhoto = async (id: string, photoId: string, caption: string) => (await api.patch(`/vault/admin/${id}/photos/${photoId}`, { caption })).data as { message: string }
export const deleteVaultPhoto = async (id: string, photoId: string) => (await api.delete(`/vault/admin/${id}/photos/${photoId}`)).data as { message: string, count: number }
export const orderVaultPhotos = async (id: string, photoIds: string[]) => (await api.put(`/vault/admin/${id}/order`, { photoIds })).data as { message: string, album: VaultAlbum }

// Coach tutorials: review queue
export type Tutorial = {
  id: string, title: string, description: string, topic: string, level: string, status: 'pending' | 'approved' | 'changes',
  videoUrl: string, posterUrl: string, durationSec: number, sizeBytes: number, reviewNote: string,
  submittedAt: string | null, publishedAt: string | null, createdAt: string, views: number,
  coach?: { id: string, name: string, title: string, photo: string } | null,
}
export const getTutorialQueue = async () => (await api.get('/tutorials/admin')).data as { tutorials: Tutorial[], week: { id: string, name: string, posted: boolean }[] }
export const approveTutorial = async (id: string) => (await api.post(`/tutorials/admin/${id}/approve`)).data as { message: string, tutorial: Tutorial }
export const sendBackTutorial = async (id: string, note: string) => (await api.post(`/tutorials/admin/${id}/send-back`, { note })).data as { message: string, tutorial: Tutorial }
export const deleteTutorial = async (id: string) => (await api.delete(`/tutorials/admin/${id}`)).data as { message: string }
